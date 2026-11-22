// Durum geçiş testi (State Transition Testing) - Hafta 7: beyaz kutu birim testi
// Her durum makinesi için: geçerli geçişler kabul, geçersiz geçişler 409 ile reddedilir.
import { describe, expect, it } from 'vitest';
import { assertTransition, canTransition, machines, nextStates } from '../../src/domain/stateMachines.js';

describe('durum makinelerinin yapısı (model tutarlılığı)', () => {
  for (const [name, m] of Object.entries(machines)) {
    it(`${name}: başlangıç durumu tanımlı`, () => {
      expect(m.states).toHaveProperty(m.initial);
    });
    it(`${name}: her geçiş tanımlı durumlar arasında`, () => {
      for (const t of m.transitions) {
        expect(m.states, `${t.from} -> ${t.to}`).toHaveProperty(t.from);
        expect(m.states, `${t.from} -> ${t.to}`).toHaveProperty(t.to);
        expect(t.trigger).toBeTruthy();
      }
    });
    it(`${name}: her duruma başlangıçtan ulaşılabilir (ölü durum yok)`, () => {
      const seen = new Set([m.initial]);
      const stack = [m.initial];
      while (stack.length) {
        for (const n of nextStates(name, stack.pop())) {
          if (seen.has(n)) continue;
          seen.add(n);
          stack.push(n);
        }
      }
      expect([...seen].sort()).toEqual(Object.keys(m.states).sort());
    });
  }
});

describe('etkinlik yaşam döngüsü (FR-05)', () => {
  it.each([
    ['draft', 'live'],
    ['live', 'draft'],
    ['live', 'delivered'],
    ['delivered', 'live'],
    ['delivered', 'archived'],
    ['archived', 'delivered'],
  ])('geçerli geçiş: %s -> %s', (from, to) => {
    expect(canTransition('event', from, to)).toBe(true);
    expect(() => assertTransition('event', from, to)).not.toThrow();
  });

  it.each([
    ['draft', 'delivered'],
    ['draft', 'archived'],
    ['live', 'archived'],
    ['archived', 'live'],
    ['archived', 'draft'],
  ])('geçersiz geçiş 409: %s -> %s', (from, to) => {
    expect(canTransition('event', from, to)).toBe(false);
    expect(() => assertTransition('event', from, to)).toThrowError(expect.objectContaining({ status: 409 }));
  });

  it('aynı duruma kaydetmek değişiklik sayılmaz', () => {
    for (const s of Object.keys(machines.event.states)) expect(canTransition('event', s, s)).toBe(true);
  });

  it('tanımsız durum 400 döner', () => {
    expect(() => assertTransition('event', 'live', 'silindi')).toThrowError(expect.objectContaining({ status: 400 }));
  });
});

describe('sipariş ve ödeme (NFR-12)', () => {
  it('ödenmiş sipariş tekrar bekleyen ya da başarısız olamaz', () => {
    expect(nextStates('order', 'paid')).toEqual([]);
    expect(canTransition('order', 'paid', 'failed')).toBe(false);
  });
  it('başarısız ödeme sonradan başarılı sayılamaz', () => {
    expect(canTransition('payment', 'failure', 'success')).toBe(false);
  });
});
