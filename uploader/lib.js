/**
 * Canlı yükleyicinin karar mantığı (NFR-05: bağlantı kopunca bir fotoğrafı iki kez
 * yüklemeden kaldığı yerden devam etme). Ağ ve dosya sistemi dışarıdan verilir;
 * böylece test/lib.test.js internet kopması ve yeniden başlatma senaryolarını sınar.
 */

export const URL_TTL_MS = 50 * 60 * 1000; // sunucudaki imzalı URL ömrü 60 dk, 10 dk pay

/**
 * Bir dosya için ne yapılacağını durum kaydına göre seçer.
 * @returns {'skip' | 'preview' | 'original'}
 */
export function planFile(entry, uploadOriginals = true) {
  if (entry?.previewDone && (entry.originalDone || !uploadOriginals)) return 'skip';
  if (!entry?.previewDone) return 'preview';
  return 'original';
}

/** Yeniden denemeler arası bekleme: 1, 2, 4, 8, 16, 30, 30 ... sn (üstel, 30 sn tavan) */
export const backoffMs = (attempt) => Math.min(30000, 1000 * 2 ** Math.min(attempt, 5));

/** Bu HTTP durumları yeniden denemekle düzelmez (yanlış anahtar, kota, geçersiz istek). */
export const isFatalStatus = (status) => status === 400 || status === 401 || status === 402;

/**
 * Ağ hatalarında sonsuz kez, artan beklemeyle yeniden dener; ölümcül hatada vazgeçer.
 * onOffline / onOnline yalnızca durum değiştiğinde bir kez çağrılır.
 */
export async function withRetry(fn, { sleep, onOffline = () => {}, onOnline = () => {}, state = { online: true } } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fn();
      if (!state.online) {
        state.online = true;
        onOnline();
      }
      return r;
    } catch (e) {
      if (e.fatal) throw e;
      if (state.online) {
        state.online = false;
        onOffline(e);
      }
      await sleep(backoffMs(attempt));
    }
  }
}

/** İmzalı yükleme adresleri hâlâ geçerli mi? */
export const urlsFresh = (entry, now = Date.now()) => !!(entry?.photoId && entry.urlsAt && now - entry.urlsAt < URL_TTL_MS);

/**
 * Fotoğraf kaydını hazırlar. Kayıt daha önce açıldıysa (program kapanıp açılsa bile) YENİ kayıt
 * açılmaz; yalnızca süresi dolan URL'ler aynı photoId için yenilenir. Bu, aynı fotoğrafın
 * sunucuda iki kez oluşmasını engeller.
 */
export async function ensurePhoto(entry, rel, { apiPost, statSize, contentType, now = Date.now() }) {
  if (urlsFresh(entry, now)) return entry;
  if (entry.photoId) {
    const r = await apiPost(`/upload/photos/${entry.photoId}/urls`, {});
    return Object.assign(entry, { preview: r.preview, original: r.original, urlsAt: now });
  }
  const size = await statSize(rel);
  const r = await apiPost('/upload/photos', { files: [{ filename: rel.split(/[\\/]/).pop(), contentType, size }] });
  const p = r.photos[0];
  return Object.assign(entry, { photoId: p.photoId, preview: p.preview, original: p.original, urlsAt: now, size });
}
