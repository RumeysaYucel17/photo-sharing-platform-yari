import express from 'express';
import { ZodError } from 'zod';
import { config } from './config.js';
import { pool } from './db.js';
import authRoutes from './routes/auth.js';
import eventRoutes from './routes/events.js';
import uploadRoutes from './routes/upload.js';
import fileRoutes from './routes/files.js';
import guestRoutes from './routes/guest.js';
import coupleRoutes from './routes/couple.js';
import paymentRoutes from './routes/payments.js';
import adminRoutes from './routes/admin.js';
import metaRoutes from './routes/meta.js';

export const app = express();
app.set('trust proxy', 1); // Caddy arkasında gerçek IP
app.disable('x-powered-by');

// Yerel depolama PUT'ları ham dosya akışıdır; JSON ayrıştırıcıdan önce bağla
if (config.storage.driver === 'local') app.use('/api/files', fileRoutes);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true, storage: config.storage.driver, payments: config.payments.provider });
});

app.use('/api/auth', authRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/g', guestRoutes);
app.use('/api/c', coupleRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/meta', metaRoutes);

app.use('/api', (_req, res) => res.status(404).json({ error: 'Bulunamadı' }));

// Hata yakalayıcı: Express 5 async hataları buraya iletir
app.use((err, req, res, _next) => {
  if (err instanceof ZodError) {
    return res.status(400).json({ error: err.issues[0]?.message || 'Geçersiz istek', issues: err.issues });
  }
  // Adres çubuğundaki bozuk kimlik (ör. geçersiz UUID) 500 değil 404 olmalı
  if (err.code === '22P02') return res.status(404).json({ error: 'Bulunamadı' });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Dosya çok büyük' });
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(`[${req.method} ${req.originalUrl}]`, err);
  res.status(status).json({ error: status >= 500 && config.isProd ? 'Sunucu hatası' : err.message });
});

export default app;
