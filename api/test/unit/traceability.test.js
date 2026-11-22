// Gereksinim izlenebilirliği (Hafta 3: Requirements Management, Hafta 7: doğrulama)
// Katalogdaki her gereksinim gerçekten var olan kod ve test dosyalarına bağlı olmalı.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { requirements, summary } from '../../src/domain/requirements.js';
import { catalog, DomainEvent } from '../../src/domain/domainEvents.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

describe('gereksinim kataloğu', () => {
  it('kimlikler benzersiz ve biçimi doğru', () => {
    const ids = requirements.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^(FR|NFR|EXT)-\d{2}$/);
  });

  it('kimlik öneki türle uyumlu', () => {
    for (const r of requirements) expect(r.id.startsWith(r.type + '-')).toBe(true);
  });

  it('fonksiyonel gereksinimlerin aktörü belirtilmiş', () => {
    for (const r of requirements.filter((x) => x.type === 'FR')) expect(r.actor, r.id).toBeTruthy();
  });

  it.each(requirements.map((r) => [r.id, r]))('%s: kod ve test bağlantıları var olan dosyaları gösterir', (_id, r) => {
    expect(r.code.length).toBeGreaterThan(0);
    for (const f of [...r.code, ...r.tests]) expect(fs.existsSync(path.join(root, f)), f).toBe(true);
  });

  it('özet sayıları tutarlı', () => {
    const s = summary();
    expect(s.fr + s.nfr + s.ext).toBe(s.total);
    expect(s.tested).toBeLessThanOrEqual(s.total);
  });
});

describe('alan olayları kataloğu', () => {
  it('her olay türü katalogda tam bir kez tanımlı', () => {
    const types = catalog.map((c) => c.type).sort();
    expect(types).toEqual(Object.values(DomainEvent).sort());
  });

  it('API ve worker kodunda olay türleri düz metin değil sabitle yayınlanır', () => {
    const dirs = ['src/routes', 'src'].map((d) => path.join(root, 'api', d));
    for (const dir of dirs) {
      for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
        const src = fs.readFileSync(path.join(dir, f), 'utf8');
        expect(src, f).not.toMatch(/publish\([^)]*type:\s*'/);
      }
    }
  });
});
