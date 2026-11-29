# Anıkare'yi gerçek müşterilere açmak: şirket, ödeme ve KVKK rehberi

> Bu belge yazılımın hangi yasal gereksinimleri karşıladığını ve yayından önce **sizin** yapmanız gerekenleri
> özetler. Hukuki ve mali tavsiye değildir. Şirket türü ve vergi için bir **mali müşavire**, metinlerin son
> hâli için bir **avukata** danışın. Tarih: 29 Kasım 2026.

## 1. Kısa cevaplar

| Soru | Cevap |
|---|---|
| İlk yayında ödeme nasıl alınacak? | **Doğrudan ödeme (`PAYMENT_PROVIDER=offline`).** Misafir siteden fotoğraflarını seçip sipariş verir, parayı fotoğrafçıya elden ya da fotoğrafçının IBAN'ına öder. Fotoğrafçı panelde "Ödendi" deyince indirme açılır. Anıkare paraya dokunmaz ve satıştan pay almaz, geliri yalnızca abonelik. Böylece 6493 riski ve iyzico başvurusu ortadan kalkar. Satışın fişini/faturasını fotoğrafçı keser; ön bilgilendirme formu ve mesafeli satış sözleşmesi onayı bu modda da alınır. |
| Kartla ödeme açılacaksa ödeme sistemi değişmeli mi? | **Sağlayıcı (iyzico) kalabilir, ama ödeme modeli değişmeli.** Şu an para tek bir iyzico hesabına düşüyor ve fotoğrafçıya sonradan %85 ödeniyor. Bu, başkası adına para toplamaktır ve 6493 sayılı Kanun'a göre ödeme kuruluşu lisansı gerektirebilir. Doğrusu **iyzico Pazaryeri**: her fotoğrafçı "alt üye işyeri" olur, iyzico parayı bölerek fotoğrafçının payını doğrudan onun IBAN'ına, platform payını size gönderir. |
| Neden şirket kurmamız gerekiyor? | Düzenli satış ve komisyon geliri **ticari kazançtır**: vergi kaydı ve fatura zorunlu. iyzico üye işyeri başvurusu vergi levhası ister; bireysel hesap yalnızca "linkle ödeme" alabilir, pazaryeri veya site entegrasyonu açılmaz. ETBİS kaydı, KEP adresi, sözleşmelerdeki "satıcı / aracı hizmet sağlayıcı" bilgileri için de bir vergi mükellefi gerekir. |
| Hangi şirket? | Başlangıç için en hızlı ve ucuz yol, kuruculardan birinin **şahıs şirketi** (ya da ikinizin adi ortaklığı). Ortaklık ve yatırım için **limited şirket** daha uygundur. 29 yaşından küçükseniz Gelir Vergisi Kanunu m.20/A'daki **genç girişimci kazanç istisnası** için mali müşavirinize sorun. |
| Siteyi Codespaces'te yayınlayabilir miyiz? | Tanıtım için evet, gerçek müşteri için hayır. Codespaces bir geliştirme ortamıdır ve 30 dakika boşta kalınca uyur. Sunucuları da Türkiye dışındadır; bu durumda KVKK m.9 (yurt dışına aktarım) devreye girer. |

## 2. Instagram videosundaki dört tuzak: Anıkare'deki durum

Kaynak: @ugurbuilds.tr reel'inin açıklaması. Cezalar 2026 tutarlarıdır; tutarı Kurul, ihlalin ağırlığına göre belirler.

