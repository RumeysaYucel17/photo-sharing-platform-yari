/**
 * Yasal metinler: /yasal/:doc
 *  - aydinlatma        KVKK m.10 aydınlatma metni (hesaplar, alıcılar, ziyaretçiler)
 *  - misafir           Misafir yüz verisi aydınlatma metni (özel nitelikli veri, KVKK m.6)
 *  - kullanim          Kullanım koşulları (stüdyo ve müşteri), veri işleme hükümleri dahil
 *  - gizlilik          Gizlilik ve çerez politikası
 *  - on-bilgilendirme  Ön bilgilendirme formu (Mesafeli Sözleşmeler Yönetmeliği m.5)
 *  - mesafeli-satis    Mesafeli satış sözleşmesi
 *  - basvuru           KVKK m.11 başvuru yolu
 * Satışa ait iki metin ?e=<etkinlik> ile açılırsa satıcının (fotoğrafçının) bilgileri doldurulur.
 *
 * Bu metinler yazılımın gereksinimlerini karşılayan taslaklardır; yayına almadan önce bir avukata
 * kontrol ettirilmelidir.
 */
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { Logo } from '../components/ui.jsx';
import { company as C, LEGAL_UPDATED, LEGAL_VERSION } from '../legal/company.js';

const TITLES = {
  aydinlatma: 'Kişisel verilerin işlenmesine ilişkin aydınlatma metni',
  misafir: 'Misafirler için yüz verisi aydınlatma metni',
  kullanim: 'Kullanım koşulları',
  gizlilik: 'Gizlilik ve çerez politikası',
  'on-bilgilendirme': 'Ön bilgilendirme formu',
  'mesafeli-satis': 'Mesafeli satış sözleşmesi',
  basvuru: 'KVKK kapsamındaki haklarınız ve başvuru',
};

// İşletmeci kimliği: şirket kurulmadan önce kurucular (gerçek kişi); boş alanlar hiç yazılmaz
const Op = () => (
  <>
    {[
      // Şirket yokken: "Harun Can Eliaçık ve Rümeysa Yücel (Karemde, gerçek kişiler)"
      `${C.title} (${C.brand}${C.isCompany ? '' : ', gerçek kişiler'})`,
      C.address,
      C.taxId && `${C.taxOffice ? `${C.taxOffice} V.D. ` : ''}${C.taxId}`,
      C.mersis && `MERSİS ${C.mersis}`,
      `e-posta ${C.email}`,
      C.kep && `KEP ${C.kep}`,
      C.phone && `telefon ${C.phone}`,
    ]
      .filter(Boolean)
      .join(', ')}
  </>
);

function useSeller(slug) {
  const [ev, setEv] = useState(null);
  useEffect(() => {
    if (!slug) return;
    api(`/g/${slug}`)
      .then((r) => setEv(r.event))
      .catch(() => setEv(null));
  }, [slug]);
  return ev;
}

function Seller({ ev }) {
  const s = ev?.seller;
  if (!s) return <p>Satıcı bilgileri, satın alma sırasında ilgili etkinliğin fotoğrafçısına göre bu forma eklenir.</p>;
  return (
    <dl className="legal-dl">
      <dt>Unvan / ad soyad</dt>
      <dd>{s.title || ev.studioName}</dd>
      <dt>Adres</dt>
      <dd>{s.address || '—'}</dd>
      <dt>Vergi dairesi ve numarası</dt>
      <dd>{s.taxOffice ? `${s.taxOffice} / ${s.taxId}` : s.taxId || '—'}</dd>
      <dt>Telefon</dt>
      <dd>{s.phone || '—'}</dd>
      <dt>E-posta</dt>
      <dd>{s.email || '—'}</dd>
    </dl>
  );
}

