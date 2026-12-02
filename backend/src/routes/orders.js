'use strict';
const express = require('express');
const Joi = require('joi');
const db = require('../db');
const orders = require('../lib/orders');
const { scheduleSlots } = require('../lib/util');
const { provider, METHODS, isSimulator } = require('../payment');
const { validate, asyncH, requireCustomer, ApiError, notFound, bad, conflict } = require('../middleware/http');
const { phone } = require('./public');

const r = express.Router();

const itemSchema = Joi.object({
  product_id: Joi.number().integer().positive().required(),
  qty: Joi.number().integer().min(1).max(50).required(),
  variant_id: Joi.number().integer().positive().allow(null),
  temperature: Joi.string().valid('panas', 'dingin').allow(null),
  addon_ids: Joi.array().items(Joi.number().integer().positive()).max(10).default([]),
});
const orderSchema = Joi.object({
  items: Joi.array().items(itemSchema).min(1).max(30).required().messages({ 'array.min': 'Keranjang masih kosong.' }),
  name: Joi.string().trim().min(2).max(60).required().messages({ 'string.empty': 'Nama pemesan wajib diisi.', 'string.min': 'Nama minimal 2 karakter.' }),
  phone: phone.required(),
  method: Joi.string().valid('pickup', 'delivery').required().messages({ 'any.only': 'Pilih pickup atau delivery.' }),
  address: Joi.when('method', { is: 'delivery',
    then: Joi.string().trim().min(10).max(300).required().messages({ 'string.min': 'Alamat pengantaran minimal 10 karakter.', 'string.empty': 'Alamat pengantaran wajib diisi.', 'any.required': 'Alamat pengantaran wajib diisi.' }),
    otherwise: Joi.string().allow('', null).strip() }),
  date: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().messages({ 'string.pattern.base': 'Pilih tanggal.', 'string.empty': 'Pilih tanggal.' }),
  time: Joi.string().pattern(/^\d{2}:\d{2}$/).required().messages({ 'string.pattern.base': 'Pilih jam.', 'string.empty': 'Pilih jam.' }),
  note: Joi.string().trim().max(200).allow('').default('').messages({ 'string.max': 'Catatan maksimal 200 karakter.' }),
});

/** Bentuk pesanan yang aman dikirim ke pelanggan. */
const view = (o) => ({
  code: o.code, status: o.status, payment_status: o.payment_status, payment_method: o.payment_method, method: o.method, address: o.address,
  scheduled_at: o.scheduled_at, note: o.note, total: o.total, customer_name: o.customer_name, customer_phone: o.customer_phone,
  payment_deadline: o.payment_deadline, paid_at: o.paid_at, cancel_reason: o.cancel_reason, refund_status: o.refund_status, created_at: o.created_at,
  items: o.items.map((i) => ({ name: i.name, unit_price: i.unit_price, qty: i.qty, variant: i.variant, temperature: i.temperature, addons: i.addons })),
  events: o.events, feedback: o.feedback, payment: o.payment,
});

r.use('/orders', requireCustomer);

r.post('/orders/quote', validate(Joi.object({ items: Joi.array().items(itemSchema).min(1).max(30).required() })), asyncH(async (req, res) => {
  const { lines, total } = await orders.priceItems(req.body.items);
  res.json({ data: { total, lines: lines.map((l) => ({ product_id: l.product.id, name: l.product.name, unit: l.unit, qty: l.qty, subtotal: l.subtotal })) } });
}));

r.post('/orders', validate(orderSchema), asyncH(async (req, res) => {
  const s = await db.getSettings();
  if (s.store_open !== '1') throw conflict('STORE_CLOSED', 'Cafe sedang tutup, pesanan belum bisa dibuat.');
  const day = scheduleSlots(s).find((d) => d.date === req.body.date);
  if (!day || !day.times.includes(req.body.time)) throw bad('Waktu yang dipilih sudah lewat atau tidak tersedia. Pilih waktu lain.', { time: 'Waktu tidak tersedia.' });
  const code = await orders.createOrder(req.user, req.body);
  res.status(201).json({ data: { code } });
}));

r.get('/orders', asyncH(async (req, res) => {
  const list = await db.all('SELECT code, status, method, total, refund_status, created_at FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 50', [req.user.id]);
  for (const o of list) o.items = await db.all('SELECT o2.name, o2.qty FROM order_items o2 JOIN orders o ON o.id = o2.order_id WHERE o.code = ?', [o.code]);
  res.json({ data: list });
}));

async function ownOrder(req) {
  const o = await orders.getOrder(String(req.params.code));
  if (!o || o.user_id !== req.user.id) throw notFound('Pesanan tidak ditemukan.');
  return o;
}

r.get('/orders/:code', asyncH(async (req, res) => {
  await orders.expireUnpaid();
  res.json({ data: view(await ownOrder(req)) });
}));

r.post('/orders/:code/cancel', asyncH(async (req, res) => {
  const o = await ownOrder(req);
  if (o.status !== 'menunggu_pembayaran') throw conflict('NOT_CANCELLABLE', 'Pesanan yang sudah dibayar hanya bisa dibatalkan oleh cafe.');
  await db.run("UPDATE orders SET status='dibatalkan', payment_status='dibatalkan', cancel_reason='Dibatalkan pelanggan sebelum membayar' WHERE id=? AND status='menunggu_pembayaran'", [o.id]);
  await db.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'dibatalkan', 'Dibatalkan pelanggan sebelum membayar')", [o.id]);
  res.json({ data: view(await ownOrder(req)) });
}));

