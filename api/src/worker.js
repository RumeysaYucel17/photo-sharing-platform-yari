/**
 * Arka plan işleri (BullMQ):
 *  - process : önizlemeden küçük resim + filigranlı görüntü üretir, yüzleri çıkarıp kaydeder
 *  - zip     : gelin & damat için toplu indirme dosyası hazırlar
 *  - purge   : süresi dolan galerileri ve yüz verilerini siler (KVKK)
 */
import { Worker, Queue } from 'bullmq';
import archiver from 'archiver';
import { PassThrough } from 'node:stream';
import { connection, publish } from './lib/redis.js';
import { one, many, query, toVector, tx } from './db.js';
import { embedFaces } from './lib/face.js';
import { keys, storage } from './lib/storage.js';
import { maskText } from './lib/mask.js';
import { DomainEvent } from './domain/domainEvents.js';
import { isFinalAttempt } from './lib/jobOptions.js';
import { purgeExpired } from './lib/maintenance.js';
import { derivatives, previewFromOriginal } from './lib/images.js';

async function processPhoto(job) {
  const { photoId } = job.data;
  const p = await one(
    `SELECT ph.*, u.studio_name FROM photos ph
       JOIN events e ON e.event_id = ph.event_id JOIN users u ON u.user_id = e.photographer_id
      WHERE ph.photo_id = $1`,
    [photoId],
  );
  if (!p) return { skipped: 'silinmiş' };

  const started = Date.now();
  let preview;
  if (p.preview_uploaded) {
    preview = await storage.getBuffer(p.preview_key);
  } else if (p.original_uploaded) {
    // İstemci önizleme göndermediyse orijinalden üret
    const orig = await storage.getBuffer(p.original_key);
    preview = await previewFromOriginal(orig);
    await storage.put(p.preview_key, preview, 'image/jpeg');
    await query('UPDATE photos SET preview_uploaded = true WHERE photo_id = $1', [p.photo_id]);
  } else {
    throw new Error('Henüz yüklenmiş dosya yok');
  }

  // Küçük resim + filigranlı kopyalar (FR-04, FR-18); EXIF yönü uygulanır
  const { width, height, thumb, wm, wmThumb, faceInput } = await derivatives(preview, p.studio_name);

  await Promise.all([
    storage.put(keys.thumb(p.event_id, p.photo_id), thumb, 'image/webp'),
    storage.put(keys.watermark(p.event_id, p.photo_id), wm, 'image/jpeg'),
    storage.put(keys.wmThumb(p.event_id, p.photo_id), wmThumb, 'image/jpeg'),
  ]);

  // Yüz tespiti önizleme üzerinde: orijinali beklemeye gerek yok
  const res = await embedFaces(faceInput, 'photo', `${p.photo_id}.jpg`);

  await tx(async (c) => {
    await c.query('DELETE FROM faces WHERE photo_id = $1', [p.photo_id]);
    for (const f of res.faces) {
      await c.query('INSERT INTO faces (photo_id, event_id, embedding, bbox, detection_score) VALUES ($1,$2,$3,$4,$5)', [
        p.photo_id,
        p.event_id,
        toVector(f.embedding),
        JSON.stringify(f.bbox),
        f.score,
      ]);
    }
    await c.query(
      `UPDATE photos SET status = 'ready', error_message = NULL, width = $2, height = $3, faces_count = $4,
              thumb_key = $5, watermark_key = $6 WHERE photo_id = $1`,
      [p.photo_id, width, height, res.faces.length, keys.thumb(p.event_id, p.photo_id), keys.watermark(p.event_id, p.photo_id)],
    );
  });

  await publish(p.event_id, { type: DomainEvent.PHOTO_READY, photoId: p.photo_id, faces: res.faces.length });
  return { faces: res.faces.length, ms: Date.now() - started };
}

async function buildZip(job) {
  const d = await one('SELECT * FROM downloads WHERE download_id = $1', [job.data.downloadId]);
  if (!d) return;
  const photos =
    d.type === 'album'
      ? await many(
          `SELECT p.* FROM album_selections a JOIN photos p ON p.photo_id = a.photo_id
          WHERE a.event_id = $1 ORDER BY p.original_filename`,
          [d.event_id],
        )
      : await many(`SELECT * FROM photos WHERE event_id = $1 AND status = 'ready' ORDER BY original_filename`, [d.event_id]);

  const key = keys.zip(d.event_id, d.download_id);
  const archive = archiver('zip', { store: true }); // JPEG zaten sıkıştırılmış
  const pass = new PassThrough();
  archive.pipe(pass);
  const uploading = storage.put(key, pass, 'application/zip');

  const used = new Set();
  for (const p of photos) {
    const k = p.original_uploaded ? p.original_key : p.preview_key;
    if (!k) continue;
    let name = p.original_filename;
    if (!p.original_uploaded) name = name.replace(/\.[^.]+$/, '') + '_onizleme.jpg';
    while (used.has(name)) name = name.replace(/(\.[^.]+)?$/, '_1$1');
    used.add(name);
    archive.append(await storage.getStream(k), { name });
  }
  await archive.finalize();
  await uploading;
  await query(`UPDATE downloads SET status = 'ready', file_key = $2, file_count = $3, ready_at = now() WHERE download_id = $1`, [
    d.download_id,
    key,
    photos.length,
  ]);
  return { files: photos.length };
}

const concurrency = Number(process.env.WORKER_CONCURRENCY || 2);

// #region SAFETY - başarısız iş yeniden denenir, son denemede işaretlenir
const photoWorker = new Worker('photos', processPhoto, { connection, concurrency });
photoWorker.on('failed', async (job, err) => {
  console.error(`Fotoğraf işlenemedi ${job?.data?.photoId}: ${maskText(err.message)}`);
  if (isFinalAttempt(job)) {
    await query(`UPDATE photos SET status = 'failed', error_message = $2 WHERE photo_id = $1`, [
      job.data.photoId,
      err.message.slice(0, 300),
    ]);
  }
});
// #endregion
photoWorker.on('completed', (job, r) => console.log(`✓ ${job.data.photoId} ${JSON.stringify(r)}`));

const zipWorker = new Worker('zips', buildZip, { connection, concurrency: 1 });
zipWorker.on('failed', async (job, err) => {
  console.error(`Zip hazırlanamadı ${job?.data?.downloadId}: ${maskText(err.message)}`);
  if (job) await query(`UPDATE downloads SET status = 'failed' WHERE download_id = $1`, [job.data.downloadId]);
});

const maintenance = new Queue('maintenance', { connection });
await maintenance.upsertJobScheduler('purge-hourly', { every: 60 * 60 * 1000 }, { name: 'purge' });
new Worker('maintenance', () => purgeExpired(), { connection });

console.log(`Worker çalışıyor (eşzamanlılık: ${concurrency})`);
