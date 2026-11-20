import pg from 'pg';
import { config } from './config.js';

// bigint sütunlarını sayı olarak oku (dosya boyutları 2^53'ü geçmez)
pg.types.setTypeParser(20, (v) => Number(v));
// NUMERIC (para tutarları) -> sayı
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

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

export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

// pgvector metin biçimi: [0.1,0.2,...]
export function toVector(arr) {
  return '[' + arr.map((v) => Number(v).toFixed(6)).join(',') + ']';
}
