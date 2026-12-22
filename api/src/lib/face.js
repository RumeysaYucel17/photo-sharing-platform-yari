import { config } from '../config.js';
import { HttpError } from './util.js';
import { maskText } from './mask.js';

// #region API - Node.js, Python yüz servisine bağlanır; SAFETY - TRY CATCH ve zaman aşımı
// Selfie'de misafir ekranda bekler; fotoğraflar kuyrukta işlendiği için daha uzun süre tanınır
const TIMEOUT_MS = { selfie: 20_000, photo: 90_000 };
const UNAVAILABLE = 'Yüz tanıma şu anda kullanılamıyor. Lütfen biraz sonra tekrar deneyin.';

/** Python yüz servisine görüntü gönderir, yüzleri ve vektörlerini alır. */
export async function embedFaces(buffer, mode = 'photo', filename = 'image.jpg') {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'image/jpeg' }), filename);
  try {
    const res = await fetch(`${config.faceServiceUrl}/embed?mode=${mode}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS[mode] ?? TIMEOUT_MS.photo),
    });
    if (res.ok) return await res.json();
    const text = await res.text().catch(() => '');
    console.error(`HATA: yüz servisi ${res.status} döndürdü: ${maskText(text.slice(0, 200))}`);
    // 4xx: görüntü okunamadı; 5xx: servis arızası
    throw res.status < 500 ? new HttpError(res.status, 'Görüntü okunamadı, başka bir fotoğraf deneyin.') : new HttpError(503, UNAVAILABLE);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    // Servis kapalı ya da zaman aşımı
    console.error(`HATA: yüz servisine ulaşılamıyor: ${e.message}`);
    throw new HttpError(503, UNAVAILABLE);
  }
}
// #endregion
