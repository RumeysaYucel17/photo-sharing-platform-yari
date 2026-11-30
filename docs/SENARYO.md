# Anıkare baştan sona: bir düğün gecesinin hikâyesi ve kodun içindeki yolculuk

Bu belge, sitenin bütün döngüsünü bir senaryo üzerinden anlatır: kim ne yapıyor, o anda hangi kod çalışıyor,
veri nereye gidiyor, nasıl ayrıştırılıyor ve para nasıl hareket ediyor.

Karakterler: **Selin** (fotoğrafçı, "Işık Fotoğrafçılık"), **Ayşe ve Mehmet** (çift), **Zeynep** (12 numaralı
masadaki misafir). Hepsi kurgusaldır.

```
Tarayıcı (React)  ──HTTPS──►  Caddy  ──►  API (Node/Express)  ──►  PostgreSQL + pgvector
                                │              │   │                     ▲
                                │              │   └──► Redis (kuyruk, canlı bildirim)
                                │              │              │
                                │              │              ▼
                                │              │        Worker (BullMQ) ──► Yüz servisi (Python, InsightFace)
                                │              └──► Depolama (yerel disk veya S3/R2)
                                └── statik site (React derlemesi), güvenlik başlıkları, robots/ai.txt
Ödeme: API ──► iyzico ödeme sayfası ──► iyzico geri dönüş ──► API doğrular
```

## 1. Selin hesap açar

1. Selin ana sayfada **Stüdyo hesabı açın**'a basar (`/studyo/kayit`, `web/src/pages/Auth.jsx`).
2. Ad, stüdyo adı, telefon, e-posta, şifre yazar; **kullanım koşulları ve aydınlatma metni** kutusunu işaretler.
   Kutu önceden işaretli değildir; işaretlenmeden form gönderilmez.
3. Tarayıcı `POST /api/auth/register` gönderir. API'de (`api/src/routes/auth.js`):
   - **Ayrıştırma ve doğrulama**: gövde Zod şemasından geçer. E-posta küçük harfe çevrilir, şifre en az 8
     karakter olmalı, `acceptTerms` tam olarak `true` olmalı. Uymayan istek 400 ve Türkçe hata mesajıyla döner.
   - Aynı e-posta varsa 409.
   - Şifre **bcrypt** ile özetlenir (geri çevrilemez), kullanıcı `users` tablosuna yazılır. Hangi koşul sürümünü
     ne zaman onayladığı da yazılır (`terms_version`, `terms_accepted_at`).
   - En ucuz abonelik planı atanır, imzalı bir **JWT** döner. Tarayıcı bunu saklar ve sonraki her istekte
     `Authorization: Bearer ...` başlığıyla gönderir.
4. Panelde "Satıcı bilgilerinizi tamamlayın" uyarısı çıkar. Selin unvanını, vergi veya T.C. kimlik numarasını ve
   adresini girer (`PUT /api/auth/me/seller`). Misafire satışta satıcı Selin'dir; bu bilgiler ön bilgilendirme
   formunda yasal olarak gösterilmek zorundadır.

## 2. Etkinlik ve QR kartlar

1. Selin **Yeni etkinlik** ile "Ayşe & Mehmet Düğün"ü oluşturur: fotoğraf başı fiyat 150 ₺, masa sayısı 20,
   çift galerisi şifresi (`POST /api/events`).
2. API bir **slug** (`ayse-mehmet-dugun-x7k2`), bir **yükleme anahtarı** ve çift şifresinin bcrypt özetini üretir.
3. Etkinlik bir **durum makinesine** bağlıdır: `taslak → canlı → teslim edildi → arşiv`
   (`api/src/domain/stateMachines.js`). Kurala aykırı geçiş (ör. taslaktan arşive) 409 ile reddedilir.
4. Panel her masa için bir QR kart basar. Kodun içinde adres ve masa numarası vardır: `/e/<slug>?masa=12`.

## 3. Düğün gecesi: fotoğraf çekilir ve iki saniyede yayına girer

