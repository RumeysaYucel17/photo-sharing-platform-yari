/**
 * Karemde ana sayfası.
 * Tasarım: unslop (Damir Sokolovsky, CC BY 4.0, https://github.com/heydamir/unslop) kurallarıyla elden geçirildi.
 *   Ürün      Düğün fotoğrafçısının çektiği kareyi saniyeler içinde misafire ulaştırıp satmasını sağlar
 *   Karakter  sıcak, özenli, sakin
 *   Dünya     düğün masası, mum ışığı, krem davetiye kâğıdı
 *   Anlar     hero'daki gerçek düğün sahnesi + canlı telefon; masadaki QR kartı
 *   İmza      "Masa 12" etiketi: masa numarası, ürünün her yerinde aynı küçük etiketle görünür
 * Görseller Unsplash Lisansı ile kullanılır (public/img/landing/KAYNAKLAR.md); gerçek müşteri fotoğrafı değildir.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { auth, customerAuth } from '../api.js';
import { Logo, TourButton } from '../components/ui.jsx';
import { useTour } from '../tour.js';
import { LegalLinks } from './Legal.jsx';
import { company } from '../legal/company.js';
import './landing.css';

const TOUR = [
  {
    title: 'Karemde',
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
  { element: '[data-tour="hero-start"]', title: 'Hesap açın', text: 'Stüdyo hesabı açmak bir dakika sürer.' },
  {
    element: '#nasil',
    title: 'Nasıl çalışır?',
    text: 'Misafir QR kodu okutur, selfie çeker ve yalnızca kendi fotoğraflarını görür; hesap açması gerekmez.',
    side: 'top',
  },
];

const img = (name) => `/img/landing/${name}.webp`;

// ---------------------------------------------------------------- tek ikon seti (çizgi, 1.5)
const I = {
  camera: 'M4 8h3l2-3h6l2 3h3v11H4z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  qr: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2v2h-2z M18 14h2v6h-4v-2h2z M14 18h2v2h-2z',
  face: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M9 10h.01 M15 10h.01 M8.5 14.5c1.8 1.6 5.2 1.6 7 0',
  card: 'M3 6h18v12H3z M3 10h18 M7 15h3',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 20h16',
  zip: 'M6 3h9l3 3v15H6z M11 3v2 M11 7v2 M11 11v2 M10 15h2v3h-2z',
  check: 'M5 12l4 4 10-10',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
};
function Icon({ name, size = 18 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={I[name]} />
    </svg>
  );
}

/** İmza detayı: masa numarası etiketi */
const TableTag = ({ n = 12 }) => <span className="lp-tag">Masa {n}</span>;

// ---------------------------------------------------------------- canlı telefon: kareler sırayla gelir (ürünün kendisini anlatır)
const SHOTS = ['kiss', 'couple', 'toast', 'dance', 'hands', 'walk'];
function LivePhone() {
  const [count, setCount] = useState(SHOTS.length);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    let n = 2;
    setCount(n);
    const t = setInterval(() => {
      n = n >= SHOTS.length ? 2 : n + 1;
      setCount(n);
    }, 1600);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="lp-phone" aria-label="Misafirin telefonundaki galeri önizlemesi">
      <div className="lp-screen">
        <div className="lp-app-head">
          <div>
            <div className="lp-app-title">Ayşe &amp; Mehmet</div>
            <div className="lp-app-sub">
              <span className="lp-live" /> Canlı · {count * 2 + 2} fotoğrafınız var
            </div>
          </div>
          <TableTag />
        </div>
        <div className="lp-grid">
          {SHOTS.map((n, i) => (
            <div key={n} className={`lp-shot ${i < count ? 'on' : ''}`}>
              <img src={img(n)} alt="" loading={i < 2 ? 'eager' : 'lazy'} />
              <span className="lp-wm">Önizleme</span>
            </div>
          ))}
        </div>
        <div className="lp-buy">
          <span>3 fotoğraf</span>
          <b>450 ₺</b>
        </div>
      </div>
    </div>
  );
}

