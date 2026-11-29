/**
 * Bakım işleri (worker'daki saatlik zamanlanmış iş)
 *  - NFR-10: yüz verisi süresi dolan etkinliklerde misafir yüz izlerini ve oturumlarını siler; fotoğraflar kalır
 *  - FR-24: galeri süresi dolan etkinlikleri dosyaları ve tüm verileriyle siler
 *  - Tamamlanmayan ödemeler 2 saat sonra "failure" / "failed" olur
 * Veritabanında ON DELETE CASCADE sayesinde etkinlik silinince fotoğraflar, yüz vektörleri,
 * misafir oturumları, siparişler ve albüm seçimleri de silinir.
 */
import { many, query } from '../db.js';
import { keys, storage } from './storage.js';

export async function purgeExpired({ log = console.log } = {}) {
  // 1) Yüz verileri: galeri açık kalsa da etkinlikten 90 gün sonra silinir. Tek SQL ifadesi = tek işlem (yarım silme olmaz).
  const faceDue = await many(
    `SELECT event_id FROM events
      WHERE faces_purged_at IS NULL AND face_expires_at IS NOT NULL AND face_expires_at < now()
        AND (expires_at IS NULL OR expires_at >= now())`,
  );
  for (const e of faceDue) {
    await query(
      `WITH f AS (DELETE FROM faces WHERE event_id = $1),
            g AS (DELETE FROM guest_sessions WHERE event_id = $1)
       UPDATE events SET faces_purged_at = now() WHERE event_id = $1`,
      [e.event_id],
    );
    log(`Yüz verileri silindi (galeri açık kalır): ${e.event_id}`);
  }

  // 2) Galeri: fotoğrafçının seçtiği süre dolunca her şey silinir
  const expired = await many(`SELECT event_id FROM events WHERE expires_at IS NOT NULL AND expires_at < now()`);
  for (const e of expired) {
    await storage.deletePrefix(keys.eventPrefix(e.event_id)); // önce dosyalar (R2 / disk)
    await query('DELETE FROM events WHERE event_id = $1', [e.event_id]);
    log(`Süresi dolan galeri silindi: ${e.event_id}`);
  }
  const p = await query(`UPDATE payments SET status = 'failure' WHERE status = 'initiated' AND created_at < now() - interval '2 hours'`);
  const o = await query(`UPDATE orders SET status = 'failed' WHERE status = 'pending' AND created_at < now() - interval '2 hours'`);
  return { facesPurged: faceDue.length, purged: expired.length, failedPayments: p.rowCount ?? 0, failedOrders: o.rowCount ?? 0 };
}
