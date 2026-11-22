/**
 * Rehberli tur (FR-27) - açık kaynak Driver.js (MIT, github.com/kamranahmedse/driver.js)
 *  - Her sayfa ilk ziyarette turunu bir kez kendiliğinden gösterir (tarayıcıda hatırlanır).
 *  - Sağ alttaki "?" düğmesiyle tur istenildiği an yeniden açılır.
 *  - O an sayfada olmayan öğelerin adımları atlanır (ör. henüz fotoğraf yoksa galeri adımı).
 *  - Otomatik testlerde (Playwright: navigator.webdriver) tur kendiliğinden açılmaz.
 * Saf fonksiyonlar test/tour.test.js ile sınanır; Driver.js yalnızca tur açılınca yüklenir.
 */
import { useCallback, useEffect } from 'react';
import { store } from './api.js';

export const TOUR_TEXTS = {
  nextBtnText: 'İleri',
  prevBtnText: 'Geri',
  doneBtnText: 'Bitti',
  progressText: '{{current}} / {{total}}',
};

const seenKey = (id) => `tour_seen_${id}`;

/** Sayfada var olan öğelerin adımlarını (ve öğesiz genel adımları) bırakır. */
export function visibleSteps(steps, exists = (sel) => !!document.querySelector(sel)) {
  return steps.filter((s) => !s.element || exists(s.element));
}

/** Tur kendiliğinden açılmalı mı? */
export function shouldAutoStart(id, { storage = store, webdriver = typeof navigator !== 'undefined' && navigator.webdriver } = {}) {
  if (webdriver) return false;
  return !storage.get(seenKey(id));
}

/** {element, title, text} -> Driver.js adım biçimi */
export const toDriverSteps = (steps) =>
  steps.map(({ element, title, text, side, align }) => ({
    element,
    popover: { title, description: text, side: side || 'bottom', align: align || 'start' },
  }));

export async function runTour(steps) {
  const shown = visibleSteps(steps);
  if (!shown.length) return null;
  const { driver } = await import('driver.js');
  const d = driver({
    showProgress: true,
    animate: true,
    allowClose: true,
    overlayOpacity: 0.55,
    ...TOUR_TEXTS,
    steps: toDriverSteps(shown),
  });
  d.drive();
  return d;
}

/**
 * Sayfa turu. ready=false iken (veri yükleniyor) beklenir.
 * Dönen fonksiyon "?" düğmesine bağlanır.
 */
export function useTour(id, steps, ready = true) {
  const start = useCallback(() => runTour(steps), [steps]);
  useEffect(() => {
    if (!ready || !shouldAutoStart(id)) return;
    const t = setTimeout(() => {
      store.set(seenKey(id), '1');
      runTour(steps);
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready]);
  return start;
}
