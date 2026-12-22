import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { RowsPhotoAlbum } from 'react-photo-album';
import Lightbox from 'yet-another-react-lightbox';
import { api, dateTr, store, tl } from '../../api.js';
import { ErrorBox, Modal, Spinner, TourButton, useToasts } from '../../components/ui.jsx';
import { useTour } from '../../tour.js';
import Selfie from '../../components/Selfie.jsx';

const gkey = (slug) => `ak_guest_${slug}`;

function ConsentText({ ev }) {
  return (
    <div className="small">
      <b>Kişisel verilerin işlenmesine ilişkin aydınlatma</b>
      <p style={{ margin: '6px 0' }}>
        Çekeceğiniz selfie, yalnızca bu etkinlikte içinde bulunduğunuz fotoğrafları bulmak için yüz izine (sayısal bir vektör) dönüştürülür.{' '}
        <b>Selfie’niz kaydedilmez.</b> Yüz iziniz yalnızca bu etkinlik için kullanılır, başka bir amaçla işlenmez ve üçüncü kişilerle
        paylaşılmaz. Yüz iziniz en geç {ev.faceExpiresAt ? <b>{dateTr(ev.faceExpiresAt)}</b> : 'etkinlikten 90 gün sonra'} tarihinde ya da
        sayfanın altındaki “Yüz verimi sil” bağlantısıyla dilediğiniz an silinir. Yüz izi biyometrik, yani özel nitelikli kişisel veridir
        (KVKK m.6) ve yalnızca açık rızanızla işlenir; rıza vermezseniz fotoğraflarınızı fotoğrafçıdan doğrudan isteyebilirsiniz. Veri
        sorumlusu: {ev.seller?.title || ev.studioName}. Karemde, veriyi fotoğrafçı adına işleyen veri işleyendir. KVKK m.11 kapsamındaki
        haklarınız için fotoğrafçınıza başvurabilirsiniz. 18 yaşından küçükseniz bu adımı velinizle birlikte yapın.{' '}
        <a href="/yasal/misafir" target="_blank" rel="noreferrer">
          Aydınlatma metninin tamamı
        </a>
      </p>
    </div>
  );
}

// #region ETHICS - yapay zekâ uyarısı
/** Yapay zekâ uyarısı: eşleştirme kesin değildir, son kararı misafir ve fotoğrafçı verir. */
function MatchNotice({ ev }) {
  return (
    <p className="small muted" style={{ margin: '12px 0 0' }} data-testid="match-notice">
      Fotoğraflar yapay zekâ ile eşleştirilir ve sonuç hatalı olabilir: bazı kareleriniz eksik kalabilir ya da size benzeyen biri çıkabilir.
      Böyle bir durumda selfie’yi yeniden çekin veya fotoğrafçınıza ({ev.seller?.title || ev.studioName}) söyleyin.
    </p>
  );
}
// #endregion

