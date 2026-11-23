import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { auth, customerAuth } from '../api.js';
import { Logo, TourButton } from '../components/ui.jsx';
import { useTour } from '../tour.js';
import './landing.css';

const TOUR = [
  {
    title: 'Fotoğraf Paylaşım Platformu',
    text: 'Düğünde çekilen fotoğraflar saniyeler içinde misafirlere ulaşır; sonra gelin ve damada galeri olarak teslim edilir. Kısa bir tur yapalım.',
  },
  {
    element: '[data-tour="studio-login"]',
    title: 'Stüdyo girişi',
    text: 'Fotoğrafçılar ve platform yöneticisi buradan girer.',
    align: 'end',
  },
  {
    element: '[data-tour="customer-login"]',
    title: 'Müşteri girişi',
    text: 'Gelin ve damat kendi hesabıyla buradan girer ve galerilerini tek yerde görür.',
    align: 'end',
  },
  { element: '[data-tour="hero-start"]', title: 'Hemen başlayın', text: 'Stüdyo hesabı açmak bir dakika sürer.' },
  {
    element: '#nasil',
    title: 'Nasıl çalışır?',
    text: 'Misafir QR kodu okutur, selfie çeker ve yalnızca kendi fotoğraflarını görür; hesap açması gerekmez.',
    side: 'top',
  },
];

// ---------------------------------------------------------------- küçük ikonlar (satır içi SVG, dış kaynak yok)
const I = {
  camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  qr: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2v2h-2z M18 14h2v6h-4v-2h2z M14 18h2v2h-2z',
  face: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M9 10h.01 M15 10h.01 M8.5 14.5c1.8 1.6 5.2 1.6 7 0',
  card: 'M3 6h18v12H3z M3 10h18 M7 15h3',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z',
  zip: 'M6 3h9l3 3v15H6z M11 3v2 M11 7v2 M11 11v2 M10 15h2v3h-2z',
  chart: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 20h16',
  check: 'M5 12l4 4 10-10',
};
function Icon({ name, size = 22 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={I[name]} />
    </svg>
  );
}

