/**
 * Müşteri paneli (/musteri) - FR-25, FR-26
 * Gelin & damat galerilerini hesabında toplar: etkinlik kodu + galeri şifresiyle bir kez bağlar,
 * sonra şifre girmeden açar. Hesabını istediği an silebilir (KVKK).
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { capi, customerAuth, dateTr, store } from '../../api.js';
import { ErrorBox, Spinner, Topbar, TourButton, useLoad, useToasts } from '../../components/ui.jsx';
import { useTour } from '../../tour.js';

const TOUR = [
  { title: 'Müşteri paneli', text: 'Fotoğrafçınızın size teslim ettiği tüm galeriler burada toplanır.' },
  {
    element: '[data-tour="link-form"]',
    title: 'Galeri ekleyin',
    text: 'Fotoğrafçınızın gönderdiği galeri bağlantısını (ya da etkinlik kodunu) ve galeri şifresini bir kez girin. Galeri hesabınıza bağlanır.',
  },
  {
    element: '[data-tour="gallery-list"]',
    title: 'Galerileriniz',
    text: 'Bağlı galerileri şifre girmeden açarsınız. Albüm seçim durumunu da buradan görürsünüz.',
  },
  {
    element: '[data-tour="open-gallery"]',
    title: 'Galeriyi aç',
    text: 'Filigransız tüm fotoğraflar, albüm seçimi ve toplu indirme bu düğmenin arkasında.',
  },
  {
    element: '[data-tour="delete-account"]',
    title: 'Verileriniz sizin',
    text: 'Hesabınızı silerseniz galeri bağlantılarınız da silinir; fotoğraflar fotoğrafçınızda kalır.',
    side: 'top',
  },
];

function LinkForm({ initialCode, onLinked }) {
  const [code, setCode] = useState(initialCode || '');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await capi('/customer/galleries', { method: 'POST', body: { code, password } });
      setCode('');
      setPassword('');
      onLinked(r.galleries);
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="card stack" onSubmit={submit} data-tour="link-form">
      <h3 className="serif" style={{ margin: 0 }}>
        Galeri ekle
      </h3>
      <ErrorBox error={err} />
      <label className="field">
        <span>Galeri bağlantısı ya da etkinlik kodu</span>
        <input required placeholder="https://…/g/ayse-mehmet-ab12" value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      <label className="field">
        <span>Galeri şifresi</span>
        <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      <button className="btn primary" disabled={busy}>
        {busy ? 'Bağlanıyor…' : 'Hesabıma ekle'}
      </button>
    </form>
  );
}

export default function CustomerHome() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [toast, toasts] = useToasts();
  const me = useLoad(() => capi('/customer/me'), []);
  const startTour = useTour('customer-home', TOUR, !!me.data);

  useEffect(() => {
    if (!customerAuth.token || me.error?.status === 401) nav('/musteri/giris');
  }, [me.error, nav]);

  const open = async (slug) => {
    try {
      const r = await capi(`/customer/galleries/${slug}/open`, { method: 'POST' });
      store.set(`ak_couple_${slug}`, r.token); // galeri sayfası bu belirteçle şifresiz açılır
      nav(`/g/${slug}`);
    } catch (e) {
      toast(e.message, 'danger');
    }
  };
  const unlink = async (slug) => {
    if (!confirm('Bu galeri hesabınızdan kaldırılsın mı? Galeri silinmez, şifreyle tekrar ekleyebilirsiniz.')) return;
    await capi(`/customer/galleries/${slug}`, { method: 'DELETE' });
    me.reload();
  };
  const deleteAccount = async () => {
    if (!confirm('Müşteri hesabınız ve galeri bağlantılarınız kalıcı olarak silinecek. Devam edilsin mi?')) return;
    await capi('/customer/me', { method: 'DELETE' });
    customerAuth.token = null;
    nav('/');
  };

  const d = me.data;
  return (
    <>
      <Topbar>
        <span className="small muted">{d?.customer.name}</span>
        <button
          className="btn sm"
          onClick={() => {
            customerAuth.token = null;
            nav('/musteri/giris');
          }}
        >
          Çıkış
        </button>
      </Topbar>
      <div className="container page">
        <span className="badge dark">Müşteri</span>
        <h1 className="serif" style={{ marginTop: 12 }}>
          Galerilerim
        </h1>
        <ErrorBox error={me.error?.status === 401 ? null : me.error} />
        {!d && !me.error && <Spinner />}
        {d && (
          <div className="grid2" style={{ alignItems: 'start', gap: 20 }}>
            <div className="gallery-list" data-tour="gallery-list">
              {d.galleries.length === 0 && (
                <div className="card muted">Henüz galeri eklemediniz. Fotoğrafçınızın gönderdiği bağlantı ve şifreyle yandan ekleyin.</div>
              )}
              {d.galleries.map((g, i) => (
                <div className="card stack" key={g.slug}>
                  <div className="spread">
                    <div>
                      <h3 className="serif" style={{ margin: 0 }}>
                        {g.title}
                      </h3>
                      <div className="small muted">
                        {g.studioName}
                        {g.eventDate ? ` · ${dateTr(g.eventDate)}` : ''}
                      </div>
                    </div>
                    <span className={`badge ${g.album.confirmedAt ? 'ok' : ''}`}>
                      Albüm {g.album.count}/{g.album.limit}
                      {g.album.confirmedAt ? ' · onaylandı' : ''}
                    </span>
                  </div>
                  <div className="small muted">{g.photoCount} fotoğraf</div>
                  <div className="row">
                    <button className="btn primary sm" onClick={() => open(g.slug)} data-tour={i === 0 ? 'open-gallery' : undefined}>
                      Galeriyi aç
                    </button>
                    <button className="btn ghost sm" onClick={() => unlink(g.slug)}>
                      Hesabımdan kaldır
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <div className="stack">
              <LinkForm
                initialCode={params.get('kod')}
                onLinked={(galleries) => {
                  me.setData((x) => ({ ...x, galleries }));
                  toast('Galeri hesabınıza eklendi.', 'ok');
                }}
              />
              <div className="card small muted">
                Misafir misiniz? Hesap gerekmez: masadaki QR kodu okutun. Fotoğrafçı mısınız? <Link to="/studyo/giris">Stüdyo girişi</Link>
              </div>
              <button className="btn danger sm" onClick={deleteAccount} data-tour="delete-account">
                Hesabımı sil
              </button>
            </div>
          </div>
        )}
      </div>
      <TourButton onClick={startTour} />
      {toasts}
    </>
  );
}
