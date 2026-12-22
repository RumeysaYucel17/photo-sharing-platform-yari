-- Photo Sharing Platform - veritabanı şeması
-- PostgreSQL 16 + pgvector. Rapordaki veri sözlüğüyle (Bölüm 6.4.3) birebir aynıdır. 14 tablo.

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1) Abonelik planları
CREATE TABLE IF NOT EXISTS subscription_plans (
  plan_id          SERIAL PRIMARY KEY,
  name             VARCHAR(50)   NOT NULL UNIQUE,
  storage_quota_gb INT           NOT NULL CHECK (storage_quota_gb > 0),
  monthly_price    NUMERIC(10,2) NOT NULL CHECK (monthly_price >= 0),
  is_active        BOOLEAN       NOT NULL DEFAULT true
);

-- 2) Kullanıcılar (fotoğrafçılar ve yöneticiler)
-- #region DATABASE - kullanıcılar tablosu: şifre yerine password_hash
CREATE TABLE IF NOT EXISTS users (
  user_id       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'photographer' CHECK (role IN ('photographer', 'admin')),
  studio_name   VARCHAR(120),
  phone         VARCHAR(20),
  plan_id       INT REFERENCES subscription_plans(plan_id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);
-- #endregion

-- 3) Etkinlikler (düğün, nişan ...)
CREATE TABLE IF NOT EXISTS events (
  event_id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  photographer_id      UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title                VARCHAR(120)  NOT NULL,
  slug                 VARCHAR(60)   NOT NULL UNIQUE,
  event_date           DATE,
  venue                VARCHAR(200),
  status               VARCHAR(20)   NOT NULL DEFAULT 'live' CHECK (status IN ('draft', 'live', 'delivered', 'archived')),
  price_per_photo      NUMERIC(10,2) NOT NULL DEFAULT 150 CHECK (price_per_photo >= 0),
  bundle_price         NUMERIC(10,2) CHECK (bundle_price >= 0),
  couple_password_hash VARCHAR(100),
  album_limit          INT           NOT NULL DEFAULT 60 CHECK (album_limit > 0),
  album_confirmed_at   TIMESTAMPTZ,
  table_count          INT           NOT NULL DEFAULT 20 CHECK (table_count BETWEEN 1 AND 300),
  upload_token         VARCHAR(64)   NOT NULL UNIQUE,
  expires_at           TIMESTAMPTZ,
  created_at           TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_photographer_idx ON events(photographer_id);

-- 4) Fotoğraflar
CREATE TABLE IF NOT EXISTS photos (
  photo_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  original_filename VARCHAR(255) NOT NULL,
  content_type      VARCHAR(100) NOT NULL DEFAULT 'image/jpeg',
  preview_key       VARCHAR(255),
  original_key      VARCHAR(255),
  thumb_key         VARCHAR(255),
  watermark_key     VARCHAR(255),
  preview_uploaded  BOOLEAN      NOT NULL DEFAULT false,
  original_uploaded BOOLEAN      NOT NULL DEFAULT false,
  width             INT,
  height            INT,
  original_size     BIGINT,
  faces_count       INT          NOT NULL DEFAULT 0,
  status            VARCHAR(20)  NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading', 'processing', 'ready', 'failed')),
  error_message     VARCHAR(300),
  created_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS photos_event_idx ON photos(event_id, created_at);

-- 5) Fotoğraflardaki yüzler (L2-normalize 512 boyutlu vektörler)
-- #region DATABASE - yüz vektörleri tablosu (pgvector)
CREATE TABLE IF NOT EXISTS faces (
  face_id         BIGSERIAL PRIMARY KEY,
  photo_id        UUID NOT NULL REFERENCES photos(photo_id) ON DELETE CASCADE,
  event_id        UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  embedding       VECTOR(512) NOT NULL,
  bbox            JSONB NOT NULL,
  detection_score REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS faces_event_idx ON faces(event_id);
-- #endregion

-- 6) Misafir oturumları. Selfie SAKLANMAZ; yalnızca açık rızayla yüz vektörü tutulur.
CREATE TABLE IF NOT EXISTS guest_sessions (
  session_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id        UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  token_hash      VARCHAR(64) NOT NULL UNIQUE,
  face_embedding  VECTOR(512),
  table_no        VARCHAR(10),
  consent_at      TIMESTAMPTZ NOT NULL,
  consent_version VARCHAR(10) NOT NULL DEFAULT 'v1',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS guest_sessions_event_idx ON guest_sessions(event_id);

-- 7) Tekrar çekim istekleri
CREATE TABLE IF NOT EXISTS retake_requests (
  request_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id     UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  session_id   UUID REFERENCES guest_sessions(session_id) ON DELETE SET NULL,
  photo_id     UUID REFERENCES photos(photo_id) ON DELETE SET NULL,
  table_no     VARCHAR(10),
  note         VARCHAR(200),
  status       VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS retake_event_idx ON retake_requests(event_id, status);

-- 8) Siparişler
CREATE TABLE IF NOT EXISTS orders (
  order_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id          UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  session_id        UUID REFERENCES guest_sessions(session_id) ON DELETE SET NULL,
  buyer_name        VARCHAR(60)   NOT NULL,
  buyer_surname     VARCHAR(60)   NOT NULL,
  buyer_email       VARCHAR(255)  NOT NULL,
  buyer_phone       VARCHAR(20)   NOT NULL,
  total_amount      NUMERIC(10,2) NOT NULL CHECK (total_amount > 0),
  platform_fee      NUMERIC(10,2) NOT NULL CHECK (platform_fee >= 0),
  is_bundle         BOOLEAN       NOT NULL DEFAULT false,
  status            VARCHAR(10)   NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
  access_token_hash VARCHAR(64)   NOT NULL,
  paid_at           TIMESTAMPTZ,
  created_at        TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_event_idx ON orders(event_id, status);

-- 9) Sipariş kalemleri (Order - Photo, çoka çok)
CREATE TABLE IF NOT EXISTS order_items (
  order_id   UUID NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  photo_id   UUID NOT NULL REFERENCES photos(photo_id) ON DELETE CASCADE,
  unit_price NUMERIC(10,2) NOT NULL,
  PRIMARY KEY (order_id, photo_id)
);

