import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, dateTr, store, tl } from '../src/api.js';

afterEach(() => vi.unstubAllGlobals());

describe('tl (para biçimi)', () => {
  it('tam sayıları kuruşsuz yazar', () => {
    expect(tl(40)).toMatch(/40/);
    expect(tl(40)).toMatch(/₺/);
    expect(tl(40)).not.toMatch(/,00/);
  });
  it('kuruşlu tutarları iki haneyle yazar', () => {
    expect(tl(22.5)).toMatch(/22,50/);
  });
});

describe('dateTr', () => {
  it('boş değerde boş metin döner', () => expect(dateTr(null)).toBe(''));
  it('Türkçe ay adı kullanır', () => expect(dateTr('2026-11-20')).toMatch(/Kasım/));
});

describe('store', () => {
  it('localStorage yokken (gizli sekme) hata vermez', () => {
    expect(store.get('x')).toBeNull();
    expect(() => store.set('x', '1')).not.toThrow();
  });
});

describe('api()', () => {
  it('JSON gövde ve belirteç başlığı gönderir', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    const data = await api('/auth/me', { method: 'POST', body: { a: 1 }, token: 'T' });
    expect(data).toEqual({ ok: true });
    const [url, opts] = fetch.mock.calls[0];
    expect(url).toBe('/api/auth/me');
    expect(opts.headers.Authorization).toBe('Bearer T');
    expect(opts.headers['Content-Type']).toBe('application/json');
    expect(opts.body).toBe('{"a":1}');
  });
  it('hata yanıtında sunucunun mesajıyla ApiError fırlatır', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Şifre hatalı' }), { status: 401 })));
    const err = await api('/auth/login').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(401);
    expect(err.message).toBe('Şifre hatalı');
  });
  it('sunucuya ulaşılamazsa anlaşılır mesaj verir', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const err = await api('/x').catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toMatch(/Sunucuya ulaşılamıyor/);
  });
  it('API kapalıyken (502) vekil sunucunun HTML sayfası gösterilmez', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>Bad Gateway</html>', { status: 502 })));
    expect((await api('/x').catch((e) => e)).message).toMatch(/Servis geçici olarak/);
  });
});