| Tuzak | Ceza (2026) | Önce | Şimdi |
|---|---|---|---|
| Kayıt formunda aydınlatma metni yok | 85.437 – 1.709.200 TL | Stüdyo ve müşteri kayıt formunda **yoktu**. Misafirin selfie öncesi açık rıza ekranı vardı. | Kayıt formlarında aydınlatma metni ve kullanım koşulları bağlantısı, önceden işaretlenmemiş zorunlu onay kutusu. Onayın sürümü ve zamanı veritabanında (`terms_version`, `terms_accepted_at`). |
| Veri güvenliği (açık tablo, sızıntıyı 72 saatte bildirmemek) | üst sınır 17.092.242 TL | Veritabanı internete açık değil; her uç kimlik ve sahiplik kontrolü yapıyor (testli: "başka fotoğrafçının etkinliğine erişilemez"). Şifreler bcrypt, sırlar `.env`'de, gitleaks taraması var. **Yazılı ihlal planı yoktu.** | Aşağıdaki 5. bölümde ihlal müdahale planı eklendi. Sunucu güvenlik başlıkları (HSTS, nosniff, frame engeli) eklendi. |
| İzinsiz kampanya e-postası | tek seferde birden fazla kişiye 143.090 TL'ye kadar | Platform hiç pazarlama iletisi göndermiyor. | Değişmedi. Gizlilik politikasına İYS ve ayrı onay kuralı yazıldı. Bülten eklenecekse önce İYS kaydı. |
| Tüketiciye satışta ön bilgilendirme yok | her satış için 3.973 TL | Ödeme ekranında **yoktu**. | Ödeme ekranında satıcı bilgisi; ön bilgilendirme formu ve mesafeli satış sözleşmesi bağlantıları; dijital içerikte cayma hakkı olmadığını da kapsayan zorunlu onay. Onay işaretlenmeden "Kartla öde" düğmesi açılmıyor, sunucu da onaysız siparişi reddediyor. Onayın sürümü ve zamanı siparişe kaydediliyor (`agreements_version`, `agreed_at`). |

## 3. Yazılımda yapılanlar (bu sürüm)

- **Yasal sayfalar** (`/yasal/...`): aydınlatma metni, misafir yüz verisi aydınlatma metni, kullanım koşulları (veri işleme hükümleri dahil), gizlilik ve çerez politikası, ön bilgilendirme formu, mesafeli satış sözleşmesi, KVKK başvuru yolu. Satış metinleri etkinliğin fotoğrafçısının bilgileriyle doluyor.
- **Şirket bilgileri tek yerde**: `web/src/legal/company.js`. Derlemede `VITE_LEGAL_*` ortam değişkenleriyle verilir; verilmeyen alan `[Şirket unvanı]` gibi köşeli parantezle görünür, böylece eksik bilgiyle yayına çıkıldığı fark edilir.
- **Satıcı bilgileri**: fotoğrafçı panelinde "Satıcı bilgileri" formu (unvan, VKN/TCKN, vergi dairesi, adres, e-posta). Tamamlanmamışsa panelde uyarı çıkar.
- **Misafir açık rızası**: zaten vardı. Biyometrik verinin özel nitelikli olduğu, rıza verilmezse fotoğrafların fotoğrafçıdan istenebileceği (rızanın özgür olması için alternatif), Anıkare'nin veri işleyen olduğu ve 18 yaş altı için veli notu eklendi.
- **Çerez bildirimi**: Anıkare reklam, analitik ve takip çerezi kullanmaz. KVKK çerez rehberine göre zorunlu çerezler için açık rıza gerekmez, bilgilendirme gerekir. Bu yüzden "kabul et / reddet" yerine tek seferlik bilgilendirme çubuğu var. Analitik eklenirse onay seçeneği eklenmeli ve araç onaydan önce yüklenmemeli.
- **Yurt dışına istek yok**: Google Fonts kaldırıldı, yazı tipleri ve fotoğraflar kendi sunucumuzdan geliyor. Yüz tanıma kendi sunucumuzda çalışıyor.
- **Yapay zekâ ile kopyalamaya karşı**: `robots.txt` bilinen yapay zekâ botlarını (GPTBot, ClaudeBot, CCBot, Google-Extended, PerplexityBot, Bytespider vb.) tamamen engeller. `ai.txt`, `/.well-known/tdmrep.json`, `X-Robots-Tag: noai, noimageai` ve `tdm-reservation: 1` başlıkları metin ve veri madenciliği hakkını saklı tutar. Depoya "tüm hakları saklıdır" lisansı (`LICENSE`) eklendi. **Sınırı:** bu önlemler kurallara uyan botları durdurur ve hukuki dayanak sağlar, kötü niyetli bir kopyalayıcıyı teknik olarak durduramaz. Ek önlem olarak Cloudflare'de **Security → Bots → Block AI bots** açılabilir. Depoyu **gizli (private)** tutmaya devam edin.

