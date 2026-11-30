/**
 * FR-24 / NFR-10 entegrasyon testi: süresi dolan etkinlik gerçek veritabanında
 * fotoğrafları, yüz vektörleri ve misafir oturumlarıyla birlikte silinir (ON DELETE CASCADE).
 *   DATABASE_URL=... npm run test:integration
 */
import { afterAll, describe, expect, it } from 'vitest';
import { pool } from '../../src/db.js';
import { purgeExpired } from '../../src/lib/maintenance.js';

const stamp = Date.now();
const vec = '[' + Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)).join(',') + ']';

async function makeEvent(userId, expiresSql, faceExpiresSql = 'NULL') {
  const { rows } = await pool.query(
    `INSERT INTO events (photographer_id, title, slug, upload_token, expires_at, face_expires_at)
     VALUES ($1, 'Test', $2, $3, ${expiresSql}, ${faceExpiresSql}) RETURNING event_id`,
    [userId, `purge-${stamp}-${Math.random().toString(36).slice(2, 8)}`, `tok-${Math.random()}`],
  );
  const eventId = rows[0].event_id;
  const ph = await pool.query(`INSERT INTO photos (event_id, original_filename, status) VALUES ($1, 'a.jpg', 'ready') RETURNING photo_id`, [
    eventId,
  ]);
  await pool.query(`INSERT INTO faces (photo_id, event_id, embedding, bbox, detection_score) VALUES ($1, $2, $3, '{}', 0.9)`, [
    ph.rows[0].photo_id,
    eventId,
    vec,
  ]);
  await pool.query(`INSERT INTO guest_sessions (event_id, token_hash, face_embedding, consent_at) VALUES ($1, $2, $3, now())`, [
    eventId,
    `h-${Math.random()}`,
    vec,
  ]);
  return eventId;
}

const count = async (table, eventId) =>
  (await pool.query(`SELECT count(*)::int AS n FROM ${table} WHERE event_id = $1`, [eventId])).rows[0].n;

let userId;
afterAll(async () => {
  if (userId) await pool.query('DELETE FROM users WHERE user_id = $1', [userId]);
  await pool.end();
});

describe('süresi dolan galerilerin silinmesi (FR-24, NFR-10)', () => {
  it('süresi dolan etkinlik tüm bağlı verileriyle silinir, süresi dolmayan kalır', async () => {
    const u = await pool.query(`INSERT INTO users (email, password_hash, full_name) VALUES ($1, 'x', 'Purge Test') RETURNING user_id`, [
      `purge${stamp}@ornek.com`,
    ]);
    userId = u.rows[0].user_id;
    const expired = await makeEvent(userId, `now() - interval '1 day'`);
    const active = await makeEvent(userId, `now() + interval '30 days'`);

    const r = await purgeExpired({ log: () => {} });
    expect(r.purged).toBeGreaterThanOrEqual(1);

    expect((await pool.query('SELECT 1 FROM events WHERE event_id = $1', [expired])).rowCount).toBe(0);
    for (const t of ['photos', 'faces', 'guest_sessions']) expect(await count(t, expired), t).toBe(0);

    expect((await pool.query('SELECT 1 FROM events WHERE event_id = $1', [active])).rowCount).toBe(1);
    for (const t of ['photos', 'faces', 'guest_sessions']) expect(await count(t, active), t).toBe(1);
  });

  it('yüz verisi süresi dolunca yüz izleri ve oturumlar silinir, fotoğraflar ve galeri kalır (NFR-10)', async () => {
    const ev = await makeEvent(userId, `now() + interval '300 days'`, `now() - interval '1 hour'`);
    const r = await purgeExpired({ log: () => {} });
    expect(r.facesPurged).toBeGreaterThanOrEqual(1);
    expect(await count('faces', ev)).toBe(0);
    expect(await count('guest_sessions', ev)).toBe(0);
    expect(await count('photos', ev)).toBe(1);
    const row = await pool.query('SELECT faces_purged_at FROM events WHERE event_id = $1', [ev]);
    expect(row.rows[0].faces_purged_at).not.toBeNull();
  });

  it('galeri silinince ödenmiş sipariş kişisel bilgisi çıkarılarak kalır, ödenmemiş sipariş silinir', async () => {
    const ev = await makeEvent(userId, `now() - interval '1 day'`);
    const ins = (status) =>
      pool.query(
        `INSERT INTO orders (event_id, buyer_name, buyer_surname, buyer_email, buyer_phone, total_amount, platform_fee, status, access_token_hash)
         VALUES ($1, 'Zeynep', 'Kaya', 'zeynep@ornek.com', '05321234567', 450, 0, $2, 'h') RETURNING order_id`,
        [ev, status],
      );
    const paid = (await ins('paid')).rows[0].order_id;
    const pending = (await ins('pending')).rows[0].order_id;
    await purgeExpired({ log: () => {} });
    const o = (await pool.query('SELECT * FROM orders WHERE order_id = $1', [paid])).rows[0];
    expect(o).toBeTruthy();
    expect(o.event_id).toBeNull();
    expect(o.buyer_name).toBe('-');
    expect(o.buyer_email).toBe('silindi@anikare.invalid');
    expect(o.photographer_id).toBe(userId);
    expect(o.event_title).toBe('Test');
    expect(o.anonymized_at).not.toBeNull();
    expect(Number(o.total_amount)).toBe(450);
    expect((await pool.query('SELECT 1 FROM orders WHERE order_id = $1', [pending])).rowCount).toBe(0);
    await pool.query('DELETE FROM orders WHERE order_id = $1', [paid]);
  });
});
