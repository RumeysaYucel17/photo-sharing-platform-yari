import { storage, keys } from './storage.js';

/** Fotoğrafçı ve çift için: temiz küçük resim + temiz önizleme */
export async function cleanUrls(p) {
  return {
    thumbUrl: p.thumb_key ? await storage.getUrl(p.thumb_key) : null,
    previewUrl: p.preview_key && p.preview_uploaded ? await storage.getUrl(p.preview_key) : null,
  };
}

/** Misafir için: yalnızca filigranlı görüntüler */
export async function watermarkUrls(p) {
  if (!p.watermark_key) return { thumbUrl: null, previewUrl: null };
  return {
    thumbUrl: await storage.getUrl(keys.wmThumb(p.event_id, p.photo_id)),
    previewUrl: await storage.getUrl(p.watermark_key),
  };
}

/** Satın alınan / teslim edilen dosya: orijinal varsa o, yoksa temiz önizleme */
export async function downloadUrl(p) {
  const key = p.original_uploaded && p.original_key ? p.original_key : p.preview_key;
  const base = p.original_filename.replace(/\.[^.]+$/, '');
  const ext = key.split('.').pop();
  return storage.getUrl(key, { filename: `${base}.${ext}` });
}
