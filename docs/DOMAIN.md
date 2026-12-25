# Ücretsiz alan adı (GitHub Student Developer Pack + Cloudflare Tunnel)

Site GitHub Codespaces'te çalışır. Codespaces adresine (`*.app.github.dev`) doğrudan özel alan adı
bağlanamaz; bu yüzden alan adı **Cloudflare Tunnel** ile Codespace'e yönlendirilir. Hepsi ücretsizdir:

```
fotopaylasim.me  ──►  Cloudflare (DNS + HTTPS)  ──►  tünel  ──►  Codespace (Caddy :80)
```

Sunucuda port açmak veya sertifika almak gerekmez; HTTPS'i Cloudflare sağlar.

## 1. Alan adını alın (GitHub Student Developer Pack)

1. <https://education.github.com/pack> → okul e-postanızla öğrenci doğrulamasını yapın.
2. Paketteki alan adı tekliflerinden birini kullanın (paket sayfasında güncel liste vardır), örneğin:
   - **Namecheap**: 1 yıl ücretsiz `.me` alan adı
   - **.TECH Domains**: 1 yıl ücretsiz `.tech` alan adı
   - **Name.com**: 1 yıl ücretsiz alan adı
3. Örneğin `fotopaylasim.me` alın.

## 2. Alan adını Cloudflare'e ekleyin (ücretsiz plan)

1. <https://dash.cloudflare.com> → hesap açın → **Add a site** → alan adınızı yazın → **Free** planı seçin.
2. Cloudflare iki **nameserver** adresi verir. Alan adını aldığınız sitede (ör. Namecheap → Domain List →
   Manage → Nameservers → **Custom DNS**) bu iki adresi girin. Etkinleşmesi birkaç dakika ile birkaç saat sürebilir.

## 3. Tüneli oluşturun

1. Cloudflare → **Zero Trust** → **Networks → Tunnels** → **Create a tunnel** → **Cloudflared** → bir ad verin
   (ör. `photo-sharing`).
2. Kurulum ekranında gösterilen komuttaki **token** değerini kopyalayın (yalnızca `eyJ...` ile başlayan kısım).
   Bu değer gizlidir; kimseyle paylaşmayın, depoya yazmayın.
3. **Public Hostname** sekmesi → **Add a public hostname**:
   - Domain: `fotopaylasim.me` (isterseniz Subdomain: `www`)
   - Service: **HTTP**, URL: `caddy:80`

## 4. Codespace'e iki gizli değer ekleyin

GitHub → <https://github.com/settings/codespaces> → **Codespaces secrets** → **New secret**
(ya da depo sahibi olarak depo → Settings → Secrets and variables → **Codespaces**):

| Ad | Değer | Depo erişimi |
|---|---|---|
| `CLOUDFLARE_TUNNEL_TOKEN` | 3. adımdaki token | `RumeysaYucel17/photo-sharing-platform-yari` |
| `PUBLIC_DOMAIN` | `fotopaylasim.me` | `RumeysaYucel17/photo-sharing-platform-yari` |

## 5. Codespace'i yeniden başlatın

<https://github.com/codespaces> → codespace'in menüsü → **Stop codespace**, ardından açın.
Açılışta `.devcontainer/start.sh` alan adını `.env` dosyasına yazar (QR kodları ve bağlantılar bu adresi
kullanır) ve `tunnel` servisini başlatır. Birkaç dakika sonra `https://fotopaylasim.me` açılır.

Kontrol: `https://fotopaylasim.me/api/health` → `{"ok":true,...}`

## Bilinmesi gerekenler

- Codespace uyuduğunda (varsayılan 30 dakika işlem yapılmazsa) alan adı Cloudflare hata sayfası gösterir.
  Sunumdan önce codespace'i açın; bekleme süresini **Settings → Codespaces → Default idle timeout**
  ayarından 240 dakikaya çıkarabilirsiniz.
- Kalıcı (7/24) yayın için aynı alan adı bir sunucuya da bağlanabilir: `docs/DEPLOY.md`
  (Azure for Students sunucusunda Caddy, alan adının sertifikasını kendisi alır).