-- 10) Ödemeler (ödeme sağlayıcısının döndürdüğü sonuçlar; kart bilgisi tutulmaz)
CREATE TABLE IF NOT EXISTS payments (
  payment_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id            UUID NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  provider            VARCHAR(20)   NOT NULL,
  provider_token      VARCHAR(100),
  provider_payment_id VARCHAR(50),
  amount              NUMERIC(10,2) NOT NULL,
  currency            CHAR(3)       NOT NULL DEFAULT 'TRY',
  status              VARCHAR(20)   NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'success', 'failure')),
  created_at          TIMESTAMPTZ   NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_order_idx ON payments(order_id);
CREATE INDEX IF NOT EXISTS payments_token_idx ON payments(provider_token);

-- 11) Albüm seçimleri (Event - Photo, çoka çok)
CREATE TABLE IF NOT EXISTS album_selections (
  event_id    UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  photo_id    UUID NOT NULL REFERENCES photos(photo_id) ON DELETE CASCADE,
  note        VARCHAR(200),
  selected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, photo_id)
);

-- 12) Zip indirmeleri
CREATE TABLE IF NOT EXISTS downloads (
  download_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id    UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  type        VARCHAR(10) NOT NULL CHECK (type IN ('all', 'album')),
  status      VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'ready', 'failed')),
  file_key    VARCHAR(255),
  file_count  INT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  ready_at    TIMESTAMPTZ
);

-- 13) Müşteri hesapları (gelin & damat). Stüdyo kullanıcılarından (users) ayrı tutulur:
--     müşteri ayrı sayfadan girer, kendi galerilerini görür, hesabını silebilir (KVKK).
CREATE TABLE IF NOT EXISTS customers (
  customer_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(100) NOT NULL,
  full_name     VARCHAR(120) NOT NULL,
  phone         VARCHAR(20),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 14) Müşteri - etkinlik (çoka çok): gelin ve damat aynı galeriyi kendi hesaplarına bağlayabilir
