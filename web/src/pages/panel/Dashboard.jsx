import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { auth, dateTr, papi, tl } from '../../api.js';
import { ErrorBox, Modal, PanelTopbar, Spinner, TourButton, useLoad } from '../../components/ui.jsx';
import { useTour } from '../../tour.js';

const STATUS = { draft: ['Taslak', ''], live: ['Canlı', 'ok'], delivered: ['Teslim edildi', 'dark'], archived: ['Arşiv', ''] };

export function EventForm({ initial = {}, onSubmit, submitText = 'Kaydet' }) {
  const [v, setV] = useState({
    title: initial.title || '',
    eventDate: initial.eventDate ? String(initial.eventDate).slice(0, 10) : '',
    venue: initial.venue || '',
    pricePerPhotoTl: initial.pricePerPhotoTl ?? 150,
    bundlePriceTl: initial.bundlePriceTl ?? '',
    couplePassword: '',
    albumLimit: initial.albumLimit ?? 60,
    tableCount: initial.tableCount ?? 20,
    galleryMonths: initial.galleryMonths ?? 12,
  });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const body = {
      title: v.title,
      eventDate: v.eventDate || null,
      venue: v.venue || null,
      pricePerPhotoTl: Number(v.pricePerPhotoTl),
      bundlePriceTl: v.bundlePriceTl === '' ? null : Number(v.bundlePriceTl),
      albumLimit: Number(v.albumLimit),
      tableCount: Number(v.tableCount),
      galleryMonths: Number(v.galleryMonths),
    };
    if (v.couplePassword) body.couplePassword = v.couplePassword;
    try {
      await onSubmit(body);
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="stack" onSubmit={submit}>
      <ErrorBox error={err} />
      <label className="field">
        <span>Etkinlik adı</span>
        <input required placeholder="Ayşe & Mehmet Düğün" {...bind('title')} />
      </label>
      <div className="grid2">
        <label className="field">
          <span>Tarih</span>
          <input type="date" {...bind('eventDate')} />
        </label>
        <label className="field">
          <span>Mekan</span>
          <input placeholder="Sivas Kongre Salonu" {...bind('venue')} />
        </label>
      </div>
      <div className="grid2">
        <label className="field">
          <span>Fotoğraf başı fiyat (₺)</span>
          <input type="number" min="0" step="0.5" required {...bind('pricePerPhotoTl')} />
        </label>
        <label className="field">
          <span>“Tüm fotoğraflarım” paketi (₺)</span>
          <input type="number" min="0" step="0.5" placeholder="Boş = paket yok" {...bind('bundlePriceTl')} />
        </label>
      </div>
      <div className="grid2">
        <label className="field">
          <span>Masa sayısı (QR kartları)</span>
          <input type="number" min="1" max="300" {...bind('tableCount')} />
        </label>
        <label className="field">
          <span>Albüm fotoğraf sınırı</span>
          <input type="number" min="1" {...bind('albumLimit')} />
        </label>
      </div>
      <label className="field">
        <span>Fotoğraflar ne kadar saklansın?</span>
        <select {...bind('galleryMonths')}>
          <option value="3">3 ay</option>
          <option value="6">6 ay</option>
          <option value="12">1 yıl</option>
          <option value="24">2 yıl</option>
        </select>
        <small className="muted">
          Süre etkinlik tarihinden başlar ve kotanızdan düşer. Misafirlerin yüz verileri ise KVKK gereği 90 günde silinir; o tarihten sonra
          misafirler selfie ile arama yapamaz, galeri çift için açık kalır.
        </small>
      </label>
      <label className="field">
        <span>Gelin & damat galeri şifresi {initial.hasCouplePassword && <em className="muted">(değiştirmek için yazın)</em>}</span>
        <input
          type="text"
          minLength={4}
          placeholder={initial.hasCouplePassword ? '••••••' : 'En az 4 karakter'}
          {...bind('couplePassword')}
        />
      </label>
      <button className="btn primary block" disabled={busy}>
        {busy ? 'Kaydediliyor…' : submitText}
      </button>
    </form>
  );
}

const TOUR = [
  { title: 'Stüdyo paneli', text: 'Tüm etkinlikleriniz, aboneliğiniz ve kazancınız burada.' },
  {
    element: '[data-tour="plan"]',
    title: 'Plan ve depolama',
    text: 'Abonelik planınız depolama kotanızı belirler. Kota dolunca yeni yükleme kabul edilmez; planı buradan değiştirebilirsiniz.',
  },
  {
    element: '[data-tour="new-event"]',
    title: 'Yeni etkinlik',
    text: 'Düğün, nişan… Fotoğraf ve paket fiyatı, masa sayısı, albüm sınırı ve çift şifresini belirleyin.',
  },
  {
    element: '[data-tour="event-card"]',
    title: 'Etkinlik kartı',
    text: 'Fotoğraf, misafir ve net kazanç özeti. Açık tekrar çekim istekleri sarı rozetle görünür. Ayrıntı için tıklayın.',
  },
];