function Aydinlatma() {
  return (
    <>
      <p>
        6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) m.10 uyarınca, {C.brand} platformunu kullanan stüdyo ve müşteri hesabı
        sahipleri, fotoğraf satın alan kişiler ve siteyi ziyaret edenler için hazırlanmıştır.
      </p>
      <h2>Veri sorumlusu</h2>
      <p>
        <Op />
      </p>
      <p>
        Etkinlik fotoğrafları ve misafirlerin yüz verileri bakımından veri sorumlusu, etkinliği oluşturan fotoğrafçıdır; {C.brand} bu
        verileri fotoğrafçı adına ve onun talimatıyla işleyen <b>veri işleyen</b> konumundadır. Misafirler için ayrı metin:{' '}
        <Link to="/yasal/misafir">Misafir aydınlatma metni</Link>.
      </p>
      <h2>Hangi verileri, hangi amaçla ve hangi hukuki sebeple işliyoruz</h2>
      <table className="legal-table">
        <thead>
          <tr>
            <th>Veri</th>
            <th>Amaç</th>
            <th>Hukuki sebep (KVKK m.5)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Ad soyad, e-posta, telefon, şifre (geri çevrilemez özet olarak), stüdyo adı</td>
            <td>Hesabın açılması ve yönetimi, giriş, destek</td>
            <td>Sözleşmenin kurulması ve ifası (m.5/2-c)</td>
          </tr>
          <tr>
            <td>Satıcı bilgileri: unvan, vergi numarası, adres (fotoğrafçılar)</td>
            <td>Misafirlere ön bilgilendirme ve fatura bilgisi sunulması</td>
            <td>Kanunlarda öngörülme ve hukuki yükümlülük (m.5/2-a, ç)</td>
          </tr>
          <tr>
            <td>Alıcının ad soyad, e-posta, telefon, sipariş ve ödeme kayıtları</td>
            <td>Satışın gerçekleştirilmesi, indirme bağlantısı, muhasebe ve uyuşmazlık kayıtları</td>
            <td>Sözleşmenin ifası, hukuki yükümlülük, bir hakkın tesisi (m.5/2-c, ç, e)</td>
          </tr>
          <tr>
            <td>IP adresi, tarih-saat, istek kayıtları</td>
            <td>Bilgi güvenliği, kötüye kullanımın önlenmesi, 5651 sayılı Kanun kapsamındaki kayıtlar</td>
            <td>Hukuki yükümlülük ve meşru menfaat (m.5/2-ç, f)</td>
          </tr>
        </tbody>
      </table>
      <p>
        Kart bilgileriniz platforma hiç gelmez. Misafir ödemesi ya doğrudan fotoğrafçıya (elden ya da havaleyle) yapılır ya da, açıksa,
        lisanslı ödeme kuruluşu iyzico'nun sayfasında alınır.
      </p>
      <h2>Aktarım</h2>
      <p>
        Veriler; siparişin teslimi için satıcı fotoğrafçıya, kartla ödeme açıksa ödeme için iyzico'ya (lisanslı ödeme kuruluşu), barındırma
        için {C.hosting} hizmet sağlayıcısına ve yasal zorunluluk hâlinde yetkili kurumlara aktarılır. Sunucuların Türkiye dışında olması
        hâlinde aktarım KVKK m.9 uyarınca standart sözleşme ile yapılır ve Kurum'a bildirilir. Pazarlama amaçlı hiçbir aktarım yapılmaz.
      </p>
      <h2>Toplama yöntemi</h2>
      <p>Web sitesindeki formlar, fotoğrafçının yükleyicisi ve ödeme kuruluşunun bildirimleri aracılığıyla elektronik ortamda toplanır.</p>
      <h2>Saklama süresi</h2>
      <p>
        Hesap verileri hesap silinene kadar; sipariş ve ödeme kayıtları vergi ve ticaret mevzuatındaki süreler (genel olarak 10 yıl)
        boyunca; erişim kayıtları en fazla 2 yıl saklanır. Süre dolunca veriler silinir veya anonim hâle getirilir.
      </p>
      <h2>Haklarınız</h2>
      <p>
        KVKK m.11 kapsamındaki haklarınızı ve başvuru yolunu <Link to="/yasal/basvuru">bu sayfada</Link> bulabilirsiniz.
      </p>
    </>
  );
}

