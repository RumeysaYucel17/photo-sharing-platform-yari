# Ücretsiz pilot: sunucu, depolama, fotoğrafçı kurulumu ve pilot anlaşması

> Şirket kurulana kadar Anıkare'yi birkaç fotoğrafçıyla ücretsiz denemek için rehber. Hukuki ve mali tavsiye
> değildir; anlaşma taslağını imzalatmadan önce bir avukata okutun. Tarih: 29 Kasım 2026.

## 1. Pilotun kuralları

- Stüdyodan **hiçbir ad altında** para alınmaz: abonelik, kurulum ücreti, bağış yok. Para alındığı gün şirket açılmış olmalı.
- Misafirden gelen parayı **fotoğrafçı** alır (`PAYMENT_PROVIDER=offline`) ve fişini o keser. Pilot fotoğrafçıları vergi kayıtlı stüdyolardan seçilir.
- Yasal metinlerde işletmeci, kurucular olarak gerçek kişi şeklinde görünür (`VITE_LEGAL_TITLE` boş). Adres, KVKK e-postası ve sunucu bilgisi yine zorunlu.
- KVKK yükümlülükleri ücretsiz olsa da aynıdır: aydınlatma, açık rıza, güvenlik, 72 saatte ihlal bildirimi.

Açmak için sunucudaki `.env`: `PILOT_MODE=1`, `PILOT_QUOTA_GB=50`, `PAYMENT_PROVIDER=offline`.
Web için `web/.env.production` (örneği: `web/.env.production.example`): `VITE_PILOT=1` ve adres/e-posta/barındırma.
Pilot açıkken yeni stüdyolar ücretsiz **Pilot** planıyla başlar ve ücretli plana kendileri geçemez.
Ücretli döneme geçerken `PILOT_MODE=0` yapılır, stüdyolar yönetici panelinden ücretli plana taşınır.

## 2. Sunucu ve depolama nereden gelecek?

Depolamayı ayrıca bir yerden almanız gerekmez: **fotoğraflar sunucunun kendi diskinde** tutulur (`STORAGE_DRIVER=local`).
Her stüdyonun kotası (Pilot planında 50 GB) bu diskin içinden ayrılan bir sınırdır, fiziksel ayrı bir alan değil.

Neden Türkiye'de bir sunucu ve kendi diski?
- Misafir fotoğrafları kişisel veri, yüz izleri özel nitelikli veri. Sunucu ve disk Türkiye'deyse yurt dışına aktarım (KVKK m.9) hiç doğmaz.
- Cloudflare R2, AWS S3, Codespaces gibi yurt dışı servisler standart sözleşme ve Kurum'a bildirim ister; pilot için gereksiz yük.

Ne kadar disk gerekir? Bir düğün ortalama 1.500–3.000 kare × ~8–12 MB = **15–35 GB** (orijinal + önizleme).
Galeriler etkinlikten 90 gün sonra kendiliğinden silindiği için disk sürekli dolmaz. 3–5 pilot stüdyo için **150–250 GB SSD** yeterli.

### Sunucu kiralarken sorulacaklar

| Gereksinim | Neden |
|---|---|
| Veri merkezi **Türkiye'de** | KVKK m.9 |
| 4 vCPU (en az 2), 8 GB RAM (en az 4) | Yüz tanıma modeli ~1,6 GB, veritabanı 1 GB; bellek sınırları `docker-compose.yml`'de |
| 150 GB+ SSD, ek disk eklenebilmeli | Fotoğraflar |
| Ubuntu 22.04 veya 24.04, root/SSH erişimi | `scripts/server-setup.sh` buna göre yazıldı |
| Sabit IPv4, aylık trafik kotası yüksek ya da sınırsız | Misafirler fotoğraf indirir |
| Otomatik yedek ya da anlık görüntü (snapshot) seçeneği | `scripts/backup-now.sh`'a ek güvence |

Türkiye'de veri merkezi olan birçok sağlayıcı "VPS / bulut sunucu" satıyor; birkaçının bu tablodaki değerlere göre aylık fiyatını karşılaştırın.
Ödemeyi kendi banka kartınızla yapabilirsiniz; şirket kurulunca fatura şirkete geçirilir. Alan adı (`anikare.com.tr` vb.) aynı sağlayıcıdan ya da
herhangi bir kayıt kuruluşundan alınır.