## 4. Yayından önce sizin yapacaklarınız (sırayla)

1. **Şirket**: mali müşavirle şahıs şirketi veya limited şirket kurun. Vergi levhası, e-Arşiv/e-Fatura başvurusu, KEP adresi.
2. **Alan adı ve e-posta**: `anikare.com.tr` veya benzeri. Yasal metinlerdeki `kvkk@...` adresi çalışır olmalı.
3. **Sunucu**: tercihen **Türkiye'de** bir sanal sunucu (2 çekirdek, 4 GB RAM ve üzeri). Yurt dışında olacaksa sağlayıcıyla **standart sözleşme** imzalayın ve imzadan sonra **5 iş günü içinde** Kurum'a bildirin (KVKK m.9). Cloudflare kullanırsanız aynı kural onun için de geçerlidir.
4. **Şirket bilgileri**: `web/.env.production` dosyasına `VITE_LEGAL_TITLE`, `VITE_LEGAL_ADDRESS`, `VITE_LEGAL_TAX_OFFICE`, `VITE_LEGAL_TAX_ID`, `VITE_LEGAL_MERSIS`, `VITE_LEGAL_EMAIL`, `VITE_LEGAL_KEP`, `VITE_LEGAL_PHONE`, `VITE_LEGAL_HOSTING` yazıp yeniden derleyin. Hiçbir yasal sayfada köşeli parantez kalmamalı.
5. **Avukat kontrolü**: `/yasal` altındaki yedi metni bir avukata okutun, özellikle dijital içerikte cayma istisnası (Danıştay'ın 2026'daki iptal kararının kapsamını kontrol ettirin) ve veri işleme hükümleri.
6. **Ödeme**: ilk yayında `PAYMENT_PROVIDER=offline` (doğrudan ödeme). Fotoğrafçılar panelde "Satıcı bilgileri → Ödeme talimatı" alanına IBAN'larını yazar. Kartla ödeme istenirse iyzico Pazaryeri başvurusu (vergi levhası, imza sirküleri, şirket IBAN'ı) ve kodda alt üye işyeri + bölünmüş ödeme (bkz. 6. bölüm). Canlı ortamda **asla** `mock` kullanmayın; mock kart istemeden "ödendi" sayar.
7. **ETBİS**: Ticaret Bakanlığı Elektronik Ticaret Bilgi Sistemi'ne kayıt (aracı hizmet sağlayıcı olarak). Satış yapan fotoğrafçılar da kendi kayıtlarından sorumludur.
8. **VERBİS**: Ana faaliyetiniz yüz tanıma (özel nitelikli veri) olduğundan eşik **10 çalışan ve 10 milyon TL bilanço**. İkisinin de altındaysanız kayıt istisnası büyük ihtimalle sizi kapsar. İstisna, aydınlatma, güvenlik ve ihlal bildirimi yükümlülüklerini **kaldırmaz**.
9. **5651 sayılı Kanun**: erişim kayıtları (Caddy günlükleri) saklanmalı. Sunucuda günlük döndürme ve en az 1 yıl, en fazla 2 yıl saklama ayarlayın.
10. **Fotoğrafçılarla sözleşme**: kullanım koşulları veri işleme hükümlerini içeriyor; büyük stüdyolar ayrı imzalı veri işleme sözleşmesi isteyebilir.

## 5. Veri ihlali müdahale planı (72 saat)

