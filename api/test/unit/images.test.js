// FR-04 / FR-18: küçük resim ve filigranlı kopyalar gerçek bir fotoğrafla üretilir.
// sharp kütüphanesi yükseltildiğinde görüntü hattının bozulmadığını da güvenceye alır.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { derivatives, previewFromOriginal, SIZES, watermarkSvg } from '../../src/lib/images.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const photo = fs.readFileSync(path.join(root, 'web/e2e/fixtures/group.jpg'));

describe('görüntü türevleri (FR-04)', () => {
  it('orijinalden en fazla 2048 px JPEG önizleme üretilir', async () => {
    const big = await sharp(photo).resize(3000, 2000, { fit: 'fill' }).jpeg().toBuffer();
    const meta = await sharp(await previewFromOriginal(big)).metadata();
    expect(meta.format).toBe('jpeg');
    expect(Math.max(meta.width, meta.height)).toBe(SIZES.preview);
  });

  it('küçük önizleme büyütülmez (withoutEnlargement)', async () => {
    const small = await sharp(photo).resize(800).jpeg().toBuffer();
    const meta = await sharp(await previewFromOriginal(small)).metadata();
    expect(meta.width).toBe(800);
  });

  it('küçük resim WebP ve en fazla 640 px; filigranlı kopyalar JPEG ve sınır içinde', async () => {
    const d = await derivatives(photo, 'Test Stüdyo');
    const [thumb, wm, wmThumb] = await Promise.all([d.thumb, d.wm, d.wmThumb].map((b) => sharp(b).metadata()));
    expect(thumb.format).toBe('webp');
    expect(Math.max(thumb.width, thumb.height)).toBeLessThanOrEqual(SIZES.thumb);
    expect(wm.format).toBe('jpeg');
    expect(Math.max(wm.width, wm.height)).toBeLessThanOrEqual(SIZES.watermark);
    expect(Math.max(wmThumb.width, wmThumb.height)).toBeLessThanOrEqual(SIZES.thumb);
    expect(d.width).toBeGreaterThan(0);
    expect(d.faceInput.length).toBeGreaterThan(0);
  });

  it('filigranlı kopya, filigransız kopyadan görsel olarak farklıdır (FR-18)', async () => {
    const d = await derivatives(photo, 'Test Stüdyo');
    const size = await sharp(d.wmThumb).metadata();
    const plain = await sharp(photo).rotate().resize(size.width, size.height).raw().toBuffer();
    const marked = await sharp(d.wmThumb).raw().toBuffer();
    let diff = 0;
    for (let i = 0; i < plain.length; i++) diff += Math.abs(plain[i] - marked[i]);
    expect(diff / plain.length).toBeGreaterThan(3); // ortalama piksel farkı: yazı deseni gerçekten basılmış
  });

  it('stüdyo adındaki özel karakterler SVG’yi bozmaz (XSS / enjeksiyon)', () => {
    const svg = watermarkSvg(100, 100, 'A&B <script>"x"</script>').toString();
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('A&amp;B &lt;script&gt;');
  });
});
