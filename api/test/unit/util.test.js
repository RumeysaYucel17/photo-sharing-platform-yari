import { describe, expect, it } from 'vitest';
import { extOf, fromKurus, priceStr, randomToken, safeFilename, sha256, slugify, toKurus } from '../../src/lib/util.js';

describe('slugify', () => {
  it('Türkçe karakterleri dönüştürür', () => {
    expect(slugify('Ayşe & Mehmet Düğün')).toBe('ayse-mehmet-dugun');
    expect(slugify('İSTANBUL Çırağan')).toBe('istanbul-ciragan');
  });
  it('baştaki/sondaki tireleri atar ve 40 karakterle sınırlar', () => {
    expect(slugify('  --merhaba--  ')).toBe('merhaba');
    expect(slugify('a'.repeat(60))).toHaveLength(40);
  });
});

describe('para birimi', () => {
  it('TL <-> kuruş dönüşümü kayıpsızdır', () => {
    expect(toKurus(40)).toBe(4000);
    expect(toKurus('19.99')).toBe(1999);
    expect(toKurus(0.1 + 0.2)).toBe(30);
    expect(fromKurus(1999)).toBe(19.99);
  });
  it('iyzico için iki ondalıklı metin üretir', () => {
    expect(priceStr(150)).toBe('150.00');
    expect(priceStr('12.5')).toBe('12.50');
  });
});

describe('belirteçler', () => {
  it('randomToken her seferinde farklı ve URL güvenlidir', () => {
    const a = randomToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a).not.toBe(randomToken());
  });
  it('sha256 64 haneli hex döner', () => {
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('dosya adları', () => {
  it('tehlikeli karakterleri temizler', () => {
    expect(safeFilename('../../etc/passwd')).not.toContain('/');
    expect(safeFilename(undefined)).toBe('foto.jpg');
  });
  it('uzantıyı addan veya içerik türünden bulur', () => {
    expect(extOf('IMG_001.JPG')).toBe('jpg');
    expect(extOf('dosya', 'image/png')).toBe('png');
    expect(extOf('', 'image/heic')).toBe('heic');
    expect(extOf('', 'image/jpeg')).toBe('jpg');
  });
});
