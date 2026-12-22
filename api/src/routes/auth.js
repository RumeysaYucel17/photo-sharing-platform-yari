import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { one, many } from '../db.js';
import { requirePhotographer, requireRole, sign } from '../lib/auth.js';
import { deleteStudio } from '../lib/maintenance.js';
import { HttpError } from '../lib/util.js';
import { LEGAL_VERSION } from '../lib/legal.js';

const r = Router();

// #region SECURITY - BRUTE FORCE: 15 dakikada en fazla 10 hatalı giriş
// Kaba kuvvet koruması (NFR-09, EXT-04): bir IP'den 15 dakikada en fazla N hatalı giriş.
// Başarılı girişler sayılmaz, böylece doğru şifreyi giren kullanıcı engellenmez.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT || 10),
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Çok fazla hatalı giriş denemesi. 15 dakika sonra tekrar deneyin.' },
});
// #endregion

// #region SECURITY - girdi doğrulama (Zod, sunucu tarafı)
const registerSchema = z.object({
  email: z
    .string()
    .email('Geçerli bir e-posta girin')
    .transform((s) => s.toLowerCase().trim()),
  password: z.string().min(8, 'Şifre en az 8 karakter olmalı'),
  name: z.string().min(2, 'Ad en az 2 karakter olmalı').max(120),
  studioName: z.string().min(2, 'Stüdyo adı en az 2 karakter olmalı').max(120),
  phone: z.string().max(20).optional(),
  // Kullanım koşulları + aydınlatma metni: kutu işaretlenmeden hesap açılmaz
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Kullanım koşullarını kabul etmeniz gerekiyor' }) }),
});
// #endregion

export const publicUser = (u) => ({
  id: u.user_id,
  email: u.email,
  name: u.full_name,
  role: u.role,
  studioName: u.studio_name,
  phone: u.phone,
  planId: u.plan_id,
  seller: {
    title: u.seller_title || '',
    taxId: u.seller_tax_id || '',
    taxOffice: u.seller_tax_office || '',
    address: u.seller_address || '',
    email: u.seller_email || '',
    payNote: u.seller_pay_note || '',
  },
  sellerComplete: !!(u.seller_title && u.seller_tax_id && u.seller_address),
});

// #region SECURITY - BCRYPT: şifre özetlenerek (hash) saklanır
r.post('/register', async (req, res) => {
  const b = registerSchema.parse(req.body);
  if (await one('SELECT 1 FROM users WHERE email = $1', [b.email])) {
    throw new HttpError(409, 'Bu e-posta ile zaten bir hesap var');
  }
  const plan = await one('SELECT plan_id FROM subscription_plans WHERE is_active ORDER BY monthly_price, plan_id LIMIT 1');
  const u = await one(
    `INSERT INTO users (email, password_hash, full_name, role, studio_name, phone, plan_id, terms_version, terms_accepted_at)
     VALUES ($1, $2, $3, 'photographer', $4, $5, $6, $7, now()) RETURNING *`,
    [b.email, await bcrypt.hash(b.password, 10), b.name, b.studioName, b.phone || null, plan?.plan_id ?? null, LEGAL_VERSION],
  );
  res.status(201).json({ token: sign({ role: u.role, sub: u.user_id }), user: publicUser(u) });
});
// #endregion

// #region SECURITY - SQL INJECTION: girişte önce Zod, sonra parametreli sorgu, sonra bcrypt
r.post('/login', loginLimiter, async (req, res) => {
  const b = z.object({ email: z.string().email(), password: z.string() }).parse(req.body);
  const u = await one('SELECT * FROM users WHERE email = $1', [b.email.toLowerCase().trim()]);
  if (!u || !(await bcrypt.compare(b.password, u.password_hash))) throw new HttpError(401, 'E-posta veya şifre hatalı');
  res.json({ token: sign({ role: u.role, sub: u.user_id }), user: publicUser(u) });
});
// #endregion

