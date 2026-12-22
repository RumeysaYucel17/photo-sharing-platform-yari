/**
 * Görüntü işleme (FR-04: küçük resim ve filigranlı kopya, FR-18: misafir ödemeden önce
 * yalnızca filigranlı görür). Worker'dan ayrıldı; test/unit/images.test.js gerçek bir
 * fotoğrafla sınar (sharp sürüm yükseltmelerinin güvencesi).
 */
import sharp from 'sharp';

sharp.concurrency(2);
// libvips önbelleğini küçük tut: büyük fotoğraflarda bellek birikmesin (bellek bütçesi: docker-compose.yml)
sharp.cache({ memory: 64, files: 0, items: 50 });

export const SIZES = { preview: 2048, watermark: 1600, thumb: 640 };

// #region SECURITY - XSS: özel karakterler etkisiz hâle getirilir
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
// #endregion

/** Görüntünün üzerine çapraz, tekrarlayan "ÖNİZLEME · Stüdyo" yazısı basar */
export function watermarkSvg(w, h, text) {
  const fs = Math.max(18, Math.round(Math.min(w, h) / 18));
  const tileW = Math.round(fs * text.length * 0.62 + fs * 2);
  const tileH = Math.round(fs * 4);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <defs>
    <pattern id="p" width="${tileW}" height="${tileH}" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
      <text x="0" y="${fs * 1.5}" font-family="DejaVu Sans, Arial, sans-serif" font-size="${fs}" font-weight="700"
            fill="#ffffff" fill-opacity="0.38" stroke="#000000" stroke-opacity="0.18" stroke-width="1">${esc(text)}</text>
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="url(#p)"/>
</svg>`);
}

export async function watermarked(buf, maxSide, quality, text) {
  const resized = await sharp(buf)
    .resize(maxSide, maxSide, { fit: 'inside', withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = resized.info;
  return sharp(resized.data)
    .composite([{ input: watermarkSvg(width, height, text), top: 0, left: 0 }])
    .jpeg({ quality, mozjpeg: true })
    .toBuffer();
}

/** İstemci önizleme göndermediyse orijinalden 2048 px önizleme üretir */
export function previewFromOriginal(orig) {
  return sharp(orig)
    .rotate()
    .resize(SIZES.preview, SIZES.preview, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85, mozjpeg: true })
    .toBuffer();
}

/** Önizlemeden tüm türevleri üretir */
export async function derivatives(preview, studioName) {
  // EXIF yönünü uygula ki tüm türevler doğru dönsün
  const base = await sharp(preview).rotate().toBuffer({ resolveWithObject: true });
  const { width, height } = base.info;
  const text = `ÖNİZLEME · ${studioName || 'Karemde'}  `;
  const [thumb, wm, wmThumb, faceInput] = await Promise.all([
    sharp(base.data).resize(SIZES.thumb, SIZES.thumb, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer(),
    watermarked(base.data, SIZES.watermark, 80, text),
    watermarked(base.data, SIZES.thumb, 70, text),
    sharp(base.data).jpeg({ quality: 90 }).toBuffer(),
  ]);
  return { width, height, thumb, wm, wmThumb, faceInput };
}
