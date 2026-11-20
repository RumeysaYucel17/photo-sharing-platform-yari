// Fiyat ve telefon yardımcıları: veritabanı / ağ bağımlılığı yoktur, birim testleri buradan yapılır.
import { fromKurus, toKurus } from './util.js';

/** Türkiye telefon numarasını +90XXXXXXXXXX biçimine getirir. */
export function normalizePhone(p) {
  const d = String(p).replace(/\D/g, '');
  if (d.startsWith('90')) return `+${d}`;
  if (d.startsWith('0')) return `+9${d}`;
  return `+90${d}`;
}

/** Sepet tutarını ve platform payını kuruş hassasiyetinde hesaplar. */
export function calcTotals({ count, pricePerPhoto, bundlePrice, isBundle, feePercent }) {
  const totalK = isBundle ? toKurus(bundlePrice) : count * toKurus(pricePerPhoto);
  const feeK = Math.round((totalK * feePercent) / 100);
  const unitK = isBundle ? Math.floor(totalK / count) : toKurus(pricePerPhoto);
  return { total: fromKurus(totalK), fee: fromKurus(feeK), unit: fromKurus(unitK) };
}
