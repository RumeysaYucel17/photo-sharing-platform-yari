/**
 * Gereksinim kataloğu ve izlenebilirlik matrisi (Requirements Traceability Matrix)
 * Ders: Hafta 3 - Requirements Engineering (Functional / Non-Functional / Extended,
 *       Requirements Management, "Golden Thread": gereksinim -> tasarım -> kod -> test)
 *
 * Kimlikler ve içerik, ekibin Final Project Report'undaki Tablo 10, 11 ve 12 ile birebir aynıdır.
 * Her gereksinim; onu karşılayan kod dosyalarına ve onu doğrulayan testlere bağlanır.
 * test/unit/traceability.test.js bu bağlantıların gerçekten var olan dosyaları
 * gösterdiğini her CI çalışmasında denetler (izlenebilirlik kopamaz).
 *
 * Yollar depo köküne göredir.
 */

/** @typedef {{ id: string, type: 'FR'|'NFR'|'EXT', actor?: string, category?: string, priority: 'Must'|'Should'|'Could', title: string, code: string[], tests: string[] }} Requirement */

const fr = (id, actor, priority, title, code, tests) => ({ id, type: 'FR', actor, priority, title, code, tests });
const nfr = (id, category, priority, title, code, tests) => ({ id, type: 'NFR', category, priority, title, code, tests });
const ext = (id, category, title, code, tests) => ({ id, type: 'EXT', category, priority: 'Must', title, code, tests });

const E2E = 'api/test/e2e.js';
const IT = 'api/test/integration/api.test.js';
const PW = 'web/e2e/flow.spec.js';
const CI = '.github/workflows/ci.yml';

