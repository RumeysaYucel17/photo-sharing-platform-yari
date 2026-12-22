import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { one } from '../db.js';
import { HttpError, sha256 } from './util.js';

// #region SECURITY - JWT: oturum anahtarı üretme ve doğrulama (TRY CATCH)
// Token rolleri: 'photographer' | 'admin' (stüdyo), 'customer' (müşteri hesabı), 'couple' (tek galeri). Misafirler rastgele token kullanır.
export function sign(payload, expiresIn = '30d') {
  return jwt.sign(payload, config.jwtSecret, { expiresIn });
}

function readToken(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) return h.slice(7);
  if (typeof req.query.token === 'string') return req.query.token; // EventSource başlık gönderemez
  return null;
}

export function verify(token) {
  try {
    return jwt.verify(token, config.jwtSecret);
  } catch {
    return null;
  }
}
// #endregion

// #region SECURITY - rol kontrolü: herkes yalnızca kendi verisine erişir
export function requireRole(...roles) {
  return (req, _res, next) => {
    const t = readToken(req);
    const p = t && verify(t);
    if (!p || !roles.includes(p.role)) return next(new HttpError(401, 'Oturum gerekli'));
    req.auth = p;
    next();
  };
}

export const requirePhotographer = requireRole('photographer');
export const requireAdmin = requireRole('admin');
export const requireCouple = requireRole('couple');
export const requireCustomer = requireRole('customer');

/** Fotoğrafçının kendi etkinliğini getirir, değilse 404. */
export async function ownEvent(req) {
  const ev = await one('SELECT * FROM events WHERE event_id = $1 AND photographer_id = $2', [req.params.eventId, req.auth.sub]);
  if (!ev) throw new HttpError(404, 'Etkinlik bulunamadı');
  return ev;
}
// #endregion

/**
 * Yükleme yetkisi: fotoğrafçı oturumu (panelden yükleme) ya da
 * etkinliğe özel upload token (düğündeki laptop'ta çalışan canlı yükleyici).
 */
export async function resolveUploadEvent(req) {
  const uploadToken = req.headers['x-upload-token'];
  if (uploadToken) {
    const ev = await one('SELECT * FROM events WHERE upload_token = $1', [String(uploadToken)]);
    if (!ev) throw new HttpError(401, 'Geçersiz yükleme anahtarı');
    return ev;
  }
  const t = readToken(req);
  const p = t && verify(t);
  if (!p || p.role !== 'photographer') throw new HttpError(401, 'Oturum gerekli');
  req.auth = p;
  let ev;
  const eventId = req.params.eventId || req.body?.eventId;
  if (eventId) {
    ev = await one('SELECT * FROM events WHERE event_id = $1 AND photographer_id = $2', [eventId, p.sub]);
  } else if (req.params.photoId) {
    ev = await one(
      `SELECT e.* FROM photos ph JOIN events e ON e.event_id = ph.event_id
        WHERE ph.photo_id = $1 AND e.photographer_id = $2`,
      [req.params.photoId, p.sub],
    );
  }
  if (!ev) throw new HttpError(404, 'Etkinlik bulunamadı');
  return ev;
}

/** Misafir oturumu: X-Guest-Token başlığındaki rastgele anahtar. */
export async function guestSession(req, eventId, { optional = false } = {}) {
  const t = req.headers['x-guest-token'];
  if (!t) {
    if (optional) return null;
    throw new HttpError(401, 'Önce selfie ile giriş yapın');
  }
  const s = await one('SELECT * FROM guest_sessions WHERE token_hash = $1 AND event_id = $2', [sha256(String(t)), eventId]);
  if (!s && !optional) throw new HttpError(401, 'Oturum süresi doldu, tekrar selfie çekin');
  return s;
}
