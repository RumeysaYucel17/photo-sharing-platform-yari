/**
 * Çerez bildirimi. Anıkare reklam, analitik veya takip çerezi kullanmaz; yalnızca hizmetin çalışması için
 * zorunlu yerel depolama (oturum, sepet) vardır. KVKK'nın çerez rehberine göre zorunlu çerezler için açık rıza
 * gerekmez, ama bilgilendirme gerekir. Bu yüzden "kabul et / reddet" yerine tek seferlik bilgilendirme gösterilir.
 * İleride analitik eklenirse buraya önceden işaretlenmemiş bir onay seçeneği eklenmeli ve araç onaydan önce yüklenmemelidir.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';

const KEY = 'ak_cookie_notice';

export default function CookieNotice() {
  const [open, setOpen] = useState(() => {
    try {
      return !navigator.webdriver && localStorage.getItem(KEY) !== '1';
    } catch {
      return false;
    }
  });
  if (!open) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* gizli sekme */
    }
    setOpen(false);
  };
  return (
    <div className="cookie-notice" role="region" aria-label="Çerez bildirimi">
      <p>
        Reklam veya takip çerezi kullanmıyoruz. Yalnızca oturumunuzun ve sepetinizin çalışması için tarayıcınızda zorunlu bilgiler
        tutuyoruz. <Link to="/yasal/gizlilik">Gizlilik ve çerez politikası</Link>
      </p>
      <button className="btn sm primary" onClick={close}>
        Anladım
      </button>
    </div>
  );
}
