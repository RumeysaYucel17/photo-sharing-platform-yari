import { Router } from 'express';
import express from 'express';
import { config } from '../config.js';
import { one, tx } from '../db.js';
import { retrieveIyzico } from '../lib/payments.js';
import { publish } from '../lib/redis.js';
import { HttpError, toKurus } from '../lib/util.js';
import { DomainEvent } from '../domain/domainEvents.js';

const r = Router();
r.use(express.urlencoded({ extended: false }));

/** Ödemeyi ve siparişi tek işlemde "ödendi" yapar; yalnızca bekleyen siparişler etkilenir. */
async function markPaid(orderId, token, providerPaymentId) {
  const o = await tx(async (c) => {
    const { rows } = await c.query(
      `UPDATE orders SET status = 'paid', paid_at = now() WHERE order_id = $1 AND status = 'pending' RETURNING *`,
      [orderId],
    );
    await c.query(
      `UPDATE payments SET status = 'success', provider_payment_id = $3
        WHERE order_id = $1 AND provider_token = $2 AND status = 'initiated'`,
      [orderId, token, providerPaymentId],
    );
    return rows[0];
  });
  if (o) {
    await publish(o.event_id, {
      type: DomainEvent.ORDER_PAID,
      orderId: o.order_id,
      buyer: `${o.buyer_name} ${o.buyer_surname}`,
      totalTl: o.total_amount,
      text: `Yeni satış: ${o.buyer_name} ${o.total_amount.toFixed(2)} TL`,
    });
  }
}

async function markFailed(orderId, token) {
  await tx(async (c) => {
    await c.query(`UPDATE orders SET status = 'failed' WHERE order_id = $1 AND status = 'pending'`, [orderId]);
    await c.query(`UPDATE payments SET status = 'failure' WHERE order_id = $1 AND provider_token = $2 AND status = 'initiated'`, [
      orderId,
      token,
    ]);
  });
}

async function orderPage(order) {
  const e = await one('SELECT slug FROM events WHERE event_id = $1', [order.event_id]);
  return `${config.publicUrl}/e/${e.slug}/siparis/${order.order_id}`;
}

// iyzico ödeme sayfası, işlem bitince bu adrese token ile POST eder
r.post('/iyzico/callback', async (req, res) => {
  const token = req.body?.token;
  if (!token) throw new HttpError(400, 'token eksik');
  const pay = await one('SELECT * FROM payments WHERE provider_token = $1', [token]);
  if (!pay) throw new HttpError(404, 'Ödeme bulunamadı');
  const order = await one('SELECT * FROM orders WHERE order_id = $1', [pay.order_id]);
  const result = await retrieveIyzico(token);
  // İmza ve tutar doğrulanmadan sipariş "ödendi" yapılmaz
  if (result.ok && toKurus(result.paidPrice) === toKurus(order.total_amount)) {
    await markPaid(order.order_id, token, result.paymentId);
  } else {
    await markFailed(order.order_id, token);
  }
  res.redirect(303, await orderPage(order));
});

// ---------------------------------------------------------------- test ödemesi (yalnızca geliştirme)
function mockGuard() {
  if (config.payments.provider !== 'mock') throw new HttpError(404, 'Bulunamadı');
}

r.get('/mock/pay/:orderId', async (req, res) => {
  mockGuard();
  const o = await one('SELECT * FROM orders WHERE order_id = $1', [req.params.orderId]);
  if (!o) throw new HttpError(404, 'Sipariş bulunamadı');
  res.type('html').send(`<!doctype html><html lang="tr"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Test ödemesi</title>
  <body style="font-family:system-ui;max-width:420px;margin:40px auto;padding:0 16px">
  <h2>Test ödeme sayfası</h2>
  <p>Bu sayfa yalnızca geliştirme ortamındadır. Gerçek kurulumda burada iyzico ödeme formu açılır.</p>
  <p><b>Tutar:</b> ${o.total_amount.toFixed(2)} TL</p>
  <form method="post" action="${config.apiPublicUrl}/api/payments/mock/callback">
    <input type="hidden" name="orderId" value="${o.order_id}">
    <button name="result" value="success" style="padding:12px 20px;font-size:16px">Ödemeyi tamamla</button>
    <button name="result" value="fail" style="padding:12px 20px;font-size:16px">Başarısız yap</button>
  </form></body></html>`);
});

r.post('/mock/callback', async (req, res) => {
  mockGuard();
  const o = await one('SELECT * FROM orders WHERE order_id = $1', [req.body.orderId]);
  if (!o) throw new HttpError(404, 'Sipariş bulunamadı');
  const token = `mock_${o.order_id}`;
  if (req.body.result === 'success') await markPaid(o.order_id, token, `mock-${Date.now()}`);
  else await markFailed(o.order_id, token);
  res.redirect(303, await orderPage(o));
});

export default r;
