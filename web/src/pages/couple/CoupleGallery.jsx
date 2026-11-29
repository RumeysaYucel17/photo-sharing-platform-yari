import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { RowsPhotoAlbum } from 'react-photo-album';
import Lightbox from 'yet-another-react-lightbox';
import { api, dateTr, store } from '../../api.js';
import { ErrorBox, Spinner, TourButton, useToasts } from '../../components/ui.jsx';
import { useTour } from '../../tour.js';

const TOURS = {
  login: [
    { element: '[data-tour="gallery-password"]', title: 'Galeri şifresi', text: 'Fotoğrafçınızın verdiği şifreyle galeriyi açın.' },
    {
      element: '[data-tour="customer-link"]',
      title: 'Müşteri hesabı',
      text: 'Hesap açarsanız galeri hesabınıza bağlanır; sonraki girişlerde şifre gerekmez.',
      side: 'top',
    },
  ],
  gallery: [
    {
      element: '[data-tour="album-bar"]',
      title: 'Albüm seçimi',
      text: 'Albüme basılacak fotoğrafların kalbine dokunun. Sınır fotoğrafçınızın belirlediği sayıdır.',
    },
    {
      element: '[data-tour="confirm-album"]',
      title: 'Seçimi onaylayın',
      text: 'Onayladığınızda seçim kilitlenir ve fotoğrafçınıza bildirim gider.',
    },
    {
      element: '[data-tour="downloads"]',
      title: 'Toplu indirme',
      text: 'Tüm fotoğrafları ya da yalnızca albüm seçiminizi zip olarak indirin.',
    },
    {
      element: '.react-photo-album',
      title: 'Fotoğraflar',
      text: 'Filigransız, yüksek kaliteli fotoğraflarınız. Büyütmek için dokunun.',
      side: 'top',
    },
  ],
};