function Misafir() {
  return (
    <>
      <p>
        Bu metin, düğün ve etkinliklerde masadaki QR kodu okutarak kendi fotoğraflarını bulmak isteyen misafirler içindir. Misafir
        sayfasında, selfie çekilmeden önce aynı bilgiler gösterilir ve <b>açık rızanız</b> ayrıca istenir.
      </p>
      <h2>Veri sorumlusu ve veri işleyen</h2>
      <p>
        Veri sorumlusu, etkinliği oluşturan ve adı misafir sayfasında yazan fotoğrafçıdır. <Op /> bu verileri fotoğrafçı adına işleyen veri
        işleyendir.
      </p>
      <h2>İşlenen veri</h2>
      <p>
        Selfie'niz yalnızca bellekte işlenir ve <b>kaydedilmez</b>. Ondan, yüzünüzü fotoğraflarda bulmaya yarayan sayısal bir yüz izi
        (biyometrik veri) çıkarılır. Biyometrik veri KVKK m.6 uyarınca özel nitelikli kişisel veridir.
      </p>
      <h2>Amaç ve hukuki sebep</h2>
      <p>
        Tek amaç, o etkinlikte çekilmiş fotoğraflardan size ait olanları size göstermektir. Hukuki sebep, KVKK m.6/3 uyarınca{' '}
        <b>açık rızanızdır</b>. Rıza vermek zorunda değilsiniz; vermezseniz fotoğraflarınızı fotoğrafçıdan doğrudan isteyebilirsiniz. Yüz
        iziniz başka bir etkinlikte, reklamda veya kimlik doğrulamada kullanılmaz, kimseyle paylaşılmaz ve yurt dışındaki bir yüz tanıma
        hizmetine gönderilmez; eşleştirme platformun kendi sunucusunda yapılır.
      </p>
      <h2>Saklama ve silme</h2>
      <p>
        Yüz iziniz etkinlik tarihinden en geç 90 gün sonra otomatik silinir; galeri daha uzun açık kalsa bile yüz iziniz tutulmaya devam
        etmez. Fotoğrafların kendisi, fotoğrafçının seçtiği galeri süresi boyunca (en fazla 2 yıl) saklanır. Misafir sayfasının altındaki
        "Yüz verimi sil" bağlantısıyla rızanızı istediğiniz an geri alabilirsiniz; yüz iziniz aynı anda silinir.
      </p>
      <h2>Haklarınız</h2>
      <p>
        KVKK m.11 kapsamındaki haklarınız için önce fotoğrafçıya, ulaşamazsanız <Link to="/yasal/basvuru">platforma</Link>{' '}
        başvurabilirsiniz.
      </p>
    </>
  );
}

function Kullanim() {
  return (
    <>
      <h2>1. Taraflar ve konu</h2>
      <p>
        Bu koşullar, <Op /> ile platforma stüdyo (fotoğrafçı) veya müşteri (gelin ve damat) olarak kaydolan kullanıcı arasındadır. {C.brand}
        , fotoğrafçıların etkinlik fotoğraflarını misafirlere ve çiftlere dijital olarak sunmasını ve satmasını sağlayan bir yazılım
        hizmetidir.
      </p>
      <h2>2. Fotoğrafçının sorumlulukları</h2>
      <ul>
        <li>Yüklediği fotoğrafların hak sahibi olduğunu veya gerekli izinleri aldığını,</li>
        <li>
          Etkinliğe ait misafir verileri bakımından veri sorumlusu olduğunu, çiftle ve gerektiğinde misafirlerle gerekli bilgilendirmeyi
          yaptığını,
        </li>
        <li>Misafirlere yapılan satışlarda satıcı sıfatıyla vergi ve tüketici mevzuatındaki yükümlülüklerini yerine getireceğini,</li>
        <li>Panelde satıcı bilgilerini (unvan, vergi numarası, adres) doğru ve güncel tutacağını kabul eder.</li>
      </ul>
      <h2>3. Veri işleme hükümleri (KVKK m.12)</h2>
      <p>
        {C.brand}, etkinlik fotoğraflarını ve misafir yüz verilerini yalnızca fotoğrafçının talimatı ve bu koşullar çerçevesinde işler;
        başka amaçla kullanmaz. Gerekli teknik ve idari tedbirleri alır (aktarımda ve depolamada şifreleme, rol tabanlı erişim, erişim
        kayıtları, yedekleme). Bir veri ihlalini öğrendiğinde fotoğrafçıyı gecikmeksizin bilgilendirir ve Kurul'a 72 saat içinde yapılacak
        bildirime destek olur. Galeri süresi dolduğunda veya hesap kapatıldığında veriler silinir.
      </p>
      <h2>4. Ücretler</h2>
      {C.pilot && (
        <p>
          <b>Pilot dönem.</b> {C.brand} şu an seçilmiş stüdyolarla ücretsiz pilot olarak çalışır. Pilot süresince stüdyodan abonelik ücreti
          veya başka bir bedel alınmaz; depolama Pilot planının kotasıyla sınırlıdır. Ücretli döneme geçmeden en az 30 gün önce stüdyoya
          e-postayla bildirilir; stüdyo ücretli plana geçmezse hesabı ve verileri bu koşullardaki gibi silinir. Pilot hizmet "olduğu gibi"
          sunulur; buna karşın veri güvenliği ve KVKK yükümlülükleri ücretli dönemle aynıdır.
        </p>
      )}
      <p>
        Abonelik ücretleri fiyatlar sayfasında yazar. Misafir ödemesi doğrudan fotoğrafçıya yapıldığında platform satıştan pay almaz ve
        paraya aracılık etmez; satışın faturasını veya fişini fotoğrafçı düzenler. Kartla ödeme açıldığında platform hizmet bedeli olarak
        satış tutarının %15'i kesilir ve bu oran önceden duyurulur.
      </p>
      <h2>5. Müşteri hesabı</h2>
      <p>
        Müşteri hesabı, fotoğrafçının paylaştığı galerileri tek yerde toplamaya yarar. Hesap ve galeri bağlantıları istendiği an hesap
        sayfasından silinebilir; galerinin kendisi fotoğrafçıda kalır.
      </p>
      <h2>6. Fikrî haklar</h2>
      <p>
        {C.brand} adı, logosu ve yazılımı © 2026 {C.founders}'e aittir; tüm hakları saklıdır. Fotoğrafların hakları fotoğrafçıya aittir.
      </p>
      <h2>7. Uygulanacak hukuk</h2>
      <p>
        Türk hukuku uygulanır. Tüketici sıfatını taşıyan kullanıcılar için tüketici hakem heyetleri ve tüketici mahkemelerinin yetkisi
        saklıdır.
      </p>
    </>
  );
}

