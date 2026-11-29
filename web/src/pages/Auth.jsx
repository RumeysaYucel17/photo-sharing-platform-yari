/**
 * Giriş ve kayıt sayfaları. Stüdyo (fotoğrafçı, yönetici) ve müşteri (gelin & damat)
 * AYRI sayfalardan girer (FR-25):
 *   /studyo/giris, /studyo/kayit   -> /api/auth      -> panel veya yönetici sayfası
 *   /musteri/giris, /musteri/kayit -> /api/customer  -> müşteri paneli (galerilerim)
 */
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, auth, customerAuth } from '../api.js';
import { ErrorBox, Logo, TourButton } from '../components/ui.jsx';
import { useTour } from '../tour.js';

function useForm(initial) {
  const [v, setV] = useState(initial);
  const bind = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  return [v, bind];
}

function useSubmit(fn) {
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await fn();
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };
  return [submit, err, busy];
}

/** Üstteki "Stüdyo | Müşteri" seçici: kullanıcı doğru sayfada olduğunu görür */
function AuthSwitch({ who, mode }) {
  const path = (w) => `/${w === 'studio' ? 'studyo' : 'musteri'}/${mode === 'login' ? 'giris' : 'kayit'}`;
  return (
    <div className="auth-switch" data-tour="auth-switch">
      <Link className={who === 'studio' ? 'active' : ''} to={path('studio')}>
        Stüdyo
      </Link>
      <Link className={who === 'customer' ? 'active' : ''} to={path('customer')}>
        Müşteri
      </Link>
    </div>
  );
}

/** Kayıtta zorunlu onay: kutu önceden işaretli değildir (KVKK ve 6502 için ispat edilebilir onay) */
function TermsCheck({ checked, onChange }) {
  return (
    <label className="check" data-tour="auth-terms">
      <input type="checkbox" required checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <Link to="/yasal/kullanim" target="_blank">
          Kullanım koşullarını
        </Link>{' '}
        okudum ve kabul ediyorum. Kişisel verilerim{' '}
        <Link to="/yasal/aydinlatma" target="_blank">
          aydınlatma metnindeki
        </Link>{' '}
        amaçlarla işlenir.
      </span>
    </label>
  );
}

function EmailPassword({ bind, newPassword = false }) {
  return (
    <>
      <label className="field" data-tour="auth-email">
        <span>E-posta</span>
        <input type="email" required autoComplete="email" {...bind('email')} />
      </label>
      <label className="field">
        <span>Şifre</span>
        <input
          type="password"
          required
          minLength={newPassword ? 8 : undefined}
          autoComplete={newPassword ? 'new-password' : 'current-password'}
          {...bind('password')}
        />
      </label>
    </>
  );
}

const loginTour = (who) => [
  {
    element: '[data-tour="auth-switch"]',
    title: who === 'studio' ? 'Stüdyo girişi' : 'Müşteri girişi',
    text:
      who === 'studio'
        ? 'Fotoğrafçılar ve platform yöneticisi buradan girer. Gelin ve damat iseniz "Müşteri" sekmesine geçin.'
        : 'Gelin ve damat buradan girer. Fotoğrafçı iseniz "Stüdyo" sekmesine geçin.',
  },
  { element: '[data-tour="auth-email"]', title: 'Hesap bilgileri', text: 'Kayıt olurken kullandığınız e-posta ve şifreyi girin.' },
  { element: '[data-tour="auth-alt"]', title: 'Hesabınız yok mu?', text: 'Buradan birkaç saniyede yeni hesap açabilirsiniz.', side: 'top' },
];

const registerTour = (who) => [
  {
    element: '[data-tour="auth-switch"]',
    title: who === 'studio' ? 'Stüdyo hesabı' : 'Müşteri hesabı',
    text:
      who === 'studio'
        ? 'Stüdyonuz için hesap açın; en uygun abonelik planı kendiliğinden atanır.'
        : 'Galerilerinizi tek yerde görmek için hesap açın.',
  },
  {
    element: '[data-tour="auth-name"]',
    title: 'Bilgileriniz',
    text:
      who === 'studio'
        ? 'Stüdyo adı, misafirlerin gördüğü filigranda yazar.'
        : 'Adınız fotoğrafçınıza görünmez; yalnızca hesabınızda kullanılır.',
  },
  {
    element: '[data-tour="auth-submit"]',
    title: 'Hesabı oluştur',
    text: 'Şifreniz en az 8 karakter olmalı ve şifrelenmiş (bcrypt) saklanır.',
    side: 'top',
  },
];

function AuthCard({ who, mode, title, children, onSubmit, err, busy, submitText, alt }) {
  const startTour = useTour(`${who}-${mode}`, mode === 'login' ? loginTour(who) : registerTour(who));
  return (
    <div className="auth-wrap">
      <form className="card stack" onSubmit={onSubmit}>
        <Logo />
        <AuthSwitch who={who} mode={mode} />
        <h2 className="serif">{title}</h2>
        <ErrorBox error={err} />
        {children}
        <button className="btn primary block lg" disabled={busy} data-tour="auth-submit">
          {busy ? 'Lütfen bekleyin…' : submitText}
        </button>
        <p className="small muted" data-tour="auth-alt">
          {alt}
        </p>
      </form>
      <TourButton onClick={startTour} />
    </div>
  );
}