// Misafir turu: adım adım ilerleyen sayfanın her aşaması için ayrı (FR-27)
const TOURS = {
  intro: [
    { title: 'Hoş geldiniz', text: 'Uygulama indirmeden, bir selfie ile düğünde içinde olduğunuz fotoğrafları bulacağız.' },
    {
      element: '[data-tour="table"]',
      title: 'Masa numaranız',
      text: 'QR kodu okuttuysanız masanız seçili gelir. Tekrar çekim istediğinizde fotoğrafçı sizi bu numarayla bulur.',
    },
    {
      element: '[data-tour="consent"]',
      title: 'Açık rıza',
      text: 'Selfie’niz kaydedilmez; yüz iziniz yalnızca bu etkinlik için kullanılır ve istediğiniz an silinir (KVKK).',
    },
    { element: '[data-tour="continue"]', title: 'Devam edin', text: 'Onay verdikten sonra selfie adımına geçersiniz.', side: 'top' },
  ],
  selfie: [
    {
      element: '[data-tour="selfie"]',
      title: 'Selfie',
      text: 'Yüzünüzü çerçeveye alın; ışığa dönük ve gözlüksüz olursa eşleşme daha iyi olur.',
    },
  ],
  photos: [
    {
      element: '[data-tour="my-photos"]',
      title: 'Fotoğraflarınız',
      text: 'Yalnızca sizin bulunduğunuz kareler, filigranlı önizleme olarak. Yeni kareler kendiliğinden eklenir.',
    },
    { element: '[data-tour="bundle"]', title: 'Paket', text: 'Tüm fotoğraflarınızı tek fiyata alabilirsiniz.' },
    {
      element: '[data-tour="retake"]',
      title: 'Tekrar çekim',
      text: 'Beğenmediğiniz kare için fotoğrafçıya haber verin; masanıza gelip tekrar çeker.',
      side: 'top',
    },
    { element: '[data-tour="delete-face"]', title: 'Yüz verinizi silin', text: 'Yüz iziniz dilediğiniz an silinir.', side: 'top' },
  ],
};