r.get('/me', requireRole('photographer', 'admin'), async (req, res) => {
  const u = await one(
    `SELECT u.*, p.name AS plan_name, p.storage_quota_gb, p.monthly_price
       FROM users u LEFT JOIN subscription_plans p ON p.plan_id = u.plan_id WHERE u.user_id = $1`,
    [req.auth.sub],
  );
  if (!u) throw new HttpError(401, 'Hesap bulunamadı');
  const usage = await one(
    `SELECT COALESCE(SUM(ph.original_size), 0)::bigint AS bytes
       FROM photos ph JOIN events e ON e.event_id = ph.event_id WHERE e.photographer_id = $1`,
    [u.user_id],
  );
  res.json({
    user: publicUser(u),
    plan: u.plan_id ? { id: u.plan_id, name: u.plan_name, storageQuotaGb: u.storage_quota_gb, monthlyPrice: u.monthly_price } : null,
    storage: { usedBytes: usage.bytes, quotaBytes: (u.storage_quota_gb || 0) * 1024 ** 3 },
  });
});

// Fotoğrafçı aktif planları görür ve plan değiştirebilir (ücretlendirme kapsam dışı)
r.get('/plans', requireRole('photographer', 'admin'), async (_req, res) => {
  const rows = await many('SELECT * FROM subscription_plans WHERE is_active ORDER BY monthly_price');
  res.json({
    plans: rows.map((p) => ({ id: p.plan_id, name: p.name, storageQuotaGb: p.storage_quota_gb, monthlyPrice: p.monthly_price })),
  });
});

r.put('/me/plan', requireRole('photographer'), async (req, res) => {
  const { planId } = z.object({ planId: z.number().int() }).parse(req.body);
  if (config.pilot.enabled) {
    throw new HttpError(409, 'Pilot döneminde plan değiştirilemez. Daha fazla alan gerekiyorsa bize yazın.');
  }
  const plan = await one('SELECT * FROM subscription_plans WHERE plan_id = $1 AND is_active', [planId]);
  if (!plan) throw new HttpError(404, 'Plan bulunamadı');
  const usage = await one(
    `SELECT COALESCE(SUM(ph.original_size), 0)::bigint AS bytes
       FROM photos ph JOIN events e ON e.event_id = ph.event_id WHERE e.photographer_id = $1`,
    [req.auth.sub],
  );
  if (usage.bytes > plan.storage_quota_gb * 1024 ** 3) {
    throw new HttpError(409, 'Kullandığınız alan bu planın kotasından büyük');
  }
  await one('UPDATE users SET plan_id = $1 WHERE user_id = $2 RETURNING user_id', [planId, req.auth.sub]);
  res.json({ ok: true });
});

// Satıcı bilgileri: misafire gösterilen ön bilgilendirme formu ve mesafeli satış sözleşmesi bunlardan dolar
const sellerSchema = z.object({
  title: z.string().trim().min(2, 'Unvan veya ad soyad girin').max(200),
  taxId: z
    .string()
    .trim()
    .regex(/^[0-9]{10,11}$/, 'Vergi numarası 10, T.C. kimlik numarası 11 haneli olmalı'),
  taxOffice: z.string().trim().max(80).optional().default(''),
  address: z.string().trim().min(10, 'Açık adres girin').max(400),
  email: z.string().trim().email('Geçerli bir e-posta girin').max(255),
  phone: z.string().trim().max(20).optional(),
  payNote: z.string().trim().max(300).optional().default(''),
});

r.put('/me/seller', requireRole('photographer'), async (req, res) => {
  const b = sellerSchema.parse(req.body);
  const u = await one(
    `UPDATE users SET seller_title = $1, seller_tax_id = $2, seller_tax_office = $3, seller_address = $4, seller_email = $5,
            phone = COALESCE(NULLIF($6, ''), phone), seller_pay_note = NULLIF($8, '')
      WHERE user_id = $7 RETURNING *`,
    [b.title, b.taxId, b.taxOffice, b.address, b.email, b.phone || '', req.auth.sub, b.payNote],
  );
  res.json({ user: publicUser(u) });
});

// #region ETHICS - hesap silme: stüdyo
// KVKK: stüdyo kendi hesabını, etkinliklerini, fotoğraflarını ve misafirlerin yüz verilerini tek adımda siler
r.delete('/me', requirePhotographer, async (req, res) => {
  if (!(await deleteStudio(req.auth.sub))) throw new HttpError(404, 'Hesap bulunamadı');
  res.json({ ok: true });
});
// #endregion

export default r;
