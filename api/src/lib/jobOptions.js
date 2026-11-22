/**
 * Arka plan işlerinin yeniden deneme politikası (EXT-03)
 * Saf modül: Redis bağlantısı açmaz, birim testleri doğrudan sınar.
 */
export const JOB_OPTS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 3000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};

/** BullMQ üstel bekleme: n. yeniden denemeden önce delay * 2^(n-1) ms beklenir. */
export function retryDelays(opts = JOB_OPTS) {
  const out = [];
  for (let n = 1; n < opts.attempts; n++) out.push(opts.backoff.delay * 2 ** (n - 1));
  return out;
}

/** İş son denemesini de kullandı mı? (fotoğraf ancak o zaman "failed" yapılır) */
export const isFinalAttempt = (job) => !!job && job.attemptsMade >= (job.opts?.attempts || 1);
