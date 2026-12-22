/**
 * Safety: veritabanı kapanınca (docker stop db) API çökmez, işlem geri alınır, kullanıcı anlaşılır mesaj görür.
 * Gerçek veritabanı gerekmez: PostgreSQL protokolünün en küçük parçasını konuşan sahte bir sunucu kullanılır.
 */
import net from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/lib/redis.js', () => ({ publish: vi.fn(), subscribe: vi.fn(), photoQueue: {}, zipQueue: {}, JOB_OPTS: {} }));

const frame = (type, body = Buffer.alloc(0)) => {
  const head = Buffer.alloc(5);
  head.write(type);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
};
const READY = frame('Z', Buffer.from('I'));
const LOGIN_OK = Buffer.concat([frame('R', Buffer.alloc(4)), READY]);
const DONE = Buffer.concat([frame('C', Buffer.from('SELECT 0\0')), READY]);

const sockets = new Set();
let received = '';
const server = net.createServer((s) => {
  sockets.add(s);
  s.on('error', () => {});
  s.on('close', () => sockets.delete(s));
  let loggedIn = false;
  s.on('data', (d) => {
    received += d.toString('latin1');
    s.write(loggedIn ? DONE : LOGIN_OK);
    loggedIn = true;
  });
});
const stopDb = () => sockets.forEach((s) => s.destroy()); // docker stop db
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let app, db, log;
beforeAll(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.DATABASE_URL = `postgres://u:p@127.0.0.1:${server.address().port}/d`;
  db = await import('../../src/db.js');
  app = (await import('../../src/app.js')).default;
});
beforeEach(() => {
  received = '';
  log = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterAll(async () => {
  await db.pool.end();
  stopDb();
  server.close();
});

describe('veritabanı kesintisi', () => {
  it('boştaki bağlantı kopunca süreç çökmez, sonraki sorgu yeniden bağlanır', async () => {
    await db.query('SELECT 1');
    stopDb();
    await wait(50);
    expect(log).toHaveBeenCalledWith(expect.stringContaining('veritabanı bağlantısı koptu'));
    await expect(db.query('SELECT 1')).resolves.toBeTruthy();
  });

  it('işlemin ortasında kopunca COMMIT gönderilmez ve hata "geri alındı" olarak işaretlenir', async () => {
    const err = await db
      .tx(async (c) => {
        await c.query('INSERT INTO orders DEFAULT VALUES');
        stopDb();
        await wait(50);
        await c.query('INSERT INTO order_items DEFAULT VALUES');
      })
      .catch((e) => e);
    expect(received).toContain('INSERT INTO orders');
    expect(received).not.toContain('COMMIT');
    expect(err.rolledBack).toBe(true);
    expect(db.isDbDown(err)).toBe(true);
    expect(db.pool.totalCount).toBe(0); // bozuk bağlantı havuza dönmedi
  });

  it('iş kuralı hatasında ROLLBACK gönderilir ve asıl hata korunur', async () => {
    const err = await db.tx(async () => Promise.reject(new Error('stok yok'))).catch((e) => e);
    expect(err.message).toBe('stok yok');
    expect(received).toContain('ROLLBACK');
    expect(db.isDbDown(err)).toBe(false);
  });

  it('bozuk JSON ve bozuk adreste kütüphanenin teknik mesajı dönmez', async () => {
    const bad = await request(app).post('/api/auth/login').set('content-type', 'application/json').send('{bozuk');
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ error: 'İstek okunamadı: JSON biçimi hatalı' });

    const big = await request(app)
      .post('/api/auth/login')
      .send({ email: 'a'.repeat(1_100_000) });
    expect(big.status).toBe(413);
    expect(big.body).toEqual({ error: 'İstek çok büyük' });

    const url = await request(app).get('/api/g/%E0%A4%A');
    expect(url.status).toBe(400);
    expect(url.body).toEqual({ error: 'Geçersiz istek' });
  });

  it('kullanıcıya 503 ve anlaşılır mesaj döner; teknik ayrıntı ve kişisel veri sızmaz', async () => {
    stopDb();
    await new Promise((r) => server.close(r));
    const res = await request(app).post('/api/auth/login').send({ email: 'ayse@ornek.com', password: 'gizli1234' });
    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/Geçici bir servis kesintisi.*Hiçbir değişiklik kaydedilmedi/);
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|127\.0\.0\.1|stack/);
    expect(log.mock.calls.flat().join(' ')).toContain('veritabanına ulaşılamıyor');
  });
});
