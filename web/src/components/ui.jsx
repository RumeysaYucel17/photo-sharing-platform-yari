import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { auth } from '../api.js';

export function Logo() {
  return (
    <Link to="/" className="logo" aria-label="Anıkare ana sayfa">
      <i />
      <span>
        Anı<em>kare</em>
      </span>
    </Link>
  );
}

export function Topbar({ children }) {
  return (
    <div className="topbar">
      <div className="container">
        <Logo />
        <div className="row">{children}</div>
      </div>
    </div>
  );
}

export function PanelTopbar() {
  const nav = useNavigate();
  return (
    <Topbar>
      <Link className="btn ghost sm" to="/panel">
        Etkinlikler
      </Link>
      <button
        className="btn sm"
        onClick={() => {
          auth.token = null;
          nav('/studyo/giris');
        }}
      >
        Çıkış
      </button>
    </Topbar>
  );
}

export function Modal({ children, onClose }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="modal-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal">{children}</div>
    </div>
  );
}

export function Spinner() {
  return <div className="spinner" />;
}

export function ErrorBox({ error }) {
  if (!error) return null;
  return <div className="alert">{String(error.message || error)}</div>;
}

/** Sağ altta sabit "?" düğmesi: sayfanın rehberli turunu yeniden açar (FR-27) */
export function TourButton({ onClick, style }) {
  return (
    <button
      type="button"
      className="tour-btn"
      style={style}
      onClick={onClick}
      title="Bu sayfayı tanıt"
      aria-label="Bu sayfanın rehberli turunu başlat"
    >
      ?
    </button>
  );
}

/** Basit bildirim yığını */
export function useToasts() {
  const [toasts, setToasts] = useState([]);
  const push = useCallback((text, kind = '') => {
    const id = Math.random().toString(36).slice(2);
    setToasts((t) => [...t, { id, text, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }, []);
  const view = (
    <div className="toast-stack">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
  return [push, view];
}

/** Sayfa verisini yükle + yeniden yükle */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const load = useCallback(async () => {
    try {
      const data = await fn();
      setState({ data, error: null, loading: false });
    } catch (error) {
      setState((s) => ({ ...s, error, loading: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    load();
  }, [load]);
  return { ...state, reload: load, setData: (d) => setState((s) => ({ ...s, data: typeof d === 'function' ? d(s.data) : d })) };
}