export default function Dashboard() {
  const nav = useNavigate();
  const [creating, setCreating] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [sellerOpen, setSellerOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  useEffect(() => {
    if (!auth.token) nav('/studyo/giris');
  }, [nav]);
  const me = useLoad(() => papi('/auth/me'), []);
  const events = useLoad(() => papi('/events'), []);
  const startTour = useTour('dashboard', TOUR, !!events.data && !!me.data);
  useEffect(() => {
    if (me.error?.status === 401 || events.error?.status === 401) {
      auth.token = null;
      nav('/studyo/giris');
    }
  }, [me.error, events.error, nav]);
  useEffect(() => {
    if (me.data?.user.role === 'admin') nav('/admin');
  }, [me.data, nav]);

  const used = me.data?.storage.usedBytes || 0;
  const quota = me.data?.storage.quotaBytes || 1;

  return (
    <>
      <PanelTopbar />
      <div className="container page">
        <div className="spread">
          <div>
            <h1 className="serif">{me.data ? me.data.user.studioName : 'Etkinlikler'}</h1>
            {me.data && (
              <div className="small muted" data-tour="plan">
                Plan: <b>{me.data.plan ? me.data.plan.name : 'yok'}</b> · Depolama: {(used / 1024 ** 3).toFixed(1)} /{' '}
                {(quota / 1024 ** 3).toFixed(0)} GB
                <button className="btn sm ghost" onClick={() => setPlanOpen(true)}>
                  Planı değiştir
                </button>
                <div className="progress" style={{ width: 260, marginTop: 6 }}>
                  <div style={{ width: `${Math.min(100, (used / quota) * 100)}%` }} />
                </div>
              </div>
            )}
          </div>
          <button className="btn primary" onClick={() => setCreating(true)} data-tour="new-event">
            + Yeni etkinlik
          </button>
        </div>

        {me.data && !me.data.user.sellerComplete && (
          <div className="card notice" style={{ marginTop: 20 }}>
            <div>
              <b>Satıcı bilgilerinizi tamamlayın</b>
              <div className="small muted">
                Misafirlere satış yapabilmek için ön bilgilendirme formunda unvanınız, vergi numaranız ve adresiniz yer almak zorunda.
              </div>
            </div>
            <button className="btn sm primary" onClick={() => setSellerOpen(true)}>
              Bilgileri gir
            </button>
          </div>
        )}
        {me.data?.user.sellerComplete && (
          <button className="btn sm ghost" style={{ marginTop: 12 }} onClick={() => setSellerOpen(true)}>
            Satıcı bilgileri
          </button>
        )}

        <div style={{ marginTop: 24 }}>
          <ErrorBox error={events.error} />
          {events.loading && <Spinner />}
          {events.data && events.data.events.length === 0 && (
            <div className="card empty">
              <h3 className="serif" style={{ color: 'var(--ink)' }}>
                İlk düğününüzü ekleyin
              </h3>
              <p>Etkinlik oluşturunca QR kartları, yükleme anahtarı ve çift galerisi hazır olur.</p>
              <button className="btn primary" onClick={() => setCreating(true)}>
                Etkinlik oluştur
              </button>
            </div>
          )}
          <div className="event-cards">
            {events.data?.events.map((e, i) => (
              <Link key={e.id} to={`/panel/etkinlik/${e.id}`} className="card event-card" data-tour={i === 0 ? 'event-card' : undefined}>
                <div className="spread">
                  <span className={`badge ${STATUS[e.status][1]}`}>{STATUS[e.status][0]}</span>
                  {e.openRetakes > 0 && <span className="badge warn">{e.openRetakes} tekrar çekim</span>}
                </div>
                <h3 className="serif" style={{ marginTop: 10, fontSize: 21 }}>
                  {e.title}
                </h3>
                <div className="small muted">
                  {dateTr(e.eventDate)}
                  {e.venue ? ` · ${e.venue}` : ''}
                </div>
                <div className="row small" style={{ marginTop: 12, gap: 16 }}>
                  <span>
                    <b>{e.photoCount}</b> fotoğraf
                  </span>
                  <span>
                    <b>{e.guestCount}</b> misafir
                  </span>
                  <span>
                    <b>{tl(e.earningsTl)}</b> kazanç
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>

        <button className="btn sm ghost" style={{ marginTop: 32 }} onClick={() => setDeleteOpen(true)}>
          Hesabımı ve verilerimi sil
        </button>
      </div>

      <TourButton onClick={startTour} />
      {planOpen && (
        <PlanModal
          current={me.data?.plan?.id}
          onClose={() => setPlanOpen(false)}
          onSaved={() => {
            setPlanOpen(false);
            me.reload();
          }}
        />
      )}
      {sellerOpen && me.data && (
        <SellerModal
          user={me.data.user}
          onClose={() => setSellerOpen(false)}
          onSaved={() => {
            setSellerOpen(false);
            me.reload();
          }}
        />
      )}
      {deleteOpen && <DeleteAccountModal onClose={() => setDeleteOpen(false)} onDeleted={() => nav('/')} />}
      {creating && (
        <Modal onClose={() => setCreating(false)}>
          <h2 className="serif">Yeni etkinlik</h2>
          <EventForm
            submitText="Oluştur"
            onSubmit={async (body) => {
              const r = await papi('/events', { method: 'POST', body });
              nav(`/panel/etkinlik/${r.event.id}`);
            }}
          />
        </Modal>
      )}
    </>
  );
}

function DeleteAccountModal({ onClose, onDeleted }) {
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const remove = async () => {
    setBusy(true);
    setErr(null);
    try {
      await papi('/auth/me', { method: 'DELETE' });
      auth.token = null;
      onDeleted();
    } catch (e) {
      setErr(e);
      setBusy(false);
    }
  };
  return (
    <Modal onClose={onClose}>
      <div className="stack">
        <h2 className="serif">Hesabımı ve verilerimi sil</h2>
        <p style={{ margin: 0 }}>
          Hesabınız, tüm etkinlikleriniz, fotoğraflarınız ve misafirlerin yüz verileri kalıcı olarak silinir. Ödenmiş siparişlerin yalnızca
          tutarı ve tarihi kalır, alıcı bilgileri çıkarılır. Bu işlem geri alınamaz.
        </p>
        <ErrorBox error={err} />
        <button className="btn danger block" disabled={busy} onClick={remove}>
          {busy ? 'Siliniyor…' : 'Kalıcı olarak sil'}
        </button>
        <button className="btn block" disabled={busy} onClick={onClose}>
          Vazgeç
        </button>
      </div>
    </Modal>
  );
}

function SellerModal({ user, onClose, onSaved }) {
  const [v, setV] = useState({ ...user.seller, phone: user.phone || '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const bind = (k) => ({ value: v[k] || '', onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await papi('/auth/me/seller', { method: 'PUT', body: v });
      onSaved();
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <h2 className="serif">Satıcı bilgileri</h2>
        <p className="small muted" style={{ margin: 0 }}>
          Misafirlere yapılan satışlarda satıcı sizsiniz. Bu bilgiler ön bilgilendirme formunda ve mesafeli satış sözleşmesinde gösterilir.
        </p>
        <ErrorBox error={err} />
        <label className="field">
          <span>Unvan veya ad soyad</span>
          <input required placeholder="Örnek Fotoğrafçılık - Ad Soyad" {...bind('title')} />
        </label>
        <div className="grid2">
          <label className="field">
            <span>Vergi no veya T.C. kimlik no</span>
            <input required inputMode="numeric" pattern="[0-9]{10,11}" {...bind('taxId')} />
          </label>
          <label className="field">
            <span>Vergi dairesi</span>
            <input {...bind('taxOffice')} />
          </label>
        </div>
        <label className="field">
          <span>Açık adres</span>
          <input required minLength={10} {...bind('address')} />
        </label>
        <div className="grid2">
          <label className="field">
            <span>Müşteri iletişim e-postası</span>
            <input type="email" required {...bind('email')} />
          </label>
          <label className="field">
            <span>Telefon</span>
            <input type="tel" {...bind('phone')} />
          </label>
        </div>
        <label className="field">
          <span>Ödeme talimatı (misafire gösterilir)</span>
          <textarea
            rows={2}
            maxLength={300}
            placeholder="IBAN: TR.. .... · Alıcı: Ad Soyad. Elden ödeme için düğün çıkışında stantta."
            {...bind('payNote')}
          />
        </label>
        <button className="btn primary block" disabled={busy}>
          {busy ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </form>
    </Modal>
  );
}

function PlanModal({ current, onClose, onSaved }) {
  const plans = useLoad(() => papi('/auth/plans'), []);
  const [err, setErr] = useState(null);
  const choose = async (id) => {
    try {
      await papi('/auth/me/plan', { method: 'PUT', body: { planId: id } });
      onSaved();
    } catch (e) {
      setErr(e);
    }
  };
  return (
    <Modal onClose={onClose}>
      <div className="stack">
        <h2 className="serif">Abonelik planı</h2>
        <ErrorBox error={err} />
        {plans.data?.plans.map((p) => (
          <div key={p.id} className="card spread" style={{ padding: 14 }}>
            <div>
              <b>{p.name}</b>
              <div className="small muted">
                {p.storageQuotaGb} GB depolama · {tl(p.monthlyPrice)} / ay
              </div>
            </div>
            {p.id === current ? (
              <span className="badge ok">Mevcut plan</span>
            ) : (
              <button className="btn sm primary" onClick={() => choose(p.id)}>
                Seç
              </button>
            )}
          </div>
        ))}
        <p className="small muted" style={{ margin: 0 }}>
          Pilot döneminde hesaplar ücretsizdir ve plan değiştirilemez; daha fazla alan gerekiyorsa bize yazın. Ücretli dönemde plan
          değişikliği depolama kotasını hemen günceller.
        </p>
      </div>
    </Modal>
  );
}
