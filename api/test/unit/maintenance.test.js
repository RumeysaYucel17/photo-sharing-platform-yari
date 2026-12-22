// FR-24 / NFR-10: iki aşamalı saklama (beyaz kutu, sahte veritabanı ile)
//   1) yüz verisi süresi dolan etkinlikte yalnızca yüz izleri ve misafir oturumları silinir
//   2) galeri süresi dolan etkinlik dosyaları ve kaydıyla silinir
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => {
  const d = { many: vi.fn(), one: vi.fn(), query: vi.fn() };
  d.tx = vi.fn(async (fn) => fn({ query: d.query }));
  return d;
});
const store = vi.hoisted(() => ({ deletePrefix: vi.fn() }));
vi.mock('../../src/db.js', () => db);
vi.mock('../../src/lib/storage.js', () => ({
  storage: store,
  keys: { eventPrefix: (id) => `events/${id}/` },
}));

const { deleteStudio, purgeExpired } = await import('../../src/lib/maintenance.js');

// İlk many() çağrısı yüz verisi süresi dolanları, ikincisi galeri süresi dolanları döner
const due = ({ faces = [], galleries = [] } = {}) =>
  db.many.mockImplementation(async (sql) => (sql.includes('faces_purged_at IS NULL') ? faces : galleries));

beforeEach(() => {
  vi.clearAllMocks();
  db.query.mockResolvedValue({ rowCount: 0 });
  store.deletePrefix.mockResolvedValue(undefined); // önceki testin hata sahtesi taşınmasın
  due();
});

describe('deleteStudio (KVKK)', () => {
  it('önce her etkinliği dosyalarıyla, sonra hesabı siler', async () => {
    db.many.mockResolvedValue([{ event_id: 'e1' }, { event_id: 'e2' }]);
    db.one.mockResolvedValue({ user_id: 'u1' });
    expect(await deleteStudio('u1')).toBe(true);
    expect(store.deletePrefix.mock.calls.flat()).toEqual(['events/e1/', 'events/e2/']);
    expect(db.one.mock.calls[0][0]).toMatch(/DELETE FROM users/);
  });
  it('hesap yoksa false döner', async () => {
    db.many.mockResolvedValue([]);
    db.one.mockResolvedValue(null);
    expect(await deleteStudio('yok')).toBe(false);
  });
});

