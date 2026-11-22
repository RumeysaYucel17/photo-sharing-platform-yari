// NFR-05: canlı yükleyici bağlantı kopunca kaldığı yerden devam eder ve hiçbir fotoğrafı iki kez yüklemez.
// Çalıştırma: npm test   (Node'un yerleşik test koşucusu, ek bağımlılık yok)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backoffMs, ensurePhoto, isFatalStatus, planFile, URL_TTL_MS, withRetry } from '../lib.js';

describe('planFile: yeniden başlatmada ne yüklenecek', () => {
  it('hiç yüklenmemiş dosya önce önizleme olarak gider', () => {
    assert.equal(planFile(undefined), 'preview');
    assert.equal(planFile({ photoId: 'p1' }), 'preview'); // kayıt açılmış ama önizleme bitmemiş
  });
  it('önizlemesi biten dosya için yalnızca orijinal kalır', () => {
    assert.equal(planFile({ previewDone: true }), 'original');
  });
  it('tamamlanmış dosya tekrar yüklenmez', () => {
    assert.equal(planFile({ previewDone: true, originalDone: true }), 'skip');
  });
  it('--orijinal hayir modunda önizlemesi biten dosya tamamlanmış sayılır', () => {
    assert.equal(planFile({ previewDone: true }, false), 'skip');
  });
});

describe('withRetry: internet kopması', () => {
  it('ağ hatasında artan beklemeyle tekrar dener ve sonunda başarır', async () => {
    let calls = 0;
    const waits = [];
    const events = [];
    const r = await withRetry(
      async () => {
        calls++;
        if (calls <= 3) throw new Error('fetch failed');
        return 'tamam';
      },
      { sleep: async (ms) => waits.push(ms), onOffline: () => events.push('offline'), onOnline: () => events.push('online') },
    );
    assert.equal(r, 'tamam');
    assert.equal(calls, 4);
    assert.deepEqual(waits, [1000, 2000, 4000]);
    assert.deepEqual(events, ['offline', 'online']); // bildirim her kopmada bir kez
  });
  it('ölümcül hatada (yanlış anahtar, kota) beklemeden vazgeçer', async () => {
    const err = Object.assign(new Error('Geçersiz yükleme anahtarı'), { fatal: true });
    let waited = false;
    await assert.rejects(
      withRetry(
        async () => {
          throw err;
        },
        { sleep: async () => (waited = true) },
      ),
      /Geçersiz yükleme anahtarı/,
    );
    assert.equal(waited, false);
  });
  it('bekleme süresi 30 saniyede sabitlenir', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 10].map(backoffMs), [1000, 2000, 4000, 8000, 16000, 30000, 30000, 30000]);
  });
  it('400, 401, 402 ölümcül; 500 ve 503 tekrar denenir', () => {
    assert.deepEqual([400, 401, 402, 500, 503].map(isFatalStatus), [true, true, true, false, false]);
  });
});

describe('ensurePhoto: aynı fotoğraf sunucuda iki kez oluşmaz', () => {
  const photo = { photoId: 'p1', preview: { url: 'u1' }, original: { url: 'u2' } };

  it('ilk kez görülen dosya için tek bir kayıt açılır', async () => {
    const calls = [];
    const apiPost = async (p, body) => (calls.push([p, body]), { photos: [photo] });
    const entry = await ensurePhoto({}, 'Kart/DSC_0001.jpg', { apiPost, statSize: async () => 123, contentType: 'image/jpeg', now: 1000 });
    assert.equal(entry.photoId, 'p1');
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], '/upload/photos');
    assert.equal(calls[0][1].files[0].filename, 'DSC_0001.jpg');
  });

  it('program yeniden başladığında, URL’ler geçerliyse sunucuya hiç gidilmez', async () => {
    const apiPost = async () => assert.fail('sunucu çağrılmamalı');
    const entry = { ...photo, urlsAt: 1000 };
    const r = await ensurePhoto(entry, 'a.jpg', { apiPost, statSize: async () => 1, contentType: 'image/jpeg', now: 1000 + 60_000 });
    assert.equal(r.photoId, 'p1');
  });

  it('uzun kopmadan sonra URL süresi dolduysa YENİ kayıt değil, aynı kayıt için yeni URL alınır', async () => {
    const calls = [];
    const apiPost = async (p) => (calls.push(p), { preview: { url: 'yeni1' }, original: { url: 'yeni2' } });
    const entry = { ...photo, urlsAt: 0 };
    await ensurePhoto(entry, 'a.jpg', { apiPost, statSize: async () => 1, contentType: 'image/jpeg', now: URL_TTL_MS + 1 });
    assert.deepEqual(calls, ['/upload/photos/p1/urls']);
    assert.equal(entry.photoId, 'p1');
    assert.equal(entry.preview.url, 'yeni1');
  });
});