1. **Fark et ve sınırla** (ilk saatler): şüpheli erişimi kes, ilgili anahtarları değiştir (`JWT_SECRET`, veritabanı şifresi, depolama anahtarları), etkilenen servisi izole et. Günlükleri ve yedekleri dokunmadan sakla.
2. **Değerlendir**: hangi veri (hesap, sipariş, yüz izi), kaç kişi, hangi tarihler. Yüz izleri özel nitelikli olduğundan ağır ihlal sayılır.
3. **Kurul'a bildir**: öğrenmeden itibaren **72 saat** içinde, Kurum'un "Veri İhlali Bildirim Formu" ile. Bilgiler eksikse ilk bildirimi yap, sonra tamamla.
4. **İlgili kişilere bildir**: makul en kısa sürede, e-posta ile; etkilenen fotoğrafçılara (veri sorumlusu oldukları misafir verileri için) hemen.
5. **Kayıt ve ders**: olay kaydı, kök neden, alınan önlem. Kurul isteyebilir.

Sorumlular: Harun Can Eliaçık (teknik müdahale), Rümeysa Yücel (bildirimler ve iletişim). Kendi aranızda değiştirebilirsiniz.

## 6. Ödeme modeli

```
İlk yayın (offline, doğrudan ödeme):
  Misafir ──sipariş──► Anıkare (sipariş kaydı, para yok)
  Misafir ──450 ₺ elden / IBAN──► Fotoğrafçı ──"Ödendi"──► Anıkare indirmeyi açar
                                  ▲ satıcı ve tahsil eden fotoğrafçı; fişi/faturayı o keser

Tek hesapla kart (yapılmamalı):
  Misafir ──450 ₺──► iyzico ──► PLATFORM hesabı ──(elle, sonra)──► Fotoğrafçı %85
                                  ▲ başkası adına para toplama: lisans riski

Olması gereken (iyzico Pazaryeri):
  Misafir ──450 ₺──► iyzico ──┬──► Fotoğrafçının IBAN'ı  382,50 ₺ (alt üye işyeri)
                              └──► Platform hesabı        67,50 ₺ (komisyon, size fatura)
```

Kodda yapılacaklar (iyzico pazaryeri anahtarları gelince):
- Fotoğrafçı satıcı bilgilerini girerken iyzico'da **alt üye işyeri** oluşturulur (`subMerchantKey` saklanır). Bireysel fotoğrafçı TCKN ile, şirketli fotoğrafçı VKN ile.
- Ödeme başlatılırken her sepet kalemine `subMerchantKey` ve `subMerchantPrice` (satış tutarının %85'i) eklenir.
- Ödeme onayından sonra ürün teslim edildiği için kalemler iyzico'da **onaylanır** (approve); para ancak o zaman fotoğrafçıya aktarılır.
- Fotoğrafçı satıcı bilgilerini tamamlamadan satış açılmaz.

## Kaynaklar

- KVKK, mesai takibinde biyometrik veri ilke kararı (2026/921): <https://www.kvkk.gov.tr/Icerik/8762/>
- KVKK, standart sözleşmeler ve bildirim: <https://www.kvkk.gov.tr/Icerik/7929/Standart-Sozlesmeler>
- VERBİS istisna kriterleri (2025/1572, 2025/2393): <https://www.alomaliye.com/2026/01/13/kisisel-verileri-koruma-kurulunun-2025-1572-sayili-kararinin-uygulama-esaslari/>
- Mesafeli Sözleşmeler Yönetmeliği: <https://www.lexpera.com.tr/mevzuat/yonetmelikler/mesafeli-sozlesmeler-yonetmeligi>
- E-ticaret yükümlülükleri 2026: <https://bilalalyar.av.tr/?p=19967>
- Ticari elektronik ileti ve İYS: <https://bilalalyar.av.tr/verbis-kaydi-ve-ticari-elektronik-ileti-uyum-rehberi-2026/>
- iyzico Pazaryeri: <https://www.iyzico.com/en/iyzibazaar>, gerekli belgeler: <https://www.iyzico.com/en/help-center/application/required-documents/>
- 6493 sayılı Kanun: <https://alomaliye.com/2013/06/27/odeme-ve-menkul-kiymet-mutabakat-sistemleri-6493-sayili/>
- unslop (tasarım kuralları): <https://github.com/heydamir/unslop>, CC BY 4.0, Damir Sokolovsky
