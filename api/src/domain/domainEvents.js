/**
 * Alan olayları kataloğu (Event-Driven Architecture / Observer deseni)
 * Ders: Hafta 5 - Software Architecture Patterns (Event-Driven Architecture)
 *
 * Üretici (producer) olayı Redis pub/sub kanalına yayınlar; API bunu SSE ile
 * fotoğrafçının tarayıcısına iletir. Üretici ile tüketici birbirini tanımaz
 * (gevşek bağlılık / loose coupling). Yeni bir tüketici eklemek üreticiyi değiştirmez.
 */
export const DomainEvent = Object.freeze({
  PHOTO_READY: 'photo-ready',
  RETAKE: 'retake',
  RETAKE_UPDATED: 'retake-updated',
  ORDER_CREATED: 'order-created',
  ORDER_PAID: 'order-paid',
  ALBUM_CONFIRMED: 'album-confirmed',
  ALBUM_UNLOCKED: 'album-unlocked',
});

export const catalog = [
  {
    type: DomainEvent.PHOTO_READY,
    producer: 'Worker (processPhoto)',
    channel: 'Redis pub/sub event:<eventId>',
    consumers: ['Fotoğrafçı paneli (SSE)'],
    requirement: 'FR-04, NFR-01',
    description: 'Fotoğraf işlendi; küçük resim, filigran ve yüz vektörleri hazır.',
  },
  {
    type: DomainEvent.RETAKE,
    producer: 'API (POST /api/g/:slug/retake)',
    channel: 'Redis pub/sub event:<eventId>',
    consumers: ['Fotoğrafçı paneli (SSE, ses + titreşim + sistem bildirimi)'],
    requirement: 'FR-07, FR-19',
    description: 'Misafir "Tekrar çekilmek istiyorum" dedi.',
  },
  {
    type: DomainEvent.RETAKE_UPDATED,
    producer: 'API (PATCH /api/events/:id/retakes/:id)',
    channel: 'Redis pub/sub event:<eventId>',
    consumers: ['Fotoğrafçının diğer açık cihazları (SSE)'],
    requirement: 'FR-07',
    description: 'Tekrar çekim isteği "çekildi" ya da tekrar "açık" işaretlendi.',
  },
  {
    type: DomainEvent.ORDER_CREATED,
    producer: 'API (POST /api/g/:slug/checkout, doğrudan ödeme)',
    channel: 'Redis pub/sub event:<eventId>',
    consumers: ['Fotoğrafçı paneli (SSE)'],
    requirement: 'FR-20, FR-08',
    description: 'Misafir doğrudan ödemeli sipariş verdi; fotoğrafçının ödemeyi alıp onaylaması bekleniyor.',
  },
  {
    type: DomainEvent.ORDER_PAID,
    producer: 'API (ödeme callback ya da fotoğrafçının doğrudan ödeme onayı)',
    channel: 'Redis pub/sub event:<eventId>',
    consumers: ['Fotoğrafçı paneli (SSE)'],
    requirement: 'FR-20, FR-08',
    description: 'Ödeme doğrulandı, sipariş "paid" oldu.',
  },
  {
    type: DomainEvent.ALBUM_CONFIRMED,
    producer: 'API (POST /api/c/:slug/album/confirm)',
    channel: 'Redis pub/sub event:<eventId>',
    consumers: ['Fotoğrafçı paneli (SSE)'],
    requirement: 'FR-14',
    description: 'Gelin & damat albüm seçimini onayladı.',
  },
  {
    type: DomainEvent.ALBUM_UNLOCKED,
    producer: 'API (POST /api/events/:id/album/unlock)',
    channel: 'Redis pub/sub event:<eventId>',
    consumers: ['Fotoğrafçı paneli, çift galerisi (SSE)'],
    requirement: 'FR-09, FR-14',
    description: 'Fotoğrafçı onaylanmış albüm seçiminin kilidini açtı.',
  },
];