function Gizlilik() {
  return (
    <>
      <h2>Çerezler</h2>
      <p>
        {C.brand} reklam, analitik veya üçüncü taraf takip çerezi <b>kullanmaz</b>. Bu yüzden çerez onay penceresi gösterilmez. Yazı tipleri
        ve görseller kendi sunucumuzdan yüklenir; sayfayı açtığınızda üçüncü bir tarafa istek gitmez.
      </p>
      <h2>Tarayıcıda saklanan bilgiler</h2>
      <p>
        Oturumunuzun açık kalması, sepetiniz ve tanıtım turunu bir kez gösterip göstermediğimiz tarayıcınızın yerel depolamasında
        (localStorage) tutulur. Bunlar hizmetin çalışması için zorunludur ve sizi başka sitelerde izlemek için kullanılmaz. Çıkış
        yaptığınızda oturum bilgisi silinir; tamamını tarayıcı ayarlarından da silebilirsiniz.
      </p>
      <h2>Kişisel veriler</h2>
      <p>
        Ayrıntılar <Link to="/yasal/aydinlatma">aydınlatma metninde</Link>, misafir yüz verisi için{' '}
        <Link to="/yasal/misafir">misafir aydınlatma metninde</Link>.
      </p>
      <h2>Ticari elektronik ileti</h2>
      <p>
        Size kampanya veya tanıtım e-postası ya da SMS'i göndermiyoruz. İleride gönderirsek bunu yalnızca önceden işaretlenmemiş ayrı bir
        onay kutusuyla vereceğiniz izinle ve İleti Yönetim Sistemi (İYS) üzerinden yaparız. Sipariş ve indirme bağlantısı gibi işlem
        bildirimleri bu kapsamda değildir.
      </p>
    </>
  );
}

