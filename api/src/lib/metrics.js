/**
 * Gözlemlenebilirlik (observability) - Prometheus metrikleri
 * Ders: Hafta 6 - DevOps (izleme, geri bildirim döngüsü), EXT-01
 *
 * GET /api/metrics Prometheus metin biçiminde döner. Kubernetes'te pod açıklamaları
 * (prometheus.io/scrape) sayesinde Prometheus bu ucu kendiliğinden toplar; Grafana
 * ile istek sayısı, gecikme (p95) ve hata oranı panoları kurulabilir.
 */
import client from 'prom-client';

export const registry = new client.Registry();
registry.setDefaultLabels({ service: 'photo-sharing-api' });
client.collectDefaultMetrics({ register: registry }); // CPU, bellek, olay döngüsü gecikmesi

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP isteklerinin süresi (saniye)',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

export const domainEventsTotal = new client.Counter({
  name: 'domain_events_published_total',
  help: 'Yayınlanan alan olayları (photo-ready, retake, order-paid ...)',
  labelNames: ['type'],
  registers: [registry],
});

/** Express ara katmanı: her isteğin süresini route şablonuyla (ör. /api/g/:slug) ölçer. */
export function httpMetrics(req, res, next) {
  const end = httpDuration.startTimer();
  res.on('finish', () => {
    // Kimlik içeren ham yol yerine şablon kullan: etiket sayısı (cardinality) patlamasın
    const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched';
    end({ method: req.method, route, status: String(res.statusCode) });
  });
  next();
}
