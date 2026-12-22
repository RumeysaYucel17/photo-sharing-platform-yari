/**
 * Misafir akışı (masadaki QR kod -> /e/:slug)
 *  - Açık rıza + selfie -> yüz vektörü -> içinde olduğu fotoğraflar (filigranlı)
 *  - "Tekrar çekilmek istiyorum" -> fotoğrafçının paneline anlık bildirim
 *  - Sepet -> iyzico (ya da fotoğrafçıya doğrudan ödeme + panel onayı) -> temiz, yüksek çözünürlüklü indirme
 */
import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { many, one, query, toVector, tx } from '../db.js';
import { guestSession } from '../lib/auth.js';
import { embedFaces } from '../lib/face.js';
import { startCheckout } from '../lib/payments.js';
import { cleanUrls, downloadUrl, watermarkUrls } from '../lib/photoUrls.js';
import { publish } from '../lib/redis.js';
import { HttpError, orderCode, randomToken, sha256 } from '../lib/util.js';
import { calcTotals, normalizePhone } from '../lib/pricing.js';
import { DomainEvent } from '../domain/domainEvents.js';
import { LEGAL_VERSION } from '../lib/legal.js';

export { calcTotals, normalizePhone };

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 12 * 1024 * 1024 } });

export const CONSENT_VERSION = 'v1';

const offlineMode = () => config.payments.provider === 'offline';
const faceSearchOpen = (e) => !e.faces_purged_at && !(e.face_expires_at && new Date(e.face_expires_at) < new Date());

const selfieLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: Number(process.env.SELFIE_RATE_LIMIT || 20),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Çok fazla deneme yaptınız, birkaç dakika sonra tekrar deneyin.' },
});

async function eventBySlug(slug) {
  const e = await one(
    `SELECT e.*, u.studio_name, u.phone AS seller_phone, u.seller_title, u.seller_tax_id, u.seller_tax_office, u.seller_address, u.seller_email, u.seller_pay_note
       FROM events e JOIN users u ON u.user_id = e.photographer_id WHERE e.slug = $1`,
    [slug],
  );
  if (!e || e.status === 'archived') throw new HttpError(404, 'Etkinlik bulunamadı');
  return e;
}

// #region SECURITY - SQL INJECTION: yüz araması da parametreli (pgvector)
export async function matchPhotos(eventId, embeddingVec) {
  return many(
    `SELECT p.*, m.dist FROM (
        SELECT photo_id, MIN(embedding <=> $1::vector) AS dist
          FROM faces WHERE event_id = $2 GROUP BY photo_id
     ) m JOIN photos p ON p.photo_id = m.photo_id
     WHERE m.dist < $3 AND p.status = 'ready'
     ORDER BY p.created_at DESC`,
    [embeddingVec, eventId, config.faceMatchMaxDistance],
  );
}
// #endregion

async function presentPhotos(rows) {
  const out = [];
  for (const p of rows) {
    out.push({
      id: p.photo_id,
      width: p.width,
      height: p.height,
      createdAt: p.created_at,
      score: p.dist != null ? +(1 - p.dist).toFixed(3) : undefined,
      ...(await watermarkUrls(p)),
    });
  }
  return out;
}

r.get('/:slug', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const c = await one(`SELECT count(*)::int AS n FROM photos WHERE event_id = $1 AND status = 'ready'`, [e.event_id]);
  res.json({
    event: {
      title: e.title,
      eventDate: e.event_date,
      venue: e.venue,
      studioName: e.studio_name,
      pricePerPhotoTl: e.price_per_photo,
      bundlePriceTl: e.bundle_price,
      guestAccessEnabled: e.status !== 'draft',
      tableCount: e.table_count,
      photoCount: c.n,
      expiresAt: e.expires_at,
      faceExpiresAt: e.face_expires_at,
      // KVKK: yüz verisi süresi dolunca yüzle arama kapanır, galeri (çift için) açık kalabilir
      faceSearchOpen: faceSearchOpen(e),
      consentVersion: CONSENT_VERSION,
      // Satıcı (fotoğrafçı) kimliği: ön bilgilendirme formunda gösterilmesi yasal zorunluluk
      seller: {
        title: e.seller_title || e.studio_name,
        taxId: e.seller_tax_id || '',
        taxOffice: e.seller_tax_office || '',
        address: e.seller_address || '',
        email: e.seller_email || '',
        phone: e.seller_phone || '',
      },
      legalVersion: LEGAL_VERSION,
      // offline: misafir fotoğrafçıya doğrudan öder; online: kartla (iyzico)
      paymentMode: offlineMode() ? 'offline' : 'online',
    },
  });
});

