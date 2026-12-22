// Küçük fetch yardımcıları + yerel oturum saklama
const store = {
  get(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v) {
    try {
      v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
    } catch {
      /* gizli sekme */
    }
  },
};
export { store };

// #region OOP - kapsülleme (encapsulation): get ve set
export const auth = {
  get token() {
    return store.get('ak_token');
  },
  set token(v) {
    store.set('ak_token', v);
  },
};
// #endregion

// #region OOP - kalıtım (inheritance): ApiError, Error sınıfından türer
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
// #endregion

// #region API - arayüz API'ye buradan bağlanır (fetch); TRY CATCH
const UNAVAILABLE = 'Servis geçici olarak kullanılamıyor. Lütfen biraz sonra tekrar deneyin.';

export async function api(path, { method = 'GET', body, token, headers = {}, form } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  let res, text;
  try {
    res = await fetch(`/api${path}`, { method, headers: h, body: payload });
    text = await res.text();
  } catch {
    throw new ApiError(0, 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edip tekrar deneyin.');
  }
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: res.status >= 500 ? '' : text }; // vekil sunucunun HTML hata sayfasını gösterme
  }
  if (!res.ok) throw new ApiError(res.status, data?.error || (res.status >= 502 ? UNAVAILABLE : `Hata (${res.status})`));
  return data;
}
// #endregion

// Müşteri (gelin & damat) hesabı ayrı saklanır: stüdyo ve müşteri oturumları birbirine karışmaz
export const customerAuth = {
  get token() {
    return store.get('ak_customer');
  },
  set token(v) {
    store.set('ak_customer', v);
  },
};
export const capi = (path, opts = {}) => api(path, { ...opts, token: customerAuth.token });

// Fotoğrafçı paneli için kısa yol
export const papi = (path, opts = {}) => api(path, { ...opts, token: auth.token });

export const tl = (n) =>
  new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: n % 1 ? 2 : 0 }).format(n);

export const dateTr = (d) => (d ? new Date(d).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
export const timeTr = (d) => (d ? new Date(d).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }) : '');
