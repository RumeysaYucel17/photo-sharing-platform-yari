/**
 * Tarayıcıdan yükleme. Yavaş internette bile galerinin hızla açılması için:
 *  1) Her fotoğrafın ~2048px önizlemesi TARAYICIDA üretilir (sunucu beklenmez)
 *  2) Önce TÜM önizlemeler yüklenir -> misafir/çift fotoğrafları hemen görür
 *  3) Sonra orijinaller arkadan yüklenir
 * Dosyalar imzalı URL ile doğrudan depolamaya (R2) gider; Node sunucusu dosya taşımaz.
 */
import { useRef, useState } from 'react';
import { papi } from '../api.js';

const PREVIEW_MAX = 2048;
const BATCH = 20;

async function makePreview(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, PREVIEW_MAX / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close?.();
  if (canvas.convertToBlob) return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  return new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
}

async function put(url, blob, contentType, attempt = 0) {
  try {
    const r = await fetch(url, { method: 'PUT', body: blob, headers: { 'Content-Type': contentType } });
    if (!r.ok) throw new Error(`Yükleme hatası ${r.status}`);
  } catch (e) {
    if (attempt >= 4) throw e;
    await new Promise((res) => setTimeout(res, 1000 * 2 ** attempt));
    return put(url, blob, contentType, attempt + 1);
  }
}

async function pool(items, size, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(size, items.length) }, async () => {
    while (i < items.length) {
      const it = items[i++];
      await fn(it);
    }
  });
  await Promise.all(workers);
}

export default function Uploader({ eventId, onProgress }) {
  const input = useRef();
  const [over, setOver] = useState(false);
  const [state, setState] = useState(null); // {total, previews, originals, failed, phase}

  const start = async (fileList) => {
    const files = [...fileList].filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|heic)$/i.test(f.name));
    if (!files.length) return;
    const s = { total: files.length, previews: 0, originals: 0, failed: 0, phase: 'Önizlemeler hazırlanıyor' };
    const tick = () => setState({ ...s });
    tick();

    // 1) kayıtları oluştur (20'şer)
    const jobs = [];
    for (let i = 0; i < files.length; i += BATCH) {
      const chunk = files.slice(i, i + BATCH);
      const r = await papi('/upload/photos', {
        method: 'POST',
        body: { eventId, files: chunk.map((f) => ({ filename: f.name, contentType: f.type || 'image/jpeg', size: f.size })) },
      });
      r.photos.forEach((p, k) => jobs.push({ file: chunk[k], ...p }));
    }

    // 2) önizlemeler
    s.phase = 'Önizlemeler yükleniyor';
    tick();
    await pool(jobs, 3, async (j) => {
      try {
        const blob = await makePreview(j.file);
        await put(j.preview.url, blob, j.preview.contentType);
        await papi(`/upload/photos/${j.photoId}/complete`, { method: 'POST', body: { part: 'preview' } });
        j.previewOk = true;
      } catch (e) {
        console.warn('Önizleme üretilemedi, orijinalden üretilecek', j.file.name, e);
      }
      s.previews++;
      tick();
      onProgress?.();
    });

    // 3) orijinaller arkadan
    s.phase = 'Orijinaller arkadan yükleniyor (sayfayı kapatmayın)';
    tick();
    await pool(jobs, 2, async (j) => {
      try {
        await put(j.original.url, j.file, j.original.contentType);
        await papi(`/upload/photos/${j.photoId}/complete`, { method: 'POST', body: { part: 'original' } });
      } catch {
        s.failed++;
      }
      s.originals++;
      tick();
    });
    s.phase = s.failed ? `${s.failed} dosya yüklenemedi` : 'Tamamlandı';
    tick();
    onProgress?.();
  };

  const pct = state ? Math.round(((state.previews + state.originals) / (state.total * 2)) * 100) : 0;

  return (
    <div className="stack">
      <div
        className={`dropzone ${over ? 'over' : ''}`}
        onClick={() => input.current.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          start(e.dataTransfer.files);
        }}
      >
        <b>Fotoğrafları sürükleyin ya da seçin</b>
        <div className="small muted">Önce hafif önizlemeler gider, galeri dakikalar içinde açılır. Orijinaller arkadan yüklenir.</div>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            start(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {state && (
        <div className="card" style={{ padding: 14 }}>
          <div className="spread small">
            <b>{state.phase}</b>
            <span className="muted">
              Önizleme {state.previews}/{state.total} · Orijinal {state.originals}/{state.total}
            </span>
          </div>
          <div className="progress" style={{ marginTop: 8 }}>
            <div style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
