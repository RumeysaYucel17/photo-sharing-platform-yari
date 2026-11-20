/**
 * Depolama katmanı.
 *  - 's3'    : Cloudflare R2 (veya herhangi bir S3 uyumlu servis). Tarayıcı dosyaları
 *              imzalı URL ile DOĞRUDAN R2'ye yükler; Node sunucusu dosya taşımaz.
 *  - 'local' : Geliştirme için diske yazar. İmzalı URL'ler bu API'nin /api/files
 *              uç noktasına yönlenir, böylece R2 hesabı olmadan da her şey çalışır.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { config } from '../config.js';

const ttl = config.storage.signedUrlTtlSec;

// ---------------------------------------------------------------- local
const localRoot = path.resolve(config.storage.localDir);

function localPath(key) {
  const p = path.resolve(localRoot, key);
  if (!p.startsWith(localRoot + path.sep)) throw new Error('Geçersiz anahtar');
  return p;
}

export function signLocal(method, key, expiresAt, filename = '') {
  return crypto.createHmac('sha256', config.jwtSecret).update(`${method}\n${key}\n${expiresAt}\n${filename}`).digest('base64url');
}

function localUrl(method, key, { filename } = {}) {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const sig = signLocal(method, key, exp, filename || '');
  const q = new URLSearchParams({ exp: String(exp), sig });
  if (filename) q.set('dl', filename);
  return `${config.apiPublicUrl}/api/files/${encodeURI(key)}?${q}`;
}

const local = {
  async putUrl(key) {
    return localUrl('PUT', key);
  },
  async getUrl(key, opts = {}) {
    return localUrl('GET', key, opts);
  },
  async put(key, body) {
    const p = localPath(key);
    await fsp.mkdir(path.dirname(p), { recursive: true });
    if (Buffer.isBuffer(body) || typeof body === 'string') await fsp.writeFile(p, body);
    else await pipeline(body, fs.createWriteStream(p));
  },
  async getBuffer(key) {
    return fsp.readFile(localPath(key));
  },
  async getStream(key) {
    return fs.createReadStream(localPath(key));
  },
  async exists(key) {
    try {
      await fsp.access(localPath(key));
      return true;
    } catch {
      return false;
    }
  },
  async size(key) {
    try {
      return (await fsp.stat(localPath(key))).size;
    } catch {
      return null;
    }
  },
  async deletePrefix(prefix) {
    await fsp.rm(localPath(prefix.replace(/\/$/, '')), { recursive: true, force: true });
  },
  localPath,
};

// ---------------------------------------------------------------- s3 / R2
let s3Impl = null;
async function s3() {
  if (s3Impl) return s3Impl;
  const { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } =
    await import('@aws-sdk/client-s3');
  const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
  const { Upload } = await import('@aws-sdk/lib-storage');
  const c = config.storage.s3;
  const client = new S3Client({
    endpoint: c.endpoint,
    region: c.region,
    credentials: { accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey },
    forcePathStyle: true,
  });
  const Bucket = c.bucket;
  s3Impl = {
    async putUrl(key, { contentType } = {}) {
      return getSignedUrl(client, new PutObjectCommand({ Bucket, Key: key, ContentType: contentType }), { expiresIn: ttl });
    },
    async getUrl(key, { filename } = {}) {
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket,
          Key: key,
          ResponseContentDisposition: filename ? `attachment; filename*=UTF-8''${encodeURIComponent(filename)}` : undefined,
        }),
        { expiresIn: ttl },
      );
    },
    async put(key, body, contentType) {
      await new Upload({ client, params: { Bucket, Key: key, Body: body, ContentType: contentType } }).done();
    },
    async getBuffer(key) {
      const r = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      return Buffer.from(await r.Body.transformToByteArray());
    },
    async getStream(key) {
      const r = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      return r.Body;
    },
    async exists(key) {
      try {
        await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return true;
      } catch {
        return false;
      }
    },
    async size(key) {
      try {
        return (await client.send(new HeadObjectCommand({ Bucket, Key: key }))).ContentLength;
      } catch {
        return null;
      }
    },
    async deletePrefix(prefix) {
      let ContinuationToken;
      do {
        const list = await client.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken }));
        const objs = (list.Contents || []).map((o) => ({ Key: o.Key }));
        if (objs.length) await client.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: objs } }));
        ContinuationToken = list.IsTruncated ? list.NextContinuationToken : undefined;
      } while (ContinuationToken);
    },
  };
  return s3Impl;
}

async function impl() {
  return config.storage.driver === 's3' ? s3() : local;
}

export const storage = {
  driver: config.storage.driver,
  putUrl: async (key, opts) => (await impl()).putUrl(key, opts),
  getUrl: async (key, opts) => (await impl()).getUrl(key, opts),
  put: async (key, body, contentType) => (await impl()).put(key, body, contentType),
  getBuffer: async (key) => (await impl()).getBuffer(key),
  getStream: async (key) => (await impl()).getStream(key),
  exists: async (key) => (await impl()).exists(key),
  size: async (key) => (await impl()).size(key),
  deletePrefix: async (prefix) => (await impl()).deletePrefix(prefix),
  local,
};

// Anahtar düzeni: events/<eventId>/<tür>/<photoId>.<uzantı>
export const keys = {
  eventPrefix: (eventId) => `events/${eventId}/`,
  preview: (eventId, photoId) => `events/${eventId}/preview/${photoId}.jpg`,
  original: (eventId, photoId, ext) => `events/${eventId}/original/${photoId}.${ext}`,
  thumb: (eventId, photoId) => `events/${eventId}/thumb/${photoId}.webp`,
  watermark: (eventId, photoId) => `events/${eventId}/wm/${photoId}.jpg`,
  wmThumb: (eventId, photoId) => `events/${eventId}/wm/${photoId}_t.jpg`,
  zip: (eventId, downloadId) => `events/${eventId}/zips/${downloadId}.zip`,
};