export default function GuestEvent() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const [ev, setEv] = useState(null);
  const [err, setErr] = useState(null);
  const [token, setToken] = useState(() => store.get(gkey(slug)));
  const [step, setStep] = useState(token ? 'photos' : 'intro');
  // #region ETHICS - rıza kutusu başlangıçta boş (false)
  const [consent, setConsent] = useState(false);
  // #endregion
  const [tableNo, setTableNo] = useState(params.get('masa') || store.get(`${gkey(slug)}_masa`) || '');
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState(null);
  const [cart, setCart] = useState(() => new Set(JSON.parse(store.get(`${gkey(slug)}_cart`) || '[]')));
  const [seen] = useState(() => new Set(JSON.parse(store.get(`${gkey(slug)}_seen`) || '[]')));
  const [index, setIndex] = useState(-1);
  const [retakeFor, setRetakeFor] = useState(undefined); // undefined=kapalı, null=genel, id=foto
  const [checkout, setCheckout] = useState(null); // 'items' | 'bundle'
  const [toast, toasts] = useToasts();

  const headers = useMemo(() => ({ 'X-Guest-Token': token || '' }), [token]);
  const startTour = useTour(`guest-${step}`, TOURS[step] || [], !!ev && (step !== 'photos' || photos !== null));

  useEffect(() => {
    api(`/g/${slug}`)
      .then((r) => setEv(r.event))
      .catch(setErr);
  }, [slug]);
  useEffect(() => {
    store.set(`${gkey(slug)}_cart`, JSON.stringify([...cart]));
  }, [cart, slug]);
  useEffect(() => {
    if (tableNo) store.set(`${gkey(slug)}_masa`, tableNo);
  }, [tableNo, slug]);

  const resetSession = useCallback(() => {
    store.set(gkey(slug), null);
    setToken(null);
    setPhotos(null);
    setStep('intro');
  }, [slug]);

  const refresh = useCallback(
    async (silent) => {
      if (!token) return;
      try {
        const r = await api(`/g/${slug}/me`, { headers });
        setPhotos((prev) => {
          if (silent && prev) {
            const added = r.photos.filter((p) => !prev.some((q) => q.id === p.id)).length;
            if (added) toast(`${added} yeni fotoğrafınız var`, 'gold');
          }
          return r.photos;
        });
        if (!tableNo && r.tableNo) setTableNo(r.tableNo);
      } catch (e) {
        if (e.status === 401) resetSession();
        else if (!silent) setErr(e);
      }
    },
    [slug, token, headers, toast, resetSession, tableNo],
  );

  useEffect(() => {
    if (step === 'photos') refresh(false);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  // Düğün sürerken yeni fotoğraflar düştükçe göster
  useEffect(() => {
    if (step !== 'photos') return undefined;
    const t = setInterval(() => refresh(true), 20000);
    return () => clearInterval(t);
  }, [step, refresh]);

  // Bir kez görülen fotoğrafları "yeni" saymayı bırak
  useEffect(() => {
    if (!photos) return undefined;
    const t = setTimeout(() => {
      photos.forEach((p) => seen.add(p.id));
      store.set(`${gkey(slug)}_seen`, JSON.stringify([...seen]));
    }, 4000);
    return () => clearTimeout(t);
  }, [photos, seen, slug]);

  // #region SAFETY - TRY CATCH: arayüzde hata kullanıcıya gösterilir
  const sendSelfie = async (blob) => {
    setBusy(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append('selfie', blob, 'selfie.jpg');
      fd.append('consent', 'true');
      if (tableNo) fd.append('tableNo', tableNo);
      const r = await api(`/g/${slug}/selfie`, { method: 'POST', form: fd });
      store.set(gkey(slug), r.guestToken);
      setToken(r.guestToken);
      setPhotos(r.photos);
      setStep('photos');
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };
  // #endregion

  const toggleCart = (id) =>
    setCart((c) => {
      const n = new Set(c);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  if (!ev) return <div className="center-page">{err ? <ErrorBox error={err} /> : <Spinner />}</div>;

  const header = (
    <div className="guest-head">
      <div className="studio">{ev.studioName}</div>
      <h1>{ev.title}</h1>
      <div className="small muted">
        {dateTr(ev.eventDate)}
        {ev.venue ? ` · ${ev.venue}` : ''}
      </div>
    </div>
  );

  if (!ev.guestAccessEnabled)
    return (
      <div className="guest">
        {header}
        <div className="alert info">Bu etkinlikte fotoğraf arama şu an kapalı.</div>
      </div>
    );

  if (ev.faceSearchOpen === false)
    return (
      <div className="guest">
        {header}
        <div className="alert info">
          Bu etkinlikte selfie ile arama süresi doldu; misafirlerin yüz verileri KVKK gereği silindi. Satın aldığınız fotoğraflar sipariş
          sayfanızda duruyor. Diğer fotoğraflar için fotoğrafçınıza ({ev.seller?.title || ev.studioName}) başvurabilirsiniz.
        </div>
      </div>
    );

  // ------------------------------------------------ 1) giriş + açık rıza
  if (step === 'intro') {
    return (
      <div className="guest stack">
        {header}
        <div className="card stack" style={{ textAlign: 'center' }}>
          <h2 className="serif" style={{ fontSize: 22 }}>
            Fotoğraflarınızı bulalım
          </h2>
          <p className="muted" style={{ margin: 0 }}>
            Bir selfie çekin, düğünde içinde olduğunuz tüm kareler önünüze gelsin. Uygulama indirmenize gerek yok.
          </p>
        </div>
        <label className="field" data-tour="table">
          <span>Masa numaranız</span>
          <select value={tableNo} onChange={(e) => setTableNo(e.target.value)}>
            <option value="">Seçin (isteğe bağlı)</option>
            {Array.from({ length: ev.tableCount }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>
                Masa {i + 1}
              </option>
            ))}
          </select>
        </label>
        <div className="consent" data-tour="consent">
          <ConsentText ev={ev} />
          <label>
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Okudum; fotoğraflarımın bulunması
            için yüz verimin işlenmesine açık rıza veriyorum.
          </label>
        </div>
        <MatchNotice ev={ev} />
        <button className="btn primary block lg" disabled={!consent} onClick={() => setStep('selfie')} data-tour="continue">
          Devam et
        </button>
        <TourButton onClick={startTour} />
      </div>
    );
  }

  // ------------------------------------------------ 2) selfie
  if (step === 'selfie') {
    return (
      <div className="guest stack">
        {header}
        <p className="muted" style={{ textAlign: 'center', margin: 0 }}>
          Yüzünüzü çerçeveye alın; ışığa dönük, gözlüksüz ve maskesiz olursa daha iyi sonuç verir.
        </p>
        <ErrorBox error={err} />
        <div data-tour="selfie">
          <Selfie onCapture={sendSelfie} busy={busy} />
        </div>
        <button className="btn ghost block" onClick={() => setStep('intro')}>
          Geri
        </button>
        <TourButton onClick={startTour} />
      </div>
    );
  }

  // ------------------------------------------------ 3) fotoğraflarım
  const list = photos || [];
  const total = cart.size * ev.pricePerPhotoTl;
  const bundleWorth = ev.bundlePriceTl != null && list.length > 1 && ev.bundlePriceTl < list.length * ev.pricePerPhotoTl;

  return (
    <div className="guest stack">
      {header}
      <ErrorBox error={err} />
      {photos === null && <Spinner />}
      {photos && list.length === 0 && (
        <div className="card empty">
          <h3 className="serif" style={{ color: 'var(--ink)' }}>
            Henüz fotoğrafınız yok
          </h3>
          <p>Fotoğrafçı çektikçe kareler buraya kendiliğinden düşer, sayfayı açık bırakabilirsiniz.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn" onClick={() => refresh(false)}>
              Yenile
            </button>
            <button className="btn" onClick={() => setStep('selfie')}>
              Selfie’yi yeniden çek
            </button>
          </div>
        </div>
      )}
      {list.length > 0 && (
        <>
          <div className="spread" data-tour="my-photos">
            <b>{list.length} fotoğrafınız var</b>
            <span className="small muted">Fotoğraf başı {tl(ev.pricePerPhotoTl)}</span>
          </div>
          {bundleWorth && (
            <button className="btn gold block" onClick={() => setCheckout('bundle')} data-tour="bundle">
              Tüm fotoğraflarım ({list.length} adet) · {tl(ev.bundlePriceTl)}
            </button>
          )}
          <RowsPhotoAlbum
            photos={list.map((p) => ({ key: p.id, src: p.thumbUrl, width: p.width || 4, height: p.height || 3, id: p.id }))}
            targetRowHeight={150}
            rowConstraints={{ singleRowMaxHeight: 240 }}
            onClick={({ index: i }) => setIndex(i)}
            render={{
              extras: (_, { photo }) => (
                <div className="photo-extra">
                  {!seen.has(photo.id) && <span className="badge dark new">Yeni</span>}
                  <span className={`sel ${cart.has(photo.id) ? 'on' : ''}`}>{cart.has(photo.id) ? '✓' : '+'}</span>
                </div>
              ),
            }}
          />
        </>
      )}

      {photos && <MatchNotice ev={ev} />}

      <div className="card stack" style={{ marginTop: 24 }} data-tour="retake">
        <b>Beğenmediğiniz bir kare mi var?</b>
        <p className="small muted" style={{ margin: 0 }}>
          Fotoğrafçıya haber verin, masanıza gelip tekrar çeksin.
        </p>
        <button className="btn block" onClick={() => setRetakeFor(null)}>
          Tekrar çekilmek istiyorum
        </button>
      </div>

      <div className="small muted" style={{ textAlign: 'center' }}>
        <button className="btn ghost sm" onClick={() => setStep('selfie')}>
          Selfie’yi yeniden çek
        </button>
        <button
          className="btn ghost sm"
          data-tour="delete-face"
          onClick={async () => {
            if (!confirm('Yüz veriniz silinecek ve fotoğraflarınızı görmek için yeniden selfie çekmeniz gerekecek. Emin misiniz?')) return;
            try {
              await api(`/g/${slug}/me`, { method: 'DELETE', headers });
            } catch {
              /* zaten yok */
            }
            resetSession();
          }}
        >
          Yüz verimi sil
        </button>
      </div>

      <Lightbox
        open={index >= 0}
        close={() => setIndex(-1)}
        index={Math.max(index, 0)}
        on={{ view: ({ index: i }) => setIndex(i) }}
        slides={list.map((p) => ({ src: p.previewUrl, width: p.width, height: p.height, id: p.id }))}
        carousel={{ finite: list.length <= 1 }}
        render={{
          slideFooter: ({ slide }) => (
            <div className="lb-footer">
              <button className={`btn ${cart.has(slide.id) ? 'gold' : 'primary'}`} onClick={() => toggleCart(slide.id)}>
                {cart.has(slide.id) ? '✓ Sepette' : `Sepete ekle · ${tl(ev.pricePerPhotoTl)}`}
              </button>
              <button
                className="btn"
                onClick={() => {
                  setIndex(-1);
                  setRetakeFor(slide.id);
                }}
              >
                Tekrar çekilmek istiyorum
              </button>
            </div>
          ),
        }}
      />

      {cart.size > 0 && (
        <div className="cartbar">
          <div className="inner">
            <div>
              <b>{cart.size} fotoğraf</b>
              <div className="small" style={{ opacity: 0.75 }}>
                {tl(total)}
              </div>
            </div>
            <div className="row">
              <button className="btn sm ghost" style={{ color: '#fff' }} onClick={() => setCart(new Set())}>
                Temizle
              </button>
              <button className="btn gold" onClick={() => setCheckout('items')}>
                Satın al
              </button>
            </div>
          </div>
        </div>
      )}

      {retakeFor !== undefined && (
        <RetakeModal
          slug={slug}
          headers={headers}
          photoId={retakeFor}
          ev={ev}
          tableNo={tableNo}
          setTableNo={setTableNo}
          onClose={() => setRetakeFor(undefined)}
          onSent={() => {
            setRetakeFor(undefined);
            setIndex(-1);
            toast('Fotoğrafçıya haber verildi, birazdan masanıza gelecek.', 'gold');
          }}
        />
      )}
      {checkout && (
        <CheckoutModal
          slug={slug}
          headers={headers}
          ev={ev}
          bundle={checkout === 'bundle'}
          photoIds={[...cart].filter((id) => list.some((p) => p.id === id))}
          count={checkout === 'bundle' ? list.length : cart.size}
          total={checkout === 'bundle' ? ev.bundlePriceTl : total}
          onClose={() => setCheckout(null)}
        />
      )}
      <TourButton onClick={startTour} style={cart.size ? { bottom: 96 } : undefined} />
      {toasts}
    </div>
  );
}

function RetakeModal({ slug, headers, photoId, ev, tableNo, setTableNo, onClose, onSent }) {
  const [note, setNote] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api(`/g/${slug}/retake`, { method: 'POST', headers, body: { photoId, tableNo: tableNo || null, note: note || null } });
      onSent();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal onClose={onClose}>
      <div className="stack">
        <h2 className="serif">Tekrar çekim isteği</h2>
        <p className="muted small" style={{ margin: 0 }}>
          Fotoğrafçının telefonuna anında bildirim gider.
        </p>
        <ErrorBox error={err} />
        <label className="field">
          <span>Masa numaranız</span>
          <select value={tableNo} onChange={(e) => setTableNo(e.target.value)}>
            <option value="">Seçin</option>
            {Array.from({ length: ev.tableCount }, (_, i) => (
              <option key={i + 1} value={String(i + 1)}>
                Masa {i + 1}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Not (isteğe bağlı)</span>
          <input maxLength={200} placeholder="Ör. ailece bir kare daha" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button className="btn primary block lg" disabled={busy || !tableNo} onClick={send}>
          {busy ? 'Gönderiliyor…' : 'Fotoğrafçıya haber ver'}
        </button>
        {!tableNo && <div className="small muted">Fotoğrafçının sizi bulabilmesi için masa numarası gerekli.</div>}
      </div>
    </Modal>
  );
}

function CheckoutModal({ slug, ev, headers, bundle, photoIds, count, total, onClose }) {
  const [v, setV] = useState(() => JSON.parse(store.get('ak_buyer') || 'null') || { name: '', surname: '', email: '', phone: '' });
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [agree, setAgree] = useState(false);
  const bind = (k) => ({ value: v[k], onChange: (e) => setV({ ...v, [k]: e.target.value }) });
  const legal = (doc) => `/yasal/${doc}?e=${encodeURIComponent(slug)}`;
  const offline = ev?.paymentMode === 'offline';
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      store.set('ak_buyer', JSON.stringify(v));
      const r = await api(`/g/${slug}/checkout`, {
        method: 'POST',
        headers,
        body: { bundle, photoIds: bundle ? [] : photoIds, buyer: v, agreements: agree },
      });
      store.set(`ak_order_${r.orderId}`, r.accessKey);
      if (!bundle) store.set(`ak_guest_${slug}_cart`, '[]');
      window.location.href = r.paymentPageUrl;
    } catch (e2) {
      setErr(e2);
      setBusy(false);
    }
  };
  return (
    <Modal onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <h2 className="serif">Ödeme</h2>
        <div className="spread">
          <span>{bundle ? `Tüm fotoğraflarım (${count})` : `${count} fotoğraf`}</span>
          <b>{tl(total)}</b>
        </div>
        <ErrorBox error={err} />
        <div className="grid2">
          <label className="field">
            <span>Ad</span>
            <input required autoComplete="given-name" {...bind('name')} />
          </label>
          <label className="field">
            <span>Soyad</span>
            <input required autoComplete="family-name" {...bind('surname')} />
          </label>
        </div>
        <label className="field">
          <span>E-posta</span>
          <input type="email" required autoComplete="email" {...bind('email')} />
        </label>
        <label className="field">
          <span>Cep telefonu</span>
          <input type="tel" required placeholder="05xx xxx xx xx" autoComplete="tel" {...bind('phone')} />
        </label>
        <div className="small muted">
          Satıcı: <b>{ev?.seller?.title || ev?.studioName}</b>
          {ev?.seller?.taxId ? ` · VKN/TCKN ${ev.seller.taxId}` : ''}
        </div>
        <label className="check" data-tour="agreements">
          <input type="checkbox" required checked={agree} onChange={(e) => setAgree(e.target.checked)} />
          <span>
            <a href={legal('on-bilgilendirme')} target="_blank" rel="noreferrer">
              Ön bilgilendirme formunu
            </a>{' '}
            ve{' '}
            <a href={legal('mesafeli-satis')} target="_blank" rel="noreferrer">
              mesafeli satış sözleşmesini
            </a>{' '}
            okudum, onaylıyorum. Fotoğrafların ödeme onaylanır onaylanmaz indirmeye açılmasını istiyorum ve anında teslim edilen dijital
            içerikte cayma hakkım olmadığını biliyorum.
          </span>
        </label>
        <button className="btn primary block lg" disabled={busy || !agree}>
          {busy ? 'Hazırlanıyor…' : offline ? `Siparişi oluştur · ${tl(total)}` : `Kartla öde · ${tl(total)}`}
        </button>
        <p className="small muted" style={{ margin: 0 }}>
          {offline
            ? `Ödemeyi doğrudan fotoğrafçıya (${ev?.seller?.title || ev?.studioName}) elden ya da havaleyle yaparsınız. Fotoğrafçı ödemeyi onaylayınca fotoğraflarınız sipariş sayfasında indirmeye açılır.`
            : "Kart bilgileriniz bize gelmez; ödeme iyzico'nun güvenli sayfasında alınır."}{' '}
          Verileriniz{' '}
          <a href="/yasal/aydinlatma" target="_blank" rel="noreferrer">
            aydınlatma metni
          </a>{' '}
          kapsamında işlenir.
        </p>
      </form>
    </Modal>
  );
}