/** @type {Requirement[]} */
export const requirements = [
  // ------------------------------------------------------------------ Fonksiyonel (Tablo 10)
  fr(
    'FR-01',
    'Fotoğrafçı',
    'Must',
    'Fotoğrafçı e-posta ve şifre ile kayıt olur ve giriş yapar',
    ['api/src/routes/auth.js', 'api/src/lib/auth.js', 'web/src/pages/Auth.jsx'],
    [IT, PW],
  ),
  fr(
    'FR-02',
    'Fotoğrafçı',
    'Must',
    'Fotoğrafçı etkinlik oluşturur, düzenler, siler; durum yalnızca durum diyagramındaki geçişlerle değişir',
    ['api/src/routes/events.js', 'api/src/domain/stateMachines.js', 'web/src/pages/panel/EventDetail.jsx'],
    [IT, 'api/test/unit/stateMachines.test.js', E2E],
  ),
  fr(
    'FR-03',
    'Fotoğrafçı',
    'Must',
    'Her fotoğrafın önce küçük önizlemesi, sonra orijinali yüklenir',
    ['api/src/routes/upload.js', 'web/src/components/Uploader.jsx'],
    [E2E, PW],
  ),
  fr(
    'FR-04',
    'Sistem',
    'Must',
    'Her fotoğraf için küçük resim ve filigranlı kopya otomatik üretilir',
    ['api/src/worker.js', 'api/src/lib/images.js'],
    ['api/test/unit/images.test.js', E2E],
  ),
  fr(
    'FR-05',
    'Fotoğrafçı',
    'Should',
    'Canlı yükleyici bir klasörü izler, yeni fotoğrafları otomatik yükler',
    ['uploader/index.js', 'api/src/lib/auth.js'],
    [E2E],
  ),
  fr('FR-06', 'Fotoğrafçı', 'Must', 'Her masa için yazdırılabilir QR kod kartı üretilir', ['web/src/pages/panel/EventDetail.jsx'], [PW]),
  fr(
    'FR-07',
    'Fotoğrafçı',
    'Should',
    'Misafir tekrar çekim istediğinde fotoğrafçıya anlık bildirim gider',
    ['api/src/routes/events.js', 'api/src/lib/redis.js', 'api/src/domain/domainEvents.js'],
    [E2E],
  ),
  fr(
    'FR-08',
    'Fotoğrafçı',
    'Should',
    'Her etkinlik için siparişler ve fotoğrafçının net kazancı listelenir',
    ['api/src/routes/events.js', 'api/src/lib/pricing.js'],
    ['api/test/unit/pricing.test.js', E2E],
  ),
  fr('FR-09', 'Fotoğrafçı', 'Must', 'Çiftin albüm seçimi dosya listesi (CSV) olarak dışa aktarılır', ['api/src/routes/events.js'], [E2E]),
  fr(
    'FR-10',
    'Yönetici',
    'Could',
    'Yönetici kullanıcıları ve abonelik planlarını yönetir',
    ['api/src/routes/admin.js', 'web/src/pages/admin/Admin.jsx'],
    [IT, PW],
  ),
  fr(
    'FR-11',
    'Gelin & damat',
    'Must',
    'Çifte tüm fotoğrafların bulunduğu şifreli özel galeri verilir',
    ['api/src/routes/couple.js', 'web/src/pages/couple/CoupleGallery.jsx'],
    [E2E, PW],
  ),
  fr(
    'FR-12',
    'Gelin & damat',
    'Must',
    'Çift fotoğrafları filigransız görür',
    ['api/src/routes/couple.js', 'api/src/lib/photoUrls.js'],
    [E2E],
  ),
  fr('FR-13', 'Gelin & damat', 'Must', 'Çift albüm sınırına kadar fotoğraf seçer', ['api/src/routes/couple.js'], [E2E, PW]),
  fr('FR-14', 'Gelin & damat', 'Must', 'Albüm seçimi çift onayladıktan sonra kilitlenir', ['api/src/routes/couple.js'], [E2E, PW]),
  fr(
    'FR-15',
    'Gelin & damat',
    'Should',
    'Çift tüm fotoğrafları veya albüm seçimini zip olarak indirir',
    ['api/src/routes/couple.js', 'api/src/worker.js'],
    [E2E],
  ),
  fr(
    'FR-16',
    'Misafir',
    'Must',
    'Misafir masadaki QR kodu okuttuğunda etkinlik sayfası tarayıcıda açılır',
    ['api/src/routes/guest.js', 'web/src/pages/guest/GuestEvent.jsx'],
    [IT],
  ),
  fr(
    'FR-17',
    'Misafir',
    'Should',
    'Selfie etkinlikteki yüzlerle karşılaştırılarak misafirin bulunduğu fotoğraflar bulunur',
    ['api/src/routes/guest.js', 'api/src/lib/face.js', 'face/app.py'],
    [E2E, 'face/tests/test_model.py'],
  ),
  fr(
    'FR-18',
    'Misafir',
    'Must',
    'Misafir ödemeden önce yalnızca filigranlı önizlemeleri görür',
    ['api/src/routes/guest.js', 'api/src/lib/photoUrls.js', 'api/src/lib/images.js'],
    ['api/test/unit/images.test.js', E2E],
  ),
  fr('FR-19', 'Misafir', 'Should', 'Misafir masa numarasıyla tekrar çekim isteği gönderir', ['api/src/routes/guest.js'], [E2E, PW]),
  fr(
    'FR-20',
    'Misafir',
    'Should',
    'Misafir tek tek fotoğraf ya da tüm fotoğraflarını paket olarak satın alır',
    ['api/src/routes/guest.js', 'api/src/routes/payments.js', 'api/src/lib/payments.js', 'api/src/routes/events.js'],
    ['api/test/unit/pricing.test.js', 'api/test/integration/offline.test.js', E2E],
  ),
  fr(
    'FR-21',
    'Misafir',
    'Should',
    'Başarılı ödemeden sonra orijinal dosyalar indirilir',
    ['api/src/routes/guest.js', 'web/src/pages/guest/OrderPage.jsx'],
    [E2E],
  ),
  fr('FR-22', 'Misafir', 'Must', 'Selfie işlenmeden önce açık rıza alınır', ['api/src/routes/guest.js'], [E2E, PW]),
  fr('FR-23', 'Misafir', 'Must', 'Misafir yüz verisini istediği an siler', ['api/src/routes/guest.js'], [E2E]),
  fr(
    'FR-24',
    'Sistem',
    'Must',
    'Galeri süresi (3/6/12/24 ay) dolan etkinlikler fotoğrafları ve tüm verileriyle otomatik silinir',
    ['api/src/worker.js', 'api/src/lib/maintenance.js'],
    ['api/test/unit/maintenance.test.js', 'api/test/integration/maintenance.test.js'],
  ),

  // Son iterasyonda eklenen gereksinimler (müşteri hesapları, rehberli tur)
  fr(
    'FR-25',
    'Gelin & damat',
    'Should',
    'Müşteri kendi hesabını açar ve stüdyodan ayrı bir sayfadan giriş yapar; hesabını silebilir',
    ['api/src/routes/customer.js', 'web/src/pages/Auth.jsx', 'web/src/pages/customer/CustomerHome.jsx'],
    ['api/test/integration/customer.test.js', 'api/test/unit/customer.test.js'],
  ),
  fr(
    'FR-26',
    'Gelin & damat',
    'Should',
    'Müşteri etkinlik kodu ve galeri şifresiyle galeriyi hesabına bağlar, sonra şifre girmeden açar',
    ['api/src/routes/customer.js', 'web/src/pages/customer/CustomerHome.jsx'],
    ['api/test/integration/customer.test.js', 'api/test/unit/customer.test.js'],
  ),
  fr(
    'FR-27',
    'Tüm kullanıcılar',
    'Could',
    'Her sayfada ilk ziyarette adım adım rehberli tur (Driver.js) gösterilir ve istenince tekrar açılır',
    ['web/src/tour.js', 'web/src/components/ui.jsx'],
    ['web/test/tour.test.js'],
  ),

  // ------------------------------------------------------------------ Fonksiyonel olmayan (Tablo 11)
  nfr(
    'NFR-01',
    'Performans',
    'Must',
    'Önizleme yüklendikten sonra fotoğraf eşleşen misafire 60 saniye içinde görünür',
    ['api/src/worker.js', 'api/src/routes/upload.js'],
    [E2E],
  ),
  nfr(
    'NFR-02',
    'Performans',
    'Must',
    '2.000 fotoğraflık etkinlikte yüz araması 3 saniyenin altında sonuç döner',
    ['api/src/routes/guest.js', 'db/init.sql'],
    ['face/tests/test_model.py'],
  ),
  nfr(
    'NFR-03',
    'Performans',
    'Should',
    'Sayfalar 4G mobil bağlantıda 2 saniyenin altında yüklenir',
    ['web/vite.config.js'],
    ['load/k6-guest.js'],
  ),
  nfr(
    'NFR-04',
    'Ölçeklenebilirlik',
    'Must',
    'Bir etkinlikte en az 300 eşzamanlı misafir desteklenir',
    ['api/src/routes/guest.js', 'k8s/api.yaml'],
    ['load/k6-guest.js'],
  ),
  nfr(
    'NFR-05',
    'Güvenilirlik',
    'Must',
    'Canlı yükleyici bağlantı kopunca bir fotoğrafı iki kez yüklemeden devam eder',
    ['uploader/index.js', 'uploader/lib.js'],
    ['uploader/test/lib.test.js'],
  ),
  nfr(
    'NFR-06',
    'Erişilebilirlik',
    'Must',
    'Sistem etkinlikler süresince en az %99 erişilebilir olur',
    ['docker-compose.yml', 'k8s/api.yaml', 'api/src/routes/meta.js', 'api/src/db.js', 'api/src/lib/face.js'],
    [IT, 'api/test/unit/dbOutage.test.js', 'api/test/unit/face.test.js'],
  ),
  nfr(
    'NFR-07',
    'Güvenlik',
    'Must',
    'Tüm trafik HTTPS kullanır; şifreler bcrypt özeti olarak saklanır',
    ['Caddyfile', 'k8s/ingress.yaml', 'api/src/routes/auth.js'],
    [IT],
  ),
  nfr(
    'NFR-08',
    'Güvenlik',
    'Must',
    'Fotoğraf dosyalarına yalnızca 60 dakikada süresi dolan imzalı URL ile erişilir',
    ['api/src/lib/storage.js', 'api/src/routes/files.js'],
    [E2E],
  ),
  nfr(
    'NFR-09',
    'Güvenlik',
    'Must',
    'Giriş ve selfie uçları kaba kuvvet saldırılarına karşı hız sınırlıdır',
    ['api/src/routes/auth.js', 'api/src/routes/guest.js', 'api/src/routes/couple.js'],
    [IT],
  ),
  nfr(
    'NFR-10',
    'Gizlilik (Yasal)',
    'Must',
    'Selfie asla saklanmaz; misafir yüz verisi galeri açık kalsa da etkinlikten 90 gün sonra silinir (KVKK)',
    ['api/src/routes/guest.js', 'face/app.py', 'api/src/lib/maintenance.js', 'api/src/lib/mask.js'],
    [E2E, 'api/test/unit/mask.test.js', 'api/test/integration/maintenance.test.js'],
  ),
  nfr(
    'NFR-11',
    'Kullanılabilirlik',
    'Should',
    'Misafir uygulama kurmadan en fazla üç adımda fotoğraflarına ulaşır',
    ['web/src/pages/guest/GuestEvent.jsx'],
    [PW],
  ),
  nfr(
    'NFR-12',
    'Kullanılabilirlik',
    'Should',
    'Arayüz Türkçedir ve 360 px genişlikten itibaren mobilde kullanılabilir',
    ['web/src/styles.css'],
    [PW],
  ),
  nfr(
    'NFR-13',
    'Taşınabilirlik',
    'Must',
    'Tüm sunucu bileşenleri herhangi bir Linux sunucuda Docker konteynerlerinde (ve Kubernetes’te) çalışır',
    ['docker-compose.yml', 'k8s/kustomization.yaml'],
    [CI],
  ),
  nfr(
    'NFR-14',
    'Bakım kolaylığı',
    'Should',
    'Kod katmanlı yapıya uyar ve otomatik lint kontrollerinden geçer',
    ['api/eslint.config.js', 'web/eslint.config.js', 'face/ruff.toml'],
    [CI],
  ),
  nfr(
    'NFR-15',
    'Yasal uyum',
    'Must',
    'Kayıtta kullanım koşulları onayı, satışta ön bilgilendirme ve mesafeli satış sözleşmesi onayı alınır ve sürümüyle kaydedilir; satıcı bilgileri gösterilir',
    ['api/src/routes/auth.js', 'api/src/routes/customer.js', 'api/src/routes/guest.js', 'api/src/lib/legal.js', 'web/src/pages/Legal.jsx'],
    [IT, E2E],
  ),

  // ------------------------------------------------------------------ Genişletilmiş (Tablo 12)
  ext(
    'EXT-01',
    'İzleme',
    'Her servis için sağlık kontrolü uçları ve metrikler bulunur',
    ['api/src/routes/meta.js', 'api/src/lib/metrics.js', 'face/app.py'],
    [IT, 'face/tests/test_api.py'],
  ),
  ext(
    'EXT-02',
    'Yedekleme',
    'Veritabanı her gün yedeklenir ve yedekler en az 7 gün saklanır',
    ['docker-compose.yml', 'k8s/backup-cronjob.yaml', 'scripts/backup-now.sh', 'scripts/verify-backup.sh'],
    ['api/test/unit/operations.test.js', CI],
  ),
  ext(
    'EXT-03',
    'Dayanıklılık',
    'Başarısız arka plan işleri artan bekleme ile en fazla beş kez yeniden denenir',
    ['api/src/lib/jobOptions.js', 'api/src/lib/redis.js', 'api/src/worker.js'],
    ['api/test/unit/operations.test.js'],
  ),
  ext(
    'EXT-04',
    'Hız sınırı',
    'Herkese açık uçlar bir IP adresinden gelen istek sayısını sınırlar',
    ['api/src/routes/guest.js', 'api/src/routes/auth.js'],
    [IT],
  ),
  ext(
    'EXT-05',
    'Yapılandırma',
    'Depolama, ödeme ve yüz tanıma sağlayıcıları yapılandırma ile değiştirilebilir',
    ['api/src/config.js', 'api/src/lib/storage.js', 'api/src/lib/payments.js', 'k8s/configmap.yaml'],
    [IT],
  ),
];

export function summary() {
  const by = (t) => requirements.filter((r) => r.type === t).length;
  const tested = requirements.filter((r) => r.tests.length > 0).length;
  return { total: requirements.length, fr: by('FR'), nfr: by('NFR'), ext: by('EXT'), tested };
}