Kurulum adımları: [DEPLOY.md](DEPLOY.md) ve [DOMAIN.md](DOMAIN.md). Özetle: `scripts/server-setup.sh` → `.env` doldur →
`docker compose up -d --build` → alan adının A kaydını sunucu IP'sine yönlendir. HTTPS'i Caddy kendisi alır.

## 3. QR kodlar

Kod üretmeniz gerekmez, sistem üretir. Fotoğrafçı etkinliği açarken masa sayısını yazar; panelde **QR kartları** sekmesinde her masa için
ayrı kod çıkar (`/e/<etkinlik>?masa=12`). **Yazdır** düğmesiyle A4'e basılır, kesilip masalara konur. Kart masa numarasını bildiği için
tekrar çekim istekleri "Masa 12" diye gelir.

## 4. Fotoğrafçının tarafında kurulum: makineden siteye

Hedef: fotoğrafçı hiçbir program kurmadan, çektiği kare birkaç saniyede sitede olsun. Üç yol var, en kolayından:

### A) Laptop + "Klasörü canlı izle" (kurulum yok, önerilen)

1. Düğünde laptop açık; internet mekânın Wi-Fi'ından ya da **telefonun hotspot'undan**.
2. Makine fotoğrafları laptoptaki bir klasöre aktarır:
   - **Kabloyla ya da Wi-Fi ile tethering:** üreticinin ücretsiz programı (Canon EOS Utility, Nikon NX Tether, Sony Imaging Edge Desktop,
     Fujifilm X Acquire) her kareyi anında bir klasöre yazar. Lightroom Classic'in "Tethered Capture" özelliği de olur.
   - **Kart okuyucu:** belirli aralıklarla kart takılıp klasöre kopyalanır (canlı değil ama yeterli).
3. Chrome ya da Edge'de panel → etkinlik → **Fotoğraflar** → **Klasörü canlı izle** → klasörü seç. Klasöre düşen her yeni kare önce
   önizleme olarak (saniyeler içinde), sonra orijinal olarak yüklenir. Sayfa yenilense de yüklenenleri tekrar göndermez.
4. Sekme açık ve önde kalmalı; ekran kararmasın diye sayfa uyku kilidi ister. Laptop kapağı kapanırsa yükleme durur.

### B) Telefonla (laptop yoksa ya da fotoğrafçı uzaktaysa)

