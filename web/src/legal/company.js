/**
 * Platform işletmecisinin (Anıkare) resmi bilgileri. Yasal metinlerin tamamı buradan beslenir.
 *
 * Canlıya almadan ÖNCE şirket kurulunca bu değerler derleme ortam değişkenleriyle verilmelidir
 * (web/.env.production veya CI gizli değişkenleri):
 *   VITE_LEGAL_TITLE, VITE_LEGAL_ADDRESS, VITE_LEGAL_TAX_OFFICE, VITE_LEGAL_TAX_ID, VITE_LEGAL_MERSIS,
 *   VITE_LEGAL_EMAIL, VITE_LEGAL_KEP, VITE_LEGAL_PHONE, VITE_LEGAL_HOSTING
 * Değer verilmeyen alan köşeli parantezle görünür; böylece eksik bilgiyle yayına çıkıldığı hemen fark edilir.
 */
const env = import.meta.env;
const v = (k, placeholder) => (env[k] && String(env[k]).trim()) || placeholder;

export const LEGAL_VERSION = '2026-11';
export const LEGAL_UPDATED = '29 Kasım 2026';

export const company = {
  brand: 'Anıkare',
  title: v('VITE_LEGAL_TITLE', '[Şirket unvanı]'),
  address: v('VITE_LEGAL_ADDRESS', '[Açık adres]'),
  taxOffice: v('VITE_LEGAL_TAX_OFFICE', '[Vergi dairesi]'),
  taxId: v('VITE_LEGAL_TAX_ID', '[Vergi kimlik no]'),
  mersis: v('VITE_LEGAL_MERSIS', '[MERSİS no]'),
  email: v('VITE_LEGAL_EMAIL', '[kvkk@alanadiniz]'),
  kep: v('VITE_LEGAL_KEP', '[KEP adresi]'),
  phone: v('VITE_LEGAL_PHONE', '[Telefon]'),
  hosting: v('VITE_LEGAL_HOSTING', '[Barındırma sağlayıcısı ve sunucu ülkesi]'),
  founders: 'Harun Can Eliaçık ve Rümeysa Yücel',
};

/** Bilgilerin hepsi girilmiş mi? (Eksikse yönetici panelinde uyarı göstermek için) */
export const companyComplete = !Object.values(company).some((x) => typeof x === 'string' && x.startsWith('['));
