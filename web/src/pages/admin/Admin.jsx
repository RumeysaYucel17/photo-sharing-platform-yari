import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { auth, dateTr, papi, tl } from '../../api.js';
import { ErrorBox, Modal, Spinner, Topbar, TourButton, useLoad, useToasts } from '../../components/ui.jsx';
import { useTour } from '../../tour.js';

const gb = (b) => `${(b / 1024 ** 3).toFixed(1)} GB`;

function Stats() {
  const s = useLoad(() => papi('/admin/stats'), []);
  if (!s.data) return s.error ? <ErrorBox error={s.error} /> : <Spinner />;
  const v = s.data.stats;
  return (
    <div className="stats" data-tour="admin-stats">
      <div className="stat">
        <span>Fotoğrafçı</span>
        <b>{v.photographers}</b>
      </div>
      <div className="stat">
        <span>Etkinlik</span>
        <b>{v.events}</b>
      </div>
      <div className="stat">
        <span>Fotoğraf</span>
        <b>{v.photos}</b>
      </div>
      <div className="stat">
        <span>Misafir</span>
        <b>{v.guests}</b>
      </div>
      <div className="stat">
        <span>Müşteri hesabı</span>
        <b>{v.customers ?? 0}</b>
      </div>
      <div className="stat">
        <span>Satış</span>
        <b>{v.paid_orders}</b>
      </div>
      <div className="stat">
        <span>Ciro</span>
        <b>{tl(v.revenue)}</b>
      </div>
      <div className="stat">
        <span>Platform geliri</span>
        <b>{tl(v.platform_income)}</b>
      </div>
      <div className="stat">
        <span>Depolama</span>
        <b>{gb(v.storage_bytes)}</b>
      </div>
    </div>
  );
}

