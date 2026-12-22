import fs from 'node:fs';
import express from 'express';
import YAML from 'yaml';
import { ZodError } from 'zod';
import { config } from './config.js';
import { isDbDown, neverConnected, pool } from './db.js';
import { maskText } from './lib/mask.js';
import { HttpError } from './lib/util.js';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import uploadRoutes from './routes/upload.js';
import fileRoutes from './routes/files.js';
import guestRoutes from './routes/guest.js';
import coupleRoutes from './routes/couple.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';
import metaRoutes from './routes/meta.js';
import customerRoutes from './routes/customer.js';
import { httpMetrics, registry } from './lib/metrics.js';

// API sözleşmesi (OpenAPI 3): tek kaynak src/openapi.yaml
export const openapi = YAML.parse(fs.readFileSync(new URL('./openapi.yaml', import.meta.url), 'utf8'));

// #region WEB FRAMEWORK - Express uygulaması
export const app = express();
app.set('trust proxy', 1); // Caddy arkasında gerçek IP
app.disable('x-powered-by');
app.use(httpMetrics); // Hafta 6: gözlemlenebilirlik (Prometheus)
// #endregion

// Yerel depolama PUT'ları ham dosya akışıdır; JSON ayrıştırıcıdan önce bağla
if (config.storage.driver === 'local') app.use('/api/files', fileRoutes);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, storage: config.storage.driver, payments: config.payments.provider });
});

// Prometheus metrikleri (EXT-01)
app.get('/api/metrics', async (_req, res) => {
  res.type(registry.contentType).send(await registry.metrics());
});

// API belgesi: makine için JSON, insan için Swagger UI (Hafta 5: API tasarımı)
app.get('/api/openapi.json', (_req, res) => res.json(openapi));
app.get('/api/docs', (_req, res) => {
  res.type('html').send(`<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Photo Sharing Platform API</title>
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head>
<body><div id="ui"></div><script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#ui', deepLinking: true });</script></body></html>`);
});

// #region API - uç noktalar (her modülün adresi)
app.use('/api/auth', authRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/g', guestRoutes);
app.use('/api/c', coupleRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/meta', metaRoutes);
// #endregion

app.use('/api', (_req, res) => res.status(404).json({ error: 'Bulunamadı' }));

// #region SAFETY - TRY CATCH: merkezi hata yakalayıcı, teknik ayrıntı kullanıcıya gitmez, log MASKELEME
// Hata yakalayıcı: Express 5 async hataları buraya iletir
app.use((err, req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues[0]?.message || 'Geçersiz istek', issues: err.issues });
  }
  // Adres çubuğundaki bozuk kimlik (ör. geçersiz UUID) 500 değil 404 olmalı
  if (err.code === '22P02') return res.status(404).json({ error: 'Bulunamadı' });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Dosya çok büyük' });
  // Loglarda e-posta, telefon, kimlik no ve oturum anahtarı maskelenir (KVKK)
  const where = maskText(`${req.method} ${req.originalUrl}`);
  // Veritabanı kapalı: kullanıcıya teknik ayrıntı değil, anlaşılır mesaj
  if (isDbDown(err)) {
    console.error(`HATA: veritabanına ulaşılamıyor [${where}]${err.rolledBack ? ' - işlem geri alındı' : ''}: ${maskText(err.message)}`);
    // Yalnızca emin olduğumuzda söylenir. Silme birden çok adımdır (dosyalar + kayıtlar), orada söylenmez
    const nothingSaved = err.rolledBack || (neverConnected(err) && ['POST', 'PUT', 'PATCH'].includes(req.method));
    const saved = nothingSaved ? ' Hiçbir değişiklik kaydedilmedi.' : '';
    return res
      .status(503)
      .json({ error: `Geçici bir servis kesintisi nedeniyle işlem tamamlanamadı.${saved} Lütfen biraz sonra tekrar deneyin.` });
  }
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(`HATA [${where}]: ${maskText([err.stack || err.message, err.detail].filter(Boolean).join(' | '))}`);
  // Yalnızca HttpError mesajlarını biz yazarız. Kütüphanelerin teknik mesajları (ör. bozuk JSON) kullanıcıya gösterilmez
  let message = err.message;
  if (!(err instanceof HttpError)) {
    if (err.type === 'entity.parse.failed') message = 'İstek okunamadı: JSON biçimi hatalı';
    else if (status === 413) message = 'İstek çok büyük';
    else if (status < 500) message = 'Geçersiz istek';
    else if (config.isProd) message = 'Sunucu hatası';
  }
  res.status(status).json({ error: message });
});
// #endregion

export default app;