// ---------------------------------------------------------------- kaydırınca beliren bölümler
function useReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.lp-reveal');
    if (!('IntersectionObserver' in window)) {
      els.forEach((e) => e.classList.add('in'));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((en) => en.isIntersecting && (en.target.classList.add('in'), io.unobserve(en.target))),
      { threshold: 0.15 },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

// ---------------------------------------------------------------- canlı telefon: fotoğraflar sırayla düşer
// Görseller Unsplash Lisansı ile ücretsiz kullanılabilen tanıtım fotoğraflarıdır (https://unsplash.com/license).
// Gerçek müşteri fotoğrafı değildir.
const ph = (id, w = 600) => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=70`;
const P = {
  couple: '1519741497674-611481863552',
  kiss: '1583939003579-730e3918a45a',
  dance: '1648154164366-d067faecdc51',
  toast: '1527529482837-4698179dc6ce',
  hands: '1519741196428-6a2175fa2557',
  walk: '1600164913117-2125c1f60b01',
  camera: '1611550287705-7ff8b459c8eb',
  table: '1511795409834-ef04bbd61622',
  glasses: '1519225421980-715cb0215aed',
  room: '1503525443530-339273ca8a86',
};
const SHOTS = [P.kiss, P.couple, P.toast, P.dance, P.hands, P.walk];
function LivePhone() {
  const [count, setCount] = useState(2);
  const [toast, setToast] = useState(false);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setCount(SHOTS.length);
      return undefined;
    }
    let n = 2;
    const t = setInterval(() => {
      n = n >= SHOTS.length ? 2 : n + 1;
      setCount(n);
      setToast(n === 4);
    }, 1400);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="lp-phone-wrap" aria-hidden>
      <div className="lp-glow" />
      <div className="lp-phone">
        <div className="lp-notch" />
        <div className="lp-screen">
          <div className="lp-app-head">
            <span className="lp-live">
              <i /> CANLI
            </span>
            <div className="lp-app-title">Ayşe &amp; Mehmet</div>
            <div className="lp-app-sub">Masa 12 · 14 fotoğrafınız var</div>
          </div>
          <div className="lp-grid">
            {SHOTS.map((id, i) => (
              <div key={id} className={`lp-shot ${i < count ? 'on' : ''}`} style={{ transitionDelay: `${i * 40}ms` }}>
                <img src={ph(id, 300)} alt="" loading="lazy" />
                <span className="lp-wm">ÖNİZLEME</span>
                {i === count - 1 && <span className="lp-new">Yeni</span>}
              </div>
            ))}
          </div>
          <div className="lp-buy">3 fotoğraf · 450 ₺</div>
        </div>
      </div>
      <div className={`lp-toast ${toast ? 'on' : ''}`}>
        <span className="lp-toast-ic">
          <Icon name="bell" size={16} />
        </span>
        <div>
          <b>Masa 12 tekrar çekim istiyor</b>
          <small>Fotoğrafçının telefonuna anında</small>
        </div>
      </div>
      <div className="lp-chip lp-chip-1">
        <Icon name="face" size={16} /> Yüz eşleşti · %97
      </div>
      <div className="lp-chip lp-chip-2">
        <Icon name="bolt" size={16} /> 2 saniyede yayında
      </div>
    </div>
  );
}

const STEPS = [
  ['camera', 'Çekin', 'Makineden karta düşen her kare, laptoptaki yükleyiciyle otomatik gönderilir.'],
  ['bolt', 'Saniyede yayında', 'Önce hafif önizleme gider; fotoğraf ortalama 2 saniyede siteye düşer.'],
  ['qr', 'Misafir QR okutur', 'Masadaki kartı okutur, uygulama indirmez. Açık rıza verip selfie çeker.'],
  ['face', 'Kendini bulur', 'Yüz tanıma, binlerce kare arasından yalnızca onun olduklarını gösterir.'],
  ['card', 'Satın alır', 'Filigranlı önizlemeyi beğenir, iyzico ile öder, temiz halini indirir.'],
];

const AUDIENCE = {
  studio: {
    img: P.camera,
    label: 'Fotoğrafçı',
    title: 'Baskı masrafı yok, satış var',
    points: [
      'Canlı panel: satışlar, tekrar çekim istekleri ve misafir sayısı anlık',
      'Yazdırılabilir QR masa kartları, her kart kendi masasını bilir',
      'Net kazanç, platform payı düşülmüş olarak hazır',
      'Albüm seçimini CSV olarak alın, WhatsApp’ta numara aramayın',
    ],
  },
  guest: {
    img: P.toast,
    label: 'Misafir',
    title: 'Kendi fotoğrafların, saniyeler içinde',
    points: [
      'Uygulama yok: QR okut, selfie çek, gör',
      'Sadece senin olduğun kareler, filigranlı önizleme',
      'Beğenmediysen tek dokunuşla “Tekrar çekilmek istiyorum”',
      'Selfie saklanmaz; yüz verini istediğin an silersin',
    ],
  },
  couple: {
    img: P.couple,
    label: 'Gelin & Damat',
    title: 'Düğün albümü tek ekranda',
    points: [
      'Kendi müşteri hesabınızla tüm galerileriniz bir arada',
      'Filigransız tüm fotoğraflar, tek tıkla zip olarak indirme',
      'Albüme basılacakları kalple seçin, sınır kontrolü otomatik',
      'Onayladığınızda fotoğrafçınıza anında bildirim',
    ],
  },
};

const FEATURES = [
  ['upload', 'Önce önizleme', 'Yavaş salon internetinde bile fotoğraf beklemeden yayında; orijinaller arkadan gider.'],
  ['face', 'Yüz tanıma', 'Selfie ile eşleştirme; başka birinin fotoğrafı size görünmez.'],
  ['bell', 'Anlık bildirim', 'Tekrar çekim ve satış bildirimleri ses ve titreşimle telefonunuzda.'],
  ['heart', 'Albüm seçimi', 'Gelin ve damat sitede seçer, onaylar, kilitler.'],
  ['zip', 'Toplu teslim', 'Tüm fotoğraflar ya da albüm seçimi tek zip dosyası.'],
  ['shield', 'KVKK uyumlu', 'Açık rıza, selfie saklamama, süre dolunca otomatik silme.'],
];

const PLANS = [
  ['Başlangıç', 749, '100 GB', ['Sınırsız etkinlik', 'QR masa kartları', 'Yüz tanıma ve satış']],
  ['Profesyonel', 1499, '500 GB', ['Başlangıç’taki her şey', 'Canlı yükleyici', 'Öncelikli işleme'], true],
  ['Stüdyo', 2999, '2 TB', ['Profesyonel’deki her şey', 'Birden çok çekim ekibi', 'Yüksek kota']],
];

const FAQ = [
  ['Misafirlerin uygulama indirmesi gerekiyor mu?', 'Hayır. Masadaki QR kod tarayıcıda açılır; selfie de tarayıcıdan çekilir.'],
  [
    'Selfie ve yüz verisi ne oluyor?',
    'Selfie hiçbir yere kaydedilmez, yalnızca bellekte işlenir. Yüz izi açık rızayla, etkinlik süresince tutulur; misafir istediği an silebilir.',
  ],
  ['Ödeme nasıl alınıyor?', 'iyzico ile. Kart bilgisi platforma hiç gelmez; ödeme doğrulanmadan indirme açılmaz.'],
  ['Salonda internet zayıfsa?', 'Yükleyici kuyruğa alır, bağlantı gelince kaldığı yerden devam eder; aynı fotoğrafı iki kez yüklemez.'],
];

export default function Landing() {
  const loggedIn = !!auth.token;
  const customer = !!customerAuth.token;
  const startTour = useTour('landing', TOUR);
  const [aud, setAud] = useState('studio');
  const [scrolled, setScrolled] = useState(false);
  const top = useRef(null);
  useReveal();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const a = AUDIENCE[aud];

  return (
    <div className="lp">
      <header className={`lp-top ${scrolled ? 'scrolled' : ''}`} ref={top}>
        <div className="lp-container lp-top-in">
          <Logo />
          <nav className="lp-nav">
            <a href="#nasil">Nasıl çalışır</a>
            <a href="#kimler">Kimler için</a>
            <a href="#fiyat">Fiyatlar</a>
            <a href="#sss">SSS</a>
          </nav>
          <div className="row">
            <Link className="btn ghost sm" to={customer ? '/musteri' : '/musteri/giris'} data-tour="customer-login">
              {customer ? 'Galerilerim' : 'Müşteri girişi'}
            </Link>
            <Link className="btn primary sm" to={loggedIn ? '/panel' : '/studyo/giris'} data-tour="studio-login">
              {loggedIn ? 'Stüdyo panelim' : 'Stüdyo girişi'}
            </Link>
          </div>
        </div>
      </header>

      {/* ------------------------------------------------ hero */}
      <section className="lp-hero">
        <div className="lp-bg" aria-hidden>
          <span className="lp-blob b1" />
          <span className="lp-blob b2" />
          <span className="lp-blob b3" />
        </div>
        <div className="lp-container lp-hero-in">
          <div className="lp-hero-text">
            <span className="lp-pill">
              <i /> Düğün ve etkinlik fotoğrafçıları için
            </span>
            <h1>
              Fotoğrafı basmadan <em>satın</em>,
              <br />
              anı kaçmadan teslim edin.
            </h1>
            <p className="lp-lead">
              Çektiğiniz kare saniyeler içinde misafirin telefonunda. QR kodu okutur, selfie çeker, kendi fotoğraflarını bulur, beğendiğini
              satın alır. Beğenmediğini o an tekrar çektirir.
            </p>
            <div className="lp-cta">
              <Link className="btn lp-btn-gold lg" to={loggedIn ? '/panel' : '/studyo/kayit'} data-tour="hero-start">
                Ücretsiz başlayın
              </Link>
              <a className="btn lg lp-btn-ghost" href="#nasil">
                Nasıl çalışır?
              </a>
            </div>
            <ul className="lp-trust">
              <li>
                <Icon name="check" size={16} /> Uygulama gerekmez
              </li>
              <li>
                <Icon name="check" size={16} /> KVKK uyumlu
              </li>
              <li>
                <Icon name="check" size={16} /> iyzico güvencesi
              </li>
            </ul>
          </div>
          <LivePhone />
        </div>
      </section>

      {/* ------------------------------------------------ rakamlar */}
      <section className="lp-container lp-stats lp-reveal">
        <div>
          <b>2 sn</b>
          <span>çekimden misafirin ekranına</span>
        </div>
        <div>
          <b>0 ₺</b>
          <span>baskı ve kâğıt masrafı</span>
        </div>
        <div>
          <b>3 adım</b>
          <span>misafirin fotoğraflarına ulaşması</span>
        </div>
        <div>
          <b>%85</b>
          <span>satış gelirinin fotoğrafçıya kalan payı</span>
        </div>
      </section>

      {/* ------------------------------------------------ nasıl çalışır */}
      <section id="nasil" className="lp-section">
        <div className="lp-container">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker">Nasıl çalışır</span>
            <h2>Düğün gecesi, beş adımda</h2>
            <p>Fotoğrafçının iş akışı değişmez; sistem arka planda çalışır.</p>
          </div>
          <ol className="lp-steps">
            {STEPS.map(([ic, t, d], i) => (
              <li key={t} className="lp-reveal" style={{ transitionDelay: `${i * 80}ms` }}>
                <span className="lp-step-ic">
                  <Icon name={ic} />
                </span>
                <span className="lp-step-no">{String(i + 1).padStart(2, '0')}</span>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------ masadaki QR kart */}
      <section className="lp-section">
        <div className="lp-container lp-qr-in">
          <div className="lp-qr-scene lp-reveal" style={{ backgroundImage: `url(${ph(P.table, 1200)})` }}>
            <div className="lp-tent" aria-label="Örnek QR masa kartı">
              <span className="lp-tent-kicker">Ayşe &amp; Mehmet · 14.06</span>
              <div className="lp-tent-qr">
                <QRCodeSVG value={`${window.location.origin}/#nasil`} size={132} bgColor="#ffffff" fgColor="#16120f" level="M" />
              </div>
              <b>Masa 12</b>
              <small>Okutun, selfie çekin, fotoğraflarınızı bulun</small>
              <span className="lp-tent-demo">örnek kart</span>
            </div>
          </div>
          <div className="lp-reveal">
            <span className="lp-kicker">Masadaki kart</span>
            <h2>Her masaya bir QR, her misafire kendi galerisi</h2>
            <p className="lp-qr-text">
              Panelden kartları tek tıkla yazdırın. Her kart kendi masasını bilir; tekrar çekim isteği geldiğinde hangi masaya gideceğinizi
              görürsünüz. Bu örnek kodu telefonunuzla okutabilirsiniz.
            </p>
            <ul className="lp-trust dark">
              <li>
                <Icon name="check" size={16} /> Yazdırmaya hazır masa kartları
              </li>
              <li>
                <Icon name="check" size={16} /> Masa numarası kodun içinde
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ galeri */}
      <section className="lp-section lp-soft">
        <div className="lp-container">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker">Misafirin gördüğü</span>
            <h2>Filigranlı önizleme, tek dokunuşla satın alma</h2>
            <p>Misafir yalnızca kendi olduğu kareleri görür; beğendiğini sepete ekler. (Örnek görseller.)</p>
          </div>
          <div className="lp-gallery">
            {[P.couple, P.dance, P.glasses, P.kiss, P.room, P.toast].map((id, i) => (
              <figure key={id} className={`lp-gal lp-reveal g${i}`} style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
                <img src={ph(id, 700)} alt="" loading="lazy" />
                <span className="lp-wm big">ÖNİZLEME</span>
                <figcaption>
                  <span>#{1042 + i * 7}</span>
                  <span className="lp-gal-price">150 ₺</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ kimler için */}
      <section id="kimler" className="lp-section lp-dark">
        <div className="lp-container lp-aud">
          <div className="lp-reveal">
            <span className="lp-kicker light">Kimler için</span>
            <h2>Herkes kazanır</h2>
            <div className="lp-tabs" role="tablist">
              {Object.entries(AUDIENCE).map(([k, v]) => (
                <button key={k} role="tab" aria-selected={aud === k} className={aud === k ? 'on' : ''} onClick={() => setAud(k)}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>
          <div className="lp-aud-card lp-reveal" key={aud}>
            <img className="lp-aud-img" src={ph(a.img, 900)} alt="" loading="lazy" />
            <h3>{a.title}</h3>
            <ul>
              {a.points.map((p) => (
                <li key={p}>
                  <span>
                    <Icon name="check" size={16} />
                  </span>
                  {p}
                </li>
              ))}
            </ul>
            <Link className="btn lp-btn-gold" to={aud === 'couple' ? '/musteri/kayit' : aud === 'studio' ? '/studyo/kayit' : '#nasil'}>
              {aud === 'couple' ? 'Müşteri hesabı açın' : aud === 'studio' ? 'Stüdyo hesabı açın' : 'Nasıl çalıştığını görün'}
            </Link>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ özellikler */}
      <section className="lp-section">
        <div className="lp-container">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker">Özellikler</span>
            <h2>Bir düğün için gereken her şey</h2>
          </div>
          <div className="lp-features">
            {FEATURES.map(([ic, t, d], i) => (
              <div key={t} className="lp-feature lp-reveal" style={{ transitionDelay: `${(i % 3) * 80}ms` }}>
                <span className="lp-feature-ic">
                  <Icon name={ic} />
                </span>
                <h3>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ fiyatlar */}
      <section id="fiyat" className="lp-section lp-soft">
        <div className="lp-container">
          <div className="lp-head lp-reveal">
            <span className="lp-kicker">Fiyatlar</span>
            <h2>Masraf değil, gelir</h2>
            <p>
              Misafire satışta fotoğraf başına önerilen fiyat <b>150 ₺</b> (fiyatı siz belirlersiniz, platform payı %15). Üçer fotoğraf alan
              dört misafir, Profesyonel planın aylık ücretini karşılar.
            </p>
          </div>
          <div className="lp-plans">
            {PLANS.map(([name, price, quota, items, featured]) => (
              <div key={name} className={`lp-plan lp-reveal ${featured ? 'featured' : ''}`}>
                {featured && <span className="lp-plan-tag">En çok tercih edilen</span>}
                <h3>{name}</h3>
                <div className="lp-price">
                  {price.toLocaleString('tr-TR')} ₺<small>/ay</small>
                </div>
                <div className="lp-quota">{quota} depolama</div>
                <ul>
                  {items.map((it) => (
                    <li key={it}>
                      <Icon name="check" size={16} /> {it}
                    </li>
                  ))}
                </ul>
                <Link className={`btn block ${featured ? 'lp-btn-gold' : ''}`} to="/studyo/kayit">
                  Başlayın
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ SSS */}
      <section id="sss" className="lp-section">
        <div className="lp-container lp-faq-wrap">
          <div className="lp-head left lp-reveal">
            <span className="lp-kicker">Sık sorulan sorular</span>
            <h2>Aklınızdakiler</h2>
          </div>
          <div className="lp-faq">
            {FAQ.map(([q, ans]) => (
              <details key={q} className="lp-reveal">
                <summary>{q}</summary>
                <p>{ans}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ çağrı */}
      <section className="lp-container lp-final lp-reveal">
        <div>
          <h2>Bir sonraki düğünde deneyin</h2>
          <p>Hesap açmak bir dakika. İlk etkinliğinizi kurun, QR kartlarınızı yazdırın.</p>
        </div>
        <div className="row">
          <Link className="btn lp-btn-gold lg" to="/studyo/kayit">
            Stüdyo hesabı açın
          </Link>
          <Link className="btn lg lp-btn-light" to="/musteri/giris">
            Galerime gir
          </Link>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-in">
          <Logo />
          <div className="small muted">
            Yazılım Mühendisliği dönem projesi · Sivas Bilim ve Teknoloji Üniversitesi
            <br />
            Tanıtım fotoğrafları:{' '}
            <a href="https://unsplash.com/license" target="_blank" rel="noreferrer">
              Unsplash Lisansı
            </a>
          </div>
          <div className="row small">
            <Link to="/studyo/giris">Stüdyo</Link>
            <Link to="/musteri/giris">Müşteri</Link>
            <a href="#sss">SSS</a>
          </div>
        </div>
      </footer>
      <TourButton onClick={startTour} />
    </div>
  );
}
