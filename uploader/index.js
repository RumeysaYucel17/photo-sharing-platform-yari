#!/usr/bin/env node
/**
 * Anlık Kare canlı yükleyici
 *
 * Düğünde laptop'ta açık durur. Fotoğraf makinesinden (kablosuz aktarım, kart okuyucu,
 * Lightroom dışa aktarma vb.) bir klasöre düşen her yeni JPEG'i:
 *   1) ~2048px önizlemeye küçültür ve HEMEN yükler  -> misafir birkaç saniyede görür
 *   2) Önizleme kuyruğu boşaldığında orijinali yükler
 * İnternet koparsa bekler ve kaldığı yerden devam eder. Durum, klasördeki
 * .photoshare-state.json dosyasında tutulur; program kapanıp açılsa da tekrar yüklemez.
 *
 * Kullanım:
 *   node index.js --sunucu https://site.com --anahtar <YÜKLEME_ANAHTARI> --klasor "C:\Dugun\Kart"
 */
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { watch } from 'chokidar';
import sharp from 'sharp';
import { ensurePhoto as ensurePhotoEntry, isFatalStatus, planFile, withRetry as retry } from './lib.js';

// ------------------------------------------------------------------ ayarlar
function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  if (i > -1 && process.argv[i + 1]) return process.argv[i + 1];
  return process.env[`PSP_${name.toUpperCase()}`] ?? def;
}
const SERVER = (arg('sunucu') || '').replace(/\/$/, '');
const TOKEN = arg('anahtar');
const DIR = path.resolve(arg('klasor', '.'));
const PREVIEW_CONCURRENCY = Number(arg('eszaman', 3));
const UPLOAD_ORIGINALS = arg('orijinal', 'evet') !== 'hayir';
const PREVIEW_MAX = 2048;
const EXT = /\.(jpe?g|png|tiff?)$/i;

if (!SERVER || !TOKEN) {
  console.log(`Kullanım: node index.js --sunucu https://site.com --anahtar <YÜKLEME_ANAHTARI> --klasor <KLASÖR>
  --eszaman 3        aynı anda yüklenecek önizleme sayısı
  --orijinal hayir   orijinalleri yükleme (yalnızca önizleme)`);
  process.exit(1);
}

// ------------------------------------------------------------------ durum dosyası
const STATE_FILE = path.join(DIR, '.photoshare-state.json');
let state = { files: {} };
try { state = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { /* ilk çalışma */ }
let saveTimer = null;
function saveState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fsp.writeFile(STATE_FILE, JSON.stringify(state, null, 1)).catch(() => {}), 300);
}

// ------------------------------------------------------------------ ağ
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const net = { online: true };
function withRetry(label, fn) {
  return retry(fn, {
    sleep,
    state: net,
    onOffline: (e) => log(`⚠️  ${label}: ${e.message}. İnternet bekleniyor, sıra korunuyor…`),
    onOnline: () => log(`🌐 Bağlantı geri geldi`),
  });
}

