import { Link } from 'react-router-dom';
import { auth } from '../api.js';
import { Topbar } from '../components/ui.jsx';

export default function Landing() {
  const loggedIn = !!auth.token;
  return (
    <>
      <Topbar>
        {loggedIn ? (
          <Link className="btn primary sm" to="/panel">
            Panelim
          </Link>
        ) : (
          <>
            <Link className="btn ghost sm" to="/giris">
              Giriş
            </Link>
            <Link className="btn primary sm" to="/kayit">
              Ücretsiz dene
            </Link>
          </>
        )}
      </Topbar>
      <div className="container">
        <section className="hero">
          <div>
            <span className="badge dark">Düğün fotoğrafçıları için</span>
            <h1 style={{ marginTop: 14 }}>Fotoğraf basmadan, masa masa dolaşmadan satın.</h1>
            <p className="lead">
              Çektiğiniz kare saniyeler içinde siteye düşer. Misafir masadaki QR kodu okutur, selfie çeker, kendi fotoğraflarını bulur.
              Beğendiğini satın alır, beğenmediğini o an tekrar çektirir.
            </p>
            <div className="row" style={{ marginTop: 22 }}>
              <Link className="btn primary lg" to={loggedIn ? '/panel' : '/kayit'}>
                Hemen başla
              </Link>
              <a className="btn lg" href="#nasil">
                Nasıl çalışır?
              </a>
            </div>
          </div>
          <div className="phone" aria-hidden>
            <div className="screen">
              <div className="small muted" style={{ textAlign: 'center', letterSpacing: '.12em', fontWeight: 700 }}>
                STÜDYONUZ
              </div>
              <div className="serif" style={{ textAlign: 'center', fontSize: 20 }}>
                Ayşe &amp; Mehmet
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, flex: 1 }}>
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="tile" style={{ opacity: 0.5 + i / 12 }} />
                ))}
              </div>
              <div className="btn primary block sm">3 fotoğraf · 120 ₺</div>
            </div>
          </div>
        </section>

        <section id="nasil" className="features">
          <div className="card">
            <h3>Anında gör, beğenmezsen tekrar çektir</h3>
            <p className="muted">
              Gözü kapalı çıkan fotoğraf satılmaz. Misafir “Tekrar çekilmek istiyorum” der, telefonunuza “Masa 12 tekrar çekim istiyor”
              bildirimi düşer.
            </p>
          </div>
          <div className="card">
            <h3>Platform masraf değil, gelir</h3>
            <p className="muted">Baskı, kağıt, eleman yok. 200 misafirli bir düğünde 10 kişinin fotoğraf alması aylık aboneliği çıkarır.</p>
          </div>
          <div className="card">
            <h3>Tek yerde teslim ve albüm seçimi</h3>
            <p className="muted">
              Düğünden sonra gelin ve damada şifreli galeri. Albüme basılacaklar sitede seçilip onaylanır; WhatsApp’tan numara yazmak yok.
            </p>
          </div>
        </section>

        <section className="card" style={{ marginBottom: 60 }}>
          <h2 className="serif">Düğün gecesi akış</h2>
          <ol className="steps" style={{ padding: 0 }}>
            <li>Laptop’ta yükleyiciyi açarsınız; makineden kartı aktardığınız klasör otomatik izlenir.</li>
            <li>Önce hafif önizlemeler yüklenir, fotoğraf birkaç saniyede misafirin telefonuna düşer. Orijinaller arkadan gelir.</li>
            <li>Misafir QR’ı okutur, açık rıza verip selfie çeker. Yüz tanıma kendi fotoğraflarını bulur.</li>
            <li>Filigranlı önizlemeleri görür, seçer, iyzico ile öder ve temiz halini indirir.</li>
          </ol>
        </section>

        <p className="small muted" style={{ textAlign: 'center', marginBottom: 40 }}>
          Yazılım Mühendisliği dönem projesi · <Link to="/muhendislik">Mühendislik görünümü</Link> (gereksinimler, UML, mimari, CI/CD)
        </p>
      </div>
    </>
  );
}
