// Uçtan uca senaryo: fotoğrafçı -> yükleme -> misafir -> tekrar çekim -> satın alma -> çift -> yönetici
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

const dir = path.dirname(fileURLToPath(import.meta.url));
const GROUP = path.join(dir, 'fixtures', 'group.jpg');
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL || 'admin@ornek.com';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD || 'yonetici123';
const HAS_SELFIE = Boolean(process.env.E2E_SELFIE_Y4M);

test.describe.configure({ mode: 'serial' });

let slug;
let panel; // fotoğrafçı sekmesi, testler arasında açık kalır

test('fotoğrafçı kaydolur, etkinlik açar ve fotoğraf yükler', async ({ browser }) => {
  const ctx = await browser.newContext();
  panel = await ctx.newPage();
  await panel.goto('/kayit');
  await panel.locator('input').nth(0).fill('Rümeysa');
  await panel.locator('input').nth(1).fill('Örnek Fotoğrafçılık');
  await panel.locator('input[type=email]').fill(`e2e${Date.now()}@ornek.com`);
  await panel.locator('input[type=tel]').fill('05320000000');
  await panel.locator('input[type=password]').fill('gizli1234');
  await panel.locator('input[type=checkbox]').check(); // kullanım koşulları (NFR-15)
  await panel.getByRole('button', { name: 'Hesap oluştur' }).click();
  await panel.waitForURL('**/panel');
  await expect(panel.getByText('Plan: Başlangıç')).toBeVisible();

  await panel
    .getByRole('button', { name: /Yeni etkinlik/ })
    .first()
    .click();
  const modal = panel.locator('.modal');
  await modal.locator('input').nth(0).fill('Ayşe & Mehmet Düğün');
  await modal.locator('input[type=date]').fill('2026-12-05');
  await modal.locator('input').nth(2).fill('Sivas Kongre Salonu');
  await modal.locator('input').nth(3).fill('40');
  await modal.locator('input').nth(4).fill('150');
  await modal.locator('input').nth(5).fill('12');
  await modal.locator('input').nth(7).fill('ayse2026');
  await modal.getByRole('button', { name: 'Oluştur' }).click();
  await panel.waitForURL('**/panel/etkinlik/*');

  await panel.locator('input[type=file]').setInputFiles(GROUP);
  await expect(panel.locator('.thumb img').first()).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByText('Tamamlandı').first()).toBeVisible({ timeout: 60_000 });

  const href = await panel.getByRole('link', { name: /Misafir sayfasını aç/ }).getAttribute('href');
  slug = href.replace(/\/$/, '').split('/').pop();
  expect(slug).toMatch(/^ayse-mehmet-dugun/);
  await panel.locator('.tabs button', { hasText: 'Canlı' }).click();
});

test('misafir rıza verir; selfie ile fotoğraflarını bulur, tekrar çekim ister ve satın alır', async ({ browser }) => {
  const ctx = await browser.newContext({ ...{ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } });
  const g = await ctx.newPage();
  await g.goto(`/e/${slug}?masa=12`);
  await expect(g.getByText('Fotoğraflarınızı bulalım')).toBeVisible();
  // Yapay zekâ uyarısı selfie'den önce görünür
  await expect(g.getByTestId('match-notice')).toContainText('hatalı olabilir');
  // Rıza vermeden devam edilemez
  await expect(g.getByRole('button', { name: 'Devam et' })).toBeDisabled();
  await g.locator('input[type=checkbox]').check();
  await g.getByRole('button', { name: 'Devam et' }).click();

  test.skip(!HAS_SELFIE, 'E2E_SELFIE_Y4M verilmedi; selfie adımı atlandı');

  const shoot = g.getByRole('button', { name: 'Selfie çek' });
  await expect(shoot).toBeEnabled({ timeout: 15_000 });
  // Kamera akışı ilk kareyi verene kadar bekle
  await g.waitForFunction(() => {
    const v = document.querySelector('video');
    return v && v.readyState >= 2 && v.videoWidth > 0;
  });
  await g.waitForTimeout(1000);
  await shoot.click();
  await expect(g.getByText(/fotoğrafınız var/)).toBeVisible({ timeout: 30_000 });

  await g.locator('.react-photo-album--photo').first().click();
  const footer = g.locator('.yarl__slide_current .lb-footer');
  await footer.getByRole('button', { name: /Sepete ekle/ }).click();
  await footer.getByRole('button', { name: /Tekrar çekilmek/ }).click();
  await g
    .locator('.modal')
    .getByRole('button', { name: /Fotoğrafçıya haber ver/ })
    .click();
  await expect(g.getByText('Fotoğrafçıya haber verildi')).toBeVisible();
  await expect(panel.locator('.toast', { hasText: 'Masa 12' })).toBeVisible();

  await g
    .locator('.cartbar')
    .getByRole('button', { name: /Satın al/ })
    .click();
  const m = g.locator('.modal');
  await m.locator('input').nth(0).fill('Zeynep');
  await m.locator('input').nth(1).fill('Kaya');
  await m.locator('input[type=email]').fill('zeynep@ornek.com');
  await m.locator('input[type=tel]').fill('05320000000');
  await expect(m.getByRole('button', { name: /Kartla öde/ })).toBeDisabled(); // sözleşme onayı olmadan ödeme yok
  await m.locator('input[type=checkbox]').check(); // ön bilgilendirme + mesafeli satış (NFR-15)
  await m.getByRole('button', { name: /Kartla öde/ }).click();
  // Geliştirme ortamında PAYMENT_PROVIDER=mock: test ödeme sayfası
  await expect(g.getByText('Test ödeme sayfası')).toBeVisible();
  await g.getByRole('button', { name: 'Ödemeyi tamamla' }).click();
  await expect(g.getByText('Ödemeniz alındı')).toBeVisible();
  await expect(panel.locator('.toast', { hasText: 'Yeni satış' })).toBeVisible();
});

