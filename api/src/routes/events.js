// Fotoğrafçı paneli: etkinlik yönetimi, canlı akış, siparişler, albüm seçimi
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { many, one, query, tx } from '../db.js';
import { config } from '../config.js';
import { ownEvent, requirePhotographer } from '../lib/auth.js';
import { publish, subscribe } from '../lib/redis.js';
import { cleanUrls } from '../lib/photoUrls.js';
import { storage } from '../lib/storage.js';
import { maskEmail, maskPhone } from '../lib/mask.js';
import { HttpError, orderCode, randomToken, slugify } from '../lib/util.js';
import { assertTransition, nextStates } from '../domain/stateMachines.js';
import { DomainEvent } from '../domain/domainEvents.js';
import { deleteEvent } from '../lib/maintenance.js';

const r = Router();
r.use(requirePhotographer);

const tl = z.coerce.number().min(0).max(100000);
const eventSchema = z.object({
  title: z.string().min(2).max(120),
  eventDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  venue: z.string().max(200).optional().nullable(),
  pricePerPhotoTl: tl.optional(),
  bundlePriceTl: tl.optional().nullable(),
  couplePassword: z.string().min(4).max(64).optional().nullable(),
  albumLimit: z.coerce.number().int().min(1).max(2000).optional(),
  galleryMonths: z.coerce
    .number()
    .int()
    .refine((m) => config.gallery.allowedMonths.includes(m), 'Saklama süresi 3, 6, 12 veya 24 ay olabilir')
    .optional(),
  tableCount: z.coerce.number().int().min(1).max(300).optional(),
  status: z.enum(['draft', 'live', 'delivered', 'archived']).optional(),
});

function publicEvent(e, stats = {}) {
  return {
    id: e.event_id,
    title: e.title,
    slug: e.slug,
    eventDate: e.event_date,
    venue: e.venue,
    status: e.status,
    nextStatuses: nextStates('event', e.status), // UML durum diyagramından (FR-02)
    pricePerPhotoTl: e.price_per_photo,
    bundlePriceTl: e.bundle_price,
    guestAccessEnabled: e.status !== 'draft',
    hasCouplePassword: !!e.couple_password_hash,
    albumLimit: e.album_limit,
    albumConfirmedAt: e.album_confirmed_at,
    tableCount: e.table_count,
    uploadToken: e.upload_token,
    expiresAt: e.expires_at, // galeri ve fotoğraflar
    galleryMonths: e.gallery_months,
    faceExpiresAt: e.face_expires_at, // misafir yüz verileri
    facesPurgedAt: e.faces_purged_at,
    guestUrl: `${config.publicUrl}/e/${e.slug}`,
    coupleUrl: `${config.publicUrl}/g/${e.slug}`,
    ...stats,
  };
}

