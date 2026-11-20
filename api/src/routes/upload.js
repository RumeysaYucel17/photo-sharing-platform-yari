/**
 * Yükleme akışı (panel ve canlı yükleyici aynı uçları kullanır):
 *  1) POST /api/upload/photos            -> fotoğraf kayıtları + imzalı PUT adresleri
 *  2) İstemci ÖNCE küçük önizlemeyi (≈2048px JPEG) doğrudan depolamaya PUT eder
 *  3) POST /api/upload/photos/:id/complete {part:'preview'} -> işleme kuyruğa girer,
 *     birkaç saniye içinde misafirler fotoğrafı görebilir
 *  4) Orijinal dosya arkadan PUT edilir, {part:'original'} ile bildirilir
 */
import { Router } from 'express';
import { z } from 'zod';
import { one, tx } from '../db.js';
import { resolveUploadEvent } from '../lib/auth.js';
import { JOB_OPTS, photoQueue } from '../lib/redis.js';
import { keys, storage } from '../lib/storage.js';
import { extOf, HttpError, safeFilename } from '../lib/util.js';

const r = Router();

const createSchema = z.object({
  eventId: z.string().uuid().optional(),
  files: z
    .array(
      z.object({
        filename: z.string().min(1).max(255),
        contentType: z.string().max(100).default('image/jpeg'),
        size: z.number().int().nonnegative().optional(),
      }),
    )
    .min(1)
    .max(200),
});

r.post('/photos', async (req, res) => {
  const ev = await resolveUploadEvent(req);
  const b = createSchema.parse(req.body);

  const quota = await one(
    `SELECT COALESCE(sp.storage_quota_gb, 0)::bigint * 1073741824 AS quota,
            COALESCE((SELECT sum(ph.original_size) FROM photos ph JOIN events e ON e.event_id = ph.event_id
                       WHERE e.photographer_id = u.user_id), 0)::bigint AS used
       FROM users u LEFT JOIN subscription_plans sp ON sp.plan_id = u.plan_id WHERE u.user_id = $1`,
    [ev.photographer_id],
  );
  const incoming = b.files.reduce((s, f) => s + (f.size || 0), 0);
  if (quota.used + incoming > quota.quota) throw new HttpError(402, 'Depolama kotanız doldu. Paketinizi yükseltin.');

  const created = await tx(async (c) => {
    const out = [];
    for (const f of b.files) {
      const { rows } = await c.query(`INSERT INTO photos (event_id, original_filename, content_type) VALUES ($1,$2,$3) RETURNING *`, [
        ev.event_id,
        safeFilename(f.filename),
        f.contentType,
      ]);
      const p = rows[0];
      const previewKey = keys.preview(ev.event_id, p.photo_id);
      const originalKey = keys.original(ev.event_id, p.photo_id, extOf(f.filename, f.contentType));
      await c.query('UPDATE photos SET preview_key = $1, original_key = $2 WHERE photo_id = $3', [previewKey, originalKey, p.photo_id]);
      out.push({ ...p, previewKey, originalKey });
    }
    return out;
  });

  const result = [];
  for (const p of created) {
    result.push({
      photoId: p.photo_id,
      filename: p.original_filename,
      preview: { url: await storage.putUrl(p.previewKey, { contentType: 'image/jpeg' }), contentType: 'image/jpeg' },
      original: { url: await storage.putUrl(p.originalKey, { contentType: p.content_type }), contentType: p.content_type },
    });
  }
  res.status(201).json({ eventId: ev.event_id, photos: result });
});

// İmzalı URL'lerin süresi dolduysa (ör. internet saatlerce yoksa) aynı fotoğraf için yenilerini ver
r.post('/photos/:photoId/urls', async (req, res) => {
  const ev = await resolveUploadEvent(req);
  const p = await one('SELECT * FROM photos WHERE photo_id = $1 AND event_id = $2', [req.params.photoId, ev.event_id]);
  if (!p) throw new HttpError(404, 'Fotoğraf bulunamadı');
  res.json({
    photoId: p.photo_id,
    preview: { url: await storage.putUrl(p.preview_key, { contentType: 'image/jpeg' }), contentType: 'image/jpeg' },
    original: { url: await storage.putUrl(p.original_key, { contentType: p.content_type }), contentType: p.content_type },
  });
});

r.post('/photos/:photoId/complete', async (req, res) => {
  const ev = await resolveUploadEvent(req);
  const { part } = z.object({ part: z.enum(['preview', 'original']) }).parse(req.body);
  const p = await one('SELECT * FROM photos WHERE photo_id = $1 AND event_id = $2', [req.params.photoId, ev.event_id]);
  if (!p) throw new HttpError(404, 'Fotoğraf bulunamadı');

  const key = part === 'preview' ? p.preview_key : p.original_key;
  const size = await storage.size(key);
  if (size == null) throw new HttpError(409, 'Dosya depolamada bulunamadı, yükleme tamamlanmamış');

  if (part === 'preview') {
    await one(`UPDATE photos SET preview_uploaded = true, status = 'processing' WHERE photo_id = $1 RETURNING photo_id`, [p.photo_id]);
    await photoQueue.add('process', { photoId: p.photo_id }, { ...JOB_OPTS, jobId: `process-${p.photo_id}-preview` });
  } else {
    const u = await one(`UPDATE photos SET original_uploaded = true, original_size = $2 WHERE photo_id = $1 RETURNING *`, [
      p.photo_id,
      size,
    ]);
    // Önizleme hiç gelmediyse (ör. eski tarayıcı), worker önizlemeyi orijinalden üretir
    if (!u.preview_uploaded && u.status === 'uploading') {
      await one(`UPDATE photos SET status = 'processing' WHERE photo_id = $1 RETURNING photo_id`, [p.photo_id]);
      await photoQueue.add(
        'process',
        { photoId: p.photo_id, fromOriginal: true },
        { ...JOB_OPTS, jobId: `process-${p.photo_id}-original` },
      );
    }
  }
  res.json({ ok: true });
});

export default r;