const STEPS = [
  ['camera', 'Çekin', 'Makineden karta düşen her kare, laptoptaki yükleyiciyle kendiliğinden gönderilir'],
  ['upload', 'Saniyede yayında', 'Önce hafif bir önizleme gider; fotoğraf ortalama 2 saniyede sitede olur'],
  ['qr', 'Misafir QR okutur', 'Masadaki kartı telefonuyla okutur, uygulama indirmez'],
  ['face', 'Kendini bulur', 'Açık rıza verip selfie çeker; yalnızca içinde olduğu kareleri görür'],
  ['card', 'Satın alır', 'Filigranlı önizlemeyi beğenir, size öder; onayladığınız an temiz hâlini indirir'],
];

const AUDIENCE = {
  studio: {
    img: 'camera',
    label: 'Fotoğrafçı',
    title: 'Baskı masrafı yok, satış var',
    points: [
      'Satışlar, tekrar çekim istekleri ve misafir sayısı panelde anında',
      'Yazdırılabilir QR masa kartları, her kart kendi masasını bilir',
      'Net kazanç, platform payı düşülmüş olarak hazır',
      'Albüm seçimini liste olarak alın, mesajlarda numara aramayın',
    ],
    cta: ['/studyo/kayit', 'Stüdyo hesabı açın'],
  },
  guest: {
    img: 'toast',
    label: 'Misafir',
    title: 'Kendi fotoğrafların, saniyeler içinde',
    points: [
      'Uygulama yok: QR okut, selfie çek, gör',
      'Yalnızca senin olduğun kareler, filigranlı önizleme',
      'Beğenmediysen tek dokunuşla tekrar çekim iste',
      'Selfie saklanmaz; yüz verini istediğin an silersin',
    ],
    cta: ['#nasil', 'Nasıl çalıştığını görün'],
  },
  couple: {
    img: 'couple',
    label: 'Gelin ve damat',
    title: 'Düğün albümü tek ekranda',
    points: [
      'Müşteri hesabınızda bütün galerileriniz bir arada',
      'Filigransız tüm fotoğraflar, tek dosya olarak indirme',
      'Albüme basılacakları kalple seçin, sınır kontrolü kendiliğinden',
      'Onayladığınızda fotoğrafçınıza anında bildirim',
    ],
    cta: ['/musteri/kayit', 'Müşteri hesabı açın'],
  },
};

const FEATURES = [
  ['upload', 'Önce önizleme', 'Salonun interneti yavaş olsa da fotoğraf beklemeden yayında; orijinaller arkadan gider'],
  ['face', 'Yüz tanıma', 'Selfie ile eşleştirme platformun kendi sunucusunda yapılır; size yalnızca eşleşen fotoğraflar gösterilir'],
  ['bell', 'Anlık bildirim', 'Tekrar çekim ve satış bildirimleri sesli olarak telefonunuzda'],
  ['heart', 'Albüm seçimi', 'Gelin ve damat sitede seçer, onaylar, kilitler'],
  ['zip', 'Toplu teslim', 'Tüm fotoğraflar ya da albüm seçimi tek dosyada'],
  ['shield', 'KVKK', 'Açık rıza, selfie saklamama, süre dolunca kendiliğinden silme'],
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
    'Selfie hiçbir yere kaydedilmez, yalnızca bellekte işlenir. Yüz izi açık rızayla ve yalnızca o etkinlik için tutulur; misafir istediği an silebilir, etkinlikten en geç 90 gün sonra kendiliğinden silinir.',
  ],
  [
    'Fotoğraflar ne kadar saklanır?',
    'Süreyi fotoğrafçı her etkinlik için seçer: 3 ay, 6 ay, 1 yıl ya da 2 yıl. Bu süre boyunca çift galeriye girip fotoğrafları görür ve hepsini tek seferde indirebilir. Misafirlerin yüz verileri ise galeri açık kalsa da 90 günde silinir.',
  ],
  [
    'Ödemeyi kim alıyor?',
    'Satıcı fotoğrafçıdır ve ödemeyi doğrudan o alır: elden ya da IBAN’ına. Karemde paraya dokunmaz, satıştan pay almaz. Fotoğrafçı ödemeyi panelden onaylayınca fotoğraflar indirmeye açılır. Misafir sipariş vermeden önce ön bilgilendirme formunu ve mesafeli satış sözleşmesini onaylar.',
  ],
  [
    'Misafir satın aldığı fotoğrafı iade edebilir mi?',
    'Anında teslim edilen dijital içerikte cayma hakkı yoktur ve misafir bunu ödeme ekranında onaylar. Dosya açılmıyor ya da eksikse ücret iade edilir.',
  ],
  ['Salonda internet zayıfsa?', 'Yükleyici kuyruğa alır, bağlantı gelince kaldığı yerden devam eder; aynı fotoğrafı iki kez yüklemez.'],
];

