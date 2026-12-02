'use strict';
const db = require('../db');
const config = require('../config');
const { orderCode } = require('./util');
const { bad, conflict } = require('../middleware/http');

const NEXT = { pesanan_masuk: ['diproses', 'dibatalkan'], diproses: ['siap', 'dibatalkan'], siap: ['selesai', 'dibatalkan'] };
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

async function getOrder(code, h = db) {
  const o = await h.get('SELECT * FROM orders WHERE code = ?', [code]);
  if (!o) return null;
  o.items = (await h.all('SELECT * FROM order_items WHERE order_id = ? ORDER BY id', [o.id])).map((i) => ({ ...i, addons: JSON.parse(i.addons || '[]') }));
  o.events = await h.all('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id', [o.id]);
  o.feedback = await h.get('SELECT rating, comment, created_at FROM feedback WHERE order_id = ?', [o.id]);
  o.payment = await h.get("SELECT method_code, method_type, va_number, qr_string, payment_url, amount, status, reference FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1", [o.id]);
  return o;
}

/**
 * Hitung ulang harga dari database. Browser hanya mengirim id produk, varian, suhu, add-on, dan jumlah.
 * Harga dari browser TIDAK pernah dipakai.
 */
async function priceItems(items, h = db) {
  if (!Array.isArray(items) || !items.length) throw bad('Keranjang masih kosong.');
  const lines = [];
  let total = 0;
  for (const it of items) {
    const p = await h.get(`SELECT p.*, c.kelompok FROM products p JOIN categories c ON c.id = p.category_id WHERE p.id = ? AND p.is_active = 1`, [it.product_id]);
    if (!p) throw bad('Ada menu di keranjang yang sudah tidak tersedia. Hapus lalu coba lagi.');
    if (!p.is_available) throw conflict('SOLD_OUT', `${p.name} sedang habis. Hapus dari keranjang dulu.`);
    const variants = await h.all('SELECT id, label FROM product_variants WHERE product_id = ? ORDER BY sort', [p.id]);
    let variant = null;
    if (variants.length) {
      const v = variants.find((x) => x.id === it.variant_id);
      if (!v) throw bad(`Pilih ${p.variant_label || 'varian'} untuk ${p.name}.`);
      variant = v.label;
    }
    let temperature = null;
    if (p.serve_hot && p.serve_cold) {
      if (!['panas', 'dingin'].includes(it.temperature)) throw bad(`Pilih panas atau dingin untuk ${p.name}.`);
      temperature = it.temperature;
    } else if (p.serve_hot) temperature = 'panas';
    else if (p.serve_cold) temperature = 'dingin';

    const tags = JSON.parse(p.tags || '[]');
    const addonIds = [...new Set(it.addon_ids || [])];
    const addons = [];
    for (const aid of addonIds) {
      const a = await h.get('SELECT * FROM addons WHERE id = ? AND is_active = 1', [aid]);
      const allowed = a && ((a.applies_to === 'makanan' && p.kelompok === 'makanan') || (a.applies_to === 'kopi' && tags.includes('kopi')));
      if (!allowed) throw bad(`Add-on tidak berlaku untuk ${p.name}.`);
      if (!a.is_available) throw conflict('SOLD_OUT', `Add-on ${a.name} sedang habis.`);
      addons.push({ id: a.id, name: a.name, price: a.price });
    }
    const unit = p.price + addons.reduce((s, a) => s + a.price, 0);
    lines.push({ product: p, qty: it.qty, variant, temperature, addons, unit, subtotal: unit * it.qty });
    total += unit * it.qty;
  }
  return { lines, total };
}

async function createOrder(user, form) {
  return db.tx(async (h) => {
    const { lines, total } = await priceItems(form.items, h);
    let code;
    for (let i = 0; i < 5; i++) { code = orderCode(); if (!(await h.get('SELECT 1 FROM orders WHERE code = ?', [code]))) break; }
    const deadline = new Date(Date.now() + config.paymentTimeoutMinutes * 60000).toISOString();
    const o = await h.run(`INSERT INTO orders (code, user_id, customer_name, customer_phone, method, address, scheduled_at, note, total, status, payment_deadline)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'menunggu_pembayaran', ?)`,
      [code, user.id, form.name, form.phone, form.method, form.method === 'delivery' ? form.address : null, `${form.date} ${form.time}`, form.note || null, total, deadline]);
    for (const l of lines) {
      await h.run('INSERT INTO order_items (order_id, product_id, name, unit_price, qty, variant, temperature, addons) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [o.id, l.product.id, l.product.name, l.unit, l.qty, l.variant, l.temperature, JSON.stringify(l.addons)]);
    }
    await h.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'menunggu_pembayaran', 'Pesanan dibuat, menunggu pembayaran')", [o.id]);
    return code;
  });
}

