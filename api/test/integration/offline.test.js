/**
 * FR-20 entegrasyon testi: doğrudan ödeme (PAYMENT_PROVIDER=offline).
 * Misafir sipariş verir, sipariş "bekliyor" kalır ve indirme açılmaz; parayı alan fotoğrafçı panelden
 * onaylayınca sipariş "ödendi" olur. Platform bu modda satıştan pay almaz.
 * Ortam değişkeni uygulama yüklenmeden önce ayarlanır; vitest her test dosyasını ayrı süreçte çalıştırır.
 */
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.PAYMENT_PROVIDER = 'offline';

const stamp = Date.now();
const vec = '[' + Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)).join(',') + ']';
const guestToken = `misafir-${stamp}`;
let app, pool, sha256, closeRedis;
let studio, other, eventId, slug, photoId, orderId, accessKey;

const asStudio = (t) => (req) => req.set('Authorization', `Bearer ${t}`);

beforeAll(async () => {
  app = (await import('../../src/app.js')).default;
  ({ pool } = await import('../../src/db.js'));
  ({ sha256 } = await import('../../src/lib/util.js'));
  const redis = await import('../../src/lib/redis.js');
  closeRedis = async () => {
    await Promise.allSettled([redis.photoQueue.close(), redis.zipQueue.close()]);
    await redis.connection.quit();
  };

  const reg = async (n) =>
    (
      await request(app)
        .post('/api/auth/register')
        .send({
          email: `offline${n}${stamp}@ornek.com`,
          password: 'gizli1234',
          name: 'Stüdyo',
          studioName: `Stüdyo ${n}`,
          acceptTerms: true,
        })
    ).body.token;
  studio = await reg('a');
  other = await reg('b');

  const ev = await asStudio(studio)(request(app).post('/api/events')).send({ title: 'Doğrudan Ödeme Düğünü', pricePerPhotoTl: 150 });
  eventId = ev.body.event.id;
  slug = ev.body.event.slug;
  await pool.query(`UPDATE events SET status = 'live' WHERE event_id = $1`, [eventId]);
  const ph = await pool.query(`INSERT INTO photos (event_id, original_filename, status) VALUES ($1, 'a.jpg', 'ready') RETURNING photo_id`, [
    eventId,
  ]);
  photoId = ph.rows[0].photo_id;
  await pool.query(`INSERT INTO guest_sessions (event_id, token_hash, face_embedding, consent_at) VALUES ($1, $2, $3, now())`, [
    eventId,
    sha256(guestToken),
    vec,
  ]);
});

afterAll(async () => {
  await pool.query('DELETE FROM users WHERE email LIKE $1', [`offline%${stamp}@ornek.com`]);
  await closeRedis();
  await pool.end();
});

