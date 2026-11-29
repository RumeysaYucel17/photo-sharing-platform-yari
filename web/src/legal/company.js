/**
 * Platform işletmecisinin (Anıkare) resmi bilgileri. Yasal metinlerin tamamı buradan beslenir.
 *
 * Canlıya almadan ÖNCE şirket kurulunca bu değerler derleme ortam değişkenleriyle verilmelidir
 * (web/.env.production veya CI gizli değişkenleri):
 *   VITE_LEGAL_TITLE, VITE_LEGAL_ADDRESS, VITE_LEGAL_TAX_OFFICE, VITE_LEGAL_TAX_ID, VITE_LEGAL_MERSIS,
 *   VITE_LEGAL_EMAIL, VITE_LEGAL_KEP, VITE_LEGAL_PHONE, VITE_LEGAL_HOSTING
 * Değer verilmeyen zorunlu alan köşeli parantezle görünür; böylece eksik bilgiyle yayına çıkıldığı hemen fark edilir.
 *
 * Şirket kurulmadan (pilot dönemde) VITE_LEGAL_TITLE boş bırakılır: işletmeci kurucular, gerçek kişi olarak görünür.
 * Vergi dairesi, vergi no, MERSİS ve KEP o zaman metinlerde hiç yazılmaz. Adres, e-posta ve barındırma yine zorunludur.
 * VITE_PILOT=1 ana sayfada ve kullanım koşullarında ücretsiz pilot bilgisini gösterir.
 */
const env = import.meta.env;
const v = (k, placeholder = '') => (env[k] && String(env[k]).trim()) || placeholder;
const FOUNDERS = 'Harun Can Eliaçık ve Rümeysa Yücel';

export const LEGAL_VERSION = '2026-11';
export const LEGAL_UPDATED = '29 Kasım 2026';

export const company = {
  brand: 'Anıkare',
  // Şirket yoksa işletmeci kuruculardır (gerçek kişiler)
  title: v('VITE_LEGAL_TITLE', `${FOUNDERS} (gerçek kişiler)`),
  isCompany: !!v('VITE_LEGAL_TITLE'),
  address: v('VITE_LEGAL_ADDRESS', '[Açık adres]'),
  taxOffice: v('VITE_LEGAL_TAX_OFFICE'),
  taxId: v('VITE_LEGAL_TAX_ID'),
  mersis: v('VITE_LEGAL_MERSIS'),
  email: v('VITE_LEGAL_EMAIL', '[kvkk@alanadiniz]'),
  kep: v('VITE_LEGAL_KEP'),
  phone: v('VITE_LEGAL_PHONE'),
  hosting: v('VITE_LEGAL_HOSTING', '[Barındırma sağlayıcısı ve sunucu ülkesi]'),
  founders: FOUNDERS,
  pilot: v('VITE_PILOT') === '1',
};

/** Bilgilerin hepsi girilmiş mi? (Eksikse yönetici panelinde uyarı göstermek için) */
export const companyComplete = !Object.values(company).some((x) => typeof x === 'string' && x.startsWith('['));
