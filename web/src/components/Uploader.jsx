/**
 * Tarayıcıdan yükleme. Yavaş internette bile galerinin hızla açılması için:
 *  1) Her fotoğrafın ~2048px önizlemesi TARAYICIDA üretilir (sunucu beklenmez)
 *  2) Önizlemeler önce yüklenir -> misafir/çift fotoğrafları hemen görür
 *  3) Orijinaller ayrı bir kuyrukta arkadan yüklenir
 * Dosyalar imzalı URL ile doğrudan depolamaya gider; Node sunucusu dosyayı belleğinde tutmaz.
 *
 * İki kullanım:
 *  - Sürükle-bırak / dosya seç (telefonda da çalışır: makinenin uygulamasıyla telefona aktarılan kareler seçilir)
 *  - "Klasörü canlı izle": Chrome/Edge'de bir klasör seçilir, oraya düşen her yeni fotoğraf kendiliğinden yüklenir.
 *    Kurulum gerekmez. Makine kabloyla ya da Wi-Fi ile o klasöre aktarır (EOS Utility, NX Tether, Imaging Edge,
 *    Lightroom içe aktarma, kart okuyucu). Yüklenenler tarayıcıda hatırlanır; sayfa yenilense de tekrar yüklenmez.
 */
import { useEffect, useRef, useState } from 'react';
import { papi } from '../api.js';

const PREVIEW_MAX = 2048;
const BATCH = 20;
const SCAN_MS = 3000;
const IMAGE_RE = /\.(jpe?g|png|heic)$/i;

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

/** Kuyruktaki işleri en fazla `size` paralel işçiyle tüketir; çalışırken eklenen işleri de alır. */
function makeQueue(size, fn, onIdle) {
  const items = [];
  let running = 0;
  const pump = () => {
    while (running < size && items.length) {
      const it = items.shift();
      running++;
      Promise.resolve(fn(it)).finally(() => {
        running--;
        pump();
        if (!running && !items.length) onIdle?.();
      });
    }
  };
  return {
    push: (...xs) => {
      items.push(...xs);
      pump();
    },
    get busy() {
      return running > 0 || items.length > 0;
    },
  };
}

/** Klasördeki fotoğrafları (alt klasörler dahil, 3 seviye) yol + dosya tutamacı olarak listeler */
async function listImages(dir, prefix = '', depth = 0, out = []) {
  for await (const [name, h] of dir.entries()) {
    if (name.startsWith('.')) continue;
    if (h.kind === 'file' && IMAGE_RE.test(name)) out.push({ path: prefix + name, handle: h });
    else if (h.kind === 'directory' && depth < 3) await listImages(h, `${prefix}${name}/`, depth + 1, out);
  }
  return out;
}

const canWatch = typeof window !== 'undefined' && 'showDirectoryPicker' in window;

