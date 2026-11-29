/**
 * FR-25 / FR-26 entegrasyon testi: müşteri hesabı, ayrı giriş, galeri bağlama ve şifresiz açma.
 * Stüdyo ve müşteri belirteçlerinin birbirinin uçlarına erişemediği de doğrulanır.
 */
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { pool } from '../../src/db.js';
import { connection, photoQueue, zipQueue } from '../../src/lib/redis.js';

const stamp = Date.now();
const customer = { email: `musteri${stamp}@ornek.com`, password: 'gizli1234', name: 'Ayşe Yılmaz', acceptTerms: true };
let studioToken;
let customerToken;
let slug;

beforeAll(async () => {
  const reg = await request(app)
    .post('/api/auth/register')
    .send({ email: `studyo${stamp}@ornek.com`, password: 'gizli1234', name: 'Stüdyo', studioName: 'Test Stüdyo', acceptTerms: true });
  studioToken = reg.body.token;
  const ev = await request(app)
    .post('/api/events')
    .set('Authorization', `Bearer ${studioToken}`)
    .send({ title: 'Müşteri Test Düğünü', couplePassword: 'galeri2026' });
  slug = ev.body.event.slug;
});

afterAll(async () => {
  await pool.query('DELETE FROM users WHERE email = $1', [`studyo${stamp}@ornek.com`]);
  await pool.query('DELETE FROM customers WHERE email = $1', [customer.email]);
  await Promise.allSettled([photoQueue.close(), zipQueue.close()]);
  await connection.quit();
  await pool.end();
});

describe('müşteri hesabı (FR-25)', () => {
  it('müşteri kayıt olur; şifre bcrypt ile saklanır', async () => {
    const res = await request(app).post('/api/customer/register').send(customer);
    expect(res.status).toBe(201);
    expect(res.body.customer.role).toBe('customer');
    const row = await pool.query('SELECT password_hash FROM customers WHERE email = $1', [customer.email]);
    expect(await bcrypt.compare(customer.password, row.rows[0].password_hash)).toBe(true);
  });
  it('aynı e-posta ikinci kez kaydolamaz', async () => {
    expect((await request(app).post('/api/customer/register').send(customer)).status).toBe(409);
  });
  it('müşteri kendi sayfasından giriş yapar', async () => {
    const res = await request(app).post('/api/customer/login').send({ email: customer.email, password: customer.password });
    expect(res.status).toBe(200);
    customerToken = res.body.token;
  });
  it('müşteri stüdyo girişini kullanamaz', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: customer.email, password: customer.password });
    expect(res.status).toBe(401);
  });
  it('stüdyo belirteci müşteri uçlarına, müşteri belirteci stüdyo uçlarına erişemez', async () => {
    expect((await request(app).get('/api/customer/me').set('Authorization', `Bearer ${studioToken}`)).status).toBe(401);
    expect((await request(app).get('/api/events').set('Authorization', `Bearer ${customerToken}`)).status).toBe(401);
  });
});

describe('galeri bağlama (FR-26)', () => {
  it('yanlış galeri şifresiyle bağlanamaz', async () => {
    const res = await request(app)
      .post('/api/customer/galleries')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: slug, password: 'yanlis' });
    expect(res.status).toBe(401);
  });
  it('bağlanmamış galeri açılamaz', async () => {
    const res = await request(app).post(`/api/customer/galleries/${slug}/open`).set('Authorization', `Bearer ${customerToken}`);
    expect(res.status).toBe(404);
  });
  it('tam galeri bağlantısı ve doğru şifreyle bağlanır, listede görünür', async () => {
    const res = await request(app)
      .post('/api/customer/galleries')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ code: `https://site.com/g/${slug}`, password: 'galeri2026' });
    expect(res.status).toBe(201);
    const me = await request(app).get('/api/customer/me').set('Authorization', `Bearer ${customerToken}`);
    expect(me.body.galleries.map((g) => g.slug)).toEqual([slug]);
    expect(me.body.galleries[0].studioName).toBe('Test Stüdyo');
  });
  it('bağlı galeri şifresiz açılır ve galeri uçları çalışır', async () => {
    const open = await request(app).post(`/api/customer/galleries/${slug}/open`).set('Authorization', `Bearer ${customerToken}`);
    expect(open.status).toBe(200);
    const photos = await request(app).get(`/api/c/${slug}/photos`).set('Authorization', `Bearer ${open.body.token}`);
    expect(photos.status).toBe(200);
    expect(photos.body.album.limit).toBeGreaterThan(0);
  });
  it('müşteri hesabını silince bağlantılar da silinir, galeri fotoğrafçıda kalır (KVKK)', async () => {
    const del = await request(app).delete('/api/customer/me').set('Authorization', `Bearer ${customerToken}`);
    expect(del.status).toBe(200);
    const links = await pool.query('SELECT count(*)::int AS n FROM customer_events ce JOIN events e USING (event_id) WHERE e.slug = $1', [
      slug,
    ]);
    expect(links.rows[0].n).toBe(0);
    expect((await pool.query('SELECT 1 FROM events WHERE slug = $1', [slug])).rowCount).toBe(1);
  });
});