1. Selin'in laptopunda **canlı yükleyici** (`uploader/index.js`) açıktır ve makinenin kartından gelen klasörü izler.
2. Yeni bir JPEG düşünce yükleyici:
   - `POST /api/upload/photos` ile kayıt açar. API, depolamaya doğrudan yükleme için **imzalı adresler** döner;
     dosya API sunucusunun belleğinden geçmez.
   - **Önce** ~2048 piksellik hafif bir önizleme üretip yükler, sonra `.../complete {part:'preview'}` der.
     Salon interneti yavaş olsa bile misafir fotoğrafı birkaç saniyede görür.
   - Orijinal dosya arkadan, sıra boşalınca yüklenir. İnternet koparsa bekler, kaldığı yerden devam eder; durum
     `.photoshare-state.json` dosyasında tutulur, aynı fotoğraf iki kez yüklenmez.
3. API işi **Redis'teki BullMQ kuyruğuna** atar. **Worker** (`api/src/worker.js`) işi alır:
   - `sharp` ile küçük resim ve üzerinde stüdyo adı yazan **filigranlı** görüntü üretir.
   - Fotoğrafı **yüz servisine** (`face/app.py`) gönderir. Servis her yüz için 512 sayıdan oluşan bir yüz izi
     (vektör) çıkarır.
   - Vektörler `faces` tablosuna, **pgvector** sütununa yazılır.
   - İş başarısız olursa artan bekleme süresiyle en fazla 5 kez yeniden denenir.
4. Fotoğraf `ready` olur; Redis yayın kanalı üzerinden açık panellere **canlı bildirim** (SSE) gider.

## 4. Zeynep kendini bulur

1. Zeynep masadaki kartı okutur ve `/e/<slug>?masa=12` açılır. Uygulama indirmez, hesap açmaz.
2. Sayfa `GET /api/g/<slug>` ile etkinliği, fiyatı ve satıcı bilgisini alır.
3. **Açık rıza ekranı**: selfie'nin kaydedilmeyeceği, yüz izinin biyometrik (özel nitelikli) veri olduğu, yalnızca
   bu etkinlik için kullanılacağı, galeri kapanınca silineceği, rıza vermezse fotoğrafları fotoğrafçıdan
   isteyebileceği yazar. Kutu işaretlenmeden **Devam et** açılmaz.
4. Zeynep selfie çeker. Tarayıcı fotoğrafı `POST /api/g/<slug>/selfie` ile `consent=true` alanıyla gönderir:
   - `multer` dosyayı **bellekte** tutar, diske yazmaz.
   - API onu yüz servisine yollar ve tek bir vektör alır. Selfie'nin kendisi hiçbir yere kaydedilmez.
   - Vektör, rıza sürümü ve rıza zamanıyla `guest_sessions` tablosuna yazılır; Zeynep'e bir misafir anahtarı döner.
5. **Eşleştirme**: veritabanı, bu etkinlikteki bütün yüz vektörleri arasında Zeynep'in vektörüne kosinüs
   mesafesi `0,58`'den küçük olanları bulur (`matchPhotos`, pgvector `<=>` operatörü). Binlerce kare içinden
   yalnızca Zeynep'in olduğu fotoğraflar döner, **filigranlı** önizleme adresleriyle.
6. Bir kareyi beğenmezse **Tekrar çekilmek istiyorum** der. İstek masa numarasıyla kaydedilir ve Selin'in
   telefonuna anında düşer: "Masa 12 tekrar çekim istiyor".
7. Zeynep istediği an **Yüz verimi sil** der; vektör silinir.

## 5. Ödeme

1. Zeynep üç fotoğrafı sepete ekler, **Satın al**'a basar.
2. Ödeme penceresinde ad, soyad, e-posta, telefon girer. Satıcının (Selin) unvanını ve vergi numarasını görür.
   **Ön bilgilendirme formu** ve **mesafeli satış sözleşmesi** bağlantılarını açabilir. Onay kutusunu işaretler;
   kutu "anında teslim edilen dijital içerikte cayma hakkım yok" bilgisini de kapsar. İşaretlemeden
   **Kartla öde · 450 ₺** düğmesi açılmaz.