export default function CoupleGallery() {
  const { slug } = useParams();
  const tkey = `ak_couple_${slug}`;
  const [token, setToken] = useState(() => store.get(tkey));
  const [info, setInfo] = useState(null);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [pw, setPw] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const [index, setIndex] = useState(-1);
  const [dl, setDl] = useState(null);
  const [toast, toasts] = useToasts();
  const startTour = useTour(token ? 'couple-gallery' : 'couple-login', TOURS[token ? 'gallery' : 'login'], !!info && (!token || !!data));

  useEffect(() => {
    api(`/c/${slug}`)
      .then((r) => setInfo(r.event))
      .catch(setErr);
  }, [slug]);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setData(await api(`/c/${slug}/photos`, { token }));
    } catch (e) {
      if (e.status === 401 || e.status === 403) {
        store.set(tkey, null);
        setToken(null);
      } else setErr(e);
    }
  }, [slug, token, tkey]);
  useEffect(() => {
    load();
  }, [load]);

  const login = async (e) => {
    e.preventDefault();
    setErr(null);
    try {
      const r = await api(`/c/${slug}/login`, { method: 'POST', body: { password: pw } });
      store.set(tkey, r.token);
      setToken(r.token);
    } catch (e2) {
      setErr(e2);
    }
  };

  const toggle = async (photo) => {
    if (data.album.confirmedAt) return toast('Albüm seçimi onaylandı. Değişiklik için fotoğrafçınıza yazın.');
    const was = photo.selected;
    // iyimser güncelleme
    setData((d) => ({
      ...d,
      album: { ...d.album, count: d.album.count + (was ? -1 : 1) },
      photos: d.photos.map((p) => (p.id === photo.id ? { ...p, selected: !was } : p)),
    }));
    try {
      await api(`/c/${slug}/album/${photo.id}`, { method: was ? 'DELETE' : 'PUT', token, body: was ? undefined : {} });
    } catch (e) {
      toast(e.message);
      load();
    }
  };

  const confirmAlbum = async () => {
    if (
      !confirm(
        `${data.album.count} fotoğraflık albüm seçimini onaylıyor musunuz? Onaydan sonra değişiklik için fotoğrafçınıza yazmanız gerekir.`,
      )
    )
      return;
    try {
      await api(`/c/${slug}/album/confirm`, { method: 'POST', token });
      toast('Seçiminiz fotoğrafçınıza iletildi.');
      load();
    } catch (e) {
      toast(e.message);
    }
  };

  const download = async (kind) => {
    try {
      const d = await api(`/c/${slug}/downloads`, { method: 'POST', token, body: { kind } });
      setDl({ ...d, kind });
      const poll = async () => {
        const s = await api(`/c/${slug}/downloads/${d.id}`, { token });
        setDl({ ...s, kind });
        if (s.status === 'pending') setTimeout(poll, 2000);
        else if (s.status === 'ready') window.location.href = s.url;
      };
      poll();
    } catch (e) {
      toast(e.message);
    }
  };

  if (!info) return <div className="center-page">{err ? <ErrorBox error={err} /> : <Spinner />}</div>;

  const head = (
    <div className="guest-head">
      <div className="studio">{info.studioName}</div>
      <h1>{info.title}</h1>
      <div className="small muted">{dateTr(info.eventDate)}</div>
    </div>
  );

  if (!token) {
    return (
      <div className="guest">
        {head}
        <form className="card stack" onSubmit={login}>
          <h2 className="serif" style={{ fontSize: 22 }}>
            Galerinize hoş geldiniz
          </h2>
          <p className="muted small" style={{ margin: 0 }}>
            Fotoğrafçınızın verdiği şifreyle giriş yapın.
          </p>
          <ErrorBox error={err} />
          <input
            type="password"
            placeholder="Galeri şifresi"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            required
            autoFocus
            data-tour="gallery-password"
          />
          <button className="btn primary block lg">Galeriyi aç</button>
          <p className="small muted" style={{ margin: 0 }} data-tour="customer-link">
            Galerilerinizi hesabınızda toplamak ister misiniz?{' '}
            <Link to={`/musteri/giris?kod=${encodeURIComponent(slug)}`}>Müşteri hesabıyla girin</Link>
          </p>
        </form>
        <TourButton onClick={startTour} />
      </div>
    );
  }

  if (!data)
    return (
      <div className="center-page">
        <Spinner />
      </div>
    );

  const shown = onlySelected ? data.photos.filter((p) => p.selected) : data.photos;
  const { album } = data;

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 16px 120px' }}>
      {head}
      <div className="card spread" style={{ position: 'sticky', top: 8, zIndex: 10, padding: 14 }} data-tour="album-bar">
        <div>
          <b>
            Albüm seçimi: {album.count} / {album.limit}
          </b>
          <div className="small muted">
            {album.confirmedAt ? `Onaylandı · ${dateTr(album.confirmedAt)}` : 'Albüme basılacak fotoğrafların üzerindeki kalbe dokunun.'}
          </div>
        </div>
        <div className="row">
          <label className="row small">
            <input
              type="checkbox"
              checked={onlySelected}
              onChange={(e) => {
                setOnlySelected(e.target.checked);
                setIndex(-1);
              }}
            />{' '}
            Sadece seçtiklerim
          </label>
          {!album.confirmedAt && (
            <button className="btn primary" disabled={!album.count} onClick={confirmAlbum} data-tour="confirm-album">
              Seçimi onayla
            </button>
          )}
        </div>
      </div>

      {data.event.expiresAt && (
        <p className="small muted" style={{ margin: '14px 0 0' }}>
          Galeri <b>{dateTr(data.event.expiresAt)}</b> tarihine kadar açık; sonra fotoğraflar silinir.{' '}
          {new Date(data.event.expiresAt) - Date.now() < 30 * 864e5 && <b>Süre dolmadan “Tümünü indir” ile bilgisayarınıza alın.</b>}
        </p>
      )}
      <div className="row" style={{ margin: '14px 0' }} data-tour="downloads">
        <button className="btn sm" onClick={() => download('all')} disabled={dl?.status === 'pending'}>
          Tümünü indir (zip)
        </button>
        {album.count > 0 && (
          <button className="btn sm" onClick={() => download('album')} disabled={dl?.status === 'pending'}>
            Albüm seçimini indir
          </button>
        )}
        {dl?.status === 'pending' && <span className="small muted">Zip hazırlanıyor, birkaç dakika sürebilir…</span>}
        {dl?.status === 'failed' && (
          <span className="small" style={{ color: 'var(--danger)' }}>
            Zip hazırlanamadı, tekrar deneyin.
          </span>
        )}
        {dl?.status === 'ready' && (
          <a className="btn sm gold" href={dl.url}>
            Zip hazır · indir
          </a>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="empty">{onlySelected ? 'Henüz seçim yapmadınız.' : 'Fotoğraflar yükleniyor…'}</div>
      ) : (
        <RowsPhotoAlbum
          photos={shown.map((p) => ({ key: p.id, src: p.thumbUrl, width: p.width || 4, height: p.height || 3, id: p.id }))}
          targetRowHeight={200}
          rowConstraints={{ singleRowMaxHeight: 320 }}
          onClick={({ index: i }) => setIndex(i)}
          render={{
            extras: (_, { photo, index: i }) => {
              const p = shown[i];
              return (
                <div className="photo-extra">
                  <span
                    className={`sel ${p.selected ? 'on' : ''}`}
                    style={{ pointerEvents: 'auto', cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(p);
                    }}
                    title={photo.id}
                  >
                    {p.selected ? '♥' : '♡'}
                  </span>
                </div>
              );
            },
          }}
        />
      )}

      <Lightbox
        open={index >= 0}
        close={() => setIndex(-1)}
        index={Math.max(index, 0)}
        on={{ view: ({ index: i }) => setIndex(i) }}
        slides={shown.map((p) => ({ src: p.previewUrl || p.thumbUrl, width: p.width, height: p.height, id: p.id }))}
        render={{
          slideFooter: ({ slide }) => {
            const p = data.photos.find((x) => x.id === slide.id);
            return (
              <div className="lb-footer">
                <span className="badge">{p?.filename}</span>
                <button className={`btn ${p?.selected ? 'gold' : 'primary'}`} onClick={() => p && toggle(p)} disabled={!!album.confirmedAt}>
                  {p?.selected ? '♥ Albümde' : '♡ Albüme ekle'}
                </button>
                <button
                  className="btn"
                  onClick={async () => {
                    const r = await api(`/c/${slug}/photos/${slide.id}/download`, { token });
                    window.location.href = r.url;
                  }}
                >
                  İndir
                </button>
              </div>
            );
          },
        }}
      />
      <TourButton onClick={startTour} />
      {toasts}
    </div>
  );
}
