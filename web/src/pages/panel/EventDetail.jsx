import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { auth, dateTr, papi, timeTr, tl } from '../../api.js';
import { ErrorBox, PanelTopbar, Spinner, TourButton, useLoad, useToasts } from '../../components/ui.jsx';
import { useTour } from '../../tour.js';
import Uploader from '../../components/Uploader.jsx';
import { EventForm } from './Dashboard.jsx';

const STATUS_LABELS = {
  draft: 'Taslak (misafirlere kapalı)',
  live: 'Canlı',
  delivered: 'Teslim edildi',
  archived: 'Arşiv (misafirlere kapalı)',
};

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.25, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.16);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.17);
    });
  } catch {
    /* ses yok */
  }
}

/** Fotoğrafçının telefonuna anlık bildirim: SSE + sistem bildirimi + ses + titreşim */
function useLive(eventId, handlers) {
  const ref = useRef(handlers);
  ref.current = handlers;
  useEffect(() => {
    const es = new EventSource(`/api/events/${eventId}/live?token=${encodeURIComponent(auth.token)}`);
    const on = (type) => es.addEventListener(type, (e) => ref.current[type]?.(JSON.parse(e.data)));
    ['retake', 'retake-updated', 'photo-ready', 'order-created', 'order-paid', 'album-confirmed', 'album-unlocked'].forEach(on);
    return () => es.close();
  }, [eventId]);
}

function notify(text) {
  beep();
  navigator.vibrate?.([200, 100, 200]);
  if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
    new Notification('Karemde', { body: text, tag: text });
  }
}