function OnBilgilendirme({ ev }) {
  return (
    <>
      <p>
        6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği m.5 uyarınca sözleşme kurulmadan önce sunulur.
      </p>
      <h2>1. Satıcı</h2>
      <Seller ev={ev} />
      <h2>2. Aracı hizmet sağlayıcı</h2>
      <p>
        <Op />. Platform, siparişin ve teslimatın yapıldığı aracı hizmet sağlayıcıdır.{' '}
        {ev?.paymentMode === 'offline'
          ? 'Ödeme doğrudan satıcıya yapılır; platform paraya aracılık etmez.'
          : 'Ödeme lisanslı ödeme kuruluşu iyzico üzerinden alınır.'}
      </p>
      <h2>3. Ürün</h2>
      <p>
        {ev ? `"${ev.title}" etkinliğinde` : 'İlgili etkinlikte'} çekilmiş, sepette seçtiğiniz fotoğrafların filigransız, yüksek
        çözünürlüklü dijital kopyaları (dijital içerik). Kişisel kullanım lisansı içerir; fotoğrafların ticari kullanımı ve yeniden satışı
        fotoğrafçının yazılı iznine bağlıdır.
      </p>
      <h2>4. Fiyat ve ödeme</h2>
      <p>
        Fiyatlara vergiler dahildir. Toplam tutar sipariş ekranında gösterilir; ek teslimat ücreti yoktur.{' '}
        {ev?.paymentMode === 'offline'
          ? 'Ödeme satıcıya elden ya da satıcının sipariş sayfasında bildirdiği hesaba havaleyle yapılır. Satıcı ödemeyi aldığında siparişi onaylar ve faturayı veya fişi düzenler.'
          : "Ödeme kredi veya banka kartıyla iyzico'nun güvenli sayfasında alınır."}
      </p>
      <h2>5. Teslimat</h2>
      <p>Ödeme onaylanır onaylanmaz indirme bağlantıları sipariş sayfasında açılır. Sipariş sayfasının adresini saklamanızı öneririz.</p>
      <h2>6. Cayma hakkı</h2>
      <p>
        Mesafeli Sözleşmeler Yönetmeliği m.15/1-ğ uyarınca, elektronik ortamda anında ifa edilen ve tüketiciye anında teslim edilen
        gayrimaddi mallarda (dijital içerik) <b>cayma hakkı kullanılamaz</b>. Ödeme ekranında, indirmenin hemen başlamasını onayladığınızda
        cayma hakkınızı kaybedeceğinizi kabul etmiş olursunuz. Dosyanın açılamaması, eksik veya ayıplı olması hâlinde 6502 sayılı Kanun'daki
        seçimlik haklarınız saklıdır.
      </p>
      <h2>7. Şikâyet ve uyuşmazlık</h2>
      <p>
        Şikâyetlerinizi satıcıya veya {C.email} adresine iletebilirsiniz. Ticaret Bakanlığı'nın her yıl ilan ettiği parasal sınırlar içinde
        il veya ilçe tüketici hakem heyetlerine, sınırı aşan uyuşmazlıklarda arabuluculuğa ve tüketici mahkemelerine başvurabilirsiniz.
      </p>
    </>
  );
}

function MesafeliSatis({ ev }) {
  return (
    <>
      <h2>Madde 1. Taraflar</h2>
      <p>
        <b>Satıcı:</b>
      </p>
      <Seller ev={ev} />
      <p>
        <b>Alıcı:</b> Ödeme ekranında ad, soyad, e-posta ve telefon bilgilerini giren kişi.
      </p>
      <p>
        <b>Aracı hizmet sağlayıcı:</b> <Op />.
      </p>
      <h2>Madde 2. Konu</h2>
      <p>
        Alıcının, {ev ? `"${ev.title}" etkinliğinde` : 'ilgili etkinlikte'} çekilmiş ve sepette seçtiği fotoğrafların dijital kopyalarını
        satın alması; tarafların hak ve yükümlülükleri. Ürün, adet ve toplam bedel sipariş sayfasında ve ödeme ekranında yer alır ve bu
        sözleşmenin ayrılmaz parçasıdır.
      </p>
      <h2>Madde 3. Teslim</h2>
      <p>
        Ödemenin onaylanmasıyla birlikte dijital içerik sipariş sayfasından indirmeye açılır. İndirme bağlantıları etkinlik galerisi açık
        kaldığı sürece geçerlidir.
      </p>
      <h2>Madde 4. Cayma hakkı</h2>
      <p>
        Alıcı, ödeme ekranında indirmenin hemen başlamasını onaylayarak, anında ifa edilen dijital içerik satışında Mesafeli Sözleşmeler
        Yönetmeliği m.15/1-ğ uyarınca cayma hakkının bulunmadığını kabul eder. Teknik bir sorunla içeriğin teslim edilememesi hâlinde bedel
        iade edilir.
      </p>
      <h2>Madde 5. Kişisel veriler</h2>
      <p>
        Alıcının verileri <Link to="/yasal/aydinlatma">aydınlatma metni</Link> kapsamında, yalnızca bu satış için işlenir.
      </p>
      <h2>Madde 6. Uyuşmazlık</h2>
      <p>
        Uyuşmazlıklarda Ticaret Bakanlığı'nca ilan edilen parasal sınırlar içinde tüketici hakem heyetleri, aşan hâllerde arabuluculuk ve
        tüketici mahkemeleri yetkilidir.
      </p>
      <h2>Madde 7. Yürürlük</h2>
      <p>Alıcı, ödeme ekranındaki onay kutusunu işaretleyip ödemeyi tamamladığında bu sözleşme elektronik ortamda kurulmuş olur.</p>
    </>
  );
}

