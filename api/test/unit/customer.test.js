// FR-26: müşterinin girdiği etkinlik kodu (kod ya da tam galeri bağlantısı) doğru çözülür
import { describe, expect, it } from 'vitest';
import { parseGalleryCode, publicCustomer } from '../../src/routes/customer.js';

describe('galeri kodu çözümleme (FR-26, denklik sınıfları)', () => {
  it.each([
    ['ayse-mehmet-ab12', 'ayse-mehmet-ab12'],
    ['  Ayse-Mehmet-AB12  ', 'ayse-mehmet-ab12'],
    ['https://fotopaylasim.example.com/g/ayse-mehmet-ab12', 'ayse-mehmet-ab12'],
    ['fotopaylasim.example.com/g/ayse-mehmet-ab12?x=1', 'ayse-mehmet-ab12'],
    ['/ayse-mehmet-ab12/', 'ayse-mehmet-ab12'],
    ['', ''],
  ])('%j -> %j', (input, out) => {
    expect(parseGalleryCode(input)).toBe(out);
  });
});

describe('müşteri bilgisi', () => {
  it('şifre özeti dışarı verilmez, rol "customer" olur', () => {
    const c = publicCustomer({ customer_id: 'c1', email: 'a@b.com', full_name: 'Ayşe', phone: null, password_hash: 'x' });
    expect(c).toEqual({ id: 'c1', email: 'a@b.com', name: 'Ayşe', phone: null, role: 'customer' });
  });
});