function Users({ plans, toast }) {
  const users = useLoad(() => papi('/admin/users'), []);
  const patch = async (id, body) => {
    try {
      await papi(`/admin/users/${id}`, { method: 'PATCH', body });
      toast('Kaydedildi');
      users.reload();
    } catch (e) {
      toast(e.message);
    }
  };
  const del = async (u) => {
    if (!confirm(`${u.email} ve bu hesaba ait tüm etkinlikler silinsin mi?`)) return;
    try {
      await papi(`/admin/users/${u.user_id}`, { method: 'DELETE' });
      users.reload();
    } catch (e) {
      toast(e.message);
    }
  };
  return (
    <div className="card table-wrap" style={{ padding: 8 }}>
      <ErrorBox error={users.error} />
      <table className="table">
        <thead>
          <tr>
            <th>Kullanıcı</th>
            <th>Stüdyo</th>
            <th>Rol</th>
            <th>Plan</th>
            <th>Etkinlik</th>
            <th>Kullanım</th>
            <th>Kayıt</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {users.data?.users.map((u) => (
            <tr key={u.user_id}>
              <td>
                <b>{u.full_name}</b>
                <div className="small muted">{u.email}</div>
              </td>
              <td>{u.studio_name || '—'}</td>
              <td>
                <select value={u.role} onChange={(e) => patch(u.user_id, { role: e.target.value })} style={{ width: 140 }}>
                  <option value="photographer">Fotoğrafçı</option>
                  <option value="admin">Yönetici</option>
                </select>
              </td>
              <td>
                <select
                  value={u.plan_id ?? ''}
                  onChange={(e) => patch(u.user_id, { planId: e.target.value ? Number(e.target.value) : null })}
                  style={{ width: 150 }}
                >
                  <option value="">Plan yok</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </td>
              <td>{u.event_count}</td>
              <td>{gb(u.used_bytes)}</td>
              <td className="small">{dateTr(u.created_at)}</td>
              <td>
                <button className="btn sm danger" onClick={() => del(u)}>
                  Sil
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PlanForm({ plan, onClose, onSaved }) {
  const [v, setV] = useState({
    name: plan?.name || '',
    storageQuotaGb: plan?.storageQuotaGb ?? 100,
    monthlyPrice: plan?.monthlyPrice ?? 749,
    isActive: plan?.isActive ?? true,
  });
  const [err, setErr] = useState(null);
  const submit = async (e) => {
    e.preventDefault();
    const body = { name: v.name, storageQuotaGb: Number(v.storageQuotaGb), monthlyPrice: Number(v.monthlyPrice), isActive: v.isActive };
    try {
      await papi(plan ? `/admin/plans/${plan.id}` : '/admin/plans', { method: plan ? 'PUT' : 'POST', body });
      onSaved();
    } catch (e2) {
      setErr(e2);
    }
  };
  return (
    <Modal onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <h2 className="serif">{plan ? 'Planı düzenle' : 'Yeni plan'}</h2>
        <ErrorBox error={err} />
        <label className="field">
          <span>Plan adı</span>
          <input required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </label>
        <div className="grid2">
          <label className="field">
            <span>Depolama (GB)</span>
            <input
              type="number"
              min="1"
              required
              value={v.storageQuotaGb}
              onChange={(e) => setV({ ...v, storageQuotaGb: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Aylık ücret (₺)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={v.monthlyPrice}
              onChange={(e) => setV({ ...v, monthlyPrice: e.target.value })}
            />
          </label>
        </div>
        <label className="row">
          <input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Fotoğrafçılar bu planı
          seçebilsin
        </label>
        <button className="btn primary block">Kaydet</button>
      </form>
    </Modal>
  );
}

function Plans({ plans, reload, toast }) {
  const [edit, setEdit] = useState(undefined);
  const del = async (p) => {
    if (!confirm(`${p.name} planı silinsin mi?`)) return;
    try {
      await papi(`/admin/plans/${p.id}`, { method: 'DELETE' });
      reload();
    } catch (e) {
      toast(e.message);
    }
  };
  return (
    <div className="stack">
      <div className="spread">
        <span />
        <button className="btn primary sm" onClick={() => setEdit(null)}>
          + Yeni plan
        </button>
      </div>
      <div className="card table-wrap" style={{ padding: 8 }}>
        <table className="table">
          <thead>
            <tr>
              <th>Plan</th>
              <th>Depolama</th>
              <th>Aylık ücret</th>
              <th>Kullanıcı</th>
              <th>Durum</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {plans.map((p) => (
              <tr key={p.id}>
                <td>
                  <b>{p.name}</b>
                </td>
                <td>{p.storageQuotaGb} GB</td>
                <td>{tl(p.monthlyPrice)}</td>
                <td>{p.userCount}</td>
                <td>{p.isActive ? <span className="badge ok">Aktif</span> : <span className="badge">Pasif</span>}</td>
                <td className="row" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn sm" onClick={() => setEdit(p)}>
                    Düzenle
                  </button>
                  <button className="btn sm danger" onClick={() => del(p)}>
                    Sil
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit !== undefined && (
        <PlanForm
          plan={edit}
          onClose={() => setEdit(undefined)}
          onSaved={() => {
            setEdit(undefined);
            reload();
          }}
        />
      )}
    </div>
  );
}

const TOUR = [
  {
    element: '[data-tour="admin-stats"]',
    title: 'Platform istatistikleri',
    text: 'Fotoğrafçı, etkinlik, fotoğraf, misafir, müşteri hesabı, satış, ciro, platform geliri ve depolama.',
  },
  {
    element: '[data-tour="admin-users"]',
    title: 'Kullanıcılar',
    text: 'Stüdyo hesaplarının rolünü ve planını değiştirin, gerekirse silin.',
  },
  {
    element: '[data-tour="admin-engineering"]',
    title: 'Mühendislik görünümü',
    text: 'Yalnızca yöneticiye açık: ders konularının (gereksinimler, UML, mimari, CI/CD) sistemdeki canlı karşılığı.',
  },
  {
    element: '[data-tour="admin-plans"]',
    title: 'Abonelik planları',
    text: 'Depolama kotası ve aylık ücretle plan ekleyin; kullanılan plan silinemez, pasif yapılır.',
  },
];

export default function Admin() {
  const nav = useNavigate();
  const [tab, setTab] = useState('users');
  const [toast, toasts] = useToasts();
  const plans = useLoad(() => papi('/admin/plans'), []);
  const startTour = useTour('admin', TOUR, !!plans.data);
  useEffect(() => {
    if (!auth.token || plans.error?.status === 401) nav('/studyo/giris');
  }, [plans.error, nav]);
  return (
    <>
      <Topbar>
        <span className="badge dark">Yönetici</span>
        <Link className="btn ghost sm" to="/admin/muhendislik" data-tour="admin-engineering">
          Mühendislik görünümü
        </Link>
        <button
          className="btn sm"
          onClick={() => {
            auth.token = null;
            nav('/studyo/giris');
          }}
        >
          Çıkış
        </button>
      </Topbar>
      <div className="container page">
        <h1 className="serif">Platform yönetimi</h1>
        <Stats />
        <div className="tabs">
          <button className={tab === 'users' ? 'active' : ''} onClick={() => setTab('users')} data-tour="admin-users">
            Kullanıcılar
          </button>
          <button className={tab === 'plans' ? 'active' : ''} onClick={() => setTab('plans')} data-tour="admin-plans">
            Abonelik planları
          </button>
        </div>
        {tab === 'users' && <Users plans={plans.data?.plans || []} toast={toast} />}
        {tab === 'plans' && <Plans plans={plans.data?.plans || []} reload={plans.reload} toast={toast} />}
        <p className="small muted" style={{ marginTop: 20 }}>
          <Link to="/">Ana sayfa</Link>
        </p>
      </div>
      <TourButton onClick={startTour} />
      {toasts}
    </>
  );
}