function Basvuru() {
  return (
    <>
      <p>KVKK m.11 uyarınca kişisel verilerinizle ilgili olarak:</p>
      <ul>
        <li>işlenip işlenmediğini öğrenme ve işlenmişse bilgi talep etme,</li>
        <li>işlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme,</li>
        <li>yurt içinde veya yurt dışında aktarıldığı üçüncü kişileri bilme,</li>
        <li>eksik veya yanlış işlenmişse düzeltilmesini, KVKK m.7 şartlarıyla silinmesini veya yok edilmesini isteme,</li>
        <li>bu işlemlerin aktarıldığı üçüncü kişilere bildirilmesini isteme,</li>
        <li>otomatik sistemlerle analiz sonucu aleyhinize bir sonuca itiraz etme,</li>
        <li>kanuna aykırı işleme nedeniyle zarara uğramışsanız zararın giderilmesini talep etme</li>
      </ul>
      <p>haklarına sahipsiniz.</p>
      <h2>Nasıl başvurulur</h2>
      <p>
        Başvurunuzu Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ'e uygun olarak; kimliğinizi doğrulayan bilgilerle birlikte
        yazılı olarak {C.address} adresine, {C.kep ? `kayıtlı elektronik posta ile ${C.kep} adresine ` : ''}veya sistemde kayıtlı e-posta
        adresinizden {C.email} adresine gönderebilirsiniz. Başvurular en geç 30 gün içinde ücretsiz yanıtlanır.
      </p>
      <h2>Hemen yapabilecekleriniz</h2>
      <ul>
        <li>Misafirler: misafir sayfasının altındaki "Yüz verimi sil" bağlantısıyla yüz izinizi anında silebilirsiniz.</li>
        <li>Müşteriler: "Galerilerim" sayfasından hesabınızı silebilirsiniz.</li>
        <li>Stüdyolar: panelin altındaki "Hesabımı ve verilerimi sil" düğmesiyle hesabınızı silebilirsiniz.</li>
      </ul>
      <p>Yanıtımızı yeterli bulmazsanız Kişisel Verileri Koruma Kurulu'na şikâyette bulunabilirsiniz.</p>
    </>
  );
}

const DOCS = {
  aydinlatma: Aydinlatma,
  misafir: Misafir,
  kullanim: Kullanim,
  gizlilik: Gizlilik,
  'on-bilgilendirme': OnBilgilendirme,
  'mesafeli-satis': MesafeliSatis,
  basvuru: Basvuru,
};

export function LegalLinks({ className = 'legal-links' }) {
  return (
    <nav className={className} aria-label="Yasal metinler">
      <Link to="/yasal/aydinlatma">Aydınlatma metni</Link>
      <Link to="/yasal/kullanim">Kullanım koşulları</Link>
      <Link to="/yasal/gizlilik">Gizlilik ve çerezler</Link>
      <Link to="/yasal/basvuru">KVKK başvurusu</Link>
    </nav>
  );
}

export default function Legal() {
  const { doc } = useParams();
  const [params] = useSearchParams();
  const ev = useSeller(params.get('e'));
  const Doc = DOCS[doc];
  useEffect(() => {
    document.title = `${TITLES[doc] || 'Yasal metinler'} · ${C.brand}`;
    window.scrollTo(0, 0);
  }, [doc]);
  return (
    <div className="legal">
      <header className="legal-top">
        <div className="container spread">
          <Logo />
          <Link to="/" className="small">
            Ana sayfa
          </Link>
        </div>
      </header>
      <main className="container legal-main">
        <aside className="legal-nav">
          {Object.entries(TITLES).map(([k, t]) => (
            <Link key={k} to={`/yasal/${k}${params.get('e') ? `?e=${params.get('e')}` : ''}`} className={k === doc ? 'on' : ''}>
              {t}
            </Link>
          ))}
        </aside>
        <article className="legal-body">
          {Doc ? (
            <>
              <h1>{TITLES[doc]}</h1>
              <p className="legal-meta">
                Sürüm {LEGAL_VERSION} · Son güncelleme {LEGAL_UPDATED}
              </p>
              <Doc ev={ev} />
            </>
          ) : (
            <>
              <h1>Yasal metinler</h1>
              <p>Soldaki listeden bir metin seçin.</p>
            </>
          )}
        </article>
      </main>
    </div>
  );
}
