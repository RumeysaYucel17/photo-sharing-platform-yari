// Şemayı uygular ve (verildiyse) ilk yönetici hesabını oluşturur: npm run migrate
// ADMIN_EMAIL ve ADMIN_PASSWORD ortam değişkenleriyle yönetici eklenir.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const candidates = [path.join(dir, '../../db/init.sql'), path.join(dir, '../db/init.sql')];

let sql;
for (const p of candidates) {
  try {
    sql = await readFile(p, 'utf8');
    break;
  } catch {
    /* sonrakini dene */
  }
}
if (!sql) throw new Error('init.sql bulunamadı');
await pool.query(sql);
console.log('Şema uygulandı.');

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ($1, $2, 'Administrator', 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin', password_hash = EXCLUDED.password_hash`,
    [ADMIN_EMAIL.toLowerCase().trim(), hash],
  );
  console.log(`Yönetici hesabı hazır: ${ADMIN_EMAIL}`);
}
await pool.end();
