// API sözleşme testi (contract test) - Hafta 5: API tasarımı, Hafta 7: statik doğrulama
// 1) openapi.yaml geçerli bir OpenAPI 3 belgesi mi?
// 2) Koddaki her route belgede var mı, belgedeki her yol kodda var mı? (belge koddan kopamaz)
// 3) Her işlem var olan bir gereksinime (x-requirements) bağlı mı?
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { requirements } from '../../src/domain/requirements.js';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');
const spec = YAML.parse(fs.readFileSync(path.join(src, 'openapi.yaml'), 'utf8'));

/** Express yolu -> OpenAPI yolu: /:slug -> /{slug}, /*key -> /{key} */
const toOpenApi = (p) => p.replace(/:(\w+)/g, '{$1}').replace(/\*(\w+)/g, '{$1}');

function routesInCode() {
  const out = new Set();
  const app = fs.readFileSync(path.join(src, 'app.js'), 'utf8');
  // import eventRoutes from './routes/events.js'  +  app.use('/api/events', eventRoutes)
  const files = Object.fromEntries([...app.matchAll(/import (\w+) from '\.\/routes\/(\w+)\.js'/g)].map((m) => [m[1], m[2]]));
  const mounts = Object.fromEntries([...app.matchAll(/app\.use\('([^']+)',\s*(\w+Routes)\)/g)].map((m) => [files[m[2]], m[1]]));
  for (const m of app.matchAll(/app\.(get|post|put|patch|delete)\('([^']+)'/g)) out.add(`${m[1]} ${m[2]}`);
  for (const [file, base] of Object.entries(mounts)) {
    const code = fs.readFileSync(path.join(src, 'routes', `${file}.js`), 'utf8');
    for (const m of code.matchAll(/\br\.(get|post|put|patch|delete)\(\s*'([^']+)'/g)) {
      out.add(`${m[1]} ${toOpenApi(base + (m[2] === '/' ? '' : m[2]))}`);
    }
  }
  return out;
}

function routesInSpec() {
  const out = new Set();
  for (const [p, ops] of Object.entries(spec.paths)) for (const m of Object.keys(ops)) out.add(`${m} ${p}`);
  return out;
}

describe('OpenAPI sözleşmesi', () => {
  it('belge geçerli bir OpenAPI 3 belgesidir', async () => {
    const api = await SwaggerParser.validate(structuredClone(spec));
    expect(api.info.title).toBe('Photo Sharing Platform API');
  });

  it('koddaki her uç nokta belgede tanımlı', () => {
    const missing = [...routesInCode()].filter((r) => !routesInSpec().has(r));
    expect(missing).toEqual([]);
  });

  it('belgedeki her uç nokta kodda var (eskimiş belge yok)', () => {
    const code = routesInCode();
    const stale = [...routesInSpec()].filter((r) => !code.has(r));
    expect(stale).toEqual([]);
  });

  it('her işlem var olan gereksinimlere bağlı', () => {
    const ids = new Set(requirements.map((r) => r.id));
    for (const [p, ops] of Object.entries(spec.paths)) {
      for (const [m, op] of Object.entries(ops)) {
        const refs = String(op['x-requirements'] || '').split(/,\s*/);
        for (const id of refs) expect(ids.has(id), `${m.toUpperCase()} ${p} -> ${id}`).toBe(true);
      }
    }
  });
});
