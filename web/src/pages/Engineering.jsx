/**
 * /admin/muhendislik (yalnız yönetici) - Yazılım Mühendisliği ders konularının sistemdeki CANLI karşılığı.
 * Bütün veriler API'den gelir (GET /api/meta/engineering, /api/meta/health); yani burada
 * görülen durum diyagramları ve izlenebilirlik matrisi, kodun kullandığı tanımların kendisidir.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, auth, papi } from '../api.js';
import { ErrorBox, Spinner, Topbar, TourButton, useLoad } from '../components/ui.jsx';
import { useTour } from '../tour.js';

const TABS = [
  ['health', 'Canlı sistem', 'Hafta 6 · DevOps'],
  ['req', 'Gereksinimler', 'Hafta 3 · Requirements'],
  ['state', 'Durum diyagramları', 'Hafta 4 · UML'],
  ['arch', 'Mimari', 'Hafta 5 · Architecture'],
  ['events', 'Olaylar', 'Hafta 5 · Event-Driven'],
  ['qa', 'Kalite & CI/CD', 'Hafta 6-7 · SQA'],
  ['process', 'Süreç', 'Hafta 1-2 · Process'],
];

// ---------------------------------------------------------------- Hafta 6: canlı sağlık
function Health() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let alive = true;
    const tick = () =>
      api('/meta/health')
        .then((d) => {
          if (!alive) return;
          setData(d);
          setError(null);
        })
        .catch((e) => {
          if (alive) setError(e);
        });
    tick();
    const id = setInterval(tick, 5000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <Spinner />;
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>
        Her 5 saniyede bir bileşenler yoklanır (health check). Docker Compose aynı kontrolleri kullanarak çöken servisi yeniden başlatır;
        dağıtım hattı da canlıya aldıktan sonra bu uca bakar.
      </p>
      <div className="stats">
        {data.checks.map((c) => (
          <div className="stat" key={c.name}>
            <span>{c.name}</span>
            <b style={{ color: c.ok ? 'var(--ok)' : 'var(--danger)' }}>{c.ok ? 'Çalışıyor' : 'Hata'}</b>
            <div className="small muted">
              {c.uptimeSec != null ? `açık kalma: ${Math.floor(c.uptimeSec / 60)} dk` : `${c.ms} ms`}
              {c.error ? ` · ${c.error}` : ''}
            </div>
          </div>
        ))}
      </div>
      <div className="small muted">Son ölçüm: {new Date(data.at).toLocaleTimeString('tr-TR')}</div>
    </div>
  );
}

// ---------------------------------------------------------------- Hafta 3: izlenebilirlik matrisi
function Requirements({ req }) {
  const [type, setType] = useState('ALL');
  const items = req.items.filter((r) => type === 'ALL' || r.type === type);
  const s = req.summary;
  return (
    <div className="stack">
      <div className="stats">
        <div className="stat">
          <span>Toplam</span>
          <b>{s.total}</b>
        </div>
        <div className="stat">
          <span>Fonksiyonel</span>
          <b>{s.fr}</b>
        </div>
        <div className="stat">
          <span>Fonksiyonel olmayan</span>
          <b>{s.nfr}</b>
        </div>
        <div className="stat">
          <span>Genişletilmiş</span>
          <b>{s.ext}</b>
        </div>
        <div className="stat">
          <span>Testle doğrulanan</span>
          <b>%{Math.round((s.tested / s.total) * 100)}</b>
        </div>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        Gereksinim → kod → test bağlantısı (Golden Thread). CI her çalıştığında bu bağlantıların gerçek dosyaları gösterdiğini test eder (
        <span className="mono">api/test/unit/traceability.test.js</span>). Test bağlantısı olmayanlar sarı işaretlidir.
      </p>
      <div className="row">
        {['ALL', 'FR', 'NFR', 'EXT'].map((t) => (
          <button key={t} className={`btn sm ${type === t ? 'primary' : ''}`} onClick={() => setType(t)}>
            {t === 'ALL' ? 'Tümü' : t}
          </button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>No</th>
              <th>Gereksinim</th>
              <th>Öncelik</th>
              <th>Kod</th>
              <th>Test</th>
            </tr>
          </thead>
          <tbody>
            {items.map((r) => (
              <tr key={r.id}>
                <td className="mono" style={{ whiteSpace: 'nowrap' }}>
                  {r.id}
                </td>
                <td>
                  {r.title}
                  {(r.actor || r.category) && <div className="small muted">{r.actor ? `Aktör: ${r.actor}` : r.category}</div>}
                </td>
                <td>
                  <span className={`badge ${r.priority === 'Must' ? 'dark' : ''}`}>{r.priority}</span>
                </td>
                <td className="mono small">{r.code.join(', ')}</td>
                <td className="mono small">{r.tests.length ? r.tests.join(', ') : <span className="badge warn">test yok</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Hafta 4: durum diyagramı (koddan çizilir)
function StateDiagram({ machine }) {
  // Başlangıç durumu en solda: başlangıç düğümünden gelen ok başka durumun üstünden geçmesin
  const names = [machine.initial, ...Object.keys(machine.states).filter((s) => s !== machine.initial)];
  const W = 150;
  const GAP = 70;
  const H = 46;
  const width = 60 + names.length * (W + GAP);
  const x = (s) => 60 + names.indexOf(s) * (W + GAP);
  const fwd = machine.transitions.filter((t) => names.indexOf(t.to) > names.indexOf(t.from));
  const back = machine.transitions.filter((t) => names.indexOf(t.to) < names.indexOf(t.from));
  const span = (t) => Math.abs(names.indexOf(t.to) - names.indexOf(t.from));
  const maxUp = Math.max(1, ...fwd.map(span));
  const maxDown = Math.max(1, ...back.map(span));
  const top = 30 + maxUp * 34;
  const height = top + H + 30 + maxDown * 34;
  const arc = (t, up) => {
    const off = 14 + span(t) * 14; // farklı uzunluktaki oklar aynı noktadan çıkmasın
    const x1 = x(t.from) + W / 2 + (up ? off : -off);
    const x2 = x(t.to) + W / 2 + (up ? -off : off);
    const y = up ? top : top + H;
    const lift = span(t) * 34 + 10;
    const cy = up ? y - lift : y + lift;
    const mx = (x1 + x2) / 2;
    return { d: `M ${x1} ${y} Q ${mx} ${cy} ${x2} ${y}`, lx: mx, ly: up ? y - lift / 2 - 4 : y + lift / 2 + 12 };
  };
  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', minWidth: width * 0.7 }} role="img" aria-label={machine.title}>
      <defs>
        <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#1d1a17" />
        </marker>
      </defs>
      {/* başlangıç düğümü */}
      <circle cx={22} cy={top + H / 2} r={8} fill="#1d1a17" />
      <path d={`M 30 ${top + H / 2} L ${x(machine.initial) - 4} ${top + H / 2}`} stroke="#1d1a17" markerEnd="url(#arr)" />
      {[...fwd.map((t) => [t, true]), ...back.map((t) => [t, false])].map(([t, up]) => {
        const a = arc(t, up);
        return (
          <g key={`${t.from}-${t.to}`}>
            <path d={a.d} fill="none" stroke={up ? '#1d1a17' : '#b9853f'} strokeWidth="1.4" markerEnd="url(#arr)" />
            <text x={a.lx} y={a.ly} fontSize="11" textAnchor="middle" fill="#463f37" stroke="#fff" strokeWidth="4" paintOrder="stroke">
              {t.trigger}
            </text>
          </g>
        );
      })}
      {names.map((s) => (
        <g key={s}>
          <rect x={x(s)} y={top} width={W} height={H} rx={18} fill={s === machine.initial ? '#f4e8d6' : '#fff'} stroke="#1d1a17" />
          <text x={x(s) + W / 2} y={top + H / 2 + 5} fontSize="14" fontWeight="700" textAnchor="middle" fill="#1d1a17">
            {s}
          </text>
        </g>
      ))}
    </svg>
  );
}

