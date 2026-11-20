// Yalnızca STORAGE_DRIVER=local iken kullanılır: imzalı URL'leri doğrular, diske yazar/okur.
// Üretimde (R2) tarayıcı doğrudan R2 ile konuşur ve bu uç hiç çağrılmaz.
import { Router } from 'express';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import crypto from 'node:crypto';
import { storage, signLocal } from '../lib/storage.js';
import { HttpError } from '../lib/util.js';

const r = Router();
const MAX_BYTES = 300 * 1024 * 1024;

const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', zip: 'application/zip', heic: 'image/heic' };

function check(req, method) {
  const key = [].concat(req.params.key).join('/');
  const exp = Number(req.query.exp);
  const sig = String(req.query.sig || '');
  const dl = req.query.dl ? String(req.query.dl) : '';
  if (!exp || exp < Date.now() / 1000) throw new HttpError(403, 'Bağlantının süresi doldu');
  const expected = signLocal(method, key, exp, dl);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new HttpError(403, 'Geçersiz imza');
  return { key, dl };
}

r.put('/*key', async (req, res) => {
  const { key } = check(req, 'PUT');
  const len = Number(req.headers['content-length'] || 0);
  if (len > MAX_BYTES) throw new HttpError(413, 'Dosya çok büyük');
  const p = storage.local.localPath(key);
  await fsp.mkdir(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.part`;
  await pipeline(req, fs.createWriteStream(tmp));
  await fsp.rename(tmp, p);
  res.status(200).end();
});

r.get('/*key', async (req, res) => {
  const { key, dl } = check(req, 'GET');
  const p = storage.local.localPath(key);
  let st;
  try {
    st = await fsp.stat(p);
  } catch {
    throw new HttpError(404, 'Dosya yok');
  }
  const ext = key.split('.').pop().toLowerCase();
  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Content-Length', st.size);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (dl) res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(dl)}`);
  await pipeline(fs.createReadStream(p), res);
});

export default r;
