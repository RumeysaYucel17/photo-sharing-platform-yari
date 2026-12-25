# Canlıya alma (GitHub Student Developer Pack ile ücretsiz)

Sistem; PostgreSQL + pgvector, Redis, Node.js API ve worker, yaklaşık 1 GB RAM kullanan yüz tanıma
servisi ve Caddy'den oluşur. Bu yüzden 512 MB RAM'li ücretsiz katmanlar yetmez; en az **2 çekirdek ve
4 GB RAM**'li bir sanal sunucu gerekir. GitHub Student Developer Pack bunu ücretsiz sağlar.

| Seçenek | Kredi | Kart | Alan adı | Not |
|---|---|---|---|---|
| **Azure for Students** (önerilen) | 100 $ | İstemez | Ücretsiz: `<ad>.<bölge>.cloudapp.azure.com` | Okul e-postasıyla etkinleşir |
| DigitalOcean | 200 $ | Ödeme yöntemi ister | Pakettaki ücretsiz `.me` alan adı (Namecheap) ya da kendi alan adınız | Daha uzun süre yeter |

Kredinin uzun gitmesi için sunucuyu kullanılmadığı dönemlerde portaldan **durdurun (deallocate)**.

## 0. Kalıcı ve ücretsiz: Oracle Cloud "Always Free" + kendi alan adı

Kredi bitmeden süresiz çalışan seçenek. Adres hiç değişmez.

1. <https://www.oracle.com/cloud/free/> → hesap açın (kimlik doğrulama için kart ister, ücret alınmaz).
   Ana bölge olarak **Frankfurt** ya da **Amsterdam** seçin.
2. **Compute → Instances → Create**: görüntü **Ubuntu 24.04**, şekil **VM.Standard.A1.Flex**
   (4 OCPU, 24 GB RAM; Always Free sınırı içinde). SSH anahtarınızı yükleyin.
3. **Networking → VCN → Security List**: 80 ve 443 TCP girişlerini (0.0.0.0/0) ekleyin.
   Ubuntu imajı ayrıca iptables ile kapatır; sunucuda bir kez:
   `sudo iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT && sudo netfilter-persistent save`
4. Alan adı (Student Pack → Namecheap ücretsiz `.me`, ya da satın alınan `.com`): DNS'te **A kaydı** →
   sunucunun genel IP'si (`@` ve `www`).
5. Kurulum: aşağıdaki **3. adım** (alan adınızla). HTTPS sertifikasını Caddy kendisi alır.

### Ödemeler (iyzico)

| Aşama | Ne yapılır | Para |
|---|---|---|
| Test | <https://sandbox-merchant.iyzipay.com> → ücretsiz hesap → **Ayarlar → API anahtarları** | Gerçek para yok; test kartı `5528790000000008`, 12/30, 123 |
| Canlı | <https://www.iyzico.com> → üye işyeri başvurusu (şirket/şahıs şirketi, vergi levhası, şirket IBAN'ı) | Ödemeler iyzico hesabına düşer, kesinti sonrası IBAN'a aktarılır |

Anahtarlar kurulumda verilebilir:

```bash
sudo IYZICO_API_KEY=sandbox-... IYZICO_SECRET_KEY=sandbox-... bash scripts/server-setup.sh alanadi.me
```

Kurulumdan sonra eklemek için `.env` içinde `PAYMENT_PROVIDER=iyzico` ile anahtarları yazıp
`docker compose up -d api worker` çalıştırın. Canlıya geçerken canlı anahtarları ve
`IYZICO_BASE_URL=https://api.iyzipay.com` değerini girin. Geri dönüş (callback) adresi `PUBLIC_URL`
üzerinden otomatik oluşur.

## 1. Öğrenci paketi

1. <https://education.github.com/pack> → okul e-postasıyla başvurun. Onay birkaç saat ile birkaç gün sürebilir.
2. Onaydan sonra pakette **Microsoft Azure** (ya da DigitalOcean) teklifini etkinleştirin.

## 2. Sanal sunucu (Azure)

