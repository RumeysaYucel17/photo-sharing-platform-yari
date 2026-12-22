/**
 * Bakım işleri (worker'daki saatlik zamanlanmış iş)
 *  - NFR-10: yüz verisi süresi dolan etkinliklerde misafir yüz izlerini ve oturumlarını siler; fotoğraflar kalır
 *  - FR-24: galeri süresi dolan etkinlikleri dosyaları ve tüm verileriyle siler
 *  - Tamamlanmayan ödemeler 2 saat sonra "failure" / "failed" olur
 * Veritabanında ON DELETE CASCADE sayesinde etkinlik silinince fotoğraflar, yüz vektörleri,
 * misafir oturumları ve albüm seçimleri de silinir. Ödenmiş siparişler silinmez: alıcının adı, e-postası ve
 * telefonu çıkarılır; tutar, tarih, adet, fotoğrafçı ve etkinlik adı kalır (muhasebe ve platform istatistiği).
 * Ödenmemiş (bekleyen / başarısız) siparişlerin saklanacak bir değeri yoktur, silinir.
 */
import { many, one, query, tx } from '../db.js';
import { keys, storage } from './storage.js';

// #region ETHICS - veri silme ve anonimleştirme
/**
 * Etkinliği tamamen siler (galeri süresi dolduğunda ya da fotoğrafçı sildiğinde).
 * Önce dosyalar: depolama silinemezse veritabanına dokunulmaz, yarım silme olmaz.
 */
export async function deleteEvent(eventId) {
  await storage.deletePrefix(keys.eventPrefix(eventId));
  await tx(async (c) => {
    await c.query(`DELETE FROM orders WHERE event_id = $1 AND status <> 'paid'`, [eventId]);
    await c.query(
      `UPDATE orders o
          SET photographer_id = e.photographer_id,
              event_title     = e.title,
              item_count      = (SELECT count(*) FROM order_items i WHERE i.order_id = o.order_id),
              buyer_name = '-', buyer_surname = '-', buyer_email = 'silindi@karemde.invalid', buyer_phone = '-',
              anonymized_at   = now()
         FROM events e
        WHERE e.event_id = $1 AND o.event_id = $1`,
      [eventId],
    );
    await c.query('DELETE FROM events WHERE event_id = $1', [eventId]);
  });
}
// #endregion

// #region ETHICS - hesap silme: stüdyo ve bütün verileri
/**
 * Stüdyo hesabını tüm etkinlikleriyle siler (stüdyonun kendisi ya da yönetici).
 * Her etkinlik galeri silmesiyle aynı yoldan geçer; ödenmiş siparişler kişisel bilgisi çıkarılarak kalır.
 * @returns {Promise<boolean>} hesap bulunup silindiyse true
 */
export async function deleteStudio(userId) {
  const events = await many('SELECT event_id FROM events WHERE photographer_id = $1', [userId]);
  for (const e of events) await deleteEvent(e.event_id);
  return !!(await one('DELETE FROM users WHERE user_id = $1 RETURNING user_id', [userId]));
}
// #endregion

export async function purgeExpired({ log = console.log } = {}) {
  // #region ETHICS - yüz verisi 90 gün sonra otomatik silinir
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
  // #endregion

  // 2) Galeri: fotoğrafçının seçtiği süre dolunca her şey silinir
  const expired = await many(`SELECT event_id FROM events WHERE expires_at IS NOT NULL AND expires_at < now()`);
  for (const e of expired) {
    await deleteEvent(e.event_id);
    log(`Süresi dolan galeri silindi: ${e.event_id}`);
  }
  // 3) Yarım kalan ödemeler. Kartla ödemede sonuç dakikalar içinde gelir: 2 saat yeter.
  //    Doğrudan ödemede misafir fotoğrafçıya günler sonra ödeyebilir: 30 gün beklenir.
  const p = await query(
    `UPDATE payments SET status = 'failure'
      WHERE status = 'initiated' AND provider <> 'offline' AND created_at < now() - interval '2 hours'`,
  );
  const o = await query(
    `UPDATE orders SET status = 'failed'
      WHERE status = 'pending' AND payment_method <> 'offline' AND created_at < now() - interval '2 hours'`,
  );
  const off = await query(
    `UPDATE orders SET status = 'failed'
      WHERE status = 'pending' AND payment_method = 'offline' AND created_at < now() - interval '30 days'`,
  );

  // 4) Güvenlik ağı: etkinliği başka bir yoldan silinmiş (ör. hesap silme) ama kişisel bilgisi duran siparişler
  const orphans = await query(`DELETE FROM orders WHERE event_id IS NULL AND status <> 'paid'`);
  const anon = await query(
    `UPDATE orders SET buyer_name = '-', buyer_surname = '-', buyer_email = 'silindi@karemde.invalid', buyer_phone = '-',
            anonymized_at = now()
      WHERE event_id IS NULL AND anonymized_at IS NULL`,
  );
  return {
    facesPurged: faceDue.length,
    purged: expired.length,
    failedPayments: p.rowCount ?? 0,
    failedOrders: (o.rowCount ?? 0) + (off.rowCount ?? 0),
    orphanOrders: (orphans.rowCount ?? 0) + (anon.rowCount ?? 0),
  };
}
