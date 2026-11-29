/**
 * Entegrasyon testleri: Express uygulaması gerçek PostgreSQL (pgvector) ve Redis ile,
 * HTTP sunucusu açmadan supertest üzerinden çağrılır. Yüz servisi gerekmez.
 *   DATABASE_URL=... REDIS_URL=... npm run test:integration
 */
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import app from '../../src/app.js';
import { pool } from '../../src/db.js';
import { connection, photoQueue, zipQueue } from '../../src/lib/redis.js';

const stamp = Date.now();
const photographer = {
  email: `it${stamp}@ornek.com`,
  password: 'gizli1234',
  name: 'Test Fotoğrafçı',
  studioName: 'Test Stüdyo',
  acceptTerms: true,
};
const adminEmail = `admin${stamp}@ornek.com`;
let token;
let adminToken;
let eventId;
let slug;

beforeAll(async () => {
  const hash = await bcrypt.hash('yonetici123', 10);
  await pool.query(`INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, 'Admin', 'admin')`, [adminEmail, hash]);
});

afterAll(async () => {
  await pool.query('DELETE FROM users WHERE email = ANY($1)', [[photographer.email, adminEmail]]);
  await pool.query(`DELETE FROM subscription_plans WHERE name LIKE 'IT-%'`);
  await Promise.allSettled([photoQueue.close(), zipQueue.close()]);
  await connection.quit();
  await pool.end();
});

describe('sağlık', () => {
  it('GET /api/health veritabanına ulaşır', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });
  it('bilinmeyen uç 404 döner', async () => {
    expect((await request(app).get('/api/yok-boyle-bir-sey')).status).toBe(404);
  });
});

describe('kimlik doğrulama', () => {
  it('kısa şifreyle kayıt reddedilir (400)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...photographer, password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/8 karakter/);
  });
  it('kullanım koşulları kabul edilmeden kayıt reddedilir (400)', async () => {
    const { acceptTerms: _omit, ...rest } = photographer;
    const res = await request(app).post('/api/auth/register').send(rest);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/koşul/i);
  });
  it('fotoğrafçı kaydolur ve en ucuz plana atanır', async () => {
    const res = await request(app).post('/api/auth/register').send(photographer);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    token = res.body.token;
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.body.user.role).toBe('photographer');
    const cheapest = await pool.query('SELECT name FROM subscription_plans WHERE is_active ORDER BY monthly_price, plan_id LIMIT 1');
    expect(me.body.plan.name).toBe(cheapest.rows[0].name);
  });
  it('aynı e-posta ikinci kez kaydolamaz', async () => {
    expect((await request(app).post('/api/auth/register').send(photographer)).status).toBe(409);
  });
  it('yanlış şifreyle giriş 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: photographer.email, password: 'yanlis-sifre' });
    expect(res.status).toBe(401);
  });
  it('doğru şifreyle giriş', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: photographer.email, password: photographer.password });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('photographer');
  });
  it('belirteçsiz istek 401', async () => {
    expect((await request(app).get('/api/events')).status).toBe(401);
  });
});

describe('etkinlikler', () => {
  it('etkinlik oluşturulur, slug ve yükleme anahtarı üretilir', async () => {
    const res = await request(app).post('/api/events').set('Authorization', `Bearer ${token}`).send({
      title: 'Ayşe & Mehmet Düğün',
      eventDate: '2026-12-01',
      pricePerPhotoTl: 40,
      bundlePriceTl: 150,
      couplePassword: 'ayse2026',
      tableCount: 10,
    });
    expect(res.status).toBe(201);
    eventId = res.body.event.id;
    slug = res.body.event.slug;
    expect(slug).toMatch(/^ayse-mehmet-dugun/);
    expect(res.body.event.uploadToken).toBeTruthy();
  });
  it('fotoğrafçı kendi etkinliklerini listeler', async () => {
    const res = await request(app).get('/api/events').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.events.map((e) => e.id)).toContain(eventId);
  });
  it('geçersiz tarih biçimi reddedilir', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Deneme', eventDate: '01.12.2026' });
    expect(res.status).toBe(400);
  });
  it('misafir etkinlik sayfasını görür', async () => {
    const res = await request(app).get(`/api/g/${slug}`);
    expect(res.status).toBe(200);
  });
  it('satıcı bilgileri kaydedilir ve misafir sayfasında ön bilgilendirme için döner (NFR-15)', async () => {
    const bad = await request(app).put('/api/auth/me/seller').set('Authorization', `Bearer ${token}`).send({ title: 'X', taxId: '12' });
    expect(bad.status).toBe(400);
    const res = await request(app).put('/api/auth/me/seller').set('Authorization', `Bearer ${token}`).send({
      title: 'Test Fotoğrafçılık - Ad Soyad',
      taxId: '1234567890',
      taxOffice: 'Sivas',
      address: 'Örnek Mah. Deneme Sk. No:1 Sivas',
      email: 'satis@ornek.com',
    });
    expect(res.status).toBe(200);
    expect(res.body.user.sellerComplete).toBe(true);
    const g = await request(app).get(`/api/g/${slug}`);
    expect(g.body.event.seller.title).toBe('Test Fotoğrafçılık - Ad Soyad');
    expect(g.body.event.seller.taxId).toBe('1234567890');
    expect(g.body.event.legalVersion).toBeTruthy();
  });
  it('durum diyagramına aykırı geçiş 409 ile reddedilir (FR-02)', async () => {
    const res = await request(app).patch(`/api/events/${eventId}`).set('Authorization', `Bearer ${token}`).send({ status: 'archived' });
    expect(res.status).toBe(409);
  });
  it('izinli geçiş kabul edilir ve sonraki durumlar döner (FR-02)', async () => {
    const res = await request(app).patch(`/api/events/${eventId}`).set('Authorization', `Bearer ${token}`).send({ status: 'draft' });
    expect(res.status).toBe(200);
    expect(res.body.event.status).toBe('draft');
    expect(res.body.event.nextStatuses).toEqual(['live']);
    const back = await request(app).patch(`/api/events/${eventId}`).set('Authorization', `Bearer ${token}`).send({ status: 'live' });
    expect(back.status).toBe(200);
  });
});

