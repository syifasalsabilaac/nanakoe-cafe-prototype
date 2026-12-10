'use strict';
process.env.NODE_ENV = 'test';
process.env.PAYMENT_PROVIDER = 'simulator';
process.env.ADMIN_EMAIL = 'admin@test.id';
process.env.ADMIN_PASSWORD = 'adminpass123';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const request = require('supertest');

// Layanan AI tiruan (agar tes tidak bergantung pada FastAPI/Gemini)
let aiUp = true;
const ai = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    if (!aiUp) { res.writeHead(500); return res.end(); }
    const { message } = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ answer: `Jawaban untuk: ${message}`, intent: 'tanya_produk', source: 'test' }));
  });
});

let app, db, config;
const H = { 'X-Requested-With': 'nanakoe' };

before(async () => {
  await new Promise((r) => ai.listen(0, r));
  process.env.AI_SERVICE_URL = `http://127.0.0.1:${ai.address().port}`;
  config = require('../src/config');
  try { fs.rmSync(config.db.url.slice(5)); } catch {}
  db = require('../src/db');
  await require('../src/seed').seed({ quiet: true });
  app = require('../src/app');
});
after(() => { ai.close(); try { fs.rmSync(config.db.url.slice(5)); } catch {} });

async function customer() {
  const a = request.agent(app);
  const email = `u${Date.now()}${Math.random().toString(36).slice(2)}@test.id`;
  const r = await a.post('/api/v1/auth/register').set(H).send({ name: 'Rina Putri', email, phone: '0812 3456 7890', password: 'rahasia123' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return a;
}
async function admin() {
  const a = request.agent(app);
  const r = await a.post('/api/v1/auth/login').set(H).send({ email: 'admin@test.id', password: 'adminpass123' });
  assert.equal(r.status, 200);
  return a;
}
const product = async (slug) => db.get('SELECT * FROM products WHERE slug = ?', [slug]);
async function slot(a) { const s = (await a.get('/api/v1/slots')).body.data; return { date: s[0].date, time: s[0].times[0] }; }

test('katalog berisi menu asli NANAKOE dari data Data Science', async () => {
  const r = await request(app).get('/api/v1/catalog');
  assert.equal(r.status, 200);
  assert.equal(r.body.data.products.length, 49);
  const mojito = r.body.data.products.find((p) => p.slug === 'mojito-sparkling');
  assert.equal(mojito.variants.length, 7);
  assert.equal(r.body.data.products.find((p) => p.slug === 'nasi-rendang-khas-pariaman').price, 44500);
});

test('request yang mengubah data tanpa header aplikasi ditolak (CSRF)', async () => {
  const r = await request(app).post('/api/v1/auth/login').send({ email: 'a@b.c', password: 'x' });
  assert.equal(r.status, 403);
});

test('validasi Joi: data registrasi salah ditolak dengan pesan jelas', async () => {
  const r = await request(app).post('/api/v1/auth/register').set(H).send({ name: 'A', email: 'bukan-email', phone: '12', password: '123' });
  assert.equal(r.status, 400);
  assert.equal(r.body.error.code, 'VALIDATION_ERROR');
  assert.ok(r.body.error.details.email);
});

test('login salah ditolak, endpoint pengelola butuh role admin', async () => {
  const r = await request(app).post('/api/v1/auth/login').set(H).send({ email: 'admin@test.id', password: 'salah' });
  assert.equal(r.status, 401);
  const c = await customer();
  assert.equal((await c.get('/api/v1/admin/orders')).status, 401);
});

test('harga dihitung server: varian wajib, suhu wajib, add-on sesuai', async () => {
  const c = await customer();
  const ricebowl = await product('chicken-ricebowl');
  const latte = await product('coffee-latte');
  const v = await db.get('SELECT id FROM product_variants WHERE product_id = ? LIMIT 1', [ricebowl.id]);
  const telur = await db.get("SELECT * FROM addons WHERE name = 'Telur Asin'");
  const shot = await db.get("SELECT * FROM addons WHERE name = 'Extra Shot Espresso'");
  let r = await c.post('/api/v1/orders/quote').set(H).send({ items: [{ product_id: ricebowl.id, qty: 1 }] });
  assert.equal(r.status, 400); assert.match(r.body.error.message, /Pilih Saus/);
  r = await c.post('/api/v1/orders/quote').set(H).send({ items: [{ product_id: latte.id, qty: 1 }] });
  assert.match(r.body.error.message, /panas atau dingin/);
  r = await c.post('/api/v1/orders/quote').set(H).send({ items: [{ product_id: latte.id, qty: 1, temperature: 'dingin', addon_ids: [telur.id] }] });
  assert.match(r.body.error.message, /Add-on tidak berlaku/);
  r = await c.post('/api/v1/orders/quote').set(H).send({ items: [
    { product_id: ricebowl.id, qty: 2, variant_id: v.id, addon_ids: [telur.id] },
    { product_id: latte.id, qty: 1, temperature: 'dingin', addon_ids: [shot.id] },
  ] });
  assert.equal(r.status, 200);
  assert.equal(r.body.data.total, (25000 + 8500) * 2 + (27500 + 7500));
});

test('alur penuh: pesan delivery → bayar (simulasi) → pengelola proses → selesai → ulasan → insight', async () => {
  const c = await customer();
  const rendang = await product('nasi-rendang-khas-pariaman');
  const base = { name: 'Rina', phone: '081234567890', note: 'Pedas', ...(await slot(c)) };
  let r = await c.post('/api/v1/orders').set(H).send({ ...base, method: 'delivery', address: '', items: [{ product_id: rendang.id, qty: 2 }] });
  assert.equal(r.status, 400); assert.match(r.body.error.message, /Alamat/);
  r = await c.post('/api/v1/orders').set(H).send({ ...base, method: 'delivery', address: 'Jl. Ketintang Baru II No. 18', total: 1, items: [{ product_id: rendang.id, qty: 2, price: 1 }] });
  assert.equal(r.status, 201);
  const code = r.body.data.code;
  r = await c.post(`/api/v1/orders/${code}/payments`).set(H).send({ method_code: 'BC' });
  assert.equal(r.status, 201); assert.ok(r.body.data.va_number);
  assert.equal(r.body.data.amount, 89000);
  r = await c.post(`/api/v1/orders/${code}/payments/simulate`).set(H);
  assert.equal(r.body.data.status, 'pesanan_masuk');

  const other = await customer();
  assert.equal((await other.get(`/api/v1/orders/${code}`)).status, 404, 'pelanggan lain tidak boleh melihat');

  const a = await admin();
  r = await a.get('/api/v1/admin/orders/summary');
  assert.ok(r.body.data.latest.some((o) => o.code === code));
  r = await a.post(`/api/v1/admin/orders/${code}/status`).set(H).send({ next: 'selesai' });
  assert.equal(r.status, 400, 'tidak boleh lompat status');
  for (const next of ['diproses', 'siap', 'selesai']) assert.equal((await a.post(`/api/v1/admin/orders/${code}/status`).set(H).send({ next })).status, 200);
  r = await c.post(`/api/v1/orders/${code}/feedback`).set(H).send({ rating: 5, comment: 'Enak!' });
  assert.equal(r.status, 201);
  r = await a.get('/api/v1/admin/insights?days=30');
  assert.ok(r.body.data.kpi.revenue >= 89000);
  assert.ok(r.body.data.top_products.some((t) => t.name === 'Nasi Rendang Khas Pariaman'));
});

test('pembatalan setelah bayar → perlu refund + menu ditandai habis', async () => {
  const c = await customer();
  const cireng = await product('cireng');
  let r = await c.post('/api/v1/orders').set(H).send({ name: 'Rina', phone: '081234567890', method: 'pickup', ...(await slot(c)), items: [{ product_id: cireng.id, qty: 1 }] });
  const code = r.body.data.code;
  await c.post(`/api/v1/orders/${code}/payments`).set(H).send({ method_code: 'SP' });
  await c.post(`/api/v1/orders/${code}/payments/simulate`).set(H);
  const a = await admin();
  r = await a.post(`/api/v1/admin/orders/${code}/status`).set(H).send({ next: 'dibatalkan', reason: 'Menu habis', mark_sold_out: true });
  assert.equal(r.body.data.refund_status, 'perlu_refund');
  assert.equal((await product('cireng')).is_available, 0);
  r = await c.post('/api/v1/orders/quote').set(H).send({ items: [{ product_id: cireng.id, qty: 1 }] });
  assert.equal(r.status, 409);
  await a.post(`/api/v1/admin/orders/${code}/refund`).set(H);
  assert.equal((await c.get(`/api/v1/orders/${code}`)).body.data.refund_status, 'sudah_refund');
  await db.run('UPDATE products SET is_available = 1 WHERE id = ?', [cireng.id]);
});

test('toko tutup → pesanan ditolak', async () => {
  const a = await admin();
  await a.put('/api/v1/admin/store').set(H).send({ open: false });
  const c = await customer();
  const r = await c.post('/api/v1/orders').set(H).send({ name: 'Rina', phone: '081234567890', method: 'pickup', ...(await slot(c)), items: [{ product_id: 1, qty: 1 }] });
  assert.equal(r.status, 409); assert.equal(r.body.error.code, 'STORE_CLOSED');
  assert.equal((await request(app).get('/api/v1/catalog')).body.data.settings.store_open, false);
  await a.put('/api/v1/admin/store').set(H).send({ open: true });
});

test('pesanan tak dibayar kedaluwarsa; pembayaran telat → perlu refund', async () => {
  const c = await customer();
  const { expireUnpaid, markPaid, getOrder } = require('../src/lib/orders');
  const r = await c.post('/api/v1/orders').set(H).send({ name: 'Rina', phone: '081234567890', method: 'pickup', ...(await slot(c)), items: [{ product_id: 1, qty: 1 }] });
  const code = r.body.data.code;
  await db.run("UPDATE orders SET payment_deadline = '2000-01-01T00:00:00.000Z' WHERE code = ?", [code]);
  await expireUnpaid();
  const o = await getOrder(code);
  assert.equal(o.status, 'dibatalkan');
  await markPaid(o.id, 'qris');
  assert.equal((await getOrder(code)).refund_status, 'perlu_refund');
});

test('unggah foto produk: hasil edit + foto asli + posisi crop tersimpan di database', async () => {
  const a = await admin();
  const p = await product('truffle-fries');
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  let r = await a.post(`/api/v1/admin/products/${p.id}/image`).set(H).attach('image', Buffer.from('<svg/>'), 'x.png').field('crop', '{}');
  assert.equal(r.status, 400);
  r = await a.post(`/api/v1/admin/products/${p.id}/image`).set(H)
    .attach('image', png, { filename: 'crop.png', contentType: 'image/png' }).attach('source', png, { filename: 'asli.png', contentType: 'image/png' })
    .field('crop', JSON.stringify({ x: -12.5, y: 4, zoom: 1.8, aspect: 1 })).field('width', '800').field('height', '800');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.data.image_url);
  assert.equal(r.body.data.image_crop.zoom, 1.8);
  const img = await request(app).get(r.body.data.image_url);
  assert.equal(img.headers['content-type'], 'image/png');
  // edit ulang tanpa kirim foto asli → foto asli lama tetap dipakai
  r = await a.post(`/api/v1/admin/products/${p.id}/image`).set(H).attach('image', png, { filename: 'c.png', contentType: 'image/png' }).field('crop', JSON.stringify({ x: 0, y: 0, zoom: 2.5, aspect: 1 }));
  assert.equal(r.status, 200);
  assert.ok(r.body.data.image_source_url);
  assert.equal((await db.get('SELECT COUNT(*) n FROM media')).n, 2, 'media lama yang tidak dipakai dibersihkan');
});

test('kelola produk: tambah dengan varian, ubah, sembunyikan', async () => {
  const a = await admin();
  let r = await a.post('/api/v1/admin/products').set(H).send({ name: 'Es Teh Leci', price: 18000, category: 'tea-based', description: 'Teh segar', serve_cold: true, variants: ['Less sugar', 'Normal'], variant_label: 'Gula' });
  assert.equal(r.status, 201); assert.equal(r.body.data.variants.length, 2);
  const id = r.body.data.id;
  r = await a.put(`/api/v1/admin/products/${id}`).set(H).send({ name: 'Es Teh Leci', price: 19000, category: 'tea-based', serve_cold: true });
  assert.equal(r.body.data.price, 19000); assert.equal(r.body.data.variants.length, 0);
  assert.equal((await a.delete(`/api/v1/admin/products/${id}`).set(H)).status, 200);
  assert.ok(!(await request(app).get('/api/v1/catalog')).body.data.products.some((x) => x.id === id));
});

test('chatbot lewat backend: riwayat tersimpan; layanan AI mati → pesan jelas', async () => {
  let r = await request(app).post('/api/v1/chat').set(H).send({ message: 'Ada menu pedas?' });
  assert.equal(r.status, 200);
  const sid = r.body.data.session_id;
  r = await request(app).post('/api/v1/chat').set(H).send({ message: 'Harganya?', session_id: sid });
  assert.equal(r.body.data.session_id, sid);
  assert.equal((await request(app).get(`/api/v1/chat/${sid}`)).body.data.length, 4);
  aiUp = false;
  r = await request(app).post('/api/v1/chat').set(H).send({ message: 'Halo' });
  assert.equal(r.status, 503); assert.equal(r.body.error.code, 'AI_UNAVAILABLE');
  aiUp = true;
});

test('callback Duitku: signature MD5 diverifikasi', () => {
  const { _duitku, md5 } = require('../src/payment');
  config.duitku.merchantCode = 'DXXXX'; config.duitku.apiKey = 'KEY123';
  const b = { merchantCode: 'DXXXX', amount: '89000', merchantOrderId: 'NNK-1', resultCode: '00' };
  assert.equal(_duitku.verifyCallback({ ...b, signature: 'salah' }), false);
  assert.equal(_duitku.verifyCallback({ ...b, signature: md5('DXXXX89000NNK-1KEY123') }), true);
  assert.equal(_duitku.verifyCallback({ ...b, merchantCode: 'LAIN', signature: md5('LAIN89000NNK-1KEY123') }), false);
});

test('callback tanpa signature valid ditolak', async () => {
  const r = await request(app).post('/api/v1/payments/duitku/callback').type('form').send({ merchantOrderId: 'x', amount: '1', signature: 'x' });
  assert.equal(r.status, 403);
});
