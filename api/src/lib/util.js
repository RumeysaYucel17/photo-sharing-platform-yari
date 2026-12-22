import crypto from 'node:crypto';

export const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('base64url');
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

const TR_MAP = { ç: 'c', ğ: 'g', ı: 'i', İ: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', Ö: 'o', Ş: 's', Ü: 'u' };
export function slugify(s) {
  return s
    .replace(/[çğıİöşüÇĞÖŞÜ]/g, (c) => TR_MAP[c])
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

// Para: veritabanında NUMERIC(10,2) TL; hesaplar kuruş cinsinden tam sayıyla yapılır
export const toKurus = (tl) => Math.round(Number(tl) * 100);
export const fromKurus = (k) => Math.round(k) / 100;
export const priceStr = (tl) => Number(tl).toFixed(2);

/** Misafirin ödeme açıklamasına yazacağı kısa sipariş kodu: UUID'nin ilk 8 hanesi, büyük harf */
export const orderCode = (id) => String(id).replace(/-/g, '').slice(0, 8).toUpperCase();

// #region OOP - kalıtım (inheritance): HttpError, Error sınıfından türer
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
// #endregion

export const safeFilename = (name) => (name || 'foto.jpg').replace(/[^\w.\-çğıöşüÇĞİÖŞÜ ]+/g, '_').slice(0, 120);

export function extOf(filename, contentType) {
  const m = /\.([a-z0-9]{2,5})$/i.exec(filename || '');
  if (m) return m[1].toLowerCase();
  if (contentType === 'image/png') return 'png';
  if (contentType === 'image/heic') return 'heic';
  return 'jpg';
}
