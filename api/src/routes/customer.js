/**
 * Müşteri hesapları (gelin & damat) - FR-25, FR-26
 * Stüdyo (fotoğrafçı / yönetici) /api/auth ile, müşteri /api/customer ile ayrı sayfalardan girer.
 *  - Müşteri e-posta ve şifreyle hesap açar, giriş yapar.
 *  - Fotoğrafçının verdiği etkinlik kodu (galeri bağlantısı) ve galeri şifresiyle galeriyi hesabına bağlar.
 *  - Bağlı galeriyi şifre girmeden açar: API mevcut çift (couple) belirtecini üretir, galeri sayfası aynen çalışır.
 *  - Hesabını ve bağlantılarını istediği an siler (KVKK).
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { LEGAL_VERSION } from '../lib/legal.js';
import { many, one, query } from '../db.js';
import { requireCustomer, sign } from '../lib/auth.js';
import { HttpError } from '../lib/util.js';

const r = Router();

// Kaba kuvvet koruması (NFR-09): giriş ve galeri bağlama denemeleri IP başına sınırlı
const limiter = (limit) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.' },
  });
const loginLimiter = limiter(Number(process.env.LOGIN_RATE_LIMIT || 10));
const linkLimiter = limiter(15);

const email = z
  .string()
  .email('Geçerli bir e-posta girin')
  .transform((s) => s.toLowerCase().trim());

const registerSchema = z.object({
  email,
  password: z.string().min(8, 'Şifre en az 8 karakter olmalı'),
  name: z.string().min(2, 'Ad en az 2 karakter olmalı').max(120),
  phone: z.string().max(20).optional(),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Kullanım koşullarını kabul etmeniz gerekiyor' }) }),
});

export const publicCustomer = (c) => ({ id: c.customer_id, email: c.email, name: c.full_name, phone: c.phone, role: 'customer' });

/** "https://site/g/ayse-mehmet-ab12" ya da "ayse-mehmet-ab12" -> "ayse-mehmet-ab12" */
export function parseGalleryCode(input) {
  const s = String(input || '').trim();
  const m = /\/g\/([a-z0-9-]+)/i.exec(s);
  return (m ? m[1] : s.replace(/^\/+|\/+$/g, '')).toLowerCase();
}

r.post('/register', async (req, res) => {
  const b = registerSchema.parse(req.body);
  if (await one('SELECT 1 FROM customers WHERE email = $1', [b.email]))
    throw new HttpError(409, 'Bu e-posta ile zaten bir müşteri hesabı var');
  const c = await one(
    `INSERT INTO customers (email, password_hash, full_name, phone, terms_version, terms_accepted_at)
     VALUES ($1, $2, $3, $4, $5, now()) RETURNING *`,
    [b.email, await bcrypt.hash(b.password, 10), b.name, b.phone || null, LEGAL_VERSION],
  );
  res.status(201).json({ token: sign({ role: 'customer', sub: c.customer_id }), customer: publicCustomer(c) });
});

r.post('/login', loginLimiter, async (req, res) => {
  const b = z.object({ email, password: z.string() }).parse(req.body);
  const c = await one('SELECT * FROM customers WHERE email = $1', [b.email]);
  if (!c || !(await bcrypt.compare(b.password, c.password_hash))) throw new HttpError(401, 'E-posta veya şifre hatalı');
  res.json({ token: sign({ role: 'customer', sub: c.customer_id }), customer: publicCustomer(c) });
});

async function galleries(customerId) {
  return many(
    `SELECT e.slug, e.title, e.event_date, e.status, e.album_limit, e.album_confirmed_at, u.studio_name, ce.linked_at,
            (SELECT count(*) FROM photos p WHERE p.event_id = e.event_id AND p.status = 'ready')::int AS photo_count,
            (SELECT count(*) FROM album_selections a WHERE a.event_id = e.event_id)::int AS album_count
       FROM customer_events ce
       JOIN events e ON e.event_id = ce.event_id
       JOIN users u ON u.user_id = e.photographer_id
      WHERE ce.customer_id = $1
      ORDER BY COALESCE(e.event_date, e.created_at::date) DESC`,
    [customerId],
  ).then((rows) =>
    rows.map((g) => ({
      slug: g.slug,
      title: g.title,
      eventDate: g.event_date,
      studioName: g.studio_name,
      status: g.status,
      photoCount: g.photo_count,
      album: { count: g.album_count, limit: g.album_limit, confirmedAt: g.album_confirmed_at },
      linkedAt: g.linked_at,
    })),
  );
}

r.get('/me', requireCustomer, async (req, res) => {
  const c = await one('SELECT * FROM customers WHERE customer_id = $1', [req.auth.sub]);
  if (!c) throw new HttpError(401, 'Hesap bulunamadı');
  res.json({ customer: publicCustomer(c), galleries: await galleries(c.customer_id) });
});

// Galeriyi hesaba bağla: etkinlik kodu + fotoğrafçının verdiği galeri şifresi
r.post('/galleries', requireCustomer, linkLimiter, async (req, res) => {
  const b = z
    .object({ code: z.string().min(1, 'Etkinlik kodunu girin'), password: z.string().min(1, 'Galeri şifresini girin') })
    .parse(req.body);
  const e = await one('SELECT event_id, couple_password_hash FROM events WHERE slug = $1', [parseGalleryCode(b.code)]);
  // Kodun mu şifrenin mi yanlış olduğu söylenmez (bilgi sızdırmama)
  if (!e || !e.couple_password_hash || !(await bcrypt.compare(b.password, e.couple_password_hash))) {
    throw new HttpError(401, 'Etkinlik kodu veya galeri şifresi hatalı');
  }
  await query('INSERT INTO customer_events (customer_id, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [req.auth.sub, e.event_id]);
  res.status(201).json({ galleries: await galleries(req.auth.sub) });
});

r.delete('/galleries/:slug', requireCustomer, async (req, res) => {
  await query(`DELETE FROM customer_events WHERE customer_id = $1 AND event_id = (SELECT event_id FROM events WHERE slug = $2)`, [
    req.auth.sub,
    req.params.slug,
  ]);
  res.json({ ok: true });
});

// Bağlı galeriyi şifresiz aç: galeri sayfasının kullandığı çift belirtecini üret
r.post('/galleries/:slug/open', requireCustomer, async (req, res) => {
  const e = await one(
    `SELECT e.event_id FROM customer_events ce JOIN events e ON e.event_id = ce.event_id WHERE ce.customer_id = $1 AND e.slug = $2`,
    [req.auth.sub, req.params.slug],
  );
  if (!e) throw new HttpError(404, 'Bu galeri hesabınıza bağlı değil');
  res.json({ token: sign({ role: 'couple', eventId: e.event_id }, '60d') });
});

// #region ETHICS - hesap silme: müşteri
// KVKK: müşteri hesabını ve galeri bağlantılarını siler (galerinin kendisi fotoğrafçıda kalır)
r.delete('/me', requireCustomer, async (req, res) => {
  await query('DELETE FROM customers WHERE customer_id = $1', [req.auth.sub]);
  res.json({ ok: true });
});
// #endregion

export default r;
