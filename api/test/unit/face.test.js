import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { embedFaces } from '../../src/lib/face.js';

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.unstubAllGlobals());
const call = () => embedFaces(Buffer.from('x'), 'selfie').catch((e) => e);

describe('yüz servisi arızası', () => {
  it('servis kapalıysa 503 ve anlaşılır mesaj', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    expect(await call()).toMatchObject({ status: 503, message: expect.stringContaining('Yüz tanıma şu anda kullanılamıyor') });
  });
  it('servis 500 dönerse ayrıntı kullanıcıya geçmez', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('Traceback ...', { status: 500 })));
    const e = await call();
    expect(e.status).toBe(503);
    expect(e.message).not.toContain('Traceback');
  });
  it('görüntü okunamazsa 400', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 400 })));
    expect((await call()).status).toBe(400);
  });
  it('zaman aşımı sinyaliyle çağrılır', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response('{"faces":[]}', { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect(await call()).toEqual({ faces: [] });
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });
});