CREATE TABLE IF NOT EXISTS customer_events (
  customer_id UUID NOT NULL REFERENCES customers(customer_id) ON DELETE CASCADE,
  event_id    UUID NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  linked_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, event_id)
);
CREATE INDEX IF NOT EXISTS customer_events_event_idx ON customer_events(event_id);

-- Yasal uyum (KVKK, Mesafeli Sözleşmeler Yönetmeliği): sonradan eklenen sütunlar
ALTER TABLE users ADD COLUMN IF NOT EXISTS seller_title      VARCHAR(200);
ALTER TABLE users ADD COLUMN IF NOT EXISTS seller_tax_id     VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS seller_tax_office VARCHAR(80);
ALTER TABLE users ADD COLUMN IF NOT EXISTS seller_address    VARCHAR(400);
ALTER TABLE users ADD COLUMN IF NOT EXISTS seller_email      VARCHAR(255);
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version     VARCHAR(10);
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS terms_version     VARCHAR(10);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
-- Ön bilgilendirme + mesafeli satış sözleşmesi + cayma hakkı istisnası onayının kaydı (ispat için)
ALTER TABLE orders ADD COLUMN IF NOT EXISTS agreements_version VARCHAR(10);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS agreed_at          TIMESTAMPTZ;
-- online: kart (iyzico) | offline: misafir fotoğrafçıya doğrudan öder, fotoğrafçı panelden onaylar
ALTER TABLE orders ADD COLUMN IF NOT EXISTS payment_method VARCHAR(10) NOT NULL DEFAULT 'online';
-- Doğrudan ödeme talimatı (IBAN, alıcı adı vb.); misafire sipariş sayfasında gösterilir
ALTER TABLE users ADD COLUMN IF NOT EXISTS seller_pay_note VARCHAR(300);

-- Saklama iki aşamalı (KVKK ölçülülük):
--   face_expires_at : misafir yüz izleri ve oturumları bu tarihte silinir (etkinlikten 90 gün sonra)
--   expires_at      : galeri ve fotoğraflar bu tarihte silinir (fotoğrafçının seçtiği 3/6/12/24 ay)
ALTER TABLE events ADD COLUMN IF NOT EXISTS face_expires_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN IF NOT EXISTS faces_purged_at TIMESTAMPTZ;
ALTER TABLE events ADD COLUMN IF NOT EXISTS gallery_months  INT;
-- Eski etkinlikler: yüz süresi eski tek süreyle aynı, galeri süresi 3 ay (eski 90 günün karşılığı)
UPDATE events SET face_expires_at = expires_at WHERE face_expires_at IS NULL AND expires_at IS NOT NULL;
UPDATE events SET gallery_months = 3 WHERE gallery_months IS NULL;
ALTER TABLE events ALTER COLUMN gallery_months SET DEFAULT 12;
ALTER TABLE events ALTER COLUMN gallery_months SET NOT NULL;
DO $$ BEGIN
  ALTER TABLE events ADD CONSTRAINT events_gallery_months_chk CHECK (gallery_months IN (3, 6, 12, 24));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS events_face_expiry_idx ON events(face_expires_at) WHERE faces_purged_at IS NULL;

-- Galeri silinince ödenmiş siparişler silinmez, kişisel bilgileri çıkarılarak saklanır (muhasebe ve istatistik).
-- Sipariş artık etkinliğe sıkı bağlı değil: etkinlik silinince event_id NULL olur.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS photographer_id UUID REFERENCES users(user_id) ON DELETE SET NULL;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS event_title     VARCHAR(120);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS item_count      INT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS anonymized_at   TIMESTAMPTZ;
ALTER TABLE orders ALTER COLUMN event_id DROP NOT NULL;
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_event_id_fkey;
ALTER TABLE orders ADD CONSTRAINT orders_event_id_fkey FOREIGN KEY (event_id) REFERENCES events(event_id) ON DELETE SET NULL;

-- Başlangıç planları
INSERT INTO subscription_plans (name, storage_quota_gb, monthly_price) VALUES
  ('Başlangıç', 100, 749.00),
  ('Profesyonel', 500, 1499.00),
  ('Stüdyo', 2000, 2999.00)
ON CONFLICT (name) DO NOTHING;