3. `POST /api/g/<slug>/checkout`:
   - Zod ile ayrıştırılır; `agreements: true` yoksa 400.
   - **Tutarı tarayıcı değil sunucu hesaplar**: fotoğrafların bu etkinliğe ait ve hazır olduğu doğrulanır,
     fiyat veritabanından okunur. 3 × 150 = 450 ₺; platform payı %15 = 67,50 ₺.
   - Sipariş `pending` olarak yazılır. Onay sürümü ve zamanı da yazılır (`agreements_version`, `agreed_at`); bu,
     ileride "bilgilendirildim mi" tartışmasında ispattır.
   - iyzico ödeme formu başlatılır ve Zeynep iyzico'nun sayfasına yönlenir. **Kart bilgisi bize hiç gelmez.**
4. Zeynep öder. iyzico `POST /api/payments/iyzico/callback`'e bir belirteç gönderir. API:
   - Belirteçle iyzico'ya **kendisi sorar** (geri dönüşte gelen veriye güvenmez).
   - Ödenen tutar sipariş tutarıyla **kuruşu kuruşuna** eşleşmezse siparişi `failed` yapar.
   - Eşleşirse `paid` yapar, Selin'in paneline "satış" bildirimi gider.
5. Zeynep sipariş sayfasında filigransız orijinalleri **süreli, imzalı** indirme bağlantılarıyla indirir.
   Bağlantı sipariş anahtarı olmadan açılmaz.

**İlk yayındaki hâli: doğrudan ödeme (`PAYMENT_PROVIDER=offline`).** 1–3. adımlar aynıdır, yalnızca
platform payı 0 ₺'dir ve düğme **Siparişi oluştur · 450 ₺** yazar. Sonra:

4. Sipariş `pending` ve `payment_method = 'offline'` yazılır; Selin'in paneline "Ödeme bekleyen sipariş" bildirimi
   gider. Zeynep iyzico'ya değil sipariş sayfasına yönlenir. Orada Selin'in ödeme talimatını (IBAN, alıcı adı),
   tutarı ve 8 haneli sipariş kodunu görür. **İndirme bağlantısı henüz verilmez.**
5. Zeynep 450 ₺'yi Selin'e elden verir ya da havale açıklamasına sipariş kodunu yazarak gönderir.
6. Selin panelde **Siparişler** sekmesinde **Ödendi**'ye basar. `POST /api/events/<id>/orders/<id>/mark-paid`
   yalnızca o fotoğrafçının etkinliğindeki, bekleyen **ve** doğrudan ödemeli siparişi değiştirir; kartla ödenen
   siparişe elle dokunulamaz, ikinci kez onaylanamaz (409). Zeynep'in açık sipariş sayfası birkaç saniye içinde
   kendiliğinden yenilenir ve indirme açılır. Fişi veya faturayı Selin keser.

> Kartla ödeme açılırsa bu adım **iyzico Pazaryeri** ile yapılmalı: 382,50 ₺ doğrudan Selin'e, 67,50 ₺ platforma.
> Ayrıntı: `docs/CANLIYA-ALMA-HUKUK.md`, 6. bölüm.

## 6. Düğünden sonra

1. Selin etkinliği **teslim edildi** yapar. Ayşe ve Mehmet `/g/<slug>` adresinden şifreyle girer veya müşteri
   hesaplarına ekler, bütün fotoğrafları filigransız görür.
2. Albüme basılacakları kalple seçer ve onaylarlar. Seçim kilitlenir, Selin bildirim alır ve listeyi indirir.
3. **Tümünü indir** dediklerinde worker arka planda zip hazırlar.
4. **Saklama iki aşamalıdır** (`api/src/lib/maintenance.js`, saatlik bakım işi):
   - Etkinlikten **90 gün** sonra (`face_expires_at`) misafirlerin yüz vektörleri ve oturumları tek SQL ifadesiyle
     silinir. Galeri açık kalır; misafir sayfası "yüzle arama süresi doldu" der, selfie ucu 410 döner.
   - Selin'in etkinlikte seçtiği **3/6/12/24 ay** dolunca (`expires_at`) galeri, fotoğraflar ve kalan her şey
     silinir. Son 30 günde çiftin galerisinde "süre dolmadan indirin" uyarısı çıkar.
   - Bu silmede ödenmiş siparişler kalır ama Zeynep'in adı, e-postası ve telefonu çıkarılır; tutar, tarih, adet,
     fotoğrafçı ve etkinlik adı muhasebe ve istatistik için durur. Ödenmemiş siparişler silinir. Satış kayıtları vergi mevzuatı gereği kalır.