1. Makinenin telefon uygulaması (Canon Camera Connect, Nikon SnapBridge, Sony Creators' App, Fujifilm XApp) kareleri Wi-Fi/Bluetooth ile
   telefona aktarır. Çoğu makinede "çekerken otomatik gönder" ayarı vardır; bu ayar genelde küçültülmüş JPEG gönderir, önizleme için idealdir.
2. Telefondan panele girilir → **Fotoğraflar** → dosya seç → aktarılan kareler seçilir. Telefonda klasör izleme yok; birkaç dakikada bir
   seçim yapılır.
3. Orijinaller düğünden sonra bilgisayardan aynı etkinliğe yüklenir.

### C) Arka planda yükleyici (ileri seviye)

`uploader/` klasöründeki program tarayıcı kapalıyken de çalışır, internet kesilirse sıraya alır. Bilgisayarda Node.js gerekir;
komut panelde **Ayarlar → Arka planda yükleyici** altında hazır gelir. Pilotta yalnızca teknik bilgisi olan fotoğrafçıya önerin.

### Fotoğrafçıya ilk kurulumu nasıl yaparsınız?

Çoğu zaman kurulacak bir şey yoktur. İlk düğünden önce 20 dakikalık bir görüşme yeterli:
1. Birlikte stüdyo hesabını açın, **Satıcı bilgileri**ni ve ödeme talimatını (IBAN) girin.
2. Deneme etkinliği oluşturun, QR kartlarından birini yazdırıp telefonla okutun, selfie ile kendinizi bulun.
3. Fotoğrafçının makinesini laptopa bağlayıp tethering programını açın, **Klasörü canlı izle** ile 5–10 kare deneyin.
4. Uzaktaysanız aynı adımları görüntülü görüşmede ekran paylaşarak yapın. Laptopa uzaktan erişmeniz gerekmez.

## 5. Pilot katılım anlaşması (taslak)

> Taslaktır; imzalatmadan önce avukata okutun. Köşeli parantezleri doldurun. İki nüsha, ya da e-imza / e-posta onayı.

**ANIKARE PİLOT KATILIM ANLAŞMASI**

**Taraflar.** Bir yanda Harun Can Eliaçık ve Rümeysa Yücel ("Anıkare"), adres: [adres], e-posta: [e-posta].
Diğer yanda [stüdyo unvanı], vergi no: [VKN/TCKN], adres: [adres] ("Stüdyo").

**1. Konu.** Anıkare, düğün ve etkinlik fotoğraflarının misafirlerle yüz tanıma yoluyla paylaşıldığı yazılımı Stüdyo'ya pilot
olarak kullandırır. Amaç yazılımın gerçek etkinliklerde denenmesi ve geri bildirim toplanmasıdır.

**2. Süre.** Pilot [başlangıç tarihi] ile [bitiş tarihi] arasında ya da Stüdyo'nun [5] etkinliği tamamlanana kadar sürer;
hangisi önce gelirse.

**3. Ücret.** Pilot süresince Stüdyo'dan abonelik ücreti dahil hiçbir bedel alınmaz. Pilot sonrası ücretli kullanım ancak Stüdyo'nun
ayrıca onayıyla başlar; fiyatlar geçişten en az 30 gün önce yazılı bildirilir. Stüdyo ücretli kullanıma geçmezse hesabı ve verileri
silinir.

**4. Misafir satışları.** Misafirlere fotoğraf satışında satıcı Stüdyo'dur. Ödemeyi Stüdyo doğrudan alır, fiş veya faturayı
Stüdyo düzenler; vergi ve tüketici mevzuatındaki yükümlülükler Stüdyo'ya aittir. Anıkare paraya aracılık etmez ve satıştan pay almaz.

**5. Kişisel veriler.** Etkinlik ve misafir verileri bakımından Stüdyo veri sorumlusu, Anıkare veri işleyendir. Anıkare verileri
yalnızca Stüdyo'nun talimatıyla ve kullanım koşullarındaki veri işleme hükümlerine göre işler, Türkiye'deki sunucularda tutar,
etkinlikten [90] gün sonra siler, bir ihlali öğrendiğinde Stüdyo'yu gecikmeksizin bilgilendirir. Stüdyo, çifti etkinlikte yüz tanımalı
paylaşım yapılacağı konusunda bilgilendirir; misafirlerin açık rızası sistemde ayrıca alınır.

**6. Hizmet düzeyi.** Pilot hizmet "olduğu gibi" sunulur; kesintisiz çalışma garantisi verilmez. Anıkare, etkinlik günü ulaşılabilir
olacağı bir telefon numarası verir: [telefon]. Stüdyo, sistem çalışmazsa fotoğrafları alışılmış yöntemle teslim etmeye hazırlıklı olur.

**7. Geri bildirim ve referans.** Stüdyo, pilot boyunca geri bildirim verir. Stüdyo'nun adı veya çalışmaları tanıtımda ancak
yazılı izniyle kullanılır.

**8. Fikrî haklar.** Yazılımın tüm hakları Anıkare'ye, fotoğrafların hakları Stüdyo'ya aittir.

**9. Fesih.** Taraflar anlaşmayı 7 gün önceden yazılı bildirimle sona erdirebilir. Sona ermede Stüdyo verilerini 30 gün içinde
indirebilir; sonra veriler silinir.

**10. Uygulanacak hukuk.** Türk hukuku uygulanır; uyuşmazlıklarda [şehir] mahkemeleri yetkilidir.

Tarih: [tarih]

| Anıkare | Stüdyo |
|---|---|
| Harun Can Eliaçık · Rümeysa Yücel | [yetkili ad soyad] |
| İmza: | İmza: |
