/**
 * Yük testi (k6): düğün anında misafirlerin aynı anda QR okutup sayfayı açması.
 * Rapordaki performans hedefi: 200 eşzamanlı misafirde p95 < 1,5 sn, hata oranı < %1.
 *
 *   k6 run -e BASE_URL=https://alanadi -e SLUG=ayse-mehmet-dugun-xxxx load/k6-guest.js
 *
 *   (kısa deneme: -e QUICK=1)
 *
 * Selfie adımı yüz servisini yorduğu için ayrı senaryodadır ve SELFIE=1 ile açılır
 * (sunucuda SELFIE_RATE_LIMIT yükseltilmelidir).
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:5173';
const SLUG = __ENV.SLUG;
const selfie = __ENV.SELFIE === '1' ? open(__ENV.SELFIE_FILE || '../web/e2e/fixtures/group.jpg', 'b') : null;

if (!SLUG) throw new Error('SLUG gerekli: -e SLUG=<etkinlik-slug>');

export const options = {
  scenarios: {
    sayfa: {
      executor: 'ramping-vus',
      // QUICK=1: kısa deneme (yerelde betiğin çalıştığını görmek için)
      stages:
        __ENV.QUICK === '1'
          ? [
              { duration: '10s', target: 100 },
              { duration: '20s', target: 200 },
              { duration: '5s', target: 0 },
            ]
          : [
              { duration: '30s', target: 50 },
              { duration: '1m', target: 200 },
              { duration: '30s', target: 0 },
            ],
      exec: 'pageLoad',
    },
    ...(selfie
      ? { selfie: { executor: 'constant-arrival-rate', rate: 5, timeUnit: '1s', duration: '1m', preAllocatedVUs: 30, exec: 'selfieMatch' } }
      : {}),
  },
  thresholds: {
    'http_req_failed{scenario:sayfa}': ['rate<0.01'],
    'http_req_duration{scenario:sayfa}': ['p(95)<1500'],
    'http_req_duration{scenario:selfie}': ['p(95)<5000'],
  },
};

export function pageLoad() {
  const page = http.get(`${BASE}/e/${SLUG}?masa=${1 + Math.floor(Math.random() * 30)}`);
  check(page, { 'sayfa 200': (r) => r.status === 200 });
  const ev = http.get(`${BASE}/api/g/${SLUG}`);
  check(ev, { 'etkinlik 200': (r) => r.status === 200 });
  sleep(1 + Math.random() * 2);
}

export function selfieMatch() {
  const res = http.post(`${BASE}/api/g/${SLUG}/selfie`, {
    consent: 'true',
    tableNo: '5',
    selfie: http.file(selfie, 'selfie.jpg', 'image/jpeg'),
  });
  check(res, { 'selfie 200': (r) => r.status === 200 });
}
