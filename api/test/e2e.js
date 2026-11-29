/**
 * Uçtan uca test: çalışan API + worker + yüz servisi gerektirir.
 *   API_URL=http://localhost:4000 GROUP_PHOTO=./t1.jpg OTHER_FACE=./other.png node test/e2e.js
 *
 * Akış: fotoğrafçı kaydı -> etkinlik -> yükleme (önizleme + orijinal) -> işleme ->
 * misafir selfie eşleşmesi -> yanlış kişi eşleşmemeli -> tekrar çekim bildirimi (SSE) ->
 * satın alma (mock ödeme) -> indirme -> çift girişi -> albüm seçimi + onay -> CSV -> zip -> silme
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const API = process.env.API_URL || 'http://localhost:4000';
const GROUP = process.env.GROUP_PHOTO;
const OTHER = process.env.OTHER_FACE;
if (!GROUP) throw new Error('GROUP_PHOTO ortam değişkeni gerekli (içinde birkaç yüz olan bir fotoğraf)');

let step = 0;
const ok = (msg) => console.log(`  ✓ ${String(++step).padStart(2, '0')} ${msg}`);

async function api(method, path, { body, token, headers = {}, form } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    h['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API}${path}`, { method, headers: h, body: payload, redirect: 'manual' });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (res.status >= 400) throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  return { status: res.status, data, headers: res.headers };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log(`E2E testi: ${API}`);
  const groupBuf = await readFile(GROUP);

  // 1) Fotoğrafçı
  const email = `test${Date.now()}@ornek.com`;
  const reg = await api('POST', '/api/auth/register', {
    body: { email, password: 'gizli1234', name: 'Test Fotoğrafçı', studioName: 'Airforce Media', acceptTerms: true },
  });
  const pt = reg.data.token;
  ok('fotoğrafçı kaydı');

  // 2) Etkinlik
  const ev = (
    await api('POST', '/api/events', {
      token: pt,
      body: {
        title: 'Ayşe & Mehmet Düğün',
        eventDate: new Date().toISOString().slice(0, 10),
        pricePerPhotoTl: 40,
        bundlePriceTl: 150,
        couplePassword: 'ayse2026',
        albumLimit: 2,
        tableCount: 15,
      },
    })
  ).data.event;
  assert.ok(ev.slug && ev.uploadToken);
  ok(`etkinlik oluşturuldu (${ev.slug})`);

  // 3) Canlı akışı dinle (SSE)
  const sse = [];
  const ctrl = new AbortController();
  (async () => {
    const res = await fetch(`${API}/api/events/${ev.id}/live?token=${pt}`, { signal: ctrl.signal });
    const dec = new TextDecoder();
    for await (const chunk of res.body) sse.push(dec.decode(chunk));
  })().catch(() => {});

  // 4) Yükleme: canlı yükleyicinin yaptığı gibi upload token ile, önce önizleme
  const preview = await sharp(groupBuf).resize(2048, 2048, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  const up = (
    await api('POST', '/api/upload/photos', {
      headers: { 'X-Upload-Token': ev.uploadToken },
      body: { files: [{ filename: 'DSC_0001.jpg', contentType: 'image/jpeg', size: groupBuf.length }] },
    })
  ).data.photos[0];
  let r = await fetch(up.preview.url, { method: 'PUT', body: preview, headers: { 'Content-Type': up.preview.contentType } });
  assert.equal(r.status, 200);
  await api('POST', `/api/upload/photos/${up.photoId}/complete`, {
    headers: { 'X-Upload-Token': ev.uploadToken },
    body: { part: 'preview' },
  });
  ok('önizleme yüklendi');
  const t0 = Date.now();

  // 5) İşlenmeyi bekle
  let photo;
  for (let i = 0; i < 60; i++) {
    const ph = (await api('GET', `/api/events/${ev.id}/photos`, { token: pt })).data.photos;
    photo = ph.find((p) => p.id === up.photoId);
    if (photo.status === 'ready' || photo.status === 'failed') break;
    await sleep(500);
  }
  assert.equal(photo.status, 'ready', photo.error);
  assert.ok(photo.facesCount > 0, 'fotoğrafta yüz bulunmalı');
  ok(`fotoğraf ${((Date.now() - t0) / 1000).toFixed(1)} sn içinde hazır, ${photo.facesCount} yüz`);

  // 6) Orijinal arkadan
  r = await fetch(up.original.url, { method: 'PUT', body: groupBuf, headers: { 'Content-Type': up.original.contentType } });
  assert.equal(r.status, 200);
  await api('POST', `/api/upload/photos/${up.photoId}/complete`, {
    headers: { 'X-Upload-Token': ev.uploadToken },
    body: { part: 'original' },
  });
  ok('orijinal dosya arkadan yüklendi');

  // 7) Misafir: selfie. SELFIE_PHOTO verilmişse o dosya kullanılır; verilmemişse yüz servisine
  //    doğrudan erişilerek grup fotoğrafındaki en büyük yüz kırpılır ve hafifçe değiştirilir.
  let selfie;
  if (process.env.SELFIE_PHOTO) {
    selfie = await readFile(process.env.SELFIE_PHOTO);
  } else {
    const faceRes = await fetch(`${process.env.FACE_URL || 'http://localhost:8000'}/embed?mode=selfie`, {
      method: 'POST',
      body: (() => {
        const f = new FormData();
        f.append('file', new Blob([preview]), 'a.jpg');
        return f;
      })(),
    }).then((x) => x.json());
    const meta = await sharp(preview).metadata();
    const [x1, y1, x2, y2] = faceRes.faces[0].bbox;
    const pad = (x2 - x1) * 0.6;
    const left = Math.max(0, Math.round(x1 - pad));
    const top = Math.max(0, Math.round(y1 - pad));
    selfie = await sharp(preview)
      .extract({
        left,
        top,
        width: Math.min(meta.width - left, Math.round(x2 - x1 + 2 * pad)),
        height: Math.min(meta.height - top, Math.round(y2 - y1 + 2 * pad)),
      })
      .resize(720)
      .modulate({ brightness: 1.1 })
      .jpeg({ quality: 70 })
      .toBuffer();
  }

  const pub = (await api('GET', `/api/g/${ev.slug}`)).data.event;
  assert.equal(pub.studioName, 'Airforce Media');

  // Rıza olmadan reddedilmeli
  const noConsent = new FormData();
  noConsent.append('selfie', new Blob([selfie], { type: 'image/jpeg' }), 's.jpg');
  const nc = await fetch(`${API}/api/g/${ev.slug}/selfie`, { method: 'POST', body: noConsent });
  assert.equal(nc.status, 400);
  ok('açık rıza olmadan selfie reddedildi');

  const fd = new FormData();
  fd.append('selfie', new Blob([selfie], { type: 'image/jpeg' }), 'selfie.jpg');
  fd.append('consent', 'true');
  fd.append('tableNo', '12');
  const guest = (await api('POST', `/api/g/${ev.slug}/selfie`, { form: fd })).data;
  assert.ok(
    guest.photos.some((p) => p.id === up.photoId),
    'misafir kendi fotoğrafını bulmalı',
  );
  assert.ok(guest.photos[0].thumbUrl.includes('/wm/'), 'misafir yalnızca filigranlı görmeli');
  ok(`selfie eşleşti (benzerlik ${guest.photos[0].score})`);
  const gh = { 'X-Guest-Token': guest.guestToken };

  // Filigranlı görsel gerçekten erişilebilir
  r = await fetch(guest.photos[0].previewUrl);
  assert.equal(r.status, 200);
  ok('filigranlı önizleme indirilebiliyor');

  // 8) Yanlış kişi eşleşmemeli
  if (OTHER) {
    const fd2 = new FormData();
    // Sıkı kırpılmış yüzlerde dedektör zorlanır; kenar boşluğu ekle
    const otherBuf = await sharp(await readFile(OTHER))
      .resize(240)
      .extend({ top: 120, bottom: 120, left: 120, right: 120, background: '#888' })
      .jpeg()
      .toBuffer();
    fd2.append('selfie', new Blob([otherBuf], { type: 'image/jpeg' }), 'o.jpg');
    fd2.append('consent', 'true');
    const other = (await api('POST', `/api/g/${ev.slug}/selfie`, { form: fd2 })).data;
    assert.equal(other.photos.length, 0, 'başka bir kişi bu fotoğrafla eşleşmemeli');
    ok('farklı kişi eşleşmedi');
  }

  // 9) Tekrar çekim isteği -> fotoğrafçıya anlık bildirim
  await api('POST', `/api/g/${ev.slug}/retake`, { headers: gh, body: { photoId: up.photoId } });
  await sleep(500);
  assert.ok(sse.join('').includes('Masa 12 tekrar çekim istiyor'), 'SSE bildirimi gelmeli');
  const retakes = (await api('GET', `/api/events/${ev.id}/retakes`, { token: pt })).data.retakes;
  assert.equal(retakes[0].tableNo, '12');
  await api('PATCH', `/api/events/${ev.id}/retakes/${retakes[0].id}`, { token: pt, body: { status: 'done' } });
  ok('"Masa 12 tekrar çekim istiyor" bildirimi panele düştü');

  // 10) Satın alma
  const co = (
    await api('POST', `/api/g/${ev.slug}/checkout`, {
      headers: gh,
      body: {
        photoIds: [up.photoId],
        buyer: { name: 'Zeynep', surname: 'Kaya', email: 'zeynep@ornek.com', phone: '0532 000 00 00' },
        agreements: true,
      },
    })
  ).data;
  assert.ok(co.paymentPageUrl);
  let ord = (await api('GET', `/api/g/${ev.slug}/orders/${co.orderId}?key=${co.accessKey}`)).data.order;
  assert.equal(ord.status, 'pending');
  assert.equal(ord.items.length, 0, 'ödenmeden indirme yok');
  const pay = await fetch(`${API}/api/payments/mock/callback`, {
    method: 'POST',
    body: new URLSearchParams({ orderId: co.orderId, result: 'success' }),
    redirect: 'manual',
  });
  assert.equal(pay.status, 303);
  ord = (await api('GET', `/api/g/${ev.slug}/orders/${co.orderId}?key=${co.accessKey}`)).data.order;
  assert.equal(ord.status, 'paid');
  assert.equal(ord.totalTl, 40);
  const dl = await fetch(ord.items[0].downloadUrl);
  const dlBuf = Buffer.from(await dl.arrayBuffer());
  assert.equal(dlBuf.length, groupBuf.length, 'satın alınan dosya orijinal olmalı');
  ok('ödeme sonrası orijinal, filigransız dosya indirildi');
  await sleep(300);
  assert.ok(sse.join('').includes('order-paid'));
  const orders = (await api('GET', `/api/events/${ev.id}/orders`, { token: pt })).data.orders;
  assert.equal(orders[0].netTl, 34); // %15 komisyon
  ok('satış fotoğrafçı paneline düştü (net 34 TL)');

  // Paket satın alma
  const bundle = (
    await api('POST', `/api/g/${ev.slug}/checkout`, {
      headers: gh,
      body: { bundle: true, buyer: { name: 'Zeynep', surname: 'Kaya', email: 'zeynep@ornek.com', phone: '5320000000' }, agreements: true },
    })
  ).data;
  assert.ok(bundle.orderId);
  ok('paket siparişi oluşturuldu');

  // 11) Gelin & damat
  await fetch(`${API}/api/c/${ev.slug}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password: 'yanlis' }),
  }).then((x) => assert.equal(x.status, 401));
  const ct = (await api('POST', `/api/c/${ev.slug}/login`, { body: { password: 'ayse2026' } })).data.token;
  const gal = (await api('GET', `/api/c/${ev.slug}/photos`, { token: ct })).data;
  assert.equal(gal.photos.length, 1);
  assert.ok(gal.photos[0].thumbUrl.includes('/thumb/'), 'çift filigransız görmeli');
  await api('PUT', `/api/c/${ev.slug}/album/${up.photoId}`, { token: ct, body: { note: 'Kapak olsun' } });
  await api('POST', `/api/c/${ev.slug}/album/confirm`, { token: ct });
  const locked = await fetch(`${API}/api/c/${ev.slug}/album/${up.photoId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${ct}` },
  });
  assert.equal(locked.status, 409);
  ok('çift albüm seçimini yaptı ve onayladı (onay sonrası kilitli)');

  const csv = await fetch(`${API}/api/events/${ev.id}/album.csv`, { headers: { Authorization: `Bearer ${pt}` } }).then((x) => x.text());
  assert.ok(csv.includes('DSC_0001.jpg') && csv.includes('Kapak olsun'));
  ok('fotoğrafçı albüm listesini CSV olarak aldı');

  const z = (await api('POST', `/api/c/${ev.slug}/downloads`, { token: ct, body: { kind: 'all' } })).data;
  let zd;
  for (let i = 0; i < 40; i++) {
    zd = (await api('GET', `/api/c/${ev.slug}/downloads/${z.id}`, { token: ct })).data;
    if (zd.status !== 'pending') break;
    await sleep(500);
  }
  assert.equal(zd.status, 'ready');
  const zipBuf = Buffer.from(await (await fetch(zd.url)).arrayBuffer());
  assert.equal(zipBuf.subarray(0, 2).toString(), 'PK');
  ok(`zip hazır (${(zipBuf.length / 1024).toFixed(0)} KB, ${zd.fileCount} dosya)`);

  // 12) KVKK: misafir kendi verisini siler, fotoğrafçı etkinliği siler
  await api('DELETE', `/api/g/${ev.slug}/me`, { headers: gh });
  const gone = await fetch(`${API}/api/g/${ev.slug}/me`, { headers: gh });
  assert.equal(gone.status, 401);
  ok('misafir yüz verisini sildi');

  // 12b) Yönetici: istatistik, planlar, kullanıcıya plan atama
  const at = (
    await api('POST', '/api/auth/login', {
      body: { email: process.env.ADMIN_EMAIL || 'admin@ornek.com', password: process.env.ADMIN_PASSWORD || 'yonetici123' },
    })
  ).data.token;
  const st = (await api('GET', '/api/admin/stats', { token: at })).data.stats;
  assert.ok(st.paid_orders >= 1 && st.photographers >= 1);
  const plans = (await api('GET', '/api/admin/plans', { token: at })).data.plans;
  assert.ok(plans.length >= 3);
  const np = (
    await api('POST', '/api/admin/plans', { token: at, body: { name: `Test ${Date.now()}`, storageQuotaGb: 50, monthlyPrice: 2999 } })
  ).data.plan;
  await api('PATCH', `/api/admin/users/${reg.data.user.id}`, { token: at, body: { planId: np.id } });
  const me = (await api('GET', '/api/auth/me', { token: pt })).data;
  assert.equal(me.plan.name, np.name);
  const forbidden = await fetch(`${API}/api/admin/stats`, { headers: { Authorization: `Bearer ${pt}` } });
  assert.equal(forbidden.status, 401);
  ok('yönetici istatistikleri gördü, plan oluşturup fotoğrafçıya atadı; fotoğrafçı yönetici uçlarına giremedi');

  if (process.env.KEEP) {
    console.log(`\nKEEP=1: etkinlik silinmedi. Giriş: ${email} / gizli1234, misafir: /e/${ev.slug}, çift: /g/${ev.slug} (şifre ayse2026)`);
    ctrl.abort();
    process.exit(0);
  }
  await api('DELETE', `/api/events/${ev.id}`, { token: pt });
  const after = await fetch(guest.photos[0].previewUrl);
  assert.equal(after.status, 404);
  ok('etkinlik silindi, dosyalar da gitti');

  // Temizlik: test fotoğrafçısı ve test planı
  await api('DELETE', `/api/admin/users/${reg.data.user.id}`, { token: at });
  await api('DELETE', `/api/admin/plans/${np.id}`, { token: at });

  ctrl.abort();
  console.log(`\nTüm adımlar başarılı (${step}).`);
  process.exit(0);
}

main().catch((e) => {
  console.error('\n✗ HATA:', e.message);
  process.exit(1);
});