function States({ machines }) {
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>
        Model güdümlü mühendislik (MDE): aşağıdaki diyagramlar <span className="mono">api/src/domain/stateMachines.js</span> dosyasından
        çizilir. API aynı tanımla geçersiz geçişleri <b>409</b> ile reddeder; fotoğrafçı panelindeki durum listesi de yalnızca izinli
        geçişleri gösterir.
      </p>
      {Object.entries(machines).map(([k, m]) => (
        <div className="card stack" key={k}>
          <h3 className="serif" style={{ margin: 0 }}>
            {m.title}
          </h3>
          <div className="table-wrap">
            <StateDiagram machine={m} />
          </div>
          <div className="small muted">
            {Object.entries(m.states).map(([s, d]) => (
              <div key={s}>
                <b className="mono">{s}</b>: {d}
              </div>
            ))}
            {m.final && <div>⊙ {m.final}</div>}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Hafta 5: mimari
function Architecture({ a, runtime }) {
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>
        <b>Mimari stil:</b> {a.style}. Çalışan örnekte depolama: <span className="mono">{runtime.storage}</span>, ödeme:{' '}
        <span className="mono">{runtime.payments}</span>, Node {runtime.node}.
      </p>
      <div className="stack">
        {a.layers.map((l, i) => (
          <div className="card" key={l.name} style={{ marginLeft: i * 18, padding: 14 }}>
            <div className="spread">
              <b>{l.name}</b>
              <span className="badge">{l.tech}</span>
            </div>
            <div className="small muted">
              {l.note} · <span className="mono">{l.path}</span>
            </div>
          </div>
        ))}
      </div>
      <h3 className="serif">Kullanılan tasarım desenleri</h3>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Desen</th>
              <th>Nerede</th>
              <th>Neden</th>
            </tr>
          </thead>
          <tbody>
            {a.patterns.map((p) => (
              <tr key={p.name}>
                <td>
                  <b>{p.name}</b>
                </td>
                <td className="mono small">{p.where}</td>
                <td>{p.why}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Events({ list }) {
  return (
    <div className="stack">
      <p className="muted" style={{ margin: 0 }}>
        Olay güdümlü mimari: üretici olayı Redis kanalına yayınlar, tüketiciler (SSE ile fotoğrafçı paneli) abonedir. Üretici tüketiciyi
        tanımaz (gevşek bağlılık). Ağır işler BullMQ kuyruğunda worker’a gider, hata olursa üstel bekleme ile 5 kez denenir.
      </p>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Olay</th>
              <th>Üretici</th>
              <th>Tüketici</th>
              <th>Gereksinim</th>
            </tr>
          </thead>
          <tbody>
            {list.map((e) => (
              <tr key={e.type}>
                <td>
                  <span className="mono">{e.type}</span>
                  <div className="small muted">{e.description}</div>
                </td>
                <td className="small">{e.producer}</td>
                <td className="small">{e.consumers.join(', ')}</td>
                <td className="mono small">{e.requirement}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Quality({ q, devops }) {
  return (
    <div className="stack">
      <div className="grid2" style={{ alignItems: 'start', gap: 20 }}>
        <div className="card stack">
          <h3 className="serif">Test piramidi</h3>
          {[...q.pyramid].reverse().map((p, i, arr) => (
            <div
              key={p.level}
              style={{
                margin: '0 auto',
                width: `${40 + (i / (arr.length - 1)) * 60}%`,
                background: i === arr.length - 1 ? '#1d1a17' : '#f4e8d6',
                color: i === arr.length - 1 ? '#fff' : '#1d1a17',
                borderRadius: 10,
                padding: '10px 12px',
                textAlign: 'center',
              }}
            >
              <b>{p.level}</b>
              <div className="small">
                {p.box} · {p.tool}
              </div>
            </div>
          ))}
          <div className="small muted">Statik analiz: {q.static.join(', ')}</div>
          {q.coverage && <div className="small muted">Kod kapsamı: {q.coverage}</div>}
        </div>
        <div className="card stack">
          <h3 className="serif">CI/CD hattı</h3>
          <ol className="steps" style={{ padding: 0 }}>
            {q.pipeline.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <div className="small muted">
            Tanımlar: <span className="mono">.github/workflows/ci.yml</span>, <span className="mono">deploy.yml</span>
          </div>
        </div>
      </div>
      <div className="card stack">
        <h3 className="serif">DevOps yapı taşları</h3>
        <div className="table-wrap">
          <table className="table">
            <tbody>
              {(devops || []).map((d) => (
                <tr key={d.topic}>
                  <td>
                    <b>{d.topic}</b>
                  </td>
                  <td>{d.how}</td>
                  <td className="mono small">{d.where}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="small">
          API belgesi: <a href="/api/docs">Swagger UI</a> · <a href="/api/openapi.json">openapi.json</a> · Metrikler:{' '}
          <a href="/api/metrics">/api/metrics</a>
        </div>
      </div>
    </div>
  );
}

function Process({ p }) {
  return (
    <div className="card stack">
      <h3 className="serif">Süreç modeli</h3>
      <p style={{ margin: 0 }}>{p.model}</p>
      <ol className="steps" style={{ padding: 0 }}>
        {p.increments.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p className="small muted" style={{ margin: 0 }}>
        Beş çerçeve etkinliği: iletişim (gereksinim toplama) → planlama → modelleme (UML) → inşa (kod + test) → dağıtım (CI/CD).
      </p>
    </div>
  );
}

const TOUR = [
  {
    title: 'Mühendislik görünümü',
    text: 'Yazılım Mühendisliği dersinde işlenen konuların bu sistemdeki canlı karşılığı. Her şey çalışan koddan okunur.',
  },
  {
    element: '[data-tour="eng-tab-health"]',
    title: 'Canlı sistem (Hafta 6)',
    text: 'Veritabanı, Redis ve yüz servisinin sağlığı 5 saniyede bir ölçülür.',
  },
  {
    element: '[data-tour="eng-tab-req"]',
    title: 'Gereksinimler (Hafta 3)',
    text: 'Her gereksinimin kodu ve testi; izlenebilirlik CI’da otomatik denetlenir.',
  },
  {
    element: '[data-tour="eng-tab-state"]',
    title: 'Durum diyagramları (Hafta 4)',
    text: 'Diyagramlar koddan çizilir; API aynı tanımla geçersiz geçişleri reddeder.',
  },
  { element: '[data-tour="eng-tab-arch"]', title: 'Mimari (Hafta 5)', text: 'Katmanlar ve tasarım desenleri, dosya konumlarıyla.' },
  {
    element: '[data-tour="eng-tab-qa"]',
    title: 'Kalite ve CI/CD (Hafta 6-7)',
    text: 'Test piramidi, kod kapsamı, CI/CD hattı, Kubernetes ve DevSecOps; Swagger ve metrik bağlantıları.',
  },
];

export default function Engineering() {
  const [tab, setTab] = useState('health');
  const nav = useNavigate();
  // Yalnızca yönetici: belirteç yoksa ya da yönetici değilse stüdyo girişine yönlendir
  const meta = useLoad(() => papi('/meta/engineering'), []);
  useEffect(() => {
    if (!auth.token || meta.error?.status === 401 || meta.error?.status === 403) nav('/studyo/giris');
  }, [meta.error, nav]);
  const d = meta.data;
  const active = useMemo(() => TABS.find((t) => t[0] === tab), [tab]);
  const startTour = useTour('engineering', TOUR);
  return (
    <>
      <Topbar>
        <Link className="btn ghost sm" to="/admin">
          Yönetici paneli
        </Link>
      </Topbar>
      <div className="container page">
        <span className="badge dark">Yönetici · Yazılım Mühendisliği dersi</span>
        <h1 className="serif" style={{ marginTop: 12 }}>
          Mühendislik görünümü
        </h1>
        <p className="muted">Derste işlenen konuların bu sistemdeki canlı karşılığı. Bu sayfadaki her şey çalışan koddan okunur.</p>
        <div className="tabs">
          {TABS.map(([k, label]) => (
            <button key={k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)} data-tour={`eng-tab-${k}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="small muted" style={{ marginBottom: 12 }}>
          {active[2]}
        </div>
        <ErrorBox error={meta.error} />
        {tab === 'health' && <Health />}
        {tab !== 'health' && !d && !meta.error && <Spinner />}
        {d && tab === 'req' && <Requirements req={d.requirements} />}
        {d && tab === 'state' && <States machines={d.stateMachines} />}
        {d && tab === 'arch' && <Architecture a={d.architecture} runtime={d.runtime} />}
        {d && tab === 'events' && <Events list={d.domainEvents} />}
        {d && tab === 'qa' && <Quality q={d.quality} devops={d.devops} />}
        {d && tab === 'process' && <Process p={d.process} />}
      </div>
      <TourButton onClick={startTour} />
    </>
  );
}