describe('doğrudan ödeme (FR-20, offline)', () => {
  it('etkinlik misafire doğrudan ödeme modunu bildirir', async () => {
    const res = await request(app).get(`/api/g/${slug}`);
    expect(res.status).toBe(200);
    expect(res.body.event.paymentMode).toBe('offline');
  });

  it('sipariş kart sayfasına değil sipariş sayfasına yönlendirir; platform payı sıfırdır', async () => {
    const res = await request(app)
      .post(`/api/g/${slug}/checkout`)
      .set('x-guest-token', guestToken)
      .send({
        photoIds: [photoId],
        buyer: { name: 'Zeynep', surname: 'Kaya', email: 'zeynep@ornek.com', phone: '05321234567' },
        agreements: true,
      });
    expect(res.status).toBe(201);
    expect(res.body.provider).toBe('offline');
    expect(res.body.paymentPageUrl).toContain(`/e/${slug}/siparis/${res.body.orderId}`);
    orderId = res.body.orderId;
    accessKey = res.body.accessKey;
    const o = (await pool.query('SELECT * FROM orders WHERE order_id = $1', [orderId])).rows[0];
    expect(o.payment_method).toBe('offline');
    expect(o.status).toBe('pending');
    expect(Number(o.platform_fee)).toBe(0);
  });

  it('onaydan önce indirme bağlantısı verilmez, ödeme talimatı ve sipariş kodu gösterilir', async () => {
    const res = await request(app).get(`/api/g/${slug}/orders/${orderId}?key=${accessKey}`);
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('pending');
    expect(res.body.order.items).toEqual([]);
    expect(res.body.order.code).toMatch(/^[0-9A-F]{8}$/);
    expect(res.body.order.payTo.title).toBeTruthy();
  });

  it('bakım işi doğrudan ödemeli siparişi 2 saat sonra iptal etmez', async () => {
    const { purgeExpired } = await import('../../src/lib/maintenance.js');
    await pool.query(`UPDATE orders SET created_at = now() - interval '3 hours' WHERE order_id = $1`, [orderId]);
    await purgeExpired({ log: () => {} });
    const o = (await pool.query('SELECT status FROM orders WHERE order_id = $1', [orderId])).rows[0];
    expect(o.status).toBe('pending');
  });

  it('başka stüdyo siparişi onaylayamaz', async () => {
    const res = await asStudio(other)(request(app).post(`/api/events/${eventId}/orders/${orderId}/mark-paid`));
    expect(res.status).toBe(404);
  });

  it('fotoğrafçı ödemeyi onaylar; ikinci onay reddedilir', async () => {
    const res = await asStudio(studio)(request(app).post(`/api/events/${eventId}/orders/${orderId}/mark-paid`));
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('paid');
    const again = await asStudio(studio)(request(app).post(`/api/events/${eventId}/orders/${orderId}/cancel`));
    expect(again.status).toBe(409);
    const list = await asStudio(studio)(request(app).get(`/api/events/${eventId}/orders`));
    expect(list.body.orders[0]).toMatchObject({ status: 'paid', paymentMethod: 'offline', netTl: 150 });
  });

  it('listede alıcı bilgisi maskelidir; açık hâlini yalnızca etkinliğin sahibi görebilir (KVKK)', async () => {
    const list = await asStudio(studio)(request(app).get(`/api/events/${eventId}/orders`));
    expect(list.body.orders[0]).toMatchObject({ email: 'z***@ornek.com', phone: '*** *** ** 67' });
    const url = `/api/events/${eventId}/orders/${orderId}/contact`;
    expect((await asStudio(studio)(request(app).get(url))).body.email).toBe('zeynep@ornek.com');
    expect((await asStudio(other)(request(app).get(url))).status).toBe(404);
    expect((await request(app).get(url)).status).toBe(401);
  });

  it('ödeme kaydı yazılamazsa sipariş de kaydedilmez (tek işlem)', async () => {
    const count = async () => (await pool.query('SELECT count(*)::int AS n FROM orders WHERE event_id = $1', [eventId])).rows[0].n;
    const before = await count();
    const { tx } = await import('../../src/db.js');
    const err = await tx(async (c) => {
      await c.query(
        `INSERT INTO orders (event_id, buyer_name, buyer_surname, buyer_email, buyer_phone, total_amount, platform_fee, access_token_hash)
         VALUES ($1, 'A', 'B', 'a@ornek.com', '0532', 10, 0, 'x')`,
        [eventId],
      );
      await c.query('INSERT INTO payments (order_id) VALUES (NULL)');
    }).catch((e) => e);
    expect(err.table).toBe('payments'); // sipariş yazılmıştı, hata ödeme kaydında oldu
    expect(err.rolledBack).toBe(true);
    expect(await count()).toBe(before);
  });
});

describe('stüdyo hesabını silme (KVKK)', () => {
  it('stüdyo hesabını tek istekle siler; etkinliği gider, ödenmiş siparişte alıcı bilgisi kalmaz', async () => {
    expect((await request(app).delete('/api/auth/me')).status).toBe(401);
    expect((await asStudio(studio)(request(app).delete('/api/auth/me'))).status).toBe(200);
    expect((await pool.query('SELECT 1 FROM events WHERE event_id = $1', [eventId])).rowCount).toBe(0);
    const o = (await pool.query('SELECT * FROM orders WHERE order_id = $1', [orderId])).rows[0];
    expect(o).toMatchObject({ status: 'paid', buyer_name: '-', buyer_email: 'silindi@karemde.invalid' });
    expect((await asStudio(studio)(request(app).get('/api/auth/me'))).status).toBe(401);
    expect((await asStudio(other)(request(app).get('/api/auth/me'))).status).toBe(200); // diğer stüdyo etkilenmez
  });
});
