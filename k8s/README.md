# Kubernetes ile dağıtım

Ders: Hafta 6 – Modern DevOps (konteyner orkestrasyonu, ölçekleme, dağıtım stratejileri).

Tek sunucuda `docker-compose.yml` yeterlidir. Bu klasör, aynı sistemin **Kubernetes** üzerinde
yatay ölçeklenebilir ve kesintisiz güncellenebilir biçimde çalışmasını tanımlar.

| Dosya | Kaynak | Ne işe yarar |
|---|---|---|
| `namespace.yaml` | Namespace | Tüm kaynakları `photo-sharing` altında toplar |
| `configmap.yaml` | ConfigMap | Gizli olmayan ayarlar (sağlayıcı seçimi, adresler) |
| `secret.example.yaml` | Secret (örnek) | Şifre ve anahtarların şablonu; gerçeği depoya konmaz |
| `postgres.yaml`, `redis.yaml` | StatefulSet + PVC + Service | Kalıcı diskli veri katmanı |
| `face.yaml` | Deployment + Service + HPA | Yüz servisi, CPU'ya göre 1-4 pod |
| `migrate-job.yaml` | Job | Şema + ilk yönetici, bir kez çalışır |
| `api.yaml` | Deployment + Service + HPA + PDB | API, 2-8 pod, kesintisiz kademeli güncelleme |
| `worker.yaml` | Deployment + HPA | Arka plan işleri, 1-4 pod |
| `web.yaml` | Deployment + Service | React ön yüzü (Caddy) |
| `ingress.yaml` | Ingress | Tek giriş, otomatik HTTPS (cert-manager), SSE ayarları, istek sınırı |
| `backup-cronjob.yaml` | CronJob + PVC | Her gün 03:00 `pg_dump`, 7 gün saklama |
| `networkpolicy.yaml` | NetworkPolicy | Veritabanı ve yüz servisine yalnızca arka uç erişir |

## Kurulum

Ön koşullar: bir küme (k3s, minikube, GKE, EKS, AKS…), `ingress-nginx`, `cert-manager`
ve `letsencrypt` adlı bir ClusterIssuer. Docker Compose'dan farkı: pod'lar geçici olduğu için
dosyalar **Cloudflare R2**'de tutulur (`STORAGE_DRIVER=s3`).

```bash
kubectl apply -f k8s/namespace.yaml
cp k8s/secret.example.yaml k8s/secret.yaml        # değerleri doldurun (depoya eklemeyin)
kubectl -n photo-sharing apply -f k8s/secret.yaml
kubectl apply -k k8s/                             # geri kalan her şey
kubectl -n photo-sharing get pods,hpa,ingress
```

`configmap.yaml` ve `ingress.yaml` içindeki `fotopaylasim.example.com` alan adını kendi alan adınızla değiştirin.

## Sürüm yükseltme ve geri dönüş

CI her `main` commit'ini commit SHA'sı ile etiketleyip GHCR'ye yükler.

```bash
kubectl -n photo-sharing set image deployment/api api=ghcr.io/rumeysayucel17/photo-sharing-platform-api:<SHA>
kubectl -n photo-sharing rollout status deployment/api     # yeni pod'lar hazır olunca eskiler kapanır
kubectl -n photo-sharing rollout undo deployment/api       # sorun olursa önceki sürüme dön
```

| Strateji | Burada | Not |
|---|---|---|
| Recreate | – | Kesinti olur |
| **Rolling update** | **Varsayılan** | `maxUnavailable: 0`, `maxSurge: 1`; readiness probe geçmeyen pod trafik almaz |
| Blue-green | İsteğe bağlı | İkinci bir `api-green` Deployment'ı açılır, Service seçicisi `version: green`'e çevrilir |
| Canary | İsteğe bağlı | ingress-nginx `canary` ve `canary-weight: "10"` açıklamalarıyla trafiğin %10'u yeni sürüme |

## Doğrulama

CI'daki `k8s` işi tüm dosyaları `kubeconform` ile Kubernetes şemasına karşı denetler.
Yerelde: `kubectl kustomize k8s/ | kubeconform -strict -summary -ignore-missing-schemas`