// ------------------------------------------------------------------ stüdyo
export function StudioLogin() {
  const nav = useNavigate();
  const [v, bind] = useForm({ email: '', password: '' });
  const [submit, err, busy] = useSubmit(async () => {
    const r = await api('/auth/login', { method: 'POST', body: v });
    auth.token = r.token;
    nav(r.user.role === 'admin' ? '/admin' : '/panel');
  });
  return (
    <AuthCard
      who="studio"
      mode="login"
      title="Stüdyo girişi"
      onSubmit={submit}
      err={err}
      busy={busy}
      submitText="Giriş yap"
      alt={
        <>
          Hesabınız yok mu? <Link to="/studyo/kayit">Stüdyo hesabı açın</Link>
        </>
      }
    >
      <EmailPassword bind={bind} />
    </AuthCard>
  );
}

export function StudioRegister() {
  const nav = useNavigate();
  const [v, bind] = useForm({ name: '', studioName: '', email: '', phone: '', password: '' });
  const [terms, setTerms] = useState(false);
  const [submit, err, busy] = useSubmit(async () => {
    const r = await api('/auth/register', { method: 'POST', body: { ...v, acceptTerms: terms } });
    auth.token = r.token;
    nav('/panel');
  });
  return (
    <AuthCard
      who="studio"
      mode="register"
      title="Stüdyonuzu oluşturun"
      onSubmit={submit}
      err={err}
      busy={busy}
      submitText="Hesap oluştur"
      alt={
        <>
          Zaten hesabınız var mı? <Link to="/studyo/giris">Giriş yapın</Link>
        </>
      }
    >
      <div className="grid2" data-tour="auth-name">
        <label className="field">
          <span>Adınız</span>
          <input required {...bind('name')} />
        </label>
        <label className="field">
          <span>Stüdyo adı</span>
          <input required placeholder="Örnek Fotoğrafçılık" {...bind('studioName')} />
        </label>
      </div>
      <label className="field">
        <span>Telefon</span>
        <input type="tel" placeholder="05xx xxx xx xx" {...bind('phone')} />
      </label>
      <EmailPassword bind={bind} newPassword />
      <TermsCheck checked={terms} onChange={setTerms} />
    </AuthCard>
  );
}

// ------------------------------------------------------------------ müşteri
/** Galeri sayfasından gelindiyse (?kod=...) girişten sonra galeri bağlama formu dolu açılır */
function useAfterCustomerAuth() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const kod = params.get('kod');
  return (token) => {
    customerAuth.token = token;
    nav(kod ? `/musteri?kod=${encodeURIComponent(kod)}` : '/musteri');
  };
}

export function CustomerLogin() {
  const done = useAfterCustomerAuth();
  const [params] = useSearchParams();
  const [v, bind] = useForm({ email: '', password: '' });
  const [submit, err, busy] = useSubmit(async () => {
    const r = await api('/customer/login', { method: 'POST', body: v });
    done(r.token);
  });
  const kod = params.get('kod');
  return (
    <AuthCard
      who="customer"
      mode="login"
      title="Müşteri girişi"
      onSubmit={submit}
      err={err}
      busy={busy}
      submitText="Giriş yap"
      alt={
        <>
          Hesabınız yok mu? <Link to={`/musteri/kayit${kod ? `?kod=${encodeURIComponent(kod)}` : ''}`}>Müşteri hesabı açın</Link>
        </>
      }
    >
      <p className="small muted" style={{ margin: 0 }}>
        Gelin ve damat için: fotoğrafçınızın verdiği galerileri hesabınızda toplayın, şifre girmeden açın.
      </p>
      <EmailPassword bind={bind} />
    </AuthCard>
  );
}

export function CustomerRegister() {
  const done = useAfterCustomerAuth();
  const [params] = useSearchParams();
  const [v, bind] = useForm({ name: '', email: '', phone: '', password: '' });
  const [terms, setTerms] = useState(false);
  const [submit, err, busy] = useSubmit(async () => {
    const r = await api('/customer/register', { method: 'POST', body: { ...v, acceptTerms: terms } });
    done(r.token);
  });
  const kod = params.get('kod');
  return (
    <AuthCard
      who="customer"
      mode="register"
      title="Müşteri hesabı açın"
      onSubmit={submit}
      err={err}
      busy={busy}
      submitText="Hesap oluştur"
      alt={
        <>
          Zaten hesabınız var mı? <Link to={`/musteri/giris${kod ? `?kod=${encodeURIComponent(kod)}` : ''}`}>Giriş yapın</Link>
        </>
      }
    >
      <div className="grid2" data-tour="auth-name">
        <label className="field">
          <span>Adınız soyadınız</span>
          <input required {...bind('name')} />
        </label>
        <label className="field">
          <span>Telefon</span>
          <input type="tel" placeholder="05xx xxx xx xx" {...bind('phone')} />
        </label>
      </div>
      <EmailPassword bind={bind} newPassword />
      <TermsCheck checked={terms} onChange={setTerms} />
    </AuthCard>
  );
}