## 7. Bellek (RAM) sorunu: nasıl çözdük, nasıl çözeceğiz

**Sorun:** Sistem yedi servisten oluşuyor. En ağırı yüz servisi: InsightFace modeli tek başına yaklaşık 1 GB
RAM kullanıyor. 512 MB'lık ücretsiz sunucularda açılmıyor. Ayrıca büyük JPEG'leri işleyen `sharp` ve Node
süreçlerinde **hiçbir üst sınır yoktu**: biri şişerse işletim sistemi rastgele bir süreci (çoğu zaman
veritabanını) öldürebilirdi.

**Daha önce yapılanlar:**
- Codespace en az **8 GB RAM**'li makinede açılıyor (`.devcontainer/devcontainer.json`).
- Sunucu kurulum betiği, RAM 6 GB'tan azsa **4 GB takas alanı** açıyor (`scripts/server-setup.sh`).
- Yüz servisi **tek işçiyle** çalışıyor; model bir kez yükleniyor.
- Worker aynı anda en fazla **2 fotoğraf** işliyor, `sharp` en fazla 2 iş parçacığı kullanıyor.
- Dosyalar API'nin belleğinden geçmiyor; tarayıcı ve yükleyici depolamaya **doğrudan** yüklüyor.
- Selfie yalnızca bellekte ve tek bir istek boyunca duruyor.

**Bu sürümde eklenenler (`docker-compose.yml`):**

| Servis | Üst sınır | Not |
|---|---|---|
| PostgreSQL | 1 GB | |
| Redis | 320 MB | `maxmemory 256mb`, `noeviction`: kuyruktaki işler silinmez, dolarsa yeni iş reddedilir |
| Yüz servisi | 1,6 GB | `OMP_NUM_THREADS=2`: ani sıçramaları önler |
| API, worker | 768 MB | Node yığın sınırı 512 MB; sızıntıda süreç temiz kapanır, Docker yeniden başlatır |
| Caddy | 192 MB | |
| Yedekleme | 256 MB | |

Bunlara ek olarak `sharp` önbelleği 64 MB ile sınırlandı. Bir servis sınırını aşarsa yalnızca o servis yeniden
başlar; sunucunun tamamı kilitlenmez.

**Büyüyünce yapılacaklar:**
1. **Yüz servisini ayırmak**: ayrı bir makinede çalıştırıp worker'ları kuyruktan beslemek. Kubernetes
   manifestlerinde (`k8s/`) zaten ayrı dağıtım ve otomatik ölçekleme (HPA) olarak duruyor.
2. **Daha hafif model**: ONNX çalışma zamanında `int8` nicelenmiş model, belleği yaklaşık yarıya indirir.
   `FACE_BACKEND=sface` seçeneği bunun hafif sürümü olarak hazır.
3. **Depolamayı dışarı almak**: `STORAGE_DRIVER=s3` ile Cloudflare R2 veya S3. Disk ve bellek baskısı sunucudan çıkar.
4. **İzleme**: Prometheus metrikleri hazır (`/api/metrics`); bellek kullanımı %80'i geçince uyarı kurulmalı.

## 8. Güvenlik ve kopyalama koruması (kısaca)

- Her istek kimlik ve **sahiplik** kontrolünden geçer: Selin, başka fotoğrafçının etkinliğini göremez
  (otomatik testli).
- Hatalı giriş denemeleri IP başına sınırlı (15 dakikada 10 deneme).
- Sunucu başlıkları: HSTS, `nosniff`, çerçeveye gömme yasağı, kamera izni yalnızca kendi sitemize.
- Yapay zekâ botlarına kapalı: `robots.txt`, `ai.txt`, `tdmrep.json`, `X-Robots-Tag: noai`; galeriler ve paneller
  arama motorlarına da kapalı. Depo gizli ve "tüm hakları saklıdır" lisanslı.
