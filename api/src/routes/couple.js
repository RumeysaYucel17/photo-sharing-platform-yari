/**
 * Gelin & damat galerisi (/g/:slug): şifreli giriş, tüm fotoğraflar (filigransız),
 * albüme basılacakları seçip onaylama, toplu zip indirme.
 */
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { many, one, query } from '../db.js';
import { requireCouple, sign } from '../lib/auth.js';
import { cleanUrls } from '../lib/photoUrls.js';
import { JOB_OPTS, publish, zipQueue } from '../lib/redis.js';
import { storage } from '../lib/storage.js';
import { HttpError } from '../lib/util.js';
import { DomainEvent } from '../domain/domainEvents.js';

const r = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  message: { error: 'Çok fazla deneme. Biraz sonra tekrar deneyin.' },
});

async function eventBySlug(slug) {
  const e = await one(`SELECT e.*, p.studio_name FROM events e JOIN users p ON p.user_id = e.photographer_id WHERE e.slug = $1`, [slug]);
  if (!e) throw new HttpError(404, 'Galeri bulunamadı');
  return e;
}

async function coupleEvent(req) {
  const e = await eventBySlug(req.params.slug);
  if (req.auth.eventId !== e.event_id) throw new HttpError(403, 'Bu galeriye erişiminiz yok');
  return e;
}

r.get('/:slug', async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  res.json({ event: { title: e.title, eventDate: e.event_date, studioName: e.studio_name, hasPassword: !!e.couple_password_hash } });
});

r.post('/:slug/login', loginLimiter, async (req, res) => {
  const e = await eventBySlug(req.params.slug);
  const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
  if (!e.couple_password_hash || !(await bcrypt.compare(password, e.couple_password_hash))) {
    throw new HttpError(401, 'Şifre hatalı');
  }
  res.json({ token: sign({ role: 'couple', eventId: e.event_id }, '60d') });
});

r.get('/:slug/photos', requireCouple, async (req, res) => {
  const e = await coupleEvent(req);
  const rows = await many(
    `SELECT p.*, (a.photo_id IS NOT NULL) AS selected FROM photos p
       LEFT JOIN album_selections a ON a.photo_id = p.photo_id AND a.event_id = p.event_id
      WHERE p.event_id = $1 AND p.status = 'ready' ORDER BY p.original_filename, p.created_at`,
    [e.event_id],
  );
  const photos = [];
  for (const p of rows) {
    photos.push({
      id: p.photo_id,
      filename: p.original_filename,
      width: p.width,
      height: p.height,
      selected: p.selected,
      ...(await cleanUrls(p)),
    });
  }
  res.json({
    event: { title: e.title, eventDate: e.event_date, studioName: e.studio_name, expiresAt: e.expires_at },
    album: { limit: e.album_limit, confirmedAt: e.album_confirmed_at, count: rows.filter((p) => p.selected).length },
    photos,
  });
});

r.put('/:slug/album/:photoId', requireCouple, async (req, res) => {
  const e = await coupleEvent(req);
  if (e.album_confirmed_at) throw new HttpError(409, 'Albüm seçimi onaylandı, değişiklik için fotoğrafçınızla iletişime geçin');
  const p = await one(`SELECT photo_id FROM photos WHERE photo_id = $1 AND event_id = $2 AND status = 'ready'`, [
    req.params.photoId,
    e.event_id,
  ]);
  if (!p) throw new HttpError(404, 'Fotoğraf bulunamadı');
  const c = await one('SELECT count(*)::int AS n FROM album_selections WHERE event_id = $1', [e.event_id]);
  if (c.n >= e.album_limit) throw new HttpError(409, `Albüm için en fazla ${e.album_limit} fotoğraf seçebilirsiniz`);
  const note = req.body?.note ? String(req.body.note).slice(0, 200) : null;
  await query(
    `INSERT INTO album_selections (event_id, photo_id, note) VALUES ($1,$2,$3)
     ON CONFLICT (event_id, photo_id) DO UPDATE SET note = EXCLUDED.note`,
    [e.event_id, p.photo_id, note],
  );
  res.json({ ok: true, count: c.n + 1 });
});

r.delete('/:slug/album/:photoId', requireCouple, async (req, res) => {
  const e = await coupleEvent(req);
  if (e.album_confirmed_at) throw new HttpError(409, 'Albüm seçimi onaylandı');
  await query('DELETE FROM album_selections WHERE event_id = $1 AND photo_id = $2', [e.event_id, req.params.photoId]);
  res.json({ ok: true });
});

r.post('/:slug/album/confirm', requireCouple, async (req, res) => {
  const e = await coupleEvent(req);
  const c = await one('SELECT count(*)::int AS n FROM album_selections WHERE event_id = $1', [e.event_id]);
  if (c.n === 0) throw new HttpError(400, 'Önce albüm için fotoğraf seçin');
  await query('UPDATE events SET album_confirmed_at = now() WHERE event_id = $1', [e.event_id]);
  await publish(e.event_id, {
    type: DomainEvent.ALBUM_CONFIRMED,
    count: c.n,
    text: `Gelin & damat albüm seçimini onayladı (${c.n} fotoğraf)`,
  });
  res.json({ ok: true, count: c.n });
});

// Toplu indirme: zip worker'da hazırlanır
r.post('/:slug/downloads', requireCouple, async (req, res) => {
  const e = await coupleEvent(req);
  const { kind } = z.object({ kind: z.enum(['all', 'album']) }).parse(req.body);
  const existing = await one(
    `SELECT * FROM downloads WHERE event_id = $1 AND type = $2 AND status <> 'failed' AND created_at > now() - interval '1 hour'
      ORDER BY created_at DESC LIMIT 1`,
    [e.event_id, kind],
  );
  const d = existing || (await one('INSERT INTO downloads (event_id, type) VALUES ($1,$2) RETURNING *', [e.event_id, kind]));
  if (!existing) await zipQueue.add('zip', { downloadId: d.download_id }, { ...JOB_OPTS, attempts: 2, jobId: `zip-${d.download_id}` });
  res.status(202).json({ id: d.download_id, status: d.status });
});

r.get('/:slug/downloads/:id', requireCouple, async (req, res) => {
  const e = await coupleEvent(req);
  const d = await one('SELECT * FROM downloads WHERE download_id = $1 AND event_id = $2', [req.params.id, e.event_id]);
  if (!d) throw new HttpError(404, 'İndirme bulunamadı');
  res.json({
    id: d.download_id,
    status: d.status,
    fileCount: d.file_count,
    url:
      d.status === 'ready'
        ? await storage.getUrl(d.file_key, { filename: `${e.slug}-${d.type === 'album' ? 'album' : 'tum-fotograflar'}.zip` })
        : null,
  });
});

r.get('/:slug/photos/:photoId/download', requireCouple, async (req, res) => {
  const e = await coupleEvent(req);
  const p = await one(`SELECT * FROM photos WHERE photo_id = $1 AND event_id = $2`, [req.params.photoId, e.event_id]);
  if (!p) throw new HttpError(404, 'Fotoğraf bulunamadı');
  const { downloadUrl } = await import('../lib/photoUrls.js');
  res.json({ url: await downloadUrl(p) });
});

export default r;
