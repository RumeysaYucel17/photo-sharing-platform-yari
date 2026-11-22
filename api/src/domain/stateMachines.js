/**
 * Durum makineleri (UML State Machine Diagram -> çalışan kod)
 * Ders: Hafta 4 - System Modeling & UML (State Diagrams, Model-Driven Engineering)
 *
 * Rapordaki durum diyagramları bu tanımlardan üretilir; aynı tanım hem API'de geçişleri
 * denetler hem de /muhendislik sayfasında diyagram olarak çizilir. Böylece model ile kod
 * birbirinden kopamaz (MDE: "model is the single source of truth").
 *
 * Veri yapısı kasıtlı olarak sadedir: veritabanı/ağ bağımlılığı yoktur, birim testleri
 * doğrudan bu dosyayı sınar (state transition testing, beyaz kutu).
 */
import { HttpError } from '../lib/util.js';

/** @typedef {{ from: string, to: string, trigger: string, actor: string }} Transition */

export const machines = {
  event: {
    title: 'Etkinlik (events.status)',
    initial: 'live',
    states: {
      draft: 'Taslak: misafirlere kapalı, fotoğrafçı hazırlık yapıyor',
      live: 'Canlı: misafirler QR ile girer, selfie çeker, satın alır',
      delivered: 'Teslim edildi: gelin & damat galerisi ve albüm seçimi',
      archived: 'Arşiv: misafirlere kapalı, saklama süresi dolunca silinir',
    },
    /** @type {Transition[]} */
    transitions: [
      { from: 'draft', to: 'live', trigger: 'Yayına al', actor: 'Fotoğrafçı' },
      { from: 'live', to: 'draft', trigger: 'Misafirlere kapat', actor: 'Fotoğrafçı' },
      { from: 'live', to: 'delivered', trigger: 'Çifte teslim et', actor: 'Fotoğrafçı' },
      { from: 'delivered', to: 'live', trigger: 'Satışı yeniden aç', actor: 'Fotoğrafçı' },
      { from: 'delivered', to: 'archived', trigger: 'Arşivle', actor: 'Fotoğrafçı' },
      { from: 'archived', to: 'delivered', trigger: 'Arşivden çıkar', actor: 'Fotoğrafçı' },
    ],
    final: 'Saklama süresi (GALLERY_RETENTION_DAYS) dolunca worker etkinliği siler',
  },
  photo: {
    title: 'Fotoğraf (photos.status)',
    initial: 'uploading',
    states: {
      uploading: 'Kayıt açıldı, dosya imzalı URL ile depolamaya gidiyor',
      processing: 'Kuyrukta: küçük resim, filigran ve yüz vektörleri üretiliyor',
      ready: 'Misafir aramasına ve satışa hazır',
      failed: '5 denemeden sonra işlenemedi',
    },
    transitions: [
      { from: 'uploading', to: 'processing', trigger: 'Önizleme/orijinal yüklendi', actor: 'API' },
      { from: 'processing', to: 'ready', trigger: 'İş başarılı', actor: 'Worker' },
      { from: 'processing', to: 'failed', trigger: 'Deneme hakkı bitti', actor: 'Worker' },
      { from: 'ready', to: 'processing', trigger: 'Yeniden işle', actor: 'API' },
      { from: 'failed', to: 'processing', trigger: 'Yeniden dene', actor: 'API' },
    ],
  },
  order: {
    title: 'Sipariş (orders.status)',
    initial: 'pending',
    states: {
      pending: 'Sepet onaylandı, ödeme bekleniyor',
      paid: 'Ödeme doğrulandı (imza + tutar), indirme açık',
      failed: 'Ödeme başarısız ya da 2 saat içinde tamamlanmadı',
    },
    transitions: [
      { from: 'pending', to: 'paid', trigger: 'Ödeme sağlayıcı onayı', actor: 'iyzico' },
      { from: 'pending', to: 'failed', trigger: 'Ret / zaman aşımı', actor: 'iyzico / Worker' },
    ],
  },
  payment: {
    title: 'Ödeme denemesi (payments.status)',
    initial: 'initiated',
    states: {
      initiated: 'Ödeme sayfası açıldı',
      success: 'Sağlayıcı başarılı döndü',
      failure: 'Sağlayıcı ret döndü ya da zaman aşımı',
    },
    transitions: [
      { from: 'initiated', to: 'success', trigger: 'Callback: başarılı', actor: 'iyzico' },
      { from: 'initiated', to: 'failure', trigger: 'Callback: ret / zaman aşımı', actor: 'iyzico / Worker' },
    ],
  },
  retake: {
    title: 'Tekrar çekim isteği (retake_requests.status)',
    initial: 'open',
    states: { open: 'Fotoğrafçının paneline bildirim düştü', done: 'Fotoğrafçı tekrar çekti' },
    transitions: [
      { from: 'open', to: 'done', trigger: 'Çekildi işaretle', actor: 'Fotoğrafçı' },
      { from: 'done', to: 'open', trigger: 'Geri al', actor: 'Fotoğrafçı' },
    ],
  },
};

/** Bir durumdan gidilebilecek durumlar. */
export function nextStates(machine, from) {
  const m = machines[machine];
  if (!m) throw new Error(`Bilinmeyen durum makinesi: ${machine}`);
  return m.transitions.filter((t) => t.from === from).map((t) => t.to);
}

/** Geçiş geçerli mi? Aynı duruma "geçiş" değişiklik sayılmaz ve serbesttir. */
export function canTransition(machine, from, to) {
  if (from === to) return true;
  return nextStates(machine, from).includes(to);
}

/** Geçersiz geçişte 409 Conflict fırlatır. */
export function assertTransition(machine, from, to) {
  const m = machines[machine];
  if (!m || !(to in m.states)) throw new HttpError(400, `Geçersiz durum: ${to}`);
  if (!canTransition(machine, from, to)) {
    const allowed = nextStates(machine, from);
    throw new HttpError(
      409,
      `"${from}" durumundan "${to}" durumuna geçilemez. İzin verilenler: ${allowed.length ? allowed.join(', ') : 'yok'}`,
    );
  }
}
