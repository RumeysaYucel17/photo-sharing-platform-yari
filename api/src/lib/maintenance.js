/**
 * Bakım işleri (worker'daki saatlik zamanlanmış iş)
 *  - FR-24 / NFR-10: saklama süresi dolan etkinlikleri dosyaları ve yüz verileriyle siler
 *  - Tamamlanmayan ödemeler 2 saat sonra "failure" / "failed" olur
 * Veritabanında ON DELETE CASCADE sayesinde etkinlik silinince fotoğraflar, yüz vektörleri,
 * misafir oturumları, siparişler ve albüm seçimleri de silinir.
 */
import { many, query } from '../db.js';
import { keys, storage } from './storage.js';

export async function purgeExpired({ log = console.log } = {}) {
  const expired = await many(`SELECT event_id FROM events WHERE expires_at IS NOT NULL AND expires_at < now()`);
  for (const e of expired) {
    await storage.deletePrefix(keys.eventPrefix(e.event_id)); // önce dosyalar (R2 / disk)
    await query('DELETE FROM events WHERE event_id = $1', [e.event_id]);
    log(`Süresi dolan galeri silindi: ${e.event_id}`);
  }
  const p = await query(`UPDATE payments SET status = 'failure' WHERE status = 'initiated' AND created_at < now() - interval '2 hours'`);
  const o = await query(`UPDATE orders SET status = 'failed' WHERE status = 'pending' AND created_at < now() - interval '2 hours'`);
  return { purged: expired.length, failedPayments: p.rowCount ?? 0, failedOrders: o.rowCount ?? 0 };
}
