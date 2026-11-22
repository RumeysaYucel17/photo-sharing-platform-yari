/**
 * Mühendislik görünümü: ders konularının sistemde CANLI karşılığı.
 *   GET /api/meta/engineering  -> gereksinimler + izlenebilirlik, durum makineleri,
 *                                  alan olayları, mimari katmanlar, kalite araçları
 *   GET /api/meta/health       -> bileşen bazında canlı sağlık ve gecikme ölçümü
 * Herkese açıktır; gizli bilgi (anahtar, adres, kullanıcı verisi) döndürmez.
 */
import { Router } from 'express';
import { config } from '../config.js';
import { pool } from '../db.js';
import { connection } from '../lib/redis.js';
import { machines } from '../domain/stateMachines.js';
import { catalog as domainEvents } from '../domain/domainEvents.js';
import { requirements, summary } from '../domain/requirements.js';

const r = Router();

// Hafta 5: Katmanlı mimari (Layered) + dağıtık bileşenler
const architecture = {
  style: 'Katmanlı (Layered) + olay güdümlü (Event-Driven) arka plan işleri; modüler monolit API + ayrı yüz servisi',
  layers: [
    {
      name: 'Sunum (Presentation)',
      tech: 'React 18 + Vite (SPA)',
      path: 'web/src/pages',
      note: 'Fotoğrafçı, misafir, çift ve yönetici arayüzleri',
    },
    {
      name: 'Uygulama / API (Application)',
      tech: 'Node.js 22 + Express 5',
      path: 'api/src/routes',
      note: 'REST uçları, Zod ile doğrulama, JWT yetkilendirme',
    },
    {
      name: 'Alan (Domain)',
      tech: 'Saf JavaScript',
      path: 'api/src/domain, api/src/lib/pricing.js',
      note: 'Durum makineleri, fiyat kuralları, gereksinim kataloğu',
    },
    {
      name: 'Altyapı (Infrastructure)',
      tech: 'pg, ioredis, BullMQ, AWS SDK, iyzipay',
      path: 'api/src/lib',
      note: 'Depolama, ödeme, kuyruk, yüz servisi adaptörleri',
    },
    {
      name: 'Veri (Data)',
      tech: 'PostgreSQL 16 + pgvector, Redis 7, Cloudflare R2',
      path: 'db/init.sql',
      note: '12 ilişkisel tablo, vektör araması',
    },
  ],
  patterns: [
    {
      name: 'Strategy',
      where: 'api/src/lib/storage.js, api/src/lib/payments.js',
      why: 'Yerel disk / R2 ve mock / iyzico çalışma anında değiştirilebilir',
    },
    {
      name: 'Adapter',
      where: 'api/src/lib/face.js, api/src/lib/payments.js',
      why: 'Python yüz servisi ve iyzico SDK’sı tek bir arayüzün arkasında',
    },
    {
      name: 'Observer / Pub-Sub',
      where: 'api/src/lib/redis.js, api/src/domain/domainEvents.js',
      why: 'Olay üreticisi tüketicileri tanımaz',
    },
    { name: 'State Machine', where: 'api/src/domain/stateMachines.js', why: 'Etkinlik ve sipariş yaşam döngüsü tek yerde tanımlı' },
    {
      name: 'Producer-Consumer (Queue)',
      where: 'api/src/routes/upload.js -> api/src/worker.js',
      why: 'Ağır görüntü işleme isteği bekletmez, yeniden denenir',
    },
    {
      name: 'Middleware / Chain of Responsibility',
      where: 'api/src/app.js, api/src/lib/auth.js',
      why: 'Yetki, hız sınırı ve hata yakalama zincir halinde',
    },
  ],
};

// Hafta 7: test piramidi ve kalite araç zinciri
const quality = {
  pyramid: [
    { level: 'Birim (Unit)', box: 'Beyaz kutu', tool: 'Vitest, pytest', where: 'api/test/unit, web/test, face/tests' },
    { level: 'Entegrasyon (Integration)', box: 'Gri kutu', tool: 'Vitest + Supertest', where: 'api/test/integration' },
    { level: 'Sistem / Uçtan uca (E2E)', box: 'Kara kutu', tool: 'Node betiği, Playwright', where: 'api/test/e2e.js, web/e2e' },
    { level: 'Performans (Load)', box: 'Kara kutu, fonksiyonel olmayan', tool: 'k6', where: 'load/k6-guest.js' },
  ],
  static: ['ESLint', 'Prettier', 'ruff', 'Kod incelemesi (pull request)'],
  pipeline: [
    'push / pull request',
    'lint + biçim',
    'birim + entegrasyon',
    'derleme',
    'docker compose ile uçtan uca',
    'imaj -> GHCR',
    'SSH ile canlıya dağıtım + sağlık kontrolü',
  ],
};

r.get('/engineering', (_req, res) => {
  res.json({
    project: 'Photo Sharing Platform',
    process: {
      model: 'Artımlı (incremental) geliştirme + Agile Scrum uygulamaları; dönem raporları için aşama kapıları',
      increments: [
        'Artım 1: Gereksinimler, veri modeli, kimlik doğrulama',
        'Artım 2: Etkinlik, yükleme, worker, yüz servisi',
        'Artım 3: Misafir akışı, rıza, selfie araması, tekrar çekim',
        'Artım 4: Ödeme, indirme, çift galerisi, albüm',
        'Artım 5: Yönetici paneli, CI/CD, yük testi, canlıya alma',
      ],
    },
    requirements: { summary: summary(), items: requirements },
    stateMachines: machines,
    domainEvents,
    architecture,
    quality,
    runtime: { storage: config.storage.driver, payments: config.payments.provider, node: process.version },
  });
});

async function probe(name, fn) {
  const t = performance.now();
  try {
    await Promise.race([fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('zaman aşımı')), 2000))]);
    return { name, ok: true, ms: Math.round(performance.now() - t) };
  } catch (e) {
    return { name, ok: false, ms: Math.round(performance.now() - t), error: e.message };
  }
}

// Hafta 6: DevOps - gözlemlenebilirlik (observability) ve sağlık kontrolleri
r.get('/health', async (_req, res) => {
  const checks = await Promise.all([
    probe('PostgreSQL', () => pool.query('SELECT 1')),
    probe('Redis', () => connection.ping()),
    probe('Yüz servisi', async () => {
      const x = await fetch(`${config.faceServiceUrl}/health`);
      if (!x.ok) throw new Error(`HTTP ${x.status}`);
    }),
  ]);
  checks.unshift({ name: 'API', ok: true, ms: 0, uptimeSec: Math.round(process.uptime()) });
  res.json({ ok: checks.every((c) => c.ok), checks, at: new Date().toISOString() });
});

export default r;