export default function Uploader({ eventId, onProgress }) {
  const input = useRef();
  const [over, setOver] = useState(false);
  const [state, setState] = useState(null); // {total, previews, originals, failed}
  const [watching, setWatching] = useState(null); // klasör adı
  const [watchErr, setWatchErr] = useState(null);
  const stats = useRef({ total: 0, previews: 0, originals: 0, failed: 0 });
  const watchRef = useRef(null); // { stop: bool }
  const progressRef = useRef(onProgress);
  progressRef.current = onProgress;

  const tick = () => setState({ ...stats.current });

  const queues = useRef(null);
  if (!queues.current) {
    const originals = makeQueue(2, async (j) => {
      try {
        await put(j.original.url, j.file, j.original.contentType);
        await papi(`/upload/photos/${j.photoId}/complete`, { method: 'POST', body: { part: 'original' } });
      } catch {
        stats.current.failed++;
      }
      stats.current.originals++;
      tick();
    });
    const previews = makeQueue(3, async (j) => {
      try {
        const blob = await makePreview(j.file);
        await put(j.preview.url, blob, j.preview.contentType);
        await papi(`/upload/photos/${j.photoId}/complete`, { method: 'POST', body: { part: 'preview' } });
      } catch (e) {
        console.warn('Önizleme üretilemedi, orijinalden üretilecek', j.file.name, e);
      }
      stats.current.previews++;
      tick();
      progressRef.current?.();
      originals.push(j);
    });
    queues.current = { previews, originals };
  }

  /** Dosyaları kaydeder ve kuyruğa ekler. Kayıt başarılı olan dosyaların sayısını döner. */
  const enqueue = async (files) => {
    if (!files.length) return 0;
    stats.current.total += files.length;
    tick();
    let ok = 0;
    for (let i = 0; i < files.length; i += BATCH) {
      const chunk = files.slice(i, i + BATCH);
      try {
        const r = await papi('/upload/photos', {
          method: 'POST',
          body: { eventId, files: chunk.map((f) => ({ filename: f.name, contentType: f.type || 'image/jpeg', size: f.size })) },
        });
        queues.current.previews.push(...r.photos.map((p, k) => ({ file: chunk[k], ...p })));
        ok += chunk.length;
      } catch (e) {
        // Kota doldu, oturum düştü vb.: bu parti yüklenemedi
        stats.current.failed += chunk.length;
        stats.current.previews += chunk.length;
        stats.current.originals += chunk.length;
        tick();
        setWatchErr(e.message);
      }
    }
    return ok;
  };

  const start = (fileList) => enqueue([...fileList].filter((f) => /^image\//.test(f.type) || IMAGE_RE.test(f.name)));

  // ---------------------------------------------------------------- klasör izleme
  const storeKey = `ak_watch_${eventId}`;
  const loadDone = () => {
    try {
      return new Set(JSON.parse(localStorage.getItem(storeKey) || '[]'));
    } catch {
      return new Set();
    }
  };
  const saveDone = (set) => {
    try {
      localStorage.setItem(storeKey, JSON.stringify([...set].slice(-5000)));
    } catch {
      /* depolama dolu ya da gizli sekme */
    }
  };

  const stopWatch = () => {
    if (watchRef.current) watchRef.current.stop = true;
    watchRef.current?.lock?.release?.().catch(() => {});
    watchRef.current = null;
    setWatching(null);
  };
  useEffect(() => stopWatch, []); // sayfadan çıkınca izlemeyi bırak

  const watchFolder = async () => {
    setWatchErr(null);
    let dir;
    try {
      dir = await window.showDirectoryPicker({ id: `anikare-${eventId}`.slice(0, 32), mode: 'read' });
    } catch {
      return; // kullanıcı vazgeçti
    }
    const done = loadDone();
    const w = { stop: false, lock: null };
    watchRef.current = w;
    setWatching(dir.name);
    try {
      w.lock = await navigator.wakeLock?.request('screen'); // laptop ekranı kararıp uykuya geçmesin
    } catch {
      /* desteklenmiyor */
    }

    const sizes = new Map(); // yol -> son görülen boyut (yazımı süren dosyayı yarım yüklememek için)
    let first = true;
    while (!w.stop) {
      try {
        const found = await listImages(dir);
        const ready = [];
        for (const { path, handle } of found) {
          const f = await handle.getFile();
          const key = `${path}|${f.size}|${f.lastModified}`;
          if (done.has(key)) continue;
          // İki taramada boyut değişmediyse aktarım bitmiştir
          if (sizes.get(path) === f.size && f.size > 0) ready.push({ key, file: f });
          sizes.set(path, f.size);
        }
        if (first) {
          first = false;
          const donePaths = new Set([...done].map((k) => k.slice(0, k.indexOf('|'))));
          const existing = found.filter(({ path }) => !donePaths.has(path));
          const ask = `Klasörde ${existing.length} fotoğraf var. Bunlar da yüklensin mi?\n“İptal” derseniz yalnızca bundan sonra gelenler yüklenir.`;
          if (existing.length && !window.confirm(ask)) {
            for (const { path, handle } of existing) {
              const f = await handle.getFile();
              done.add(`${path}|${f.size}|${f.lastModified}`);
            }
            saveDone(done);
          }
        }
        if (ready.length) {
          ready.forEach((r) => done.add(r.key));
          saveDone(done);
          await enqueue(ready.map((r) => r.file));
        }
      } catch (e) {
        setWatchErr(e.message || String(e));
      }
      await new Promise((res) => setTimeout(res, SCAN_MS));
    }
  };

  const s = state;
  const pct = s && s.total ? Math.round(((s.previews + s.originals) / (s.total * 2)) * 100) : 0;
  const phase = !s
    ? null
    : s.previews < s.total
      ? 'Önizlemeler yükleniyor'
      : s.originals < s.total
        ? 'Orijinaller arkadan yükleniyor (sayfayı kapatmayın)'
        : s.failed
          ? `${s.failed} dosya yüklenemedi`
          : watching
            ? 'Yeni fotoğraflar bekleniyor'
            : 'Tamamlandı';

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

      <div className="card stack watch-card" data-tour="watch-folder">
        <div className="spread">
          <div>
            <b>Klasörü canlı izle</b>
            <div className="small muted">
              {watching
                ? `“${watching}” izleniyor. Bu sekmeyi açık ve önde tutun; laptop uykuya geçmesin.`
                : 'Kurulum yok. Makinenin fotoğraf aktardığı klasörü seçin, düşen her kare kendiliğinden yüklenir.'}
            </div>
          </div>
          {canWatch ? (
            watching ? (
              <button className="btn" onClick={stopWatch}>
                Durdur
              </button>
            ) : (
              <button className="btn primary" onClick={watchFolder}>
                Klasör seç
              </button>
            )
          ) : (
            <span className="small muted">Bunun için bilgisayarda Chrome ya da Edge kullanın.</span>
          )}
        </div>
        {watching && (
          <div className="small">
            <span className="live-dot" aria-hidden="true" /> Canlı
          </div>
        )}
        {watchErr && <div className="alert">{watchErr}</div>}
      </div>

      {s && s.total > 0 && (
        <div className="card" style={{ padding: 14 }}>
          <div className="spread small">
            <b>{phase}</b>
            <span className="muted">
              Önizleme {s.previews}/{s.total} · Orijinal {s.originals}/{s.total}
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