/** Tandai lunas (idempoten). Jika pesanan sudah kedaluwarsa/dibatalkan → tandai perlu refund manual. */
async function markPaid(orderId, methodType) {
  return db.tx(async (h) => {
    const o = await h.get('SELECT * FROM orders WHERE id = ?', [orderId]);
    if (!o || o.payment_status === 'lunas') return { changed: false };
    const label = methodType === 'va' ? 'Virtual Account' : 'QRIS';
    if (o.status === 'menunggu_pembayaran') {
      await h.run(`UPDATE orders SET payment_status='lunas', payment_method=?, paid_at=${NOW}, status='pesanan_masuk', updated_at=${NOW} WHERE id=?`, [methodType, orderId]);
      await h.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'lunas', ?)", [orderId, `Pembayaran ${label} berhasil`]);
      await h.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'pesanan_masuk', 'Pesanan masuk ke daftar pengelola')", [orderId]);
    } else {
      await h.run(`UPDATE orders SET payment_status='lunas', payment_method=?, paid_at=${NOW}, refund_status='perlu_refund', updated_at=${NOW} WHERE id=?`, [methodType, orderId]);
      await h.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'perlu_refund', 'Pembayaran diterima setelah pesanan dibatalkan — perlu refund manual via WhatsApp')", [orderId]);
    }
    return { changed: true };
  });
}

async function updateStatus(order, next, { reason, markSoldOut } = {}) {
  if (!(NEXT[order.status] || []).includes(next)) throw bad('Perubahan status tidak valid untuk pesanan ini.');
  await db.tx(async (h) => {
    if (next === 'dibatalkan') {
      const refund = order.payment_status === 'lunas' ? 'perlu_refund' : null;
      await h.run(`UPDATE orders SET status='dibatalkan', cancel_reason=?, refund_status=?, updated_at=${NOW} WHERE id=?`, [reason, refund, order.id]);
      await h.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'dibatalkan', ?)", [order.id, `Dibatalkan oleh cafe: ${reason}${refund ? ' · refund via WhatsApp' : ''}`]);
      if (markSoldOut) for (const it of order.items) if (it.product_id) await h.run('UPDATE products SET is_available = 0 WHERE id = ?', [it.product_id]);
    } else {
      await h.run(`UPDATE orders SET status=?, updated_at=${NOW} WHERE id=?`, [next, order.id]);
      await h.run('INSERT INTO order_events (order_id, status) VALUES (?, ?)', [order.id, next]);
    }
  });
}

async function markRefunded(order) {
  if (order.refund_status !== 'perlu_refund') throw bad('Pesanan ini tidak memerlukan refund.');
  await db.run(`UPDATE orders SET refund_status='sudah_refund', updated_at=${NOW} WHERE id=?`, [order.id]);
  await db.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'sudah_refund', 'Refund sudah dikirim manual oleh cafe')", [order.id]);
}

async function expireUnpaid() {
  const rows = await db.all("SELECT id FROM orders WHERE status='menunggu_pembayaran' AND payment_deadline < ?", [new Date().toISOString()]);
  for (const r of rows) {
    await db.run(`UPDATE orders SET status='dibatalkan', payment_status='kedaluwarsa', cancel_reason='Batas waktu pembayaran habis', updated_at=${NOW} WHERE id=? AND status='menunggu_pembayaran'`, [r.id]);
    await db.run("INSERT INTO order_events (order_id, status, note) VALUES (?, 'dibatalkan', 'Otomatis dibatalkan: batas waktu pembayaran habis')", [r.id]);
  }
  return rows.length;
}

module.exports = { NEXT, getOrder, priceItems, createOrder, markPaid, updateStatus, markRefunded, expireUnpaid };
