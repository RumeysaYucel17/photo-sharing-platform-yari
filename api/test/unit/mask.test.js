import { describe, expect, it } from 'vitest';
import { maskEmail, maskPhone, maskText } from '../../src/lib/mask.js';

describe('maskEmail', () => {
  it('yalnızca ilk harfi ve alan adını bırakır', () => expect(maskEmail('ayse.yilmaz@sivas.edu.tr')).toBe('a***@sivas.edu.tr'));
  it('boş ve bozuk değerde hata vermez', () => {
    expect(maskEmail(null)).toBe('');
    expect(maskEmail('eposta-degil')).toBe('***');
  });
});

describe('maskPhone', () => {
  it('yalnızca son iki haneyi bırakır', () => {
    expect(maskPhone('+905321234567')).toBe('*** *** ** 67');
    expect(maskPhone('0532 123 45 67')).toBe('*** *** ** 67');
  });
  it('boş ve çok kısa değerde hata vermez', () => {
    expect(maskPhone('')).toBe('');
    expect(maskPhone('-')).toBe('***');
  });
});

describe('maskText (loglar)', () => {
  it('PostgreSQL hata ayrıntısındaki e-postayı maskeler', () => {
    expect(maskText('Key (email)=(ayse@ornek.com) already exists.')).toBe('Key (email)=(a***@ornek.com) already exists.');
  });
  it('telefon, T.C. kimlik ve vergi numarasını maskeler', () => {
    const out = maskText('tel 0532 123 45 67, tckn 12345678901, vkn 1234567890');
    expect(out).toBe('tel *** *** ** 67, tckn ***, vkn ***');
  });
  it('adresteki oturum anahtarını maskeler', () => {
    expect(maskText('/api/events/1/stream?token=eyJhbGci.abc.def&x=1')).toBe('/api/events/1/stream?token=***&x=1');
  });
  it('fotoğraf kimliğine (UUID) dokunmaz', () => {
    const id = '09fe8f76-0539-41b4-a0de-053212345678';
    expect(maskText(id)).toBe(id);
  });
});
