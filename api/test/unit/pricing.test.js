import { describe, expect, it } from 'vitest';
import { calcTotals, normalizePhone } from '../../src/lib/pricing.js';

describe('calcTotals', () => {
  it('tek tek satın almada adet x birim fiyat', () => {
    expect(calcTotals({ count: 3, pricePerPhoto: 40, isBundle: false, feePercent: 15 })).toEqual({ total: 120, fee: 18, unit: 40 });
  });
  it('paket satışında paket fiyatı uygulanır', () => {
    const t = calcTotals({ count: 7, pricePerPhoto: 40, bundlePrice: 150, isBundle: true, feePercent: 15 });
    expect(t.total).toBe(150);
    expect(t.fee).toBe(22.5);
    expect(t.unit).toBe(21.42);
  });
  it('kuruşlu fiyatlarda yuvarlama hatası olmaz', () => {
    const t = calcTotals({ count: 3, pricePerPhoto: 19.99, isBundle: false, feePercent: 15 });
    expect(t.total).toBe(59.97);
    expect(t.fee).toBe(9);
  });
  it('platform payı %0 ise kesinti yoktur', () => {
    expect(calcTotals({ count: 2, pricePerPhoto: 50, isBundle: false, feePercent: 0 }).fee).toBe(0);
  });
});

describe('normalizePhone', () => {
  it.each([
    ['0532 123 45 67', '+905321234567'],
    ['532-123-4567', '+905321234567'],
    ['+90 532 123 45 67', '+905321234567'],
    ['905321234567', '+905321234567'],
  ])('%s -> %s', (input, out) => {
    expect(normalizePhone(input)).toBe(out);
  });
});
