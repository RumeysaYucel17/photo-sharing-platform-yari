/**
 * Ödeme sağlayıcıları.
 *  - iyzico : Ortak Ödeme Sayfası (Checkout Form). Sandbox anahtarlarıyla test edilir.
 *  - mock   : Geliştirme ortamı. Kart istemez, "ödendi" sayar. Üretimde KAPALI tutun.
 *  - offline: Misafir fotoğrafçıya doğrudan öder (elden ya da IBAN). Sipariş "bekliyor" kalır,
 *             fotoğrafçı panelden "ödendi" işaretleyince indirme açılır. Platform paraya dokunmaz.
 *
 * Not: Misafirin ödemesinden fotoğrafçıya otomatik pay aktarmak için iyzico
 * Pazaryeri (alt üye işyeri / subMerchant) gerekir; bu şirket kurulumu ister.
 * Şimdilik platform komisyonu her siparişte kayıt altına alınır (orders.platform_fee).
 */
import { createRequire } from 'node:module';
import { config } from '../config.js';
import { priceStr } from './util.js';

const require = createRequire(import.meta.url);

let iyzipay = null;
let Iyzipay = null;
let utils = null;
function client() {
  if (!iyzipay) {
    Iyzipay = require('iyzipay');
    utils = require('iyzipay/lib/utils');
    const c = config.payments.iyzico;
    iyzipay = new Iyzipay({ apiKey: c.apiKey, secretKey: c.secretKey, uri: c.uri });
  }
  return iyzipay;
}

const call = (fn, req) => new Promise((resolve, reject) => fn(req, (err, res) => (err ? reject(err) : resolve(res))));

function verify(params, signature) {
  if (!signature) return true; // eski API sürümleri imza döndürmeyebilir
  return utils.calculateHmacSHA256Signature(params, config.payments.iyzico.secretKey) === signature;
}

/**
 * @returns {Promise<{ provider, paymentPageUrl, token }>}
 */
export async function startCheckout({ order, items, event, buyerIp }) {
  const callbackUrl = `${config.apiPublicUrl}/api/payments/${config.payments.provider}/callback`;

  if (config.payments.provider === 'offline') {
    return {
      provider: 'offline',
      token: `offline_${order.order_id}`,
      paymentPageUrl: `${config.publicUrl}/e/${event.slug}/siparis/${order.order_id}`,
    };
  }

  if (config.payments.provider === 'mock') {
    return {
      provider: 'mock',
      token: `mock_${order.order_id}`,
      paymentPageUrl: `${config.apiPublicUrl}/api/payments/mock/pay/${order.order_id}`,
    };
  }

  client();
  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const address = {
    contactName: `${order.buyer_name} ${order.buyer_surname}`,
    city: 'Sivas',
    country: 'Turkey',
    address: event.venue || 'Dijital teslimat',
  };

  // Paket alımında tek kalem, aksi halde fotoğraf başına kalem
  const basketItems = order.is_bundle
    ? [
        {
          id: 'bundle',
          name: `${event.title} - tüm fotoğraflarım`,
          category1: 'Dijital fotoğraf',
          itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL,
          price: priceStr(order.total_amount),
        },
      ]
    : items.map((it) => ({
        id: it.photo_id,
        name: 'Dijital fotoğraf',
        category1: 'Dijital fotoğraf',
        itemType: Iyzipay.BASKET_ITEM_TYPE.VIRTUAL,
        price: priceStr(it.unit_price),
      }));

  const req = {
    locale: Iyzipay.LOCALE.TR,
    conversationId: order.order_id,
    price: priceStr(order.total_amount),
    paidPrice: priceStr(order.total_amount),
    currency: Iyzipay.CURRENCY.TRY,
    basketId: order.order_id,
    paymentGroup: Iyzipay.PAYMENT_GROUP.PRODUCT,
    callbackUrl,
    enabledInstallments: [1],
    buyer: {
      id: order.session_id || order.order_id,
      name: order.buyer_name,
      surname: order.buyer_surname,
      gsmNumber: order.buyer_phone,
      email: order.buyer_email,
      // Canlıda TC kimlik no zorunludur; sandbox test değeri:
      identityNumber: '11111111111',
      lastLoginDate: now,
      registrationDate: now,
      registrationAddress: address.address,
      ip: buyerIp || '85.34.78.112',
      city: address.city,
      country: address.country,
    },
    billingAddress: address,
    basketItems,
  };

  const res = await call(iyzipay.checkoutFormInitialize.create.bind(iyzipay.checkoutFormInitialize), req);
  if (res.status !== 'success') throw new Error(`iyzico: ${res.errorMessage || 'ödeme başlatılamadı'}`);
  if (!verify([res.conversationId, res.token], res.signature)) throw new Error('iyzico imzası doğrulanamadı');
  return { provider: 'iyzico', paymentPageUrl: res.paymentPageUrl, token: res.token };
}

/** iyzico callback'inde gelen token ile sonucu sorgular. */
export async function retrieveIyzico(token) {
  client();
  const res = await call(iyzipay.checkoutForm.retrieve.bind(iyzipay.checkoutForm), { locale: Iyzipay.LOCALE.TR, token });
  const ok =
    res.status === 'success' &&
    res.paymentStatus === 'SUCCESS' &&
    verify(
      [res.paymentStatus, res.paymentId, res.currency, res.basketId, res.conversationId, res.paidPrice, res.price, res.token],
      res.signature,
    );
  return { ok, orderId: res.basketId || res.conversationId, paymentId: res.paymentId, paidPrice: res.paidPrice, raw: res };
}