// ---------------------------------------------------------------- sekmeler
function PhotosTab({ ev, reloadKey }) {
  const photos = useLoad(() => papi(`/events/${ev.id}/photos?limit=500`), [ev.id, reloadKey]);
  const list = photos.data?.photos || [];
  const pending = list.some((p) => p.status === 'uploading' || p.status === 'processing');
  useEffect(() => {
    if (!pending) return undefined;
    const t = setInterval(photos.reload, 3000);
    return () => clearInterval(t);
  }, [pending, photos.reload]);

  const del = async (id) => {
    if (!confirm('Fotoğraf silinsin mi?')) return;
    await papi(`/events/${ev.id}/photos/${id}`, { method: 'DELETE' });
    photos.reload();
  };

  return (
    <div className="stack">
      <Uploader eventId={ev.id} onProgress={photos.reload} />
      <ErrorBox error={photos.error} />
      {photos.loading && <Spinner />}
      {list.length === 0 && !photos.loading && <div className="empty">Henüz fotoğraf yok.</div>}
      <div className="thumbs">
        {list.map((p) => (
          <div key={p.id} className="thumb">
            {p.thumbUrl ? (
              <img src={p.thumbUrl} alt={p.filename} loading="lazy" />
            ) : (
              <div className="placeholder">
                {p.status === 'failed' ? `Hata: ${p.error || ''}` : 'İşleniyor…'}
                <br />
                {p.filename}
              </div>
            )}
            <div className="meta">
              <span className="badge" title="Bulunan yüz">
                {p.status === 'ready' ? `${p.facesCount} yüz` : p.status === 'failed' ? 'hata' : '…'}
              </span>
              {!p.originalUploaded && (
                <span className="badge warn" title="Orijinal dosya henüz yüklenmedi">
                  orijinal bekliyor
                </span>
              )}
            </div>
            <button className="btn sm x" onClick={() => del(p.id)}>
              Sil
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function LiveTab({ ev, reloadKey }) {
  const retakes = useLoad(() => papi(`/events/${ev.id}/retakes`), [ev.id, reloadKey]);
  const [perm, setPerm] = useState(typeof Notification !== 'undefined' ? Notification.permission : 'unsupported');
  const mark = async (id, status) => {
    await papi(`/events/${ev.id}/retakes/${id}`, { method: 'PATCH', body: { status } });
    retakes.reload();
  };
  const open = retakes.data?.retakes.filter((r) => r.status === 'open') || [];
  const done = retakes.data?.retakes.filter((r) => r.status === 'done') || [];
  return (
    <div className="stack">
      <div className="alert info">
        Bu sekmeyi düğün boyunca telefonunuzda açık tutun. Misafir “Tekrar çekilmek istiyorum” dediğinde ses ve titreşimle haber verilir.
        {perm === 'default' && (
          <>
            {' '}
            <button className="btn sm" style={{ marginLeft: 8 }} onClick={async () => setPerm(await Notification.requestPermission())}>
              Bildirimlere izin ver
            </button>
          </>
        )}
        {perm === 'granted' && (
          <>
            {' '}
            <b>Sistem bildirimleri açık.</b>
          </>
        )}
      </div>
      <h3 className="serif">Bekleyen tekrar çekimler ({open.length})</h3>
      {open.length === 0 && <div className="empty">Şu an bekleyen istek yok.</div>}
      {open.map((r) => (
        <div key={r.id} className="retake open">
          <div className="table-no">{r.tableNo ? `Masa ${r.tableNo}` : '—'}</div>
          {r.thumbUrl && <img src={r.thumbUrl} alt="" />}
          <div className="grow">
            <b>{r.tableNo ? `Masa ${r.tableNo} tekrar çekim istiyor` : 'Tekrar çekim isteği'}</b>
            <div className="small muted">
              {timeTr(r.createdAt)}
              {r.note ? ` · “${r.note}”` : ''}
              {r.filename ? ` · ${r.filename}` : ''}
            </div>
          </div>
          <button className="btn primary" onClick={() => mark(r.id, 'done')}>
            Çekildi ✓
          </button>
        </div>
      ))}
      {done.length > 0 && (
        <>
          <h3 className="serif" style={{ marginTop: 24 }}>
            Tamamlananlar
          </h3>
          {done.slice(0, 20).map((r) => (
            <div key={r.id} className="retake">
              <div className="table-no muted" style={{ fontSize: 18 }}>
                {r.tableNo ? `Masa ${r.tableNo}` : '—'}
              </div>
              <div className="grow small muted">{timeTr(r.createdAt)}</div>
              <button className="btn sm ghost" onClick={() => mark(r.id, 'open')}>
                Geri al
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function OrdersTab({ ev, reloadKey }) {
  const orders = useLoad(() => papi(`/events/${ev.id}/orders`), [ev.id, reloadKey]);
  const list = orders.data?.orders || [];
  const paid = list.filter((o) => o.status === 'paid');
  const STATUS = { paid: ['Ödendi', 'ok'], pending: ['Ödeme bekliyor', 'warn'], failed: ['İptal / başarısız', 'danger'] };
  const [busyId, setBusyId] = useState(null);
  const [actErr, setActErr] = useState(null);
  const [contacts, setContacts] = useState({}); // yalnızca "Göster" denilen siparişlerin açık bilgisi
  const reveal = async (o) => {
    setActErr(null);
    try {
      const c = await papi(`/events/${ev.id}/orders/${o.id}/contact`);
      setContacts((m) => ({ ...m, [o.id]: c }));
    } catch (e) {
      setActErr(e);
    }
  };
  const settle = async (o, action) => {
    const q =
      action === 'mark-paid'
        ? `${o.buyer} adlı misafirden ${tl(o.totalTl)} aldınız mı? Onaylayınca fotoğrafları indirmeye açılır.`
        : `${o.buyer} adlı misafirin siparişi iptal edilsin mi?`;
    if (!window.confirm(q)) return;
    setBusyId(o.id);
    setActErr(null);
    try {
      await papi(`/events/${ev.id}/orders/${o.id}/${action}`, { method: 'POST' });
      orders.reload();
    } catch (e) {
      setActErr(e);
    } finally {
      setBusyId(null);
    }
  };
  const waiting = list.filter((o) => o.status === 'pending' && o.paymentMethod === 'offline');
  return (
    <div className="stack">
      <div className="stats">
        <div className="stat">
          <span>Satış</span>
          <b>{paid.length}</b>
        </div>
        <div className="stat">
          <span>Ciro</span>
          <b>{tl(paid.reduce((s, o) => s + o.totalTl, 0))}</b>
        </div>
        <div className="stat">
          <span>Net kazanç</span>
          <b>{tl(paid.reduce((s, o) => s + o.netTl, 0))}</b>
        </div>
      </div>
      <ErrorBox error={actErr} />
      {waiting.length > 0 && (
        <p className="small muted" style={{ margin: 0 }}>
          {waiting.length} sipariş ödeme bekliyor. Misafir ödemeyi size elden ya da IBAN'ınıza yapar; parayı aldığınızda “Ödendi” deyin,
          fotoğrafları hemen indirmeye açılır. Satışın faturasını ya da fişini siz kesersiniz.
        </p>
      )}
      {list.length === 0 ? (
        <div className="empty">Henüz sipariş yok.</div>
      ) : (
        <div className="card table-wrap" style={{ padding: 8 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Saat</th>
                <th>Alıcı</th>
                <th>Adet</th>
                <th>Tutar</th>
                <th>Net</th>
                <th>Durum</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id}>
                  <td>{timeTr(o.createdAt)}</td>
                  <td>
                    {o.buyer}
                    <div className="small muted">
                      {o.code} ·{' '}
                      {contacts[o.id] ? (
                        `${contacts[o.id].phone} · ${contacts[o.id].email}`
                      ) : (
                        <>
                          {o.phone}{' '}
                          <button className="btn sm ghost" onClick={() => reveal(o)}>
                            Göster
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                  <td>{o.itemCount}</td>
                  <td>{tl(o.totalTl)}</td>
                  <td>{tl(o.netTl)}</td>
                  <td>
                    <span className={`badge ${STATUS[o.status][1]}`}>{STATUS[o.status][0]}</span>
                  </td>
                  <td>
                    {o.status === 'pending' && o.paymentMethod === 'offline' && (
                      <div className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                        <button className="btn sm primary" disabled={busyId === o.id} onClick={() => settle(o, 'mark-paid')}>
                          Ödendi
                        </button>
                        <button className="btn sm" disabled={busyId === o.id} onClick={() => settle(o, 'cancel')}>
                          İptal
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AlbumTab({ ev, reloadKey }) {
  const album = useLoad(() => papi(`/events/${ev.id}/album`), [ev.id, reloadKey]);
  const downloadCsv = async () => {
    const res = await fetch(`/api/events/${ev.id}/album.csv`, { headers: { Authorization: `Bearer ${auth.token}` } });
    const url = URL.createObjectURL(await res.blob());
    Object.assign(document.createElement('a'), { href: url, download: `${ev.slug}-album-secimi.csv` }).click();
    URL.revokeObjectURL(url);
  };
  const unlock = async () => {
    if (!confirm('Çift albüm seçimini yeniden düzenleyebilsin mi?')) return;
    await papi(`/events/${ev.id}/album/unlock`, { method: 'POST' });
    album.reload();
  };
  const d = album.data;
  return (
    <div className="stack">
      <div className="spread">
        <div>
          {d?.confirmedAt ? (
            <span className="badge ok">
              Çift {dateTr(d.confirmedAt)} {timeTr(d.confirmedAt)} tarihinde onayladı
            </span>
          ) : (
            <span className="badge warn">Çift henüz onaylamadı</span>
          )}
          <span className="small muted" style={{ marginLeft: 10 }}>
            {d?.items.length || 0} / {d?.limit} fotoğraf
          </span>
        </div>
        <div className="row">
          {d?.confirmedAt && (
            <button className="btn sm" onClick={unlock}>
              Düzenlemeye aç
            </button>
          )}
          <button className="btn primary sm" onClick={downloadCsv} disabled={!d?.items.length}>
            Dosya listesini indir (CSV)
          </button>
        </div>
      </div>
      <p className="small muted">
        Çift galeri adresi:{' '}
        <a href={ev.coupleUrl} target="_blank" rel="noreferrer">
          {ev.coupleUrl}
        </a>{' '}
        {ev.hasCouplePassword ? '' : '— önce Ayarlar’dan galeri şifresi belirleyin.'}
      </p>
      <div className="thumbs">
        {d?.items.map((a) => (
          <div key={a.photoId} className="thumb">
            {a.thumbUrl && <img src={a.thumbUrl} alt={a.filename} loading="lazy" />}
            <div className="meta">
              <span className="badge">{a.filename}</span>
            </div>
            {a.note && (
              <div className="meta" style={{ top: 6, bottom: 'auto' }}>
                <span className="badge dark">“{a.note}”</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function QrTab({ ev }) {
  const tables = Array.from({ length: ev.tableCount }, (_, i) => i + 1);
  return (
    <div className="stack">
      <div className="spread hide-print">
        <p className="muted small" style={{ margin: 0 }}>
          Her masaya bir kart koyun. Kart, misafirin masa numarasını otomatik bilir; tekrar çekim isteği “Masa 12” diye gelir.
        </p>
        <button className="btn primary" onClick={() => window.print()}>
          Yazdır
        </button>
      </div>
      <div className="qr-grid">
        {tables.map((n) => (
          <div key={n} className="qr-card">
            <div className="small" style={{ letterSpacing: '.12em', fontWeight: 700, color: 'var(--gold)' }}>
              FOTOĞRAFLARINIZ BURADA
            </div>
            <QRCodeSVG value={`${ev.guestUrl}?masa=${n}`} size={150} level="M" />
            <div className="tno">Masa {n}</div>
            <div className="hint">Kamerayla okutun · selfie çekin · kendi fotoğraflarınızı görün</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsTab({ ev, onSaved }) {
  const nav = useNavigate();
  const [token, setToken] = useState(ev.uploadToken);
  const apiBase = `${window.location.origin}`;
  const cmd = `node index.js --sunucu ${apiBase} --anahtar ${token} --klasor "C:\\Dugun\\Kart"`;
  const toggle = async (k, v) => {
    await papi(`/events/${ev.id}`, { method: 'PATCH', body: { [k]: v } });
    onSaved();
  };
  return (
    <div className="grid2" style={{ alignItems: 'start', gap: 20 }}>
      <div className="card">
        <h3 className="serif">Etkinlik bilgileri</h3>
        <EventForm
          initial={ev}
          onSubmit={async (body) => {
            await papi(`/events/${ev.id}`, { method: 'PATCH', body });
            onSaved();
          }}
        />
      </div>
      <div className="stack">
        <div className="card stack">
          <h3 className="serif">Bağlantılar</h3>
          <div>
            <div className="small muted">Misafir sayfası</div>
            <a className="mono" href={ev.guestUrl} target="_blank" rel="noreferrer">
              {ev.guestUrl}
            </a>
          </div>
          <div>
            <div className="small muted">Gelin & damat galerisi</div>
            <a className="mono" href={ev.coupleUrl} target="_blank" rel="noreferrer">
              {ev.coupleUrl}
            </a>
          </div>
          <label className="field">
            <span>Durum</span>
            {/* Yalnızca UML durum diyagramında izin verilen geçişler listelenir (FR-02) */}
            <select value={ev.status} onChange={(e) => toggle('status', e.target.value).catch((err) => alert(err.message))}>
              {Object.entries(STATUS_LABELS)
                .filter(([k]) => k === ev.status || !ev.nextStatuses || ev.nextStatuses.includes(k))
                .map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <div className="card stack">
          <h3 className="serif">Arka planda yükleyici (isteğe bağlı)</h3>
          <p className="small muted" style={{ margin: 0 }}>
            Çoğu çekim için “Fotoğraflar” sekmesindeki <b>Klasörü canlı izle</b> yeterlidir, kurulum istemez. Bu program ise tarayıcı
            kapalıyken de çalışır: klasörü izler, internet kesilirse sıraya alır, bilgisayar yeniden açılsa da kaldığı yerden devam eder.
            Bilgisayarda Node.js kurulu olmalıdır.
          </p>
          <div className="small muted">Yükleme anahtarı</div>
          <div className="mono" style={{ background: '#f5f0e8', padding: 10, borderRadius: 8 }}>
            {token}
          </div>
          <div className="small muted">Komut</div>
          <div className="mono" style={{ background: '#f5f0e8', padding: 10, borderRadius: 8 }}>
            {cmd}
          </div>
          <div className="row">
            <button className="btn sm" onClick={() => navigator.clipboard.writeText(cmd)}>
              Komutu kopyala
            </button>
            <button
              className="btn sm"
              onClick={async () => {
                if (confirm('Eski anahtar çalışmayı durdurur. Devam?'))
                  setToken((await papi(`/events/${ev.id}/rotate-upload-token`, { method: 'POST' })).uploadToken);
              }}
            >
              Anahtarı yenile
            </button>
          </div>
        </div>
        <div className="card stack">
          <h3 className="serif">KVKK ve silme</h3>
          <p className="small muted" style={{ margin: 0 }}>
            Misafirlerin yüz verileri{' '}
            {ev.facesPurgedAt ? (
              <>
                <b>{dateTr(ev.facesPurgedAt)}</b> tarihinde silindi; yüzle arama kapalı.
              </>
            ) : (
              <>
                <b>{dateTr(ev.faceExpiresAt)}</b> tarihinde otomatik silinir.
              </>
            )}{' '}
            Galeri ve fotoğraflar <b>{dateTr(ev.expiresAt)}</b> tarihinde silinir (süreyi etkinlik bilgilerinden değiştirebilirsiniz).
            Selfie’ler hiç saklanmaz.
          </p>
          <button
            className="btn danger"
            onClick={async () => {
              if (prompt(`Silmek için etkinlik adını yazın: ${ev.title}`) !== ev.title) return;
              await papi(`/events/${ev.id}`, { method: 'DELETE' });
              nav('/panel');
            }}
          >
            Etkinliği ve tüm verileri şimdi sil
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- sayfa
const TOUR = [
  {
    element: '[data-tour="ev-stats"]',
    title: 'Etkinlik özeti',
    text: 'Hazır fotoğraf, orijinali beklenen, misafir, açık tekrar çekim ve net kazanç anlık güncellenir.',
  },
  {
    element: '[data-tour="guest-link"]',
    title: 'Misafir sayfası',
    text: 'Misafirlerin QR kodla açtığı sayfa. Taslak ve arşiv durumunda misafirlere kapalıdır.',
  },
  {
    element: '[data-tour="tab-photos"]',
    title: 'Fotoğraflar',
    text: 'Tarayıcıdan yükleyin: önce küçük önizleme gider, misafir birkaç saniyede görür; orijinal arkadan gelir.',
  },
  {
    element: '[data-tour="tab-live"]',
    title: 'Canlı',
    text: '“Masa 12 tekrar çekim istiyor” bildirimleri ses ve titreşimle buraya düşer.',
  },
  { element: '[data-tour="tab-orders"]', title: 'Satışlar', text: 'Misafir siparişleri, platform payı ve net kazancınız.' },
  {
    element: '[data-tour="tab-album"]',
    title: 'Albüm seçimi',
    text: 'Gelin ve damadın seçtiği albüm fotoğrafları; CSV olarak indirilebilir.',
  },
  { element: '[data-tour="tab-qr"]', title: 'QR kartları', text: 'Her masa için yazdırılabilir QR kart. Kart masa numarasını bilir.' },
  {
    element: '[data-tour="tab-settings"]',
    title: 'Ayarlar',
    text: 'Fiyatlar, çift şifresi, durum (yalnızca izinli geçişler), canlı yükleyici anahtarı ve etkinliği silme.',
  },
];

export default function EventDetail() {
  const { eventId } = useParams();
  const nav = useNavigate();
  const [tab, setTab] = useState('photos');
  const [keys, setKeys] = useState({ photos: 0, live: 0, orders: 0, album: 0 });
  const bump = (k) => setKeys((s) => ({ ...s, [k]: s[k] + 1 }));
  const [toast, toasts] = useToasts();
  const evq = useLoad(() => papi(`/events/${eventId}`), [eventId]);
  const startTour = useTour('event-detail', TOUR, !!evq.data);
  useEffect(() => {
    if (!auth.token || evq.error?.status === 401) nav('/studyo/giris');
  }, [evq.error, nav]);

  const refreshStats = useCallback(() => evq.reload(), [evq.reload]); // eslint-disable-line react-hooks/exhaustive-deps
  useLive(eventId, {
    retake: (m) => {
      notify(m.text);
      toast(`🔔 ${m.text}`, 'gold');
      bump('live');
      refreshStats();
    },
    'retake-updated': () => {
      bump('live');
      refreshStats();
    },
    'photo-ready': () => bump('photos'),
    'order-created': (m) => {
      notify(m.text);
      toast(`🧾 ${m.text}`, 'gold');
      bump('orders');
    },
    'order-paid': (m) => {
      notify(m.text);
      toast(`💰 ${m.text}`);
      bump('orders');
      refreshStats();
    },
    'album-confirmed': (m) => {
      notify(m.text);
      toast(m.text);
      bump('album');
      refreshStats();
    },
    'album-unlocked': () => bump('album'),
  });

  const ev = evq.data?.event;
  if (!ev)
    return (
      <>
        <PanelTopbar />
        <div className="container page">
          <ErrorBox error={evq.error} />
          {evq.loading && <Spinner />}
        </div>
      </>
    );

  const TABS = [
    ['photos', 'Fotoğraflar', ev.photoCount],
    ['live', 'Canlı', ev.openRetakes || null],
    ['orders', 'Satışlar', ev.paidOrders || null],
    ['album', 'Albüm seçimi', ev.albumCount || null],
    ['qr', 'QR kartları'],
    ['settings', 'Ayarlar'],
  ];

  return (
    <>
      <PanelTopbar />
      <div className="container page">
        <div className="spread hide-print">
          <div>
            <h1 className="serif">{ev.title}</h1>
            <div className="muted">
              {dateTr(ev.eventDate)}
              {ev.venue ? ` · ${ev.venue}` : ''}
            </div>
          </div>
          <a className="btn" href={ev.guestUrl} target="_blank" rel="noreferrer" data-tour="guest-link">
            Misafir sayfasını aç ↗
          </a>
        </div>
        <div className="stats hide-print" style={{ marginTop: 18 }} data-tour="ev-stats">
          <div className="stat">
            <span>Fotoğraf</span>
            <b>
              {ev.readyCount}/{ev.photoCount}
            </b>
          </div>
          <div className="stat">
            <span>Orijinal bekleyen</span>
            <b>{ev.originalsPending}</b>
          </div>
          <div className="stat">
            <span>Misafir</span>
            <b>{ev.guestCount}</b>
          </div>
          <div className="stat">
            <span>Tekrar çekim</span>
            <b style={{ color: ev.openRetakes ? 'var(--warn)' : undefined }}>{ev.openRetakes}</b>
          </div>
          <div className="stat">
            <span>Kazanç (net)</span>
            <b>{tl(ev.earningsTl)}</b>
          </div>
        </div>
        <div className="tabs">
          {TABS.map(([k, label, count]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)} data-tour={`tab-${k}`}>
              {label}
              {count ? <span className={`badge count ${k === 'live' ? 'warn' : ''}`}>{count}</span> : null}
            </button>
          ))}
        </div>
        {tab === 'photos' && <PhotosTab ev={ev} reloadKey={keys.photos} />}
        {tab === 'live' && <LiveTab ev={ev} reloadKey={keys.live} />}
        {tab === 'orders' && <OrdersTab ev={ev} reloadKey={keys.orders} />}
        {tab === 'album' && <AlbumTab ev={ev} reloadKey={keys.album} />}
        {tab === 'qr' && <QrTab ev={ev} />}
        {tab === 'settings' && <SettingsTab ev={ev} onSaved={evq.reload} />}
      </div>
      <TourButton onClick={startTour} />
      {toasts}
    </>
  );
}
