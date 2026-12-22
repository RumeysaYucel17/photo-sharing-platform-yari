// Şemayı uygular ve (verildiyse) ilk yönetici hesabını oluşturur: npm run migrate
// ADMIN_EMAIL ve ADMIN_PASSWORD ortam değişkenleriyle yönetici eklenir.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { pool } from './db.js';
import { config } from './config.js';
import { maskEmail } from './lib/mask.js';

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

// Pilot planı: PILOT_MODE açıksa ücretsiz plan etkin olur (yeni stüdyolar en ucuz etkin planla başlar),
// kapatılınca plan pasifleşir; o plandaki stüdyolar yönetici panelinden ücretli plana taşınır.
if (config.pilot.enabled) {
  await pool.query(
    `INSERT INTO subscription_plans (name, storage_quota_gb, monthly_price, is_active) VALUES ('Pilot', $1, 0, true)
     ON CONFLICT (name) DO UPDATE SET storage_quota_gb = EXCLUDED.storage_quota_gb, monthly_price = 0, is_active = true`,
    [config.pilot.quotaGb],
  );
  console.log(`Pilot modu açık: yeni stüdyolar ücretsiz Pilot planıyla (${config.pilot.quotaGb} GB) başlar.`);
} else {
  await pool.query(`UPDATE subscription_plans SET is_active = false WHERE name = 'Pilot'`);
}

const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
  await pool.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ($1, $2, 'Administrator', 'admin')
     ON CONFLICT (email) DO UPDATE SET role = 'admin', password_hash = EXCLUDED.password_hash`,
    [ADMIN_EMAIL.toLowerCase().trim(), hash],
  );
  console.log(`Yönetici hesabı hazır: ${maskEmail(ADMIN_EMAIL)}`);
}
await pool.end();