async function uniqueSlug(title) {
  const base = slugify(title) || 'dugun';
  for (let i = 0; i < 20; i++) {
    const s = `${base}-${
      randomToken(3)
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 4) || i
    }`;
    if (!(await one('SELECT 1 FROM events WHERE slug = $1', [s]))) return s;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Galeri ve fotoğrafların silineceği tarih: etkinlik tarihi + seçilen ay */
export function expiryFor(eventDate, months = config.gallery.defaultMonths) {
  const d = eventDate ? new Date(eventDate) : new Date();
  d.setMonth(d.getMonth() + months);
  return d;
}

/** Misafir yüz verilerinin silineceği tarih: etkinlik tarihi + 90 gün (KVKK) */
export function faceExpiryFor(eventDate) {
  const d = eventDate ? new Date(eventDate) : new Date();
  d.setDate(d.getDate() + config.gallery.faceRetentionDays);
  return d;
}

async function stats(eventId) {
  return one(
    `SELECT
       (SELECT count(*) FROM photos WHERE event_id = $1)::int                              AS "photoCount",
       (SELECT count(*) FROM photos WHERE event_id = $1 AND status = 'ready')::int         AS "readyCount",
       (SELECT count(*) FROM photos WHERE event_id = $1 AND NOT original_uploaded)::int    AS "originalsPending",
       (SELECT count(*) FROM guest_sessions WHERE event_id = $1)::int                      AS "guestCount",
       (SELECT count(*) FROM retake_requests WHERE event_id = $1 AND status = 'open')::int AS "openRetakes",
       (SELECT count(*) FROM orders WHERE event_id = $1 AND status = 'paid')::int          AS "paidOrders",
       (SELECT COALESCE(sum(total_amount - platform_fee),0) FROM orders
          WHERE event_id = $1 AND status = 'paid')                                        AS "earningsTl",
       (SELECT count(*) FROM album_selections WHERE event_id = $1)::int                    AS "albumCount"`,
    [eventId],
  );
}

r.get('/', async (req, res) => {
  const rows = await many('SELECT * FROM events WHERE photographer_id = $1 ORDER BY COALESCE(event_date, created_at::date) DESC', [
    req.auth.sub,
  ]);
  const out = [];
  for (const e of rows) out.push(publicEvent(e, await stats(e.event_id)));
  res.json({ events: out });
});

r.post('/', async (req, res) => {
  const b = eventSchema.parse(req.body);
  const e = await one(
    `INSERT INTO events (photographer_id, title, slug, event_date, venue, price_per_photo, bundle_price,
                         couple_password_hash, album_limit, table_count, upload_token, expires_at, gallery_months, face_expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
    [
      req.auth.sub,
      b.title,
      await uniqueSlug(b.title),
      b.eventDate || null,
      b.venue || null,
      b.pricePerPhotoTl ?? 150,
      b.bundlePriceTl ?? null,
      b.couplePassword ? await bcrypt.hash(b.couplePassword, 10) : null,
      b.albumLimit ?? 60,
      b.tableCount ?? 20,
      randomToken(24),
      expiryFor(b.eventDate, b.galleryMonths ?? config.gallery.defaultMonths),
      b.galleryMonths ?? config.gallery.defaultMonths,
      faceExpiryFor(b.eventDate),
    ],
  );
  res.status(201).json({ event: publicEvent(e, await stats(e.event_id)) });
});

r.get('/:eventId', async (req, res) => {
  const e = await ownEvent(req);
  res.json({ event: publicEvent(e, await stats(e.event_id)) });
});

// #region SECURITY - SQL INJECTION: dinamik UPDATE, sütun adı kodda sabit, değer parametre
r.patch('/:eventId', async (req, res) => {
  const e = await ownEvent(req);
  const b = eventSchema.partial().parse(req.body);
  const sets = [];
  const vals = [];
  const set = (col, v) => {
    vals.push(v);
    sets.push(`${col} = $${vals.length}`);
  };
  if (b.title !== undefined) set('title', b.title);
  if (b.eventDate !== undefined) {
    set('event_date', b.eventDate);
    // Yüz verileri zaten silindiyse süre yeniden başlatılmaz
    if (!e.faces_purged_at) set('face_expires_at', faceExpiryFor(b.eventDate));
  }
  if (b.galleryMonths !== undefined) set('gallery_months', b.galleryMonths);
  if (b.eventDate !== undefined || b.galleryMonths !== undefined) {
    const date = b.eventDate !== undefined ? b.eventDate : e.event_date;
    set('expires_at', expiryFor(date, b.galleryMonths ?? e.gallery_months));
  }
  if (b.venue !== undefined) set('venue', b.venue);
  if (b.pricePerPhotoTl !== undefined) set('price_per_photo', b.pricePerPhotoTl);
  if (b.bundlePriceTl !== undefined) set('bundle_price', b.bundlePriceTl);
  if (b.couplePassword !== undefined) set('couple_password_hash', b.couplePassword ? await bcrypt.hash(b.couplePassword, 10) : null);
  if (b.albumLimit !== undefined) set('album_limit', b.albumLimit);
  if (b.tableCount !== undefined) set('table_count', b.tableCount);
  if (b.status !== undefined) {
    assertTransition('event', e.status, b.status); // geçersiz geçiş -> 409 (FR-02)
    set('status', b.status);
  }
  if (!sets.length) return res.json({ event: publicEvent(e, await stats(e.event_id)) });
  vals.push(e.event_id);
  const updated = await one(`UPDATE events SET ${sets.join(', ')} WHERE event_id = $${vals.length} RETURNING *`, vals);
  res.json({ event: publicEvent(updated, await stats(e.event_id)) });
});
// #endregion

// KVKK: etkinliği silmek tüm fotoğrafları, yüz vektörlerini ve misafir oturumlarını siler;
// ödenmiş siparişler kişisel bilgileri çıkarılarak kalır
r.delete('/:eventId', async (req, res) => {
  const e = await ownEvent(req);
  await deleteEvent(e.event_id);
  res.json({ ok: true });
});

r.post('/:eventId/rotate-upload-token', async (req, res) => {
  const e = await ownEvent(req);
  const u = await one('UPDATE events SET upload_token = $1 WHERE event_id = $2 RETURNING *', [randomToken(24), e.event_id]);
  res.json({ uploadToken: u.upload_token });
});

// ---------------------------------------------------------------- fotoğraflar
r.get('/:eventId/photos', async (req, res) => {
  const e = await ownEvent(req);
  const limit = Math.min(Number(req.query.limit) || 200, 500);
  const before = req.query.before ? new Date(String(req.query.before)) : null;
  const rows = await many(
    `SELECT * FROM photos WHERE event_id = $1 ${before ? 'AND created_at < $3' : ''}
     ORDER BY created_at DESC LIMIT $2`,
    before ? [e.event_id, limit, before] : [e.event_id, limit],
  );
  const photos = [];
  for (const p of rows) {
    photos.push({
      id: p.photo_id,
      filename: p.original_filename,
      status: p.status,
      error: p.error_message,
      width: p.width,
      height: p.height,
      facesCount: p.faces_count,
      originalUploaded: p.original_uploaded,
      createdAt: p.created_at,
      ...(await cleanUrls(p)),
    });
  }
  res.json({ photos, nextBefore: rows.length === limit ? rows[rows.length - 1].created_at : null });
});

r.delete('/:eventId/photos/:photoId', async (req, res) => {
  const e = await ownEvent(req);
  const p = await one('DELETE FROM photos WHERE photo_id = $1 AND event_id = $2 RETURNING photo_id', [req.params.photoId, e.event_id]);
  if (!p) throw new HttpError(404, 'Fotoğraf bulunamadı');
  res.json({ ok: true });
});

// ---------------------------------------------------------------- tekrar çekim istekleri
r.get('/:eventId/retakes', async (req, res) => {
  const e = await ownEvent(req);
  const rows = await many(
    `SELECT r.*, p.thumb_key, p.preview_key, p.preview_uploaded, p.original_filename
       FROM retake_requests r LEFT JOIN photos p ON p.photo_id = r.photo_id
      WHERE r.event_id = $1 ORDER BY (r.status = 'open') DESC, r.created_at DESC LIMIT 200`,
    [e.event_id],
  );
  const out = [];
  for (const r of rows) {
    out.push({
      id: r.request_id,
      tableNo: r.table_no,
      note: r.note,
      status: r.status,
      createdAt: r.created_at,
      photoId: r.photo_id,
      filename: r.original_filename,
      thumbUrl: r.thumb_key ? await storage.getUrl(r.thumb_key) : null,
    });
  }
  res.json({ retakes: out });
});

r.patch('/:eventId/retakes/:id', async (req, res) => {
  const e = await ownEvent(req);
  const { status } = z.object({ status: z.enum(['open', 'done']) }).parse(req.body);
  const row = await one(
    `UPDATE retake_requests SET status = $1::varchar, completed_at = CASE WHEN $1::varchar = 'done' THEN now() ELSE NULL END
      WHERE request_id = $2 AND event_id = $3 RETURNING request_id`,
    [status, req.params.id, e.event_id],
  );
  if (!row) throw new HttpError(404, 'İstek bulunamadı');
  await publish(e.event_id, { type: DomainEvent.RETAKE_UPDATED, id: row.request_id, status });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- siparişler
r.get('/:eventId/orders', async (req, res) => {
  const e = await ownEvent(req);
  const rows = await many(
    `SELECT o.*, (SELECT count(*) FROM order_items i WHERE i.order_id = o.order_id)::int AS item_count
       FROM orders o WHERE o.event_id = $1 ORDER BY o.created_at DESC LIMIT 500`,
    [e.event_id],
  );
  res.json({
    orders: rows.map((o) => ({
      id: o.order_id,
      buyer: `${o.buyer_name} ${o.buyer_surname}`,
      // #region ETHICS - MASKELEME: sipariş listesi
      // Listede maskeli; açık hâli yalnızca /orders/:orderId/contact ile, gerektiğinde istenir
      email: maskEmail(o.buyer_email),
      phone: maskPhone(o.buyer_phone),
      // #endregion
      itemCount: o.is_bundle ? 'Paket' : o.item_count,
      totalTl: o.total_amount,
      platformFeeTl: o.platform_fee,
      netTl: Math.round((o.total_amount - o.platform_fee) * 100) / 100,
      status: o.status,
      paymentMethod: o.payment_method,
      code: orderCode(o.order_id),
      createdAt: o.created_at,
      paidAt: o.paid_at,
    })),
  });
});

// #region ETHICS - MASKELEME: açık bilgi yalnızca etkinliğin sahibine
// Alıcının açık iletişim bilgisi: yalnızca etkinliğin sahibi, tek sipariş için ("Göster" düğmesi)
r.get('/:eventId/orders/:orderId/contact', async (req, res) => {
  const e = await ownEvent(req);
  const o = await one('SELECT buyer_email, buyer_phone FROM orders WHERE order_id = $1 AND event_id = $2', [
    req.params.orderId,
    e.event_id,
  ]);
  if (!o) throw new HttpError(404, 'Sipariş bulunamadı');
  res.json({ email: o.buyer_email, phone: o.buyer_phone });
});
// #endregion

// Doğrudan ödeme (offline): misafir fotoğrafçıya ödedikten sonra fotoğrafçı siparişi onaylar ya da iptal eder.
// Yalnızca bekleyen ve doğrudan ödemeli siparişler değişir; kartla ödenen siparişlere elle dokunulamaz.
async function settleOffline(req, status) {
  const e = await ownEvent(req);
  const o = await tx(async (c) => {
    const { rows } = await c.query(
      `UPDATE orders SET status = $3::varchar, paid_at = CASE WHEN $3::varchar = 'paid' THEN now() ELSE NULL END
        WHERE order_id = $1 AND event_id = $2 AND payment_method = 'offline' AND status = 'pending' RETURNING *`,
      [req.params.orderId, e.event_id, status],
    );
    if (!rows[0]) throw new HttpError(409, 'Sipariş bulunamadı ya da zaten sonuçlanmış');
    await c.query(`UPDATE payments SET status = $2 WHERE order_id = $1 AND status = 'initiated'`, [
      rows[0].order_id,
      status === 'paid' ? 'success' : 'failure',
    ]);
    return rows[0];
  });
  if (status === 'paid') {
    await publish(e.event_id, {
      type: DomainEvent.ORDER_PAID,
      orderId: o.order_id,
      buyer: `${o.buyer_name} ${o.buyer_surname}`,
      totalTl: o.total_amount,
      text: `Ödeme onaylandı: ${o.buyer_name} ${Number(o.total_amount).toFixed(2)} TL`,
    });
  }
  return o;
}

r.post('/:eventId/orders/:orderId/mark-paid', async (req, res) => {
  const o = await settleOffline(req, 'paid');
  res.json({ ok: true, status: o.status });
});

r.post('/:eventId/orders/:orderId/cancel', async (req, res) => {
  const o = await settleOffline(req, 'failed');
  res.json({ ok: true, status: o.status });
});

// ---------------------------------------------------------------- albüm seçimi
async function albumRows(eventId) {
  return many(
    `SELECT a.photo_id, a.note, a.selected_at, p.original_filename, p.thumb_key
       FROM album_selections a JOIN photos p ON p.photo_id = a.photo_id
      WHERE a.event_id = $1 ORDER BY p.original_filename`,
    [eventId],
  );
}

r.get('/:eventId/album', async (req, res) => {
  const e = await ownEvent(req);
  const rows = await albumRows(e.event_id);
  const items = [];
  for (const a of rows) {
    items.push({
      photoId: a.photo_id,
      filename: a.original_filename,
      note: a.note,
      thumbUrl: a.thumb_key ? await storage.getUrl(a.thumb_key) : null,
    });
  }
  res.json({ confirmedAt: e.album_confirmed_at, limit: e.album_limit, items });
});

// Albüm baskıcısına / tasarım programına verilecek dosya adı listesi
r.get('/:eventId/album.csv', async (req, res) => {
  const e = await ownEvent(req);
  const rows = await albumRows(e.event_id);
  const esc = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const csv = ['sira,dosya_adi,not', ...rows.map((a, i) => `${i + 1},${esc(a.original_filename)},${esc(a.note)}`)].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${e.slug}-album-secimi.csv"`);
  res.send('﻿' + csv); // Excel Türkçe karakterler için BOM
});

r.post('/:eventId/album/unlock', async (req, res) => {
  const e = await ownEvent(req);
  await query('UPDATE events SET album_confirmed_at = NULL WHERE event_id = $1', [e.event_id]);
  await publish(e.event_id, { type: DomainEvent.ALBUM_UNLOCKED });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- canlı akış (SSE)
// Fotoğrafçının telefonunda açık duran panele anlık bildirim gönderir:
// "Masa 12 tekrar çekim istiyor", yeni sipariş, fotoğraf hazır...
r.get('/:eventId/live', async (req, res) => {
  const e = await ownEvent(req);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write(`event: hello\ndata: ${JSON.stringify({ eventId: e.event_id })}\n\n`);
  const off = subscribe(e.event_id, (msg) => res.write(`event: ${msg.type}\ndata: ${JSON.stringify(msg)}\n\n`));
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => {
    clearInterval(ping);
    off();
  });
});

export default r;