test('gelin & damat şifreyle galeriyi açar ve albüm seçimini onaylar', async ({ browser }) => {
  const ctx = await browser.newContext();
  const c = await ctx.newPage();
  await c.goto(`/g/${slug}`);
  await c.locator('input[type=password]').fill('yanlis');
  await c.getByRole('button', { name: 'Galeriyi aç' }).click();
  await expect(c.locator('.alert')).toBeVisible();
  await c.locator('input[type=password]').fill('ayse2026');
  await c.getByRole('button', { name: 'Galeriyi aç' }).click();
  await expect(c.locator('.react-photo-album--photo').first()).toBeVisible();
  await c.locator('.photo-extra .sel').first().click();
  c.on('dialog', (d) => d.accept());
  await c.getByRole('button', { name: 'Seçimi onayla' }).click();
  await expect(c.getByText('Onaylandı')).toBeVisible();
});

test('müşteri ayrı sayfadan hesap açar, galeriyi bağlar ve şifresiz açar (FR-25, FR-26)', async ({ browser }) => {
  const ctx = await browser.newContext();
  const m = await ctx.newPage();
  await m.goto('/musteri/kayit');
  await expect(m.getByRole('heading', { name: 'Müşteri hesabı açın' })).toBeVisible();
  await m.locator('input').nth(0).fill('Ayşe Yılmaz');
  await m.locator('input[type=email]').fill(`musteri${Date.now()}@ornek.com`);
  await m.locator('input[type=password]').fill('gizli1234');
  await m.locator('input[type=checkbox]').check();
  await m.getByRole('button', { name: 'Hesap oluştur' }).click();
  await m.waitForURL('**/musteri');
  await m.getByPlaceholder(/g\/ayse-mehmet/).fill(`https://site.example/g/${slug}`);
  await m.locator('form[data-tour="link-form"] input[type=password]').fill('ayse2026');
  await m.getByRole('button', { name: 'Hesabıma ekle' }).click();
  await m.getByRole('button', { name: 'Galeriyi aç' }).click();
  await m.waitForURL(`**/g/${slug}`);
  await expect(m.locator('.react-photo-album--photo').first()).toBeVisible();
});

test('yönetici paneli: istatistik, plan oluşturma', async ({ browser }) => {
  const ctx = await browser.newContext();
  const a = await ctx.newPage();
  await a.goto('/giris');
  await a.locator('input[type=email]').fill(ADMIN_EMAIL);
  await a.locator('input[type=password]').fill(ADMIN_PASSWORD);
  await a.getByRole('button', { name: /Giriş/ }).click();
  await a.waitForURL('**/admin');
  await expect(a.getByText('Platform yönetimi')).toBeVisible();
  await expect(a.getByText(/@ornek\.com/).first()).toBeVisible();

  const planName = `Kurumsal ${Date.now() % 100000}`;
  await a.locator('.tabs button', { hasText: 'Abonelik planları' }).click();
  await a.getByRole('button', { name: /Yeni plan/ }).click();
  const m = a.locator('.modal');
  await m.locator('input').nth(0).fill(planName);
  await m.locator('input').nth(1).fill('5000');
  await m.locator('input').nth(2).fill('4999');
  await m.getByRole('button', { name: 'Kaydet' }).click();
  await expect(a.locator('td', { hasText: planName })).toBeVisible();

  // Fotoğrafçı planını değiştirir
  await panel.goto('/panel');
  await panel.getByRole('button', { name: 'Planı değiştir' }).click();
  await panel.locator('.modal .card', { hasText: 'Profesyonel' }).getByRole('button', { name: 'Seç' }).click();
  await expect(panel.getByText('Plan: Profesyonel')).toBeVisible();

  // Temizlik: kullanılmayan test planını sil
  a.on('dialog', (d) => d.accept());
  await a.reload();
  await a.locator('.tabs button', { hasText: 'Abonelik planları' }).click();
  await a.locator('tr', { hasText: planName }).getByRole('button', { name: 'Sil' }).click();
  await expect(a.locator('td', { hasText: planName })).toHaveCount(0);
});