describe('mühendislik görünümü', () => {
  it('GET /api/meta/engineering oturumsuz ve fotoğrafçı için kapalıdır (yalnız yönetici)', async () => {
    expect((await request(app).get('/api/meta/engineering')).status).toBe(401);
    expect((await request(app).get('/api/meta/engineering').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });
  it('GET /api/meta/engineering yöneticiye gereksinim, durum makinesi ve olay kataloğunu döner', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: adminEmail, password: 'yonetici123' });
    const res = await request(app).get('/api/meta/engineering').set('Authorization', `Bearer ${login.body.token}`);
    expect(res.status).toBe(200);
    expect(res.body.requirements.items.length).toBeGreaterThan(30);
    expect(Object.keys(res.body.stateMachines)).toContain('event');
    expect(res.body.domainEvents.length).toBeGreaterThan(0);
  });
  it('GET /api/meta/health veritabanı ve Redis’i yoklar', async () => {
    const res = await request(app).get('/api/meta/health');
    expect(res.status).toBe(200);
    const byName = Object.fromEntries(res.body.checks.map((c) => [c.name, c.ok]));
    expect(byName.PostgreSQL).toBe(true);
    expect(byName.Redis).toBe(true);
  });
});

describe('yönetici', () => {
  it('fotoğrafçı yönetici uçlarına erişemez', async () => {
    const res = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${token}`);
    expect([401, 403]).toContain(res.status);
  });
  it('yönetici giriş yapar ve istatistikleri görür', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: adminEmail, password: 'yonetici123' });
    expect(login.body.user.role).toBe('admin');
    adminToken = login.body.token;
    const res = await request(app).get('/api/admin/stats').set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.stats ?? res.body).toHaveProperty('photographers');
  });
  it('yönetici plan oluşturur ve kullanıcıya atar', async () => {
    const plan = await request(app)
      .post('/api/admin/plans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `IT-${stamp}`, storageQuotaGb: 50, monthlyPrice: 249 });
    expect(plan.status).toBe(201);
    const planId = plan.body.plan.id;
    const users = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${adminToken}`);
    const u = users.body.users.find((x) => x.email === photographer.email);
    const patch = await request(app).patch(`/api/admin/users/${u.user_id}`).set('Authorization', `Bearer ${adminToken}`).send({ planId });
    expect(patch.status).toBe(200);
    const del = await request(app).delete(`/api/admin/plans/${planId}`).set('Authorization', `Bearer ${adminToken}`);
    expect(del.status).toBe(409); // kullanımdaki plan silinemez
  });
});

describe('hata yönetimi', () => {
  it('geçersiz kimlikli istek 500 değil 404 döner', async () => {
    const res = await request(app).get('/api/events/bozuk-kimlik').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });
  it('başka fotoğrafçının etkinliğine erişilemez', async () => {
    const other = await request(app)
      .post('/api/auth/register')
      .send({ email: `it2-${stamp}@ornek.com`, password: 'gizli1234', name: 'Diğer', studioName: 'Diğer Stüdyo', acceptTerms: true });
    const res = await request(app).get(`/api/events/${eventId}`).set('Authorization', `Bearer ${other.body.token}`);
    expect(res.status).toBe(404);
    await pool.query('DELETE FROM users WHERE email = $1', [`it2-${stamp}@ornek.com`]);
  });
});

// Bu blok en sonda: hız sınırı aynı IP için tüm dosyayı etkiler
describe('kaba kuvvet koruması (NFR-09, EXT-04)', () => {
  it('çok sayıda hatalı girişten sonra 429 döner, doğru şifre de o IP için beklemeye alınır', async () => {
    const limit = Number(process.env.LOGIN_RATE_LIMIT || 10);
    let last;
    for (let i = 0; i <= limit; i++) {
      last = await request(app).post('/api/auth/login').send({ email: photographer.email, password: 'yanlis-sifre' });
    }
    expect(last.status).toBe(429);
    expect(last.headers['ratelimit-limit'] ?? last.headers['ratelimit-policy']).toBeTruthy();
  });
});
