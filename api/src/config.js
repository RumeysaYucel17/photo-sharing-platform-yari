// #region SECURITY - ENV: gizli bilgiler koddan değil .env dosyasından okunur
// Tüm ayarlar ortam değişkenlerinden okunur. Bkz. kök dizindeki .env.example
const env = process.env;

function required(name, fallback) {
  const v = env[name] ?? fallback;
  if (v === undefined || v === '') throw new Error(`Ortam değişkeni eksik: ${name}`);
  return v;
}
// #endregion

const isProd = env.NODE_ENV === 'production';

export const config = {
  isProd,
  port: Number(env.PORT || 4000),
  publicUrl: (env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, ''), // tarayıcının gördüğü site adresi
  apiPublicUrl: (env.API_PUBLIC_URL || env.PUBLIC_URL || 'http://localhost:4000').replace(/\/$/, ''),
  jwtSecret: required('JWT_SECRET', isProd ? undefined : 'gelistirme-icin-gizli-anahtar'),
  databaseUrl: required('DATABASE_URL', 'postgres://photoshare:photoshare@localhost:5432/photoshare'),
  redisUrl: env.REDIS_URL || 'redis://localhost:6379',
  faceServiceUrl: (env.FACE_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, ''),

  // Eşleşme eşiği: kosinüs mesafesi (1 - benzerlik). ArcFace için 0.55-0.6 iyi bir başlangıç.
  faceMatchMaxDistance: Number(env.FACE_MATCH_MAX_DISTANCE || 0.58),

  storage: {
    driver: env.STORAGE_DRIVER || 'local', // 'local' (geliştirme) veya 's3' (Cloudflare R2)
    localDir: env.STORAGE_LOCAL_DIR || './data/storage',
    s3: {
      endpoint: env.S3_ENDPOINT, // R2: https://<ACCOUNT_ID>.r2.cloudflarestorage.com
      region: env.S3_REGION || 'auto',
      bucket: env.S3_BUCKET,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    signedUrlTtlSec: Number(env.SIGNED_URL_TTL_SEC || 3600),
  },

  // Ücretsiz pilot: yeni stüdyolar ücretsiz "Pilot" planıyla başlar, ücretli plana geçemez.
  // Şirket kurulup abonelik faturası kesilebilene kadar açık tutulur.
  pilot: {
    enabled: ['1', 'true', 'yes'].includes(String(env.PILOT_MODE || '').toLowerCase()),
    quotaGb: Number(env.PILOT_QUOTA_GB || 50),
  },

  payments: {
    // offline: misafir ödemeyi doğrudan fotoğrafçıya yapar (elden/IBAN); platform paraya dokunmaz, komisyon almaz
    provider: env.PAYMENT_PROVIDER || (env.IYZICO_API_KEY ? 'iyzico' : 'mock'),
    platformFeePercent: Number(env.PLATFORM_FEE_PERCENT || 15),
    iyzico: {
      apiKey: env.IYZICO_API_KEY,
      secretKey: env.IYZICO_SECRET_KEY,
      uri: env.IYZICO_BASE_URL || 'https://sandbox-api.iyzipay.com',
    },
  },

  gallery: {
    // Etkinlik tarihinden kaç gün sonra misafir yüz izleri silinsin (KVKK, özel nitelikli veri).
    // GALLERY_RETENTION_DAYS eski adıdır; geriye dönük uyumluluk için okunur.
    faceRetentionDays: Number(env.FACE_RETENTION_DAYS || env.GALLERY_RETENTION_DAYS || 90),
    // Galeri ve fotoğraflar: fotoğrafçı etkinlik başına seçer; varsayılan
    defaultMonths: 12,
    allowedMonths: [3, 6, 12, 24],
  },
};