describe('purgeExpired (FR-24)', () => {
  it('yalnızca saklama süresi dolmuş etkinlikleri seçer', async () => {
    await purgeExpired({ log: () => {} });
    expect(db.many.mock.calls.some(([sql]) => /expires_at IS NOT NULL AND expires_at < now\(\)/.test(sql))).toBe(true);
  });

  it('her süresi dolan etkinlik için önce dosyaları, sonra kaydı siler', async () => {
    due({ galleries: [{ event_id: 'e1' }, { event_id: 'e2' }] });
    const order = [];
    store.deletePrefix.mockImplementation(async (p) => order.push(`dosya ${p}`));
    db.query.mockImplementation(async (sql, params) => {
      if (sql.startsWith('DELETE FROM events')) order.push(`kayıt ${params[0]}`);
      return { rowCount: 0 };
    });
    const r = await purgeExpired({ log: () => {} });
    expect(r.purged).toBe(2);
    expect(order).toEqual(['dosya events/e1/', 'kayıt e1', 'dosya events/e2/', 'kayıt e2']);
  });

  it('süresi dolan etkinlik yoksa hiçbir şey silinmez', async () => {
    const r = await purgeExpired({ log: () => {} });
    expect(r.purged).toBe(0);
    expect(store.deletePrefix).not.toHaveBeenCalled();
    // Sahipsiz sipariş temizliği her çalışmada yapılır; etkinlik, yüz ve dosya silmesi olmamalı
    expect(db.query.mock.calls.some(([sql]) => /DELETE/.test(sql) && !/event_id IS NULL/.test(sql))).toBe(false);
  });

  it('dosyalar silinemezse etkinlik kaydı da silinmez (yarım silme olmaz)', async () => {
    due({ galleries: [{ event_id: 'e1' }] });
    store.deletePrefix.mockRejectedValue(new Error('R2 erişilemedi'));
    await expect(purgeExpired({ log: () => {} })).rejects.toThrow('R2 erişilemedi');
    expect(db.query.mock.calls.some(([sql]) => sql.startsWith('DELETE FROM events'))).toBe(false);
  });

  it('2 saatten eski tamamlanmamış ödeme ve siparişleri başarısız yapar', async () => {
    db.query.mockResolvedValueOnce({ rowCount: 3 }).mockResolvedValueOnce({ rowCount: 2 }).mockResolvedValueOnce({ rowCount: 1 });
    const r = await purgeExpired({ log: () => {} });
    expect(r).toMatchObject({ failedPayments: 3, failedOrders: 3 });
    const sqls = db.query.mock.calls.map(([sql]) => sql);
    expect(sqls[0]).toMatch(/payments SET status = 'failure'.*interval '2 hours'/s);
    expect(sqls[1]).toMatch(/orders SET status = 'failed'.*interval '2 hours'/s);
  });

  it('yüz verisi süresi dolan etkinlikte yüz izleri ve oturumlar tek ifadede silinir, dosyalara dokunulmaz', async () => {
    due({ faces: [{ event_id: 'e9' }] });
    const r = await purgeExpired({ log: () => {} });
    expect(r.facesPurged).toBe(1);
    expect(r.purged).toBe(0);
    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toMatch(/DELETE FROM faces WHERE event_id = \$1/);
    expect(sql).toMatch(/DELETE FROM guest_sessions WHERE event_id = \$1/);
    expect(sql).toMatch(/UPDATE events SET faces_purged_at = now\(\)/);
    expect(params).toEqual(['e9']);
    expect(store.deletePrefix).not.toHaveBeenCalled();
    expect(db.query.mock.calls.some(([q]) => q.startsWith('DELETE FROM events'))).toBe(false);
  });

  it('yüz verisi sorgusu yalnızca silinmemiş ve galerisi hâlâ açık etkinlikleri seçer', async () => {
    await purgeExpired({ log: () => {} });
    const sql = db.many.mock.calls.map(([q]) => q).find((q) => q.includes('faces_purged_at IS NULL'));
    expect(sql).toMatch(/face_expires_at < now\(\)/);
    expect(sql).toMatch(/expires_at IS NULL OR expires_at >= now\(\)/);
  });

  it('galeri silinirken ödenmemiş siparişler silinir, ödenmişlerin kişisel bilgileri çıkarılır', async () => {
    due({ galleries: [{ event_id: 'e5' }] });
    await purgeExpired({ log: () => {} });
    const sqls = db.query.mock.calls.map(([q]) => q);
    const del = sqls.findIndex((q) => /DELETE FROM orders WHERE event_id = \$1 AND status <> 'paid'/.test(q));
    const anon = sqls.findIndex((q) => /UPDATE orders o/.test(q) && /buyer_email = 'silindi@karemde.invalid'/.test(q));
    const ev = sqls.findIndex((q) => q.startsWith('DELETE FROM events'));
    expect(del).toBeGreaterThan(-1);
    expect(anon).toBeGreaterThan(del);
    expect(ev).toBeGreaterThan(anon);
    expect(db.tx).toHaveBeenCalledTimes(1);
  });

  it('doğrudan ödemeli siparişe 2 saat değil 30 gün süre tanınır', async () => {
    await purgeExpired({ log: () => {} });
    const sqls = db.query.mock.calls.map(([q]) => q);
    expect(sqls.find((q) => /interval '2 hours'/.test(q) && /orders SET/.test(q))).toMatch(/payment_method <> 'offline'/);
    expect(sqls.find((q) => /payments SET/.test(q))).toMatch(/provider <> 'offline'/);
    expect(sqls.some((q) => /payment_method = 'offline'.*interval '30 days'/s.test(q))).toBe(true);
  });

  it('etkinliği olmayan siparişlerde kişisel bilgi bırakılmaz', async () => {
    await purgeExpired({ log: () => {} });
    const sqls = db.query.mock.calls.map(([q]) => q);
    expect(sqls.some((q) => /DELETE FROM orders WHERE event_id IS NULL AND status <> 'paid'/.test(q))).toBe(true);
    expect(
      sqls.some((q) => /WHERE event_id IS NULL AND anonymized_at IS NULL/.test(q) && /buyer_email = 'silindi@karemde.invalid'/.test(q)),
    ).toBe(true);
  });
});