r.post('/:slug/selfie', selfieLimiter, upload.single('selfie'), async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  if (e.status === 'draft') throw new HttpError(403, 'Bu etkinlik henüz misafirlere açılmadı');
  if (!faceSearchOpen(e)) {
    throw new HttpError(
      410,
      'Bu etkinlikte yüzle arama süresi doldu; yüz verileri KVKK gereği silindi. Fotoğraflar için fotoğrafçınıza başvurun.',
    );
  }
  // #region ETHICS - açık rıza sunucuda da kontrol edilir, selfie diske yazılmaz
  if (req.body.consent !== 'true') throw new HttpError(400, 'Devam etmek için açık rıza metnini onaylamanız gerekiyor');
  if (!req.file) throw new HttpError(400, 'Selfie bulunamadı');

  // Selfie yalnızca bellekte işlenir, hiçbir yere kaydedilmez (NFR-10).
  const result = await embedFaces(req.file.buffer, 'selfie', 'selfie.jpg');
  if (!result.faces.length) {
    throw new HttpError(422, 'Fotoğrafta yüz bulunamadı. Işığa dönüp yüzünüz net görünecek şekilde tekrar deneyin.');
  }
  const vec = toVector(result.faces[0].embedding);

  const token = randomToken(24);
  const tableNo = req.body.tableNo ? String(req.body.tableNo).slice(0, 10) : null;
  const s = await one(
    `INSERT INTO guest_sessions (event_id, token_hash, face_embedding, table_no, consent_at, consent_version)
     VALUES ($1,$2,$3,$4,now(),$5) RETURNING session_id`,
    [e.event_id, sha256(token), vec, tableNo, CONSENT_VERSION],
  );
  // #endregion
  const photos = await presentPhotos(await matchPhotos(e.event_id, vec));
  res.status(201).json({ guestToken: token, sessionId: s.session_id, photos });
});

// Yeni yüklenen fotoğrafları görmek için: kayıtlı yüz vektörüyle yeniden ara
r.get('/:slug/me', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const s = await guestSession(req, e.event_id);
  const row = await one('SELECT face_embedding::text AS v FROM guest_sessions WHERE session_id = $1', [s.session_id]);
  const photos = row.v ? await presentPhotos(await matchPhotos(e.event_id, row.v)) : [];
  res.json({ tableNo: s.table_no, photos });
});

// #region ETHICS - misafir yüz verisini siler
// KVKK: misafir kendi yüz verisini istediği an silebilir (FR-23)
r.delete('/:slug/me', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const s = await guestSession(req, e.event_id);
  await query('DELETE FROM guest_sessions WHERE session_id = $1', [s.session_id]);
  res.json({ ok: true });
});
// #endregion

r.patch('/:slug/me', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const s = await guestSession(req, e.event_id);
  const { tableNo } = z.object({ tableNo: z.string().max(10).nullable() }).parse(req.body);
  await query('UPDATE guest_sessions SET table_no = $1 WHERE session_id = $2', [tableNo, s.session_id]);
  res.json({ ok: true });
});

