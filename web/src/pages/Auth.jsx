import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, auth } from '../api.js';
import { ErrorBox, Logo } from '../components/ui.jsx';

function useForm(initial) {
  const [v, setV] = useState(initial);
  const bind = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  return [v, bind];
}

export function Login() {
  const nav = useNavigate();
  const [v, bind] = useForm({ email: '', password: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api('/auth/login', { method: 'POST', body: v });
      auth.token = r.token;
      nav(r.user.role === 'admin' ? '/admin' : '/panel');
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-wrap">
      <form className="card stack" onSubmit={submit}>
        <Logo />
        <h2 className="serif">Giriş</h2>
        <ErrorBox error={err} />
        <label className="field">
          <span>E-posta</span>
          <input type="email" required autoComplete="email" {...bind('email')} />
        </label>
        <label className="field">
          <span>Şifre</span>
          <input type="password" required autoComplete="current-password" {...bind('password')} />
        </label>
        <button className="btn primary block lg" disabled={busy}>
          {busy ? 'Giriliyor…' : 'Giriş yap'}
        </button>
        <p className="small muted">
          Hesabınız yok mu? <Link to="/kayit">Kayıt olun</Link>
        </p>
      </form>
    </div>
  );
}

export function Register() {
  const nav = useNavigate();
  const [v, bind] = useForm({ name: '', studioName: '', email: '', phone: '', password: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api('/auth/register', { method: 'POST', body: v });
      auth.token = r.token;
      nav('/panel');
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="auth-wrap">
      <form className="card stack" onSubmit={submit}>
        <Logo />
        <h2 className="serif">Stüdyonuzu oluşturun</h2>
        <ErrorBox error={err} />
        <div className="grid2">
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
          <span>E-posta</span>
          <input type="email" required {...bind('email')} />
        </label>
        <label className="field">
          <span>Telefon</span>
          <input type="tel" placeholder="05xx xxx xx xx" {...bind('phone')} />
        </label>
        <label className="field">
          <span>Şifre</span>
          <input type="password" minLength={8} required autoComplete="new-password" {...bind('password')} />
        </label>
        <button className="btn primary block lg" disabled={busy}>
          {busy ? 'Oluşturuluyor…' : 'Hesap oluştur'}
        </button>
        <p className="small muted">
          Zaten hesabınız var mı? <Link to="/giris">Giriş yapın</Link>
        </p>
      </form>
    </div>
  );
}