export default function Landing() {
  const loggedIn = !!auth.token;
  const customer = !!customerAuth.token;
  const startTour = useTour('landing', TOUR);
  const [aud, setAud] = useState('studio');
  const a = AUDIENCE[aud];
  const startTo = loggedIn ? '/panel' : '/studyo/kayit';

  return (
    <div className="lp">
      <header className="lp-top">
        <div className="lp-container lp-top-in">
          <Logo />
          <nav className="lp-nav" aria-label="Sayfa bölümleri">
            <a href="#nasil">Nasıl çalışır</a>
            <a href="#kimler">Kimler için</a>
            <a href="#fiyat">Fiyatlar</a>
            <a href="#sss">Sorular</a>
          </nav>
          <div className="lp-top-actions">
            <Link className="lp-textlink" to={customer ? '/musteri' : '/musteri/giris'} data-tour="customer-login">
              {customer ? 'Galerilerim' : 'Müşteri girişi'}
            </Link>
            <Link className="lp-textlink" to={loggedIn ? '/panel' : '/studyo/giris'} data-tour="studio-login">
              {loggedIn ? 'Panelim' : 'Stüdyo girişi'}
            </Link>
            <Link className="lp-btn lp-btn-primary lp-btn-sm" to={startTo}>
              Hesap açın
            </Link>
          </div>
        </div>
      </header>

      {/* ------------------------------------------------ hero: gerçek bir düğün masası sahnesi + ürünün kendisi */}
      <section className="lp-hero">
        <img className="lp-hero-bg" src={img('glasses')} alt="" fetchPriority="high" width="1200" height="800" />
        <div className="lp-container lp-hero-in">
          <div className="lp-hero-text">
            <h1>Düğünde çekilen fotoğraf, iki saniyede misafirin telefonunda</h1>
            <p className="lp-lead">
              Misafir masadaki karekodu okutur, selfie çeker ve yalnızca kendi fotoğraflarını görür. Beğendiğini satın alır. Siz de baskı
              masrafı yerine satış geliri görürsünüz.
            </p>
            <div className="lp-cta">
              <Link className="lp-btn lp-btn-primary lp-btn-lg" to={startTo} data-tour="hero-start">
                Stüdyo hesabı açın
              </Link>
              <a className="lp-btn lp-btn-quiet lp-btn-lg" href="#nasil">
                Nasıl çalışır
              </a>
            </div>
          </div>
          <LivePhone />
        </div>
      </section>

      {/* ------------------------------------------------ rakamlar */}
      <section className="lp-container lp-facts" aria-label="Rakamlarla">
        <div>
          <b>2 sn</b>
          <span>çekimden misafirin ekranına, ortalama</span>
        </div>
        <div>
          <b>0 ₺</b>
          <span>baskı ve kâğıt masrafı</span>
        </div>
        <div>
          <b>%100</b>
          <span>satış gelirinin fotoğrafçıya kalan payı</span>
        </div>
      </section>

      {/* ------------------------------------------------ nasıl çalışır */}
      <section id="nasil" className="lp-section">
        <div className="lp-container">
          <div className="lp-head">
            <h2>Düğün gecesi, beş adımda</h2>
            <p>Fotoğrafçının iş akışı değişmez; sistem arka planda çalışır.</p>
          </div>
          <ol className="lp-steps">
            {STEPS.map(([ic, t, d], i) => (
              <li key={t}>
                <span className="lp-step-no">{i + 1}</span>
                <span className="lp-step-ic">
                  <Icon name={ic} />
                </span>
                <h3>{t}</h3>
                <p>{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------ masadaki QR kart */}
      <section className="lp-section lp-tint">
        <div className="lp-container lp-split">
          <div className="lp-qr-scene" style={{ backgroundImage: `url(${img('table')})` }}>
            <div className="lp-tent" aria-label="Örnek QR masa kartı">
              <span className="lp-tent-kicker">Ayşe &amp; Mehmet · 14 Haziran</span>
              <div className="lp-tent-qr">
                <QRCodeSVG value={`${window.location.origin}/#nasil`} size={128} bgColor="#ffffff" fgColor="#1f1b16" level="M" />
              </div>
              <TableTag />
              <small>Okutun, selfie çekin, fotoğraflarınızı bulun</small>
            </div>
          </div>
          <div>
            <h2>Her masaya bir karekod, her misafire kendi galerisi</h2>
            <p className="lp-body">
              Kartları panelden yazdırın. Her kart kendi masasını bilir; tekrar çekim isteği geldiğinde hangi masaya gideceğinizi
              görürsünüz. Soldaki örnek kodu telefonunuzla okutabilirsiniz.
            </p>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ misafirin gördüğü */}
      <section className="lp-section">
        <div className="lp-container">
          <div className="lp-head">
            <h2>Filigranlı önizleme, tek dokunuşla satın alma</h2>
            <p>Misafir yalnızca içinde olduğu kareleri görür ve beğendiğini sepete ekler. Görseller örnektir.</p>
          </div>
          <div className="lp-gallery">
            {['couple', 'dance', 'glasses', 'kiss', 'room', 'toast'].map((n, i) => (
              <figure key={n} className={`lp-gal g${i}`}>
                <img src={img(n)} alt="" loading="lazy" />
                <span className="lp-wm lp-wm-lg">Önizleme</span>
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
        <div className="lp-container lp-split">
          <div>
            <h2>Herkes kazanır</h2>
            <div className="lp-tabs" role="tablist" aria-label="Kimler için">
              {Object.entries(AUDIENCE).map(([k, v]) => (
                <button key={k} role="tab" aria-selected={aud === k} className={aud === k ? 'on' : ''} onClick={() => setAud(k)}>
                  {v.label}
                </button>
              ))}
            </div>
            <h3 className="lp-aud-title">{a.title}</h3>
            <ul className="lp-checks">
              {a.points.map((p) => (
                <li key={p}>
                  <Icon name="check" size={16} />
                  {p}
                </li>
              ))}
            </ul>
            {a.cta[0].startsWith('#') ? (
              <a className="lp-btn lp-btn-light" href={a.cta[0]}>
                {a.cta[1]}
              </a>
            ) : (
              <Link className="lp-btn lp-btn-light" to={a.cta[0]}>
                {a.cta[1]}
              </Link>
            )}
          </div>
          <img className="lp-aud-img" src={img(a.img)} alt="" loading="lazy" key={a.img} />
        </div>
      </section>

      {/* ------------------------------------------------ özellikler */}
      <section className="lp-section">
        <div className="lp-container">
          <div className="lp-head">
            <h2>Bir düğün için gereken her şey</h2>
          </div>
          <div className="lp-features">
            {FEATURES.map(([ic, t, d]) => (
              <div key={t} className="lp-feature">
                <span className="lp-feature-ic">
                  <Icon name={ic} />
                </span>
                <div>
                  <h3>{t}</h3>
                  <p>{d}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ fiyatlar */}
      <section id="fiyat" className="lp-section lp-tint">
        <div className="lp-container">
          <div className="lp-head">
            <h2>Masraf değil, gelir</h2>
            <p>
              Misafire satışta önerilen fiyat fotoğraf başına 150 ₺; fiyatı siz belirlersiniz, satıştan pay almayız. Üçer fotoğraf alan dört
              misafir, Profesyonel planın aylık ücretini karşılar.
            </p>
          </div>
          <div className="lp-plans">
            {PLANS.map(([name, price, quota, items, featured]) => (
              <div key={name} className={`lp-plan ${featured ? 'featured' : ''}`}>
                <div className="lp-plan-head">
                  <h3>{name}</h3>
                  {featured && <span className="lp-plan-note">Önerilen</span>}
                </div>
                <div className="lp-price">
                  {price.toLocaleString('tr-TR')} ₺<small> / ay</small>
                </div>
                <div className="lp-quota">{quota} depolama</div>
                <ul>
                  {items.map((it) => (
                    <li key={it}>
                      <Icon name="check" size={16} /> {it}
                    </li>
                  ))}
                </ul>
                <Link className={`lp-btn ${featured ? 'lp-btn-primary' : 'lp-btn-quiet'}`} to={startTo}>
                  Bu planla başlayın
                </Link>
              </div>
            ))}
          </div>
          <p className="lp-fine">
            {company.pilot
              ? 'Pilot döneminde stüdyo hesapları ücretsizdir; yukarıdaki fiyatlar pilottan sonra geçerli olacak fiyatlardır ve geçişten en az 30 gün önce bildirilir.'
              : 'Planınızı dilediğiniz zaman panelden değiştirebilirsiniz; depolama kotası hemen güncellenir.'}
          </p>
        </div>
      </section>

      {/* ------------------------------------------------ sorular */}
      <section id="sss" className="lp-section">
        <div className="lp-container lp-faq-wrap">
          <div className="lp-head left">
            <h2>Sık sorulan sorular</h2>
          </div>
          <div className="lp-faq">
            {FAQ.map(([q, ans]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{ans}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ son çağrı */}
      <section className="lp-container lp-final">
        <div>
          <h2>Bir sonraki düğününüzde deneyin</h2>
          <p>Hesap açmak bir dakika sürer. İlk etkinliğinizi kurun, QR kartlarınızı yazdırın.</p>
        </div>
        <div className="lp-cta">
          <Link className="lp-btn lp-btn-light lp-btn-lg" to={startTo}>
            Stüdyo hesabı açın
          </Link>
          <Link className="lp-btn lp-btn-ghost-dark lp-btn-lg" to="/musteri/giris">
            Galerime gir
          </Link>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-in">
          <div className="lp-footer-brand">
            <Logo />
            <p>Düğün fotoğrafı, anında misafirde</p>
          </div>
          <div className="lp-footer-cols">
            <div>
              <b>Ürün</b>
              <a href="#nasil">Nasıl çalışır</a>
              <a href="#fiyat">Fiyatlar</a>
              <a href="#sss">Sorular</a>
            </div>
            <div>
              <b>Hesap</b>
              <Link to="/studyo/giris">Stüdyo girişi</Link>
              <Link to="/musteri/giris">Müşteri girişi</Link>
              <Link to="/studyo/kayit">Stüdyo hesabı açın</Link>
            </div>
            <div>
              <b>Yasal</b>
              <LegalLinks className="lp-footer-legal" />
            </div>
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <span>© {new Date().getFullYear()} Karemde · Harun Can Eliaçık ve Rümeysa Yücel. Tüm hakları saklıdır.</span>
          <span>
            Tanıtım fotoğrafları{' '}
            <a href="https://unsplash.com/license" target="_blank" rel="noreferrer">
              Unsplash Lisansı
            </a>{' '}
            ile kullanılmıştır
          </span>
        </div>
      </footer>
      <TourButton onClick={startTour} />
    </div>
  );
}
