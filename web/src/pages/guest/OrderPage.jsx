import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { api, store, tl } from '../../api.js';
import { ErrorBox, Spinner, TourButton } from '../../components/ui.jsx';
import { useTour } from '../../tour.js';

const TOUR = [
  {
    element: '[data-tour="order-status"]',
    title: 'Sipariş durumu',
    text: 'Ödeme sağlayıcıdan onay gelince sayfa kendiliğinden güncellenir. Tutar ve imza doğrulanmadan sipariş “ödendi” sayılmaz.',
  },
  { element: '[data-tour="download-all"]', title: 'Hepsini indir', text: 'Filigransız fotoğraflarınızın tamamını tek düğmeyle indirin.' },
  {
    element: '[data-tour="thumbs"]',
    title: 'Tek tek indirme',
    text: 'Bir fotoğrafa dokunarak yalnızca onu indirebilirsiniz. Bağlantılar güvenlik için kısa süreli ve imzalıdır.',
    side: 'top',
  },
];

export default function OrderPage() {
  const { slug, orderId } = useParams();
  const [params] = useSearchParams();
  const key = params.get('key') || store.get(`ak_order_${orderId}`);
  const [order, setOrder] = useState(null);
  const [err, setErr] = useState(null);
  const startTour = useTour('order', TOUR, !!order);

  useEffect(() => {
    if (!key) {
      setErr(new Error('Bu siparişi görmek için ödemeyi yaptığınız cihazdan açın.'));
      return undefined;
    }
    let stop = false;
    const load = async () => {
      try {
        const r = await api(`/g/${slug}/orders/${orderId}?key=${encodeURIComponent(key)}`);
        if (stop) return;
        setOrder(r.order);
        // Kartla ödemede onay saniyeler içinde gelir; doğrudan ödemede fotoğrafçının onayı beklenir
        if (r.order.status === 'pending') setTimeout(load, r.order.paymentMethod === 'offline' ? 8000 : 2500);
      } catch (e) {
        setErr(e);
      }
    };
    load();
    return () => {
      stop = true;
    };
  }, [slug, orderId, key]);

  const saveAll = async () => {
    // Telefonlarda tek tek indirme en güvenilir yol
    for (const it of order.items) {
      const a = Object.assign(document.createElement('a'), { href: it.downloadUrl, download: it.filename });
      document.body.appendChild(a);
      a.click();
      a.remove();
      await new Promise((r) => setTimeout(r, 700));
    }
  };

  return (
    <div className="guest stack">
      <div className="guest-head">
        <h1>Siparişiniz</h1>
      </div>
      <ErrorBox error={err} />
      {!order && !err && <Spinner />}
      {order && (
        <span data-tour="order-status" className="badge">
          {
            { pending: 'Ödeme bekleniyor', paid: 'Ödendi', failed: order.paymentMethod === 'offline' ? 'İptal edildi' : 'Başarısız' }[
              order.status
            ]
          }
        </span>
      )}
      {order?.status === 'pending' && order.paymentMethod === 'offline' && (
        <div className="card stack" data-tour="pay-to">
          <p style={{ margin: 0 }}>
            Ödemeyi <b>{order.payTo?.title}</b> adlı fotoğrafçıya yapın: <b>{tl(order.totalTl)}</b>
          </p>
          {order.payTo?.note && <p className="pay-note">{order.payTo.note}</p>}
          <p className="small muted" style={{ margin: 0 }}>
            Havale yapıyorsanız açıklamaya sipariş kodunu yazın: <b>{order.code}</b>
            {order.payTo?.phone ? ` · Fotoğrafçı: ${order.payTo.phone}` : ''}
          </p>
          <p className="small muted" style={{ margin: 0 }}>
            Fotoğrafçı ödemeyi onaylayınca bu sayfa kendiliğinden yenilenir ve fotoğraflarınız indirmeye açılır. Sayfayı kapatabilirsiniz;
            aynı cihazdan tekrar açtığınızda kaldığınız yerden devam eder.
          </p>
        </div>
      )}
      {order?.status === 'pending' && order.paymentMethod !== 'offline' && (
        <div className="card empty">
          <Spinner />
          <p>Ödeme onayı bekleniyor…</p>
        </div>
      )}
      {order?.status === 'failed' && (
        <div className="card stack">
          <div className="alert">
            {order.paymentMethod === 'offline'
              ? 'Bu sipariş fotoğrafçı tarafından iptal edildi.'
              : 'Ödeme tamamlanamadı. Kartınızdan para çekilmedi.'}
          </div>
          <Link className="btn primary block" to={`/e/${slug}`}>
            Fotoğraflarıma dön
          </Link>
        </div>
      )}
      {order?.status === 'paid' && (
        <>
          <div className="alert ok">Ödemeniz alındı ({tl(order.totalTl)}). Teşekkürler!</div>
          <button className="btn primary block lg" onClick={saveAll} data-tour="download-all">
            Tümünü indir ({order.items.length})
          </button>
          <div className="thumbs" data-tour="thumbs">
            {order.items.map((it) => (
              <a key={it.photoId} className="thumb" href={it.downloadUrl} download={it.filename}>
                {it.thumbUrl && <img src={it.thumbUrl} alt={it.filename} />}
                <div className="meta">
                  <span className="badge">{it.isOriginal ? 'Orijinal' : 'Yüksek kalite'}</span>
                  <span className="badge dark">İndir</span>
                </div>
              </a>
            ))}
          </div>
          <p className="small muted">
            Bu sayfaya aynı cihazdan istediğiniz zaman dönebilirsiniz. Orijinal dosya henüz yüklenmemişse önce yüksek kaliteli sürüm
            verilir; orijinal yüklendiğinde aynı bağlantıdan orijinal iner.
          </p>
          <Link className="btn block" to={`/e/${slug}`}>
            Fotoğraflarıma dön
          </Link>
        </>
      )}
      <TourButton onClick={startTour} />
    </div>
  );
}
