// FR-24 / NFR-10: süresi dolan etkinliklerin otomatik silinmesi (beyaz kutu, sahte veritabanı ile)
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ many: vi.fn(), query: vi.fn() }));
const store = vi.hoisted(() => ({ deletePrefix: vi.fn() }));
vi.mock('../../src/db.js', () => db);
vi.mock('../../src/lib/storage.js', () => ({
  storage: store,
  keys: { eventPrefix: (id) => `events/${id}/` },
}));

const { purgeExpired } = await import('../../src/lib/maintenance.js');

beforeEach(() => {
  vi.clearAllMocks();
  db.query.mockResolvedValue({ rowCount: 0 });
});

describe('purgeExpired (FR-24)', () => {
  it('yalnızca saklama süresi dolmuş etkinlikleri seçer', async () => {
    db.many.mockResolvedValue([]);
    await purgeExpired({ log: () => {} });
    expect(db.many.mock.calls[0][0]).toMatch(/expires_at IS NOT NULL AND expires_at < now\(\)/);
  });

  it('her süresi dolan etkinlik için önce dosyaları, sonra kaydı siler', async () => {
    db.many.mockResolvedValue([{ event_id: 'e1' }, { event_id: 'e2' }]);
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
    db.many.mockResolvedValue([]);
    const r = await purgeExpired({ log: () => {} });
    expect(r.purged).toBe(0);
    expect(store.deletePrefix).not.toHaveBeenCalled();
    expect(db.query.mock.calls.some(([sql]) => sql.startsWith('DELETE'))).toBe(false);
  });

  it('dosyalar silinemezse etkinlik kaydı da silinmez (yarım silme olmaz)', async () => {
    db.many.mockResolvedValue([{ event_id: 'e1' }]);
    store.deletePrefix.mockRejectedValue(new Error('R2 erişilemedi'));
    await expect(purgeExpired({ log: () => {} })).rejects.toThrow('R2 erişilemedi');
    expect(db.query.mock.calls.some(([sql]) => sql.startsWith('DELETE FROM events'))).toBe(false);
  });

  it('2 saatten eski tamamlanmamış ödeme ve siparişleri başarısız yapar', async () => {
    db.many.mockResolvedValue([]);
    db.query.mockResolvedValueOnce({ rowCount: 3 }).mockResolvedValueOnce({ rowCount: 2 });
    const r = await purgeExpired({ log: () => {} });
    expect(r).toMatchObject({ failedPayments: 3, failedOrders: 2 });
    const sqls = db.query.mock.calls.map(([sql]) => sql);
    expect(sqls[0]).toMatch(/payments SET status = 'failure'.*interval '2 hours'/s);
    expect(sqls[1]).toMatch(/orders SET status = 'failed'.*interval '2 hours'/s);
  });
});