r.post('/orders/:code/feedback', validate(Joi.object({
  rating: Joi.number().integer().min(1).max(5).required().messages({ 'any.required': 'Pilih rating 1–5.', 'number.base': 'Pilih rating 1–5.' }),
  comment: Joi.string().trim().max(300).allow('').default(''),
})), asyncH(async (req, res) => {
  const o = await ownOrder(req);
  if (o.status !== 'selesai') throw conflict('NOT_FINISHED', 'Ulasan bisa diberikan setelah pesanan selesai.');
  if (o.feedback) throw conflict('ALREADY_REVIEWED', 'Kamu sudah memberi ulasan untuk pesanan ini.');
  await db.run('INSERT INTO feedback (order_id, user_id, rating, comment) VALUES (?, ?, ?, ?)', [o.id, req.user.id, req.body.rating, req.body.comment || null]);
  res.status(201).json({ data: view(await ownOrder(req)) });
}));

/* ---------------- Pembayaran ---------------- */
r.get('/payments/methods', (req, res) => res.json({ data: { methods: METHODS, simulator: isSimulator } }));

r.post('/orders/:code/payments', validate(Joi.object({ method_code: Joi.string().valid(...METHODS.map((m) => m.code)).required().messages({ 'any.only': 'Metode pembayaran tidak tersedia.' }) })), asyncH(async (req, res) => {
  await orders.expireUnpaid();
  const o = await ownOrder(req);
  if (o.status !== 'menunggu_pembayaran') throw conflict('NOT_PAYABLE', 'Pesanan ini tidak menunggu pembayaran.');
  const method = METHODS.find((m) => m.code === req.body.method_code);
  let pay = await db.get("SELECT * FROM payments WHERE order_id = ? AND method_code = ? AND status = 'pending' ORDER BY id DESC", [o.id, method.code]);
  if (!pay) {
    const merchantOrderId = `${o.code}-${Date.now().toString(36).toUpperCase()}`;
    let t;
    try {
      t = await provider.createTransaction({ order: o, method, merchantOrderId, email: req.user.email });
    } catch (e) {
      throw new ApiError(502, 'PAYMENT_GATEWAY_ERROR', `Pembayaran belum bisa dibuat. ${e.message} Coba lagi atau pilih metode lain.`);
    }
    const ins = await db.run('INSERT INTO payments (order_id, provider, method_code, method_type, merchant_order_id, reference, amount, va_number, qr_string, payment_url) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [o.id, provider.name, method.code, method.type, merchantOrderId, t.reference || null, o.total, t.vaNumber || null, t.qrString || null, t.paymentUrl || null]);
    pay = await db.get('SELECT * FROM payments WHERE id = ?', [ins.id]);
  }
  res.status(201).json({ data: { method, va_number: pay.va_number, qr_string: pay.qr_string, payment_url: pay.payment_url, amount: pay.amount, deadline: o.payment_deadline, simulator: isSimulator } });
}));

/** Cek status langsung ke Duitku (dipakai polling halaman pembayaran & tombol "cek status"). */
async function reconcile(order) {
  const pays = await db.all("SELECT * FROM payments WHERE order_id = ? AND status = 'pending'", [order.id]);
  for (const p of pays) {
    const s = await provider.checkStatus(p.merchant_order_id).catch(() => null);
    if (s && s.paid && s.amount === p.amount) {
      await db.run("UPDATE payments SET status='paid' WHERE id=?", [p.id]);
      await orders.markPaid(order.id, p.method_type);
      return true;
    }
    if (s && s.canceled) await db.run("UPDATE payments SET status='canceled' WHERE id=?", [p.id]);
  }
  return false;
}

r.post('/orders/:code/payments/check', asyncH(async (req, res) => {
  const o = await ownOrder(req);
  if (o.payment_status !== 'lunas') await reconcile(o);
  res.json({ data: view(await ownOrder(req)) });
}));

// Hanya ada di mode simulator (pengembangan/demo).
r.post('/orders/:code/payments/simulate', asyncH(async (req, res) => {
  if (!isSimulator) throw notFound();
  const o = await ownOrder(req);
  const p = await db.get("SELECT * FROM payments WHERE order_id = ? AND status = 'pending' ORDER BY id DESC", [o.id]);
  if (!p || o.status !== 'menunggu_pembayaran') throw conflict('NOT_PAYABLE', 'Pilih metode pembayaran dulu.');
  await db.run("UPDATE payments SET status='paid' WHERE id=?", [p.id]);
  await orders.markPaid(o.id, p.method_type);
  res.json({ data: view(await ownOrder(req)) });
}));

/* ---------------- Callback Duitku (server ke server) ---------------- */
const callbackRouter = express.Router();
callbackRouter.post('/payments/duitku/callback', express.urlencoded({ extended: false, limit: '20kb' }), asyncH(async (req, res) => {
  const b = req.body || {};
  if (!provider.verifyCallback(b)) return res.status(403).send('invalid signature');
  const p = await db.get('SELECT * FROM payments WHERE merchant_order_id = ?', [String(b.merchantOrderId)]);
  if (!p) return res.status(200).send('OK');
  if (String(b.resultCode) === '00' && Number(b.amount) === p.amount) {
    // Konfirmasi ulang ke Duitku, jangan hanya percaya isi callback.
    const s = await provider.checkStatus(p.merchant_order_id).catch(() => null);
    if (s && s.paid && s.amount === p.amount) {
      await db.run("UPDATE payments SET status='paid', reference=COALESCE(reference, ?) WHERE id=?", [b.reference || null, p.id]);
      await orders.markPaid(p.order_id, p.method_type);
    }
  } else if (String(b.resultCode) === '01') {
    await db.run("UPDATE payments SET status='failed' WHERE id=?", [p.id]);
  }
  res.status(200).send('OK');
}));

module.exports = { router: r, callbackRouter, view, reconcile };
