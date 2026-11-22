// FR-27: rehberli tur mantığı (Driver.js yalnızca tur açılınca yüklenir; burada saf fonksiyonlar sınanır)
import { describe, expect, it } from 'vitest';
import { shouldAutoStart, toDriverSteps, TOUR_TEXTS, visibleSteps } from '../src/tour.js';

const memory = (init = {}) => {
  const m = { ...init };
  return { get: (k) => m[k] ?? null, set: (k, v) => (m[k] = v) };
};

describe('visibleSteps', () => {
  const steps = [{ element: '#a', title: 'A' }, { element: '#yok', title: 'Yok' }, { title: 'Genel' }];
  it('sayfada olmayan öğenin adımı atlanır, öğesiz genel adım kalır', () => {
    expect(visibleSteps(steps, (s) => s === '#a').map((s) => s.title)).toEqual(['A', 'Genel']);
  });
  it('hiç öğe yoksa yalnızca genel adımlar kalır', () => {
    expect(visibleSteps(steps, () => false).map((s) => s.title)).toEqual(['Genel']);
  });
});

describe('shouldAutoStart', () => {
  it('ilk ziyarette tur açılır', () => {
    expect(shouldAutoStart('panel', { storage: memory(), webdriver: false })).toBe(true);
  });
  it('görülen tur tekrar kendiliğinden açılmaz', () => {
    expect(shouldAutoStart('panel', { storage: memory({ tour_seen_panel: '1' }), webdriver: false })).toBe(false);
  });
  it('her sayfanın turu ayrı hatırlanır', () => {
    expect(shouldAutoStart('misafir', { storage: memory({ tour_seen_panel: '1' }), webdriver: false })).toBe(true);
  });
  it('otomatik tarayıcı testlerinde (webdriver) tur açılmaz', () => {
    expect(shouldAutoStart('panel', { storage: memory(), webdriver: true })).toBe(false);
  });
});

describe('Driver.js biçimi', () => {
  it('adımlar Driver.js popover biçimine çevrilir', () => {
    expect(toDriverSteps([{ element: '#a', title: 'Başlık', text: 'Açıklama', side: 'top' }])).toEqual([
      { element: '#a', popover: { title: 'Başlık', description: 'Açıklama', side: 'top', align: 'start' } },
    ]);
  });
  it('düğmeler Türkçe', () => {
    expect(TOUR_TEXTS).toMatchObject({ nextBtnText: 'İleri', prevBtnText: 'Geri', doneBtnText: 'Bitti' });
  });
});
