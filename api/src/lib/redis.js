import IORedis from 'ioredis';
import { Queue } from 'bullmq';
import { config } from '../config.js';
import { domainEventsTotal } from './metrics.js';

export const connection = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

// İş kuyruğu: fotoğraf işleme (önizleme, filigran, yüz) ve zip hazırlama
export const photoQueue = new Queue('photos', { connection });
export const zipQueue = new Queue('zips', { connection });

export const JOB_OPTS = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 3000 },
  removeOnComplete: 1000,
  removeOnFail: 5000,
};

// ------------------------------------------------------------------ canlı bildirimler
// API ve worker aynı Redis kanalına yayın yapar; API bunları SSE ile tarayıcılara iletir.
export async function publish(eventId, message) {
  domainEventsTotal.inc({ type: message.type });
  await connection.publish(`event:${eventId}`, JSON.stringify({ ...message, at: new Date().toISOString() }));
}

const listeners = new Map(); // eventId -> Set<fn>
let subscriber = null;

function ensureSubscriber() {
  if (subscriber) return;
  subscriber = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });
  subscriber.psubscribe('event:*');
  subscriber.on('pmessage', (_pattern, channel, raw) => {
    const eventId = channel.slice('event:'.length);
    const set = listeners.get(eventId);
    if (!set) return;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    for (const fn of set) fn(msg);
  });
}

export function subscribe(eventId, fn) {
  ensureSubscriber();
  if (!listeners.has(eventId)) listeners.set(eventId, new Set());
  listeners.get(eventId).add(fn);
  return () => {
    const set = listeners.get(eventId);
    set?.delete(fn);
    if (set && set.size === 0) listeners.delete(eventId);
  };
}
