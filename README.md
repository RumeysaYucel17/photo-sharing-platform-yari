# Photo Sharing Platform (Fotoğraf Paylaşım Platformu)

**Etkinliklerde canlı fotoğraf satış ve teslim platformu.** Fotoğrafçının çektiği kare birkaç saniyede siteye düşer. Misafir masadaki QR kodu okutur, açık rıza verir, selfie çeker ve yüz tanıma ile kendi fotoğraflarını bulur. Beğendiğini satın alıp indirir, beğenmediği için "Tekrar çekilmek istiyorum" der. Etkinlikten sonra aynı platform gelin ve damada şifreli galeri olarak teslim edilir, albüme basılacak fotoğraflar sitede seçilip onaylanır. Platform yöneticisi kullanıcıları, abonelik planlarını ve platform gelirini yönetir.

Sivas Bilim ve Teknoloji Üniversitesi, Bilgisayar Mühendisliği, Yazılım Mühendisliği dersi dönem projesi.
Rümeysa Yücel (230201077) · Harun Can Eliaçık (230201043)

> **Commit geçmişi hakkında:** Bu repo, `photo-sharing-platform` reposundan aktarılmıştır. 6–20. commit'lerdeki işi Rümeysa Yücel, Harun Can Eliaçık'ın bilgisayarından yapmıştır; bu yüzden özgün repoda `harun22can` hesabıyla kayıtlıdır. Aktarımda gerçek yapanın adı yazılmıştır. Özgün geçmiş: https://github.com/RumeysaYucel17/photo-sharing-platform

## Hızlı başlangıç (tek komut)

Bilgisayarda [Docker Desktop](https://www.docker.com/products/docker-desktop/) kurulu ve açık olsun.

- **Windows:** klasördeki `baslat.bat` dosyasına çift tıklayın.
- **macOS / Linux:** `sh baslat.sh`

İlk açılış 5-10 dakika sürer (imajlar derlenir, yüz modeli indirilir). Sonra tarayıcıda **http://localhost** açılır.

- Yönetici girişi: `admin@ornek.com` / `yonetici123`
- Fotoğrafçı: "Kayıt ol" ile yeni hesap açın.
- Ödeme bu modda test sayfasıyla yapılır, kart gerekmez.
- Durdurmak için: `docker compose down`

## Canlıya alma (ücretsiz, GitHub Student Developer Pack)

Azure for Students ya da DigitalOcean kredisiyle açılan bir Ubuntu sunucuda tek komut:

```bash
sudo bash scripts/server-setup.sh <alan-adı> <yönetici-e-postası>
```

Adım adım anlatım ve `git push` ile otomatik dağıtım ayarı: [docs/DEPLOY.md](docs/DEPLOY.md)

Ücretsiz özel alan adı (öğrenci paketi + Cloudflare Tunnel, Codespaces ile çalışır): [docs/DOMAIN.md](docs/DOMAIN.md)

## Bilgisayara kurmadan çalıştırma (GitHub Codespaces)

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/RumeysaYucel17/photo-sharing-platform)

1. Yukarıdaki düğmeye basın ve **Create codespace** deyin.
2. Sistem kendiliğinden derlenip başlar; ilk seferde 10-15 dakika sürer. Terminalde "Hazır:" satırı çıkınca adresi açın.
3. Bu adres herkese açıktır; telefondan da açılabilir, hocaya da gönderilebilir. Telefonda kamera çalışır, çünkü bağlantı HTTPS'tir.

- GitHub'ın ücretsiz hesabında ayda 60 saate kadar ücretsizdir (2 çekirdekli makine). Kart tanımlı değilse süre bitince durur, ücret çıkmaz.
- Codespace 30 dakika kullanılmazsa kendiliğinden uyur. **Code → Codespaces** menüsünden tekrar açılınca sistem yeniden başlar.
- Kullanılmayan codespace'leri github.com/codespaces sayfasından silin, depolama kotası dolmasın.

## İçindekiler

