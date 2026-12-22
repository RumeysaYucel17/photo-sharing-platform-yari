// #region ETHICS - MASKELEME: e-posta, telefon ve kimlik no yıldızlama
/**
 * Kişisel veri maskeleme (KVKK): e-posta, telefon ve kimlik numaraları loglarda ve listelerde açık görünmez.
 *  - maskEmail / maskPhone : tek bir alanı yıldızlar (panel listeleri)
 *  - maskText              : serbest metnin içindeki kişisel verileri ve gizli anahtarları yıldızlar (loglar)
 */

/** ayse.yilmaz@gmail.com -> a***@gmail.com */
export function maskEmail(email) {
  if (!email) return '';
  const [user, domain] = String(email).split('@');
  return domain ? `${user.slice(0, 1)}***@${domain}` : '***';
}

/** +905321234567 -> *** *** ** 67 */
export function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  return digits.length < 4 ? '***' : `*** *** ** ${digits.slice(-2)}`;
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const PHONE = /(?<![\w-])(?:\+?90[ ]?|0)?5\d{2}[ ]?\d{3}[ ]?\d{2}[ ]?\d{2}(?![\w-])/g; // Türkiye cep telefonu
const ID_NUMBER = /(?<![\w-])\d{10,11}(?![\w-])/g; // VKN (10 hane) ve T.C. kimlik no (11 hane)
const SECRET_PARAM = /([?&](?:token|key|sig)=)[^&\s"']+/gi; // adres çubuğundaki oturum anahtarları

/** Log satırındaki e-posta, telefon, kimlik no ve anahtarları yıldızlar. */
export function maskText(text) {
  return String(text ?? '')
    .replace(SECRET_PARAM, '$1***')
    .replace(EMAIL, (m) => maskEmail(m))
    .replace(PHONE, (m) => maskPhone(m))
    .replace(ID_NUMBER, '***');
}
// #endregion