// "Tekrar çekilmek istiyorum" (FR-19)
r.post('/:slug/retake', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const s = await guestSession(req, e.event_id);
  const b = z
    .object({
      photoId: z.string().uuid().optional().nullable(),
      tableNo: z.string().max(10).optional().nullable(),
      note: z.string().max(200).optional().nullable(),
    })
    .parse(req.body);
  if (b.photoId && !(await one('SELECT 1 FROM photos WHERE photo_id = $1 AND event_id = $2', [b.photoId, e.event_id]))) {
    throw new HttpError(404, 'Fotoğraf bulunamadı');
  }
  // Aynı misafirden 3 dakika içinde gelen istekleri birleştir
  const recent = await one(
    `SELECT request_id FROM retake_requests
      WHERE session_id = $1 AND status = 'open' AND created_at > now() - interval '3 minutes'`,
    [s.session_id],
  );
  if (recent) return res.json({ ok: true, id: recent.request_id, duplicate: true });

  const tableNo = b.tableNo || s.table_no;
  const row = await one(
    `INSERT INTO retake_requests (event_id, session_id, photo_id, table_no, note) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [e.event_id, s.session_id, b.photoId || null, tableNo, b.note || null],
  );
  await publish(e.event_id, {
    type: DomainEvent.RETAKE,
    id: row.request_id,
    tableNo,
    note: row.note,
    photoId: row.photo_id,
    text: tableNo ? `Masa ${tableNo} tekrar çekim istiyor` : 'Bir misafir tekrar çekim istiyor',
  });
  res.status(201).json({ ok: true, id: row.request_id });
});

// ---------------------------------------------------------------- satın alma (FR-20)
const checkoutSchema = z.object({
  photoIds: z.array(z.string().uuid()).max(500).default([]),
  bundle: z.boolean().default(false),
  buyer: z.object({
    name: z.string().min(2).max(60),
    surname: z.string().min(2).max(60),
    email: z.string().email(),
    phone: z.string().regex(/^\+?[0-9 ]{10,15}$/, 'Telefon numarası geçersiz'),
  }),
  // Ön bilgilendirme formu + mesafeli satış sözleşmesi + anında ifa (cayma hakkı istisnası) onayı
  agreements: z.literal(true, {
    errorMap: () => ({ message: 'Ön bilgilendirme formunu ve mesafeli satış sözleşmesini onaylamanız gerekiyor' }),
  }),
});

r.post('/:slug/checkout', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const s = await guestSession(req, e.event_id);
  const b = checkoutSchema.parse(req.body);

  let photos;
  if (b.bundle) {
    if (e.bundle_price == null) throw new HttpError(400, 'Bu etkinlikte paket satışı yok');
    const row = await one('SELECT face_embedding::text AS v FROM guest_sessions WHERE session_id = $1', [s.session_id]);
    photos = row.v ? await matchPhotos(e.event_id, row.v) : [];
    if (!photos.length) throw new HttpError(400, 'Henüz fotoğrafınız yok');
  } else {
    if (!b.photoIds.length) throw new HttpError(400, 'Sepetiniz boş');
    photos = await many(`SELECT * FROM photos WHERE event_id = $1 AND status = 'ready' AND photo_id = ANY($2::uuid[])`, [
      e.event_id,
      b.photoIds,
    ]);
    if (photos.length !== new Set(b.photoIds).size) throw new HttpError(400, 'Sepetteki bazı fotoğraflar bulunamadı');
  }
  const t = calcTotals({
    count: photos.length,
    pricePerPhoto: e.price_per_photo,
    bundlePrice: e.bundle_price,
    isBundle: b.bundle,
    // Doğrudan ödemede para platformdan geçmez; platform satıştan pay almaz (gelir yalnızca abonelik)
    feePercent: offlineMode() ? 0 : config.payments.platformFeePercent,
  });
  if (t.total <= 0) throw new HttpError(400, 'Tutar sıfır olamaz');

  const accessKey = randomToken(24);
  // #region SAFETY - transaction: sipariş, kalemler ve ödeme ya hep ya hiç
  // Sipariş, kalemleri ve ödeme kaydı tek işlemde: biri başarısız olursa hiçbiri kaydedilmez
  const { order, checkout } = await tx(async (c) => {
    const { rows } = await c.query(
      `INSERT INTO orders (event_id, session_id, buyer_name, buyer_surname, buyer_email, buyer_phone,
                           total_amount, platform_fee, is_bundle, access_token_hash, agreements_version, agreed_at, payment_method)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now(), $12) RETURNING *`,
      [
        e.event_id,
        s.session_id,
        b.buyer.name,
        b.buyer.surname,
        b.buyer.email,
        normalizePhone(b.buyer.phone),
        t.total,
        t.fee,
        b.bundle,
        sha256(accessKey),
        LEGAL_VERSION,
        offlineMode() ? 'offline' : 'online',
      ],
    );
    const its = [];
    for (const p of photos) {
      await c.query('INSERT INTO order_items (order_id, photo_id, unit_price) VALUES ($1,$2,$3)', [rows[0].order_id, p.photo_id, t.unit]);
      its.push({ photo_id: p.photo_id, unit_price: t.unit });
    }
    const pay = await startCheckout({ order: rows[0], items: its, event: e, buyerIp: req.ip });
    await c.query(
      `INSERT INTO payments (order_id, provider, provider_token, amount, currency, status) VALUES ($1,$2,$3,$4,'TRY','initiated')`,
      [rows[0].order_id, pay.provider, pay.token, rows[0].total_amount],
    );
    return { order: rows[0], checkout: pay };
  });
  // #endregion

  if (order.payment_method === 'offline') {
    await publish(e.event_id, {
      type: DomainEvent.ORDER_CREATED,
      orderId: order.order_id,
      buyer: `${order.buyer_name} ${order.buyer_surname}`,
      totalTl: order.total_amount,
      text: `Ödeme bekleyen sipariş: ${order.buyer_name} ${Number(order.total_amount).toFixed(2)} TL`,
    });
  }
  res.status(201).json({ orderId: order.order_id, accessKey, paymentPageUrl: checkout.paymentPageUrl, provider: checkout.provider });
});

// Sipariş durumu + ödendiyse indirme bağlantıları (FR-21)
r.get('/:slug/orders/:orderId', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const key = String(req.query.key || req.headers['x-order-key'] || '');
  const o = await one('SELECT * FROM orders WHERE order_id = $1 AND event_id = $2', [req.params.orderId, e.event_id]);
  if (!o || !key || sha256(key) !== o.access_token_hash) throw new HttpError(404, 'Sipariş bulunamadı');
  const out = {
    id: o.order_id,
    code: orderCode(o.order_id),
    status: o.status,
    paymentMethod: o.payment_method,
    totalTl: o.total_amount,
    createdAt: o.created_at,
    paidAt: o.paid_at,
    items: [],
  };
  if (o.payment_method === 'offline' && o.status === 'pending') {
    // Misafirin kime, nasıl ödeyeceği
    out.payTo = {
      title: e.seller_title || e.studio_name,
      phone: e.seller_phone || '',
      note: e.seller_pay_note || '',
    };
  }
  if (o.status === 'paid') {
    const rows = await many(
      `SELECT p.* FROM order_items i JOIN photos p ON p.photo_id = i.photo_id WHERE i.order_id = $1 ORDER BY p.created_at`,
      [o.order_id],
    );
    for (const p of rows) {
      out.items.push({
        photoId: p.photo_id,
        filename: p.original_filename,
        isOriginal: p.original_uploaded,
        downloadUrl: await downloadUrl(p),
        ...(await cleanUrls(p)),
      });
    }
  }
  res.json({ order: out });
});

export default r;
