import { config } from '../config.js';

/** Python yüz servisine görüntü gönderir, yüzleri ve vektörlerini alır. */
export async function embedFaces(buffer, mode = 'photo', filename = 'image.jpg') {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: 'image/jpeg' }), filename);
  const res = await fetch(`${config.faceServiceUrl}/embed?mode=${mode}`, { method: 'POST', body: form });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`Yüz servisi hatası (${res.status}): ${text.slice(0, 200)}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}
