import pg from 'pg';
import { config } from './config.js';
import { maskText } from './lib/mask.js';

// bigint sütunlarını sayı olarak oku (dosya boyutları 2^53'ü geçmez)
pg.types.setTypeParser(20, (v) => Number(v));
// NUMERIC (para tutarları) -> sayı
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

// #region DATABASE - veritabanı bağlantısı (PostgreSQL havuzu)
export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, connectionTimeoutMillis: 5000 });
// #endregion

// #region SAFETY - veritabanı kapanınca süreç çökmez
// Veritabanı kapanırsa boştaki bağlantılar 'error' olayı yayar. Dinleyici olmazsa Node.js süreci çöker;
// burada yakalanır, API ayakta kalır ve veritabanı dönünce havuz kendiliğinden yeniden bağlanır.
const logConnectionError = (e) => console.error(`HATA: veritabanı bağlantısı koptu: ${maskText(e.message)}`);
pool.on('error', logConnectionError);

const DOWN_CODES = new Set(['ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EPIPE', '57P01', '57P02', '57P03']);
const DOWN_MESSAGE = /connection terminated|timeout exceeded when trying to connect|connection error and is not queryable/i;

/** Hata, veritabanına ulaşılamadığı için mi oluştu? (yanlış sorgu ya da kısıt ihlali değil) */
export const isDbDown = (e) => DOWN_CODES.has(e?.code) || DOWN_MESSAGE.test(e?.message || '');

const NO_CONNECTION = new Set(['ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN']);
/** Bağlantı hiç kurulamadı: sorgu veritabanına ulaşmadı, yani bir şey yazılmış olamaz. */
export const neverConnected = (e) => NO_CONNECTION.has(e?.code) || /timeout exceeded when trying to connect/i.test(e?.message || '');
// #endregion

// #region SECURITY - SQL INJECTION: sorgu metni ve değerler ($1, $2) ayrı gönderilir
export async function query(text, params) {
  const res = await pool.query(text, params);
  return res;
}

export async function one(text, params) {
  const res = await pool.query(text, params);
  return res.rows[0] || null;
}

export async function many(text, params) {
  const res = await pool.query(text, params);
  return res.rows;
}
// #endregion

// #region SAFETY - TRY CATCH: transaction, COMMIT ve ROLLBACK
/** İşlemi (transaction) çalıştırır: hepsi kaydedilir ya da hiçbiri. */
export async function tx(fn) {
  const client = await pool.connect();
  client.on('error', logConnectionError); // işlem sürerken bağlantı koparsa süreç çökmesin
  let committing = false;
  let broken = null;
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    committing = true;
    await client.query('COMMIT');
    return out;
  } catch (e) {
    // COMMIT gönderilmeden hata olduysa hiçbir değişiklik kalıcı değildir
    if (!committing) e.rolledBack = true;
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      // Bağlantı kopmuş: PostgreSQL yarım işlemi kendisi geri alır, bozuk bağlantı havuza dönmez
      broken = rollbackError;
    }
    throw e;
  } finally {
    client.off('error', logConnectionError);
    client.release(broken);
  }
}
// #endregion

// pgvector metin biçimi: [0.1,0.2,...]
export function toVector(arr) {
  return '[' + arr.map((v) => Number(v).toFixed(6)).join(',') + ']';
}