- [Özellikler](#özellikler)
- [Mimari](#mimari)
- [Veritabanı (14 tablo)](#veritabanı-14-tablo)
- [Klasör yapısı](#klasör-yapısı)
- [Bilgisayarda çalıştırma (geliştirme)](#bilgisayarda-çalıştırma-geliştirme)
- [Sunucuya kurulum (Docker)](#sunucuya-kurulum-docker)
- [Yedekleme ve geri yükleme](#yedekleme-ve-geri-yükleme)
- [Testler](#testler)
- [Kod kalitesi ve CI/CD](#kod-kalitesi-ve-cicd)
- [Cloudflare R2 ayarı](#cloudflare-r2-ayarı)
- [iyzico](#iyzico)
- [Canlı yükleyici (etkinlikteki laptop)](#canlı-yükleyici-etkinlikteki-laptop)
- [KVKK ve lisans notları](#kvkk-ve-lisans-notları)

---

## Özellikler

| Kim | Özellik |
|---|---|
| **Fotoğrafçı** | Kayıt/giriş, abonelik planı (depolama kotası) görme ve değiştirme |
| | Etkinlik oluşturma: fotoğraf fiyatı, paket fiyatı, masa sayısı, albüm sınırı, çift şifresi, durum (taslak / canlı / teslim edildi / arşiv) |
| | Tarayıcıdan yükleme: önizleme **tarayıcıda** üretilir, önce önizlemeler sonra orijinaller gider |
| | **Canlı panel**: "Masa 12 tekrar çekim istiyor" bildirimi (ses + titreşim + sistem bildirimi), yeni satış bildirimi |
| | Satışlar ve net kazanç (platform payı düşülmüş), albüm seçimini CSV olarak indirme |
| | Yazdırılabilir **QR masa kartları** (her kart masa numarasını bilir), etkinliği ve tüm dosyaları silme |
| **Misafir** | Uygulama indirmeden tarayıcıda; **açık rıza** ekranı, selfie (ön kamera; açılmazsa telefon kamerası) |
| | Yalnızca kendi fotoğrafları, **filigranlı** önizleme; yeni fotoğraflar kendiliğinden gelir |
| | Sepet, fotoğraf başı fiyat veya "Tüm fotoğraflarım" paketi, iyzico ödeme, filigransız orijinal indirme |
| | "Tekrar çekilmek istiyorum", "Yüz verimi sil" |
| **Gelin & damat** | Şifreli galeri, filigransız tüm fotoğraflar, albüm seçimi (sınır kontrollü), onay sonrası kilit, zip indirme |
| **Yönetici** | Platform istatistikleri (fotoğrafçı, etkinlik, fotoğraf, misafir, satış, ciro, platform geliri, depolama) |
| | Kullanıcı listesi; rol ve plan değiştirme, kullanıcı silme; abonelik planı ekleme/düzenleme/silme |
| **Sistem** | Yüz tanıma servisi (InsightFace veya ticari lisanslı SFace), pgvector ile etkinlik içi arama |
| | BullMQ iş kuyruğu (küçük resim, filigran, yüz çıkarma, zip), süresi dolan galerileri otomatik silme |
| | Günlük otomatik veritabanı yedeği, sağlık kontrolleri, CI/CD |

## Mimari

```
 Fotoğraf makinesi ─► Laptop (canlı yükleyici) ──┐
                                                 │ 1) kayıt + imzalı URL          ┌──────────────┐
 Fotoğrafçı / yönetici paneli (React) ───────────┼──────────────────────────────► │  Node.js API │
                                                 │ 2) dosyayı DOĞRUDAN R2'ye PUT  │  (Express)   │
                                                 └──────────► Cloudflare R2 ◄─────┤              │
                                                                   ▲              └──┬───────┬───┘
 Misafir telefonu (QR) ── selfie ─► API ─► Yüz servisi (Python)    │                 │       │
                                     │        FastAPI + InsightFace │        PostgreSQL     Redis
                                     └── pgvector ile arama ◄───────┼─────── + pgvector   + BullMQ
                                                                    │                        │
                                       Worker: küçük resim, filigran, yüz izleri, zip ◄──────┘
```

- **Dosyalar Node sunucusundan geçmez.** Tarayıcı ve yükleyici imzalı URL ile doğrudan R2'ye yükler.
- **Yüz tanıma önizleme üzerinde çalışır.** Orijinal beklenmez, fotoğraf birkaç saniyede misafire düşer (testte 2,5 sn).
- **Selfie kaydedilmez.** Bellekte vektöre çevrilir; vektör misafirin rızasıyla, etkinlik silinene kadar tutulur.
- Canlı bildirimler Redis pub/sub ile API'ye, oradan **SSE** ile fotoğrafçının telefonuna gider.
- Para tutarları veritabanında `NUMERIC(10,2)` TL olarak saklanır, hesaplar kuruş cinsinden tam sayıyla yapılır.

## Veritabanı (14 tablo)

Şema: `db/init.sql` (PostgreSQL 16 + pgvector). Tüm birincil anahtarlar UUID'dir (planlar hariç).

| Tablo | Açıklama |
|---|---|
| `subscription_plans` | Abonelik planları: ad, depolama kotası (GB), aylık ücret, aktiflik |
| `users` | Fotoğrafçılar ve yöneticiler (`role`: photographer / admin), stüdyo adı, plan |
| `events` | Etkinlikler: başlık, tarih, mekân, fiyatlar, albüm sınırı, çift şifresi (bcrypt), yükleme anahtarı, durum |
| `photos` | Fotoğraflar: önizleme/orijinal anahtarları, boyutlar, işlem durumu |
| `faces` | Fotoğraftaki her yüz için 512 boyutlu vektör (`VECTOR(512)`), kutu, tespit skoru |
| `guest_sessions` | Misafir oturumları: belirteç özeti (SHA-256), yüz vektörü, masa no, rıza zamanı ve sürümü |
| `retake_requests` | Tekrar çekim istekleri (open / done) |
| `orders` | Siparişler: toplam, platform payı, paket mi, durum, indirme belirteci özeti |
| `order_items` | Sipariş satırları (fotoğraf, birim fiyat) |
| `payments` | Ödeme denemeleri: sağlayıcı, belirteç, sağlayıcı ödeme no, tutar, durum (initiated / success / failure) |
| `album_selections` | Çiftin albüm için seçtiği fotoğraflar |
| `downloads` | Zip indirme işleri (all / album), durum, dosya anahtarı |
| `customers` | Müşteri (gelin & damat) hesapları: e-posta, şifre özeti (bcrypt), ad, telefon |
| `customer_events` | Müşterinin hesabına bağladığı galeriler |

## Klasör yapısı

```
photo-sharing-platform/
├── api/                     Node.js API + worker
│   ├── src/app.js           Express uygulaması (testler sunucu açmadan kullanır)
│   ├── src/routes/          auth, events, upload, guest, couple, payments, admin, files
│   ├── src/lib/             storage (R2/yerel), payments (iyzico/mock), pricing, face, redis, auth
│   ├── src/worker.js        arka plan işleri
│   └── test/                unit/ (Vitest), integration/ (Supertest), e2e.js
├── face/                    Python yüz tanıma servisi (FastAPI) + tests/ (pytest)
├── web/                     React ön yüz (Vite) + test/ (Vitest) + e2e/ (Playwright)
├── uploader/                etkinlikte laptop'ta çalışan klasör izleyici
├── load/k6-guest.js         yük testi
├── scripts/                 yedek alma / geri yükleme
├── db/init.sql              PostgreSQL + pgvector şeması (14 tablo)
├── .github/workflows/       ci.yml, deploy.yml
└── docker-compose.yml, Caddyfile, .env.example
```

## Bilgisayarda çalıştırma (geliştirme)

Gerekenler: Node 20+, Python 3.10+, PostgreSQL 16 + pgvector, Redis. Veritabanı ve Redis'i Docker ile açmak en kolayıdır:

```bash
docker run -d --name psp-db -p 5432:5432 -e POSTGRES_USER=photoshare -e POSTGRES_PASSWORD=photoshare -e POSTGRES_DB=photoshare pgvector/pgvector:pg16
docker run -d --name psp-redis -p 6379:6379 redis:7-alpine
```

**1. Yüz servisi** (ilk açılışta ~280 MB model indirir):
```bash
cd face
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app:app --port 8000
```

**2. API ve worker** (iki ayrı terminal):
```bash
cd api
npm install
ADMIN_EMAIL=admin@ornek.com ADMIN_PASSWORD=yonetici123 npm run migrate   # şema + yönetici hesabı
PUBLIC_URL=http://localhost:5173 API_PUBLIC_URL=http://localhost:5173 npm start
PUBLIC_URL=http://localhost:5173 API_PUBLIC_URL=http://localhost:5173 npm run worker
```
Varsayılanlar geliştirme içindir: dosyalar `api/data/storage` klasörüne yazılır (R2 gerekmez), ödeme **test sayfası** ile yapılır (kart gerekmez).

**3. Ön yüz:**
```bash
cd web
npm install
npm run dev            # http://localhost:5173
```

- Fotoğrafçı: `/kayit` ile hesap açın. Yönetici: `/giris` sayfasından `admin@ornek.com` ile girin, `/admin` paneline yönlenirsiniz.
- Telefondan denemek için bilgisayarın yerel IP'sini kullanın (`http://192.168.1.x:5173`). Tarayıcılar kamerayı yalnızca **HTTPS** veya localhost'ta açar; HTTP'de selfie ekranı telefonun kamera uygulamasına düşer.

## Sunucuya kurulum (Docker)

En az 2 çekirdek ve 4 GB RAM önerilir (yüz modeli yaklaşık 1 GB RAM kullanır).

```bash
git clone <repo> && cd photo-sharing-platform
cp .env.example .env        # DOMAIN, JWT_SECRET, POSTGRES_PASSWORD, ADMIN_*, R2 ve iyzico bilgilerini doldurun
docker compose up -d --build
docker compose ps           # tüm servisler "healthy" olmalı
```

| Servis | Görev |
|---|---|
| `db` | PostgreSQL 16 + pgvector |
| `redis` | iş kuyruğu ve canlı bildirimler |
| `face` | yüz tanıma servisi |
| `migrate` | şemayı uygular, ilk yöneticiyi oluşturur, kapanır |
| `api`, `worker` | Node.js API ve arka plan işleri |
| `backup` | günlük veritabanı yedeği |
| `caddy` | HTTPS (Let's Encrypt), statik ön yüz, `/api` yönlendirmesi |

Alan adının DNS **A kaydı** sunucuyu göstermeli; Caddy sertifikayı kendisi alır.

## Yedekleme ve geri yükleme

- `backup` servisi her gün 03:00'te (İstanbul saati) `pg_dump` alır ve `./backups` klasörüne yazar. 7 günlük, 4 haftalık ve 6 aylık yedek saklanır.
- Elle yedek: `sh scripts/backup-now.sh`
- Geri yükleme: `sh scripts/restore.sh backups/daily/<dosya>` (onay ister, API ve worker'ı durdurup yeniden başlatır)
- Fotoğraflar R2'de durur; R2 nesne sürümlemesi veya ikinci bir bucket'a kopyalama ile ayrıca korunabilir.

## Testler

| Katman | Araç | Komut | Gereken |
|---|---|---|---|
| API birim | Vitest | `cd api && npm run test:unit` | yok |
| API entegrasyon | Vitest + Supertest | `cd api && npm run test:integration` | PostgreSQL + Redis |
| Ön yüz birim | Vitest | `cd web && npm test` | yok |
| Yüz servisi | pytest | `cd face && pip install -r requirements-dev.txt && pytest` | model testleri model yoksa atlanır |
| API uçtan uca | Node betiği | `cd api && npm run test:e2e` | çalışan sistem |
| Tarayıcı uçtan uca | Playwright | `cd web && npx playwright install chromium && npm run test:e2e` | çalışan sistem |
| Yük | k6 | `k6 run -e BASE_URL=... -e SLUG=... load/k6-guest.js` | çalışan sistem |

Son çalıştırma sonuçları:

- API birim: **154/154**, API entegrasyon: **47/47** (22 Aralık 2026)
- Ön yüz birim: **17/17**, canlı yükleyici: **11/11** (22 Aralık 2026)
- Yüz servisi: **14/14**, model testleri dahil (CI, 22 Aralık 2026)
- API uçtan uca: **19/19**, Playwright: **5/5** (CI, 22 Aralık 2026)
- k6 (200 eşzamanlı sanal misafir, kısa deneme): p95 = 4,5 ms, hata oranı %0

**API uçtan uca testi** (`api/test/e2e.js`) şunları sırayla dener: kayıt, etkinlik, önizleme ve orijinal yükleme, yüz eşleşmesi, yanlış kişinin eşleşmemesi, rıza kontrolü, tekrar çekim bildirimi, ödeme, indirme, çift girişi, albüm onayı, CSV, zip, KVKK silme, yönetici işlemleri.

```bash
cd api
API_URL=http://localhost:4000 GROUP_PHOTO=../web/e2e/fixtures/group.jpg OTHER_FACE=../face/tests/fixtures/other.png SELFIE_PHOTO=../face/tests/fixtures/selfie.jpg npm run test:e2e
```

**Playwright** testinde selfie adımı için sahte kamera görüntüsü gerekir:

```bash
ffmpeg -loop 1 -i face/tests/fixtures/selfie.jpg -t 3 -r 10 -pix_fmt yuv420p /tmp/selfie.y4m
cd web && E2E_SELFIE_Y4M=/tmp/selfie.y4m npm run test:e2e
```

`E2E_SELFIE_Y4M` verilmezse selfie ve satın alma adımı atlanır, diğer adımlar çalışır.

## Kod kalitesi ve CI/CD

- **ESLint** (`npm run lint`) ve **Prettier** (`npm run format:check`) API ve ön yüzde; **ruff** yüz servisinde.
- `.github/workflows/ci.yml`: her push ve pull request'te:
  - API: lint, biçim kontrolü, birim ve entegrasyon testleri (pgvector ve Redis servisleriyle)
  - Ön yüz: lint, birim testleri, derleme
  - Yüz servisi: ruff ve pytest
  - Sistemin tamamı `docker compose` ile ayağa kaldırılır, API uçtan uca testi ve Playwright çalışır
- `.github/workflows/deploy.yml`: `main` dalı CI'dan geçince API, web ve yüz servisi imajları GitHub Container Registry'ye yüklenir. Ardından sunucuda SSH ile `docker compose pull && up -d` çalıştırılır ve sağlık kontrolü yapılır.
  - Gerekli gizli değerler: `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_PATH`, `GHCR_READ_TOKEN`

## Cloudflare R2 ayarı

1. Cloudflare → R2 → bucket oluşturun (ör. `photo-sharing-platform`). Bucket **herkese açık olmamalı**; tüm erişim imzalı URL ile yapılır.
2. *Manage R2 API Tokens* → "Object Read & Write" yetkili token oluşturun. Bilgileri `.env` dosyasına yazın (`S3_*`).
3. Tarayıcının doğrudan yükleyebilmesi için bucket'a **CORS** kuralı ekleyin (Settings → CORS Policy):

```json
[
  {
    "AllowedOrigins": ["https://fotopaylasim.example.com"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

R2'de dışarı veri çıkışı (egress) ücretsizdir; yalnızca depolama ve işlem sayısı ücretlendirilir.

## iyzico

- Geliştirmede `PAYMENT_PROVIDER=mock` kart istemeyen bir test sayfası açar. `iyzico` ile sandbox anahtarları (`IYZICO_BASE_URL=https://sandbox-api.iyzipay.com`) kullanılır.
- Her ödeme denemesi `payments` tablosuna `initiated` olarak yazılır. iyzico `https://ALANADI/api/payments/iyzico/callback` adresine döner. Sunucu sonucu iyzico'dan tekrar sorgular, imzayı ve **tutarı** doğrular. Ardından sipariş ve ödeme kaydı tek işlemde (transaction) güncellenir. Tamamlanmayan denemeler 2 saat sonra `failure` olur.
- Canlıya geçerken alıcının TC kimlik numarası zorunludur; sandbox'ta test değeri gönderilir (`api/src/lib/payments.js`).
- Fotoğrafçıya otomatik pay aktarımı için iyzico Pazaryeri (alt üye işyeri) gerekir. Şimdilik platform payı her siparişte `orders.platform_fee` alanına kaydedilir.

## Canlı yükleyici (etkinlikteki laptop)

Fotoğraf makinesinin kablosuz aktarımı, kart okuyucu ya da Lightroom'un otomatik dışa aktarımı hangi klasöre yazıyorsa o klasör izlenir:

```bash
cd uploader
npm install
node index.js --sunucu https://fotopaylasim.example.com --anahtar <YÜKLEME_ANAHTARI> --klasor "C:\Etkinlik\Kart"
```

- Yükleme anahtarı panelde **Ayarlar → Canlı yükleyici** bölümündedir.
- Her yeni JPEG önce 2048 piksellik bir önizlemeye küçültülüp yüklenir. Orijinaller, önizleme kuyruğu boşaldığında gider.
- İnternet koparsa bekler, geri gelince kaldığı yerden devam eder. Durum `.photoshare-state.json` dosyasında tutulur.
- Salon interneti zayıfsa `--orijinal hayir` ile yalnızca önizlemeler yüklenir. Orijinaller etkinlikten sonra aynı komutla gönderilir.

## KVKK ve lisans notları

- **Biyometrik veri:** Yüz izi özel nitelikli kişisel veridir. Selfie öncesinde açık rıza alınır, rıza zamanı ve metin sürümü `guest_sessions` tablosuna yazılır. Rıza metni şablondur; yayına almadan önce bir hukukçuya kontrol ettirilmelidir.
- Selfie saklanmaz. Misafir yüz izi etkinlikten `FACE_RETENTION_DAYS` (90) gün sonra silinir; galeri ve fotoğraflar fotoğrafçının seçtiği 3/6/12/24 ay boyunca kalır. Misafir "Yüz verimi sil" ile kendi verisini istediği an silebilir.
- **Model lisansı:** InsightFace'in hazır modelleri (buffalo_l) yalnızca ticari olmayan kullanım içindir. Ticari kullanımda `FACE_BACKEND=sface` (OpenCV YuNet + SFace, Apache-2.0) seçilmeli ve `FACE_MATCH_MAX_DISTANCE` eşiği yeniden ayarlanmalıdır.
