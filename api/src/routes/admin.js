// Yönetici paneli: kullanıcılar, abonelik planları, platform istatistikleri (FR-10)
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { many, one, query } from '../db.js';
import { requireAdmin } from '../lib/auth.js';
import { deleteEvent } from '../lib/maintenance.js';
import { HttpError } from '../lib/util.js';

const r = Router();
r.use(requireAdmin);

r.get('/stats', async (_req, res) => {
  const s = await one(`SELECT
      (SELECT count(*) FROM users WHERE role = 'photographer')::int AS photographers,
      (SELECT count(*) FROM events)::int                                AS events,
      (SELECT count(*) FROM photos)::int                                AS photos,
      (SELECT count(*) FROM guest_sessions)::int                        AS guests,
      (SELECT count(*) FROM customers)::int                             AS customers,
      (SELECT count(*) FROM orders WHERE status = 'paid')::int          AS paid_orders,
      (SELECT COALESCE(sum(total_amount), 0) FROM orders WHERE status = 'paid')  AS revenue,
      (SELECT COALESCE(sum(platform_fee), 0) FROM orders WHERE status = 'paid')  AS platform_income,
      (SELECT COALESCE(sum(original_size), 0) FROM photos)::bigint      AS storage_bytes`);
  res.json({ stats: s });
});

// ---------------------------------------------------------------- kullanıcılar
r.get('/users', async (_req, res) => {
  const rows = await many(
    `SELECT u.user_id, u.email, u.full_name, u.role, u.studio_name, u.phone, u.plan_id, u.created_at, p.name AS plan_name,
            (SELECT count(*) FROM events e WHERE e.photographer_id = u.user_id)::int AS event_count,
            (SELECT COALESCE(sum(ph.original_size), 0) FROM photos ph JOIN events e ON e.event_id = ph.event_id
              WHERE e.photographer_id = u.user_id)::bigint AS used_bytes
       FROM users u LEFT JOIN subscription_plans p ON p.plan_id = u.plan_id ORDER BY u.created_at DESC`,
  );
  res.json({ users: rows });
});

const userPatch = z.object({
  role: z.enum(['photographer', 'admin']).optional(),
  planId: z.number().int().nullable().optional(),
  password: z.string().min(8).optional(),
});

r.patch('/users/:id', async (req, res) => {
  const b = userPatch.parse(req.body);
  if (req.params.id === req.auth.sub && b.role && b.role !== 'admin') {
    throw new HttpError(400, 'Kendi yönetici yetkinizi kaldıramazsınız');
  }
  const sets = [];
  const vals = [];
  const set = (c, v) => {
    vals.push(v);
    sets.push(`${c} = $${vals.length}`);
  };
  if (b.role !== undefined) set('role', b.role);
  if (b.planId !== undefined) set('plan_id', b.planId);
  if (b.password) set('password_hash', await bcrypt.hash(b.password, 10));
  if (!sets.length) return res.json({ ok: true });
  vals.push(req.params.id);
  const u = await one(`UPDATE users SET ${sets.join(', ')} WHERE user_id = $${vals.length} RETURNING user_id`, vals);
  if (!u) throw new HttpError(404, 'Kullanıcı bulunamadı');
  res.json({ ok: true });
});

r.delete('/users/:id', async (req, res) => {
  if (req.params.id === req.auth.sub) throw new HttpError(400, 'Kendi hesabınızı silemezsiniz');
  // Her etkinlik galeri silmesiyle aynı yoldan silinir: dosyalar, ödenmemiş siparişler silinir;
  // ödenmiş siparişlerin kişisel bilgileri çıkarılır
  const evs = await many('SELECT event_id FROM events WHERE photographer_id = $1', [req.params.id]);
  for (const e of evs) await deleteEvent(e.event_id);
  const u = await one('DELETE FROM users WHERE user_id = $1 RETURNING user_id', [req.params.id]);
  if (!u) throw new HttpError(404, 'Kullanıcı bulunamadı');
  res.json({ ok: true });
});

// ---------------------------------------------------------------- planlar
const planSchema = z.object({
  name: z.string().min(2).max(50),
  storageQuotaGb: z.number().int().positive(),
  monthlyPrice: z.number().min(0),
  isActive: z.boolean().default(true),
});

const publicPlan = (p) => ({
  id: p.plan_id,
  name: p.name,
  storageQuotaGb: p.storage_quota_gb,
  monthlyPrice: p.monthly_price,
  isActive: p.is_active,
  userCount: p.user_count,
});

r.get('/plans', async (_req, res) => {
  const rows = await many(
    `SELECT p.*, (SELECT count(*) FROM users u WHERE u.plan_id = p.plan_id)::int AS user_count
       FROM subscription_plans p ORDER BY p.monthly_price`,
  );
  res.json({ plans: rows.map(publicPlan) });
});

r.post('/plans', async (req, res) => {
  const b = planSchema.parse(req.body);
  if (await one('SELECT 1 FROM subscription_plans WHERE name = $1', [b.name])) throw new HttpError(409, 'Bu isimde bir plan var');
  const p = await one(
    `INSERT INTO subscription_plans (name, storage_quota_gb, monthly_price, is_active) VALUES ($1,$2,$3,$4) RETURNING *`,
    [b.name, b.storageQuotaGb, b.monthlyPrice, b.isActive],
  );
  res.status(201).json({ plan: publicPlan(p) });
});

r.put('/plans/:id', async (req, res) => {
  const b = planSchema.parse(req.body);
  const p = await one(
    `UPDATE subscription_plans SET name = $1, storage_quota_gb = $2, monthly_price = $3, is_active = $4
      WHERE plan_id = $5 RETURNING *`,
    [b.name, b.storageQuotaGb, b.monthlyPrice, b.isActive, req.params.id],
  );
  if (!p) throw new HttpError(404, 'Plan bulunamadı');
  res.json({ plan: publicPlan(p) });
});

r.delete('/plans/:id', async (req, res) => {
  const used = await one('SELECT count(*)::int AS n FROM users WHERE plan_id = $1', [req.params.id]);
  if (used.n > 0) throw new HttpError(409, 'Bu plan kullanımda; önce pasif yapın');
  await query('DELETE FROM subscription_plans WHERE plan_id = $1', [req.params.id]);
  res.json({ ok: true });
});

export default r;