1. Azure portal → **Virtual machines → Create**.
   - Görüntü: **Ubuntu Server 24.04 LTS**
   - Boyut: **B2s** (2 vCPU, 4 GiB RAM) ya da daha büyüğü
   - Kimlik doğrulama: **SSH public key**
   - Gelen portlar: **22, 80, 443**
2. Sunucu oluşunca **Public IP address → Configuration → DNS name label** alanına örneğin `fotopaylasim`
   yazın. Canlı adres şöyle olur: `fotopaylasim.westeurope.cloudapp.azure.com`
3. Ağ güvenlik grubunda (NSG) 80 ve 443 portlarının açık olduğunu kontrol edin.

DigitalOcean'da: Ubuntu 24.04, 4 GB droplet oluşturun; alan adınızın **A kaydını** droplet IP'sine yönlendirin.

## 3. Kurulum (tek komut)

Sunucuya bağlanın (`ssh kullanici@fotopaylasim.westeurope.cloudapp.azure.com`) ve:

```bash
# Depo özelse: sunucuda ssh-keygen ile anahtar üretip GitHub → Settings → Deploy keys'e (salt okunur) ekleyin
git clone git@github.com:RumeysaYucel17/photo-sharing-platform-yari.git ~/photo-sharing-platform
cd ~/photo-sharing-platform
sudo bash scripts/server-setup.sh fotopaylasim.westeurope.cloudapp.azure.com admin@ornek.com
```

Betik Docker'ı kurar, takas alanı açar, güvenlik duvarını ayarlar, `.env` dosyasını rastgele gizli
değerlerle üretir, sistemi başlatır ve yönetici şifresini **bir kez** ekrana yazar. Caddy, alan adı için
Let's Encrypt HTTPS sertifikasını kendisi alır.

Kontrol: `https://<alan-adı>/api/health` → `{"ok":true,...}`

Varsayılan kurulumda dosyalar sunucu diskinde tutulur ve ödeme test sayfasıyla yapılır. Cloudflare R2 ve
iyzico sandbox anahtarlarınız olduğunda `.env` içinde `STORAGE_DRIVER=s3`, `PAYMENT_PROVIDER=iyzico`
yapıp anahtarları ekleyin ve `docker compose up -d` çalıştırın.

## 4. Git üzerinden otomatik dağıtım

`main` dalına her gönderimde CI testleri çalışır; hepsi geçerse `deploy.yml` imajları GitHub Container
Registry'ye yükler ve sunucuyu SSH ile günceller. Bunun için depo **Settings → Secrets and variables →
Actions** bölümüne şunları ekleyin:

| Secret | Değer |
|---|---|
| `DEPLOY_HOST` | `fotopaylasim.westeurope.cloudapp.azure.com` |
| `DEPLOY_USER` | Sunucudaki kullanıcı adı |
| `DEPLOY_SSH_KEY` | Bu iş için üretilmiş özel SSH anahtarı (açık anahtarı sunucuda `~/.ssh/authorized_keys` içinde) |
| `DEPLOY_PATH` | `/home/<kullanici>/photo-sharing-platform` |
| `GHCR_READ_TOKEN` | `read:packages` yetkili GitHub kişisel erişim belirteci |

Sunucudaki kullanıcının `docker` grubunda olması gerekir: `sudo usermod -aG docker $USER` (sonra yeniden bağlanın).

Bundan sonra akış şudur: kod → `git push` → CI (lint, birim, entegrasyon, uçtan uca, güvenlik) → imajlar →
sunucuda `docker compose pull && up -d` → sağlık kontrolü. Sorun olursa önceki sürüme dönmek için
`.env` içindeki `IMAGE_TAG` önceki commit kimliğine ayarlanıp `docker compose up -d` çalıştırılır.

## 5. Yedekler

`backup` servisi her gün 03:00'te veritabanı yedeği alır (`./backups`). Elle yedek: `sh scripts/backup-now.sh`,
geri yükleme: `sh scripts/restore.sh <dosya>`, yedeğin geri yüklenebilirliğini doğrulama: `sh scripts/verify-backup.sh`.
