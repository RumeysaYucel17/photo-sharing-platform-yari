// İşletim gereksinimleri: yeniden deneme (EXT-03) ve yedekleme yapılandırması (EXT-02)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { describe, expect, it } from 'vitest';
import { isFinalAttempt, JOB_OPTS, retryDelays } from '../../src/lib/jobOptions.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const yamlDocs = (f) => YAML.parseAllDocuments(fs.readFileSync(path.join(root, f), 'utf8')).map((d) => d.toJSON());

describe('yeniden deneme politikası (EXT-03)', () => {
  it('başarısız iş en fazla 5 kez denenir', () => {
    expect(JOB_OPTS.attempts).toBe(5);
  });
  it('bekleme süresi her denemede iki katına çıkar (3, 6, 12, 24 sn)', () => {
    expect(JOB_OPTS.backoff.type).toBe('exponential');
    expect(retryDelays()).toEqual([3000, 6000, 12000, 24000]);
  });
  it.each([
    [1, false],
    [4, false],
    [5, true],
    [6, true],
  ])('%i. denemeden sonra son deneme mi? %s (sınır değer)', (made, final) => {
    expect(isFinalAttempt({ attemptsMade: made, opts: { attempts: 5 } })).toBe(final);
  });
  it('iş bilgisi yoksa son deneme sayılmaz', () => {
    expect(isFinalAttempt(undefined)).toBe(false);
  });
});

describe('günlük yedek yapılandırması (EXT-02)', () => {
  it('docker compose: her gün yedek alınır, en az 7 gün saklanır', () => {
    const [compose] = yamlDocs('docker-compose.yml');
    const env = compose.services.backup.environment;
    expect(env.SCHEDULE).toMatch(/^\d+ \d+ \* \* \*$/); // günlük cron
    expect(Number(env.BACKUP_KEEP_DAYS)).toBeGreaterThanOrEqual(7);
    expect(env.POSTGRES_EXTRA_OPTS).toMatch(/--format=custom/);
  });
  it('Kubernetes: CronJob her gün çalışır ve 7 günden eski yedekleri siler', () => {
    const cron = yamlDocs('k8s/backup-cronjob.yaml').find((d) => d.kind === 'CronJob');
    expect(cron.spec.schedule).toMatch(/^\d+ \d+ \* \* \*$/);
    expect(cron.spec.concurrencyPolicy).toBe('Forbid');
    const cmd = cron.spec.jobTemplate.spec.template.spec.containers[0].command.join(' ');
    expect(cmd).toMatch(/pg_dump/);
    expect(cmd).toMatch(/-mtime \+7 -delete/);
  });
  it('elle yedek ve geri yükleme betikleri var', () => {
    for (const f of ['scripts/backup-now.sh', 'scripts/restore.sh', 'scripts/verify-backup.sh']) {
      expect(fs.existsSync(path.join(root, f)), f).toBe(true);
    }
  });
});