async function apiPost(p, body) {
  const res = await fetch(`${SERVER}/api${p}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Upload-Token': TOKEN },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    if (isFatalStatus(res.status)) err.fatal = true;
    throw err;
  }
  return data;
}

async function putFile(url, body, contentType) {
  const res = await fetch(url, { method: 'PUT', body, headers: { 'Content-Type': contentType } });
  if (!res.ok) throw new Error(`Yükleme hatası ${res.status}`);
}

// ------------------------------------------------------------------ kuyruk
const previewQueue = [];
const originalQueue = [];
const queued = new Set();
let activePreviews = 0;
let activeOriginal = false;
const stats = { previews: 0, originals: 0, failed: 0 };

const t0 = Date.now();
function log(msg) {
  const t = new Date().toLocaleTimeString('tr-TR');
  console.log(`[${t}] ${msg}`);
}
function status() {
  return `önizleme ${stats.previews} · orijinal ${stats.originals} · sırada ${previewQueue.length}+${originalQueue.length}`;
}

function enqueue(abs) {
  const rel = path.relative(DIR, abs);
  if (queued.has(rel)) return;
  const plan = planFile(state.files[rel], UPLOAD_ORIGINALS); // NFR-05: biten iş tekrar yüklenmez
  if (plan === 'skip') return;
  queued.add(rel);
  (plan === 'preview' ? previewQueue : originalQueue).push(rel);
  pump();
}

/** Fotoğraf kaydı: varsa aynı photoId kullanılır (iki kez kayıt açılmaz), süresi dolan URL'ler yenilenir. */
async function ensurePhoto(rel) {
  const entry = (state.files[rel] ||= {});
  await withRetry('Kayıt', () =>
    ensurePhotoEntry(entry, rel, {
      apiPost,
      statSize: async (r) => (await fsp.stat(path.join(DIR, r))).size,
      contentType: contentTypeOf(rel),
    }),
  );
  saveState();
  return entry;
}

function contentTypeOf(rel) {
  if (/\.png$/i.test(rel)) return 'image/png';
  if (/\.tiff?$/i.test(rel)) return 'image/tiff';
  return 'image/jpeg';
}

async function doPreview(rel) {
  const abs = path.join(DIR, rel);
  const started = Date.now();
  const s = await ensurePhoto(rel);
  const buf = await sharp(abs).rotate().resize(PREVIEW_MAX, PREVIEW_MAX, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true }).toBuffer();
  await withRetry('Önizleme', () => putFile(s.preview.url, buf, s.preview.contentType));
  await withRetry('Önizleme bildirimi', () => apiPost(`/upload/photos/${s.photoId}/complete`, { part: 'preview' }));
  s.previewDone = true;
  saveState();
  stats.previews++;
  log(`✓ ${rel} önizleme (${(buf.length / 1024).toFixed(0)} KB, ${((Date.now() - started) / 1000).toFixed(1)} sn) · ${status()}`);
  if (UPLOAD_ORIGINALS) originalQueue.push(rel);
  else queued.delete(rel);
}

async function doOriginal(rel) {
  const abs = path.join(DIR, rel);
  const started = Date.now();
  const s = await ensurePhoto(rel);
  await withRetry('Orijinal', async () => putFile(s.original.url, await fsp.readFile(abs), s.original.contentType));
  await withRetry('Orijinal bildirimi', () => apiPost(`/upload/photos/${s.photoId}/complete`, { part: 'original' }));
  s.originalDone = true;
  saveState();
  stats.originals++;
  queued.delete(rel);
  const mb = s.size / 1048576;
  log(`  ↑ ${rel} orijinal (${mb.toFixed(1)} MB, ${(mb / ((Date.now() - started) / 1000)).toFixed(1)} MB/sn) · ${status()}`);
}

function pump() {
  // Önizlemeler her zaman önce: galeri misafire hemen açılsın
  while (activePreviews < PREVIEW_CONCURRENCY && previewQueue.length) {
    const rel = previewQueue.shift();
    activePreviews++;
    doPreview(rel)
      .catch((e) => { stats.failed++; queued.delete(rel); log(`✗ ${rel}: ${e.message}`); })
      .finally(() => { activePreviews--; pump(); });
  }
  if (!activeOriginal && previewQueue.length === 0 && activePreviews === 0 && originalQueue.length) {
    const rel = originalQueue.shift();
    activeOriginal = true;
    doOriginal(rel)
      .catch((e) => { stats.failed++; queued.delete(rel); log(`✗ ${rel} orijinal: ${e.message}`); })
      .finally(() => { activeOriginal = false; pump(); });
  }
}

// ------------------------------------------------------------------ izleme
log(`Anlık Kare yükleyici · ${SERVER}`);
log(`İzlenen klasör: ${DIR}`);
const watcher = watch(DIR, {
  ignored: (p, st) => path.basename(p).startsWith('.') || (st?.isFile() && !EXT.test(p)),
  awaitWriteFinish: { stabilityThreshold: 1500, pollInterval: 250 }, // kopyalama bitmeden yükleme
  depth: 5,
});
watcher.on('add', enqueue);
watcher.on('ready', () => log(`Hazır. Yeni fotoğraflar otomatik yüklenecek. (${status()})`));
watcher.on('error', (e) => log(`İzleme hatası: ${e.message}`));

process.on('SIGINT', async () => {
  clearTimeout(saveTimer);
  await fsp.writeFile(STATE_FILE, JSON.stringify(state, null, 1)).catch(() => {});
  log(`Kapatılıyor. ${status()} · ${((Date.now() - t0) / 60000).toFixed(1)} dk`);
  process.exit(0);
});
