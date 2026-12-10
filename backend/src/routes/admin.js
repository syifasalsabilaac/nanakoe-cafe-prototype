'use strict';
const express = require('express');
const Joi = require('joi');
const multer = require('multer');
const db = require('../db');
const config = require('../config');
const orders = require('../lib/orders');
const { wibParts, pad } = require('../lib/util');
const { validate, asyncH, requireAdmin, notFound, bad } = require('../middleware/http');
const { loadProducts, phone } = require('./public');
const { view: customerView } = require('./orders');

const r = express.Router();
r.use('/admin', requireAdmin);
const NOW = "strftime('%Y-%m-%dT%H:%M:%fZ','now')";

/* ---------------- Gambar (disimpan sebagai BLOB di database) ---------------- */
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxImageBytes, files: 2, fields: 5 } });
function imageMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  return null;
}
const pct = Joi.number().min(-1000).max(1000).required();
const cropSchema = Joi.object({ x: Joi.number().required(), y: Joi.number().required(), zoom: Joi.number().min(0.5).max(5).required(), aspect: Joi.number().positive().required(),
  area: Joi.object({ x: pct, y: pct, width: pct, height: pct }) });

/** Simpan gambar hasil edit (+ foto asli agar bisa diedit ulang). Mengembalikan id media. */
async function saveImages(req, existingSourceId) {
  const img = req.files && req.files.image && req.files.image[0];
  if (!img) throw bad('Foto hasil edit wajib dikirim.');
  const mime = imageMime(img.buffer);
  if (!mime) throw bad('Foto harus berformat JPG, PNG, atau WEBP.');
  if (img.size > 2 * 1024 * 1024) throw bad('Foto hasil edit terlalu besar (maks 2 MB).');
  let crop;
  try { crop = JSON.parse(req.body.crop || '{}'); } catch { throw bad('Data posisi foto tidak valid.'); }
  const { error, value } = cropSchema.validate(crop);
  if (error) throw bad('Data posisi foto tidak valid.');
  const w = Number(req.body.width) || null; const h = Number(req.body.height) || null;
  const imageId = (await db.run('INSERT INTO media (mime, data, width, height, bytes) VALUES (?, ?, ?, ?, ?)', [mime, img.buffer, w, h, img.size])).id;
  let sourceId = existingSourceId || null;
  const src = req.files.source && req.files.source[0];
  if (src) {
    const smime = imageMime(src.buffer);
    if (!smime) throw bad('Foto asli harus berformat JPG, PNG, atau WEBP.');
    sourceId = (await db.run('INSERT INTO media (mime, data, bytes) VALUES (?, ?, ?)', [smime, src.buffer, src.size])).id;
  }
  if (!sourceId) throw bad('Foto asli wajib dikirim pada unggahan pertama.');
  return { imageId, sourceId, crop: JSON.stringify(value) };
}

/** Hapus media yang sudah tidak dipakai di mana pun. */
async function cleanupMedia() {
  const s = await db.getSettings();

  const keep = [
    s.logo_id,
    s.logo_source_id,
    s.hero_id,
    s.hero_source_id,
    ...(s.hero_ids || '').split(','),
    ...(s.hero_source_ids || '').split(',')
  ]
    .filter(Boolean)
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);

  await db.run(
    `DELETE FROM media
     WHERE id NOT IN (
       SELECT image_id FROM products WHERE image_id IS NOT NULL
       UNION
       SELECT image_source_id FROM products WHERE image_source_id IS NOT NULL
     )
     ${keep.length ? `AND id NOT IN (${keep.map(() => '?').join(',')})` : ''}`,
    keep
  );
}

/* ---------------- Pesanan ---------------- */
const STATUSES = ['pesanan_masuk', 'diproses', 'siap', 'selesai', 'dibatalkan'];
function todayStartIso() { const p = wibParts(); return new Date(`${p.y}-${pad(p.m)}-${pad(p.d)}T00:00:00+07:00`).toISOString(); }

r.get('/admin/orders', validate(Joi.object({
  status: Joi.string().valid(...STATUSES).allow(''), q: Joi.string().trim().max(40).allow(''), period: Joi.string().valid('today', 'all').default('today'),
}), 'query'), asyncH(async (req, res) => {
  const { status, q, period } = req.validQuery;
  let where = "status != 'menunggu_pembayaran'";
  const args = [];
  if (period === 'today') { where += " AND (created_at >= ? OR status IN ('pesanan_masuk','diproses','siap'))"; args.push(todayStartIso()); }
  const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const row of await db.all(`SELECT status, COUNT(*) c FROM orders WHERE ${where} GROUP BY status`, args)) counts[row.status] = row.c;
  let lw = where; const la = [...args];
  if (status) { lw += ' AND status = ?'; la.push(status); }
  if (q) { lw += ' AND (code LIKE ? OR customer_name LIKE ?)'; la.push(`%${q}%`, `%${q}%`); }
  const list = await db.all(`SELECT id, code, customer_name, customer_phone, method, scheduled_at, total, status, payment_method, refund_status, created_at FROM orders WHERE ${lw}
    ORDER BY CASE status WHEN 'pesanan_masuk' THEN 0 WHEN 'diproses' THEN 1 WHEN 'siap' THEN 2 ELSE 3 END, id DESC LIMIT 100`, la);
  for (const o of list) { o.items = await db.all('SELECT name, qty, variant, temperature FROM order_items WHERE order_id = ?', [o.id]); delete o.id; }
  res.json({ data: { list, counts } });
}));

/** Untuk notifikasi: frontend memanggil ini berkala (polling) dan menampilkan pesanan baru. */
r.get('/admin/orders/summary', asyncH(async (req, res) => {
  const latest = await db.all("SELECT code, customer_name, total, method, created_at FROM orders WHERE status = 'pesanan_masuk' ORDER BY paid_at DESC LIMIT 10");
  const s = await db.getSettings();
  res.json({ data: { new_count: latest.length, latest, store_open: s.store_open === '1' } });
}));

async function findOrder(code) {
  const o = await orders.getOrder(String(code));
  if (!o || o.status === 'menunggu_pembayaran') throw notFound('Pesanan tidak ditemukan atau belum dibayar.');
  return o;
}
r.get('/admin/orders/:code', asyncH(async (req, res) => res.json({ data: customerView(await findOrder(req.params.code)) })));

r.post('/admin/orders/:code/status', validate(Joi.object({
  next: Joi.string().valid('diproses', 'siap', 'selesai', 'dibatalkan').required(),
  reason: Joi.when('next', { is: 'dibatalkan', then: Joi.string().valid('Menu habis', 'Cafe tutup mendadak', 'Lainnya').required().messages({ 'any.required': 'Pilih alasan pembatalan.' }), otherwise: Joi.forbidden() }),
  reason_text: Joi.string().trim().max(150).allow(''),
  mark_sold_out: Joi.boolean().default(false),
})), asyncH(async (req, res) => {
  const o = await findOrder(req.params.code);
  const b = req.body;
  const reason = b.reason === 'Lainnya' && b.reason_text ? b.reason_text : b.reason;
  await orders.updateStatus(o, b.next, { reason, markSoldOut: b.mark_sold_out });
  res.json({ data: customerView(await findOrder(req.params.code)) });
}));

r.post('/admin/orders/:code/refund', asyncH(async (req, res) => {
  await orders.markRefunded(await findOrder(req.params.code));
  res.json({ data: customerView(await findOrder(req.params.code)) });
}));

/* ---------------- Status toko & pengaturan ---------------- */
r.put('/admin/store', validate(Joi.object({ open: Joi.boolean().required() })), asyncH(async (req, res) => {
  await db.setSetting('store_open', req.body.open ? '1' : '0');
  res.json({ data: { store_open: req.body.open } });
}));

r.get('/admin/settings', asyncH(async (req, res) => {
  const s = await db.getSettings();

  const media = (k) => (
    s[`${k}_id`]
      ? {
          url: `/api/v1/media/${s[`${k}_id`]}`,
          source_url: s[`${k}_source_id`]
            ? `/api/v1/media/${s[`${k}_source_id`]}`
            : null,
          crop: s[`${k}_crop`] ? JSON.parse(s[`${k}_crop`]) : null
        }
      : null
  );

  const heroImages = (s.hero_ids || '')
    .split(',')
    .filter(Boolean)
    .map((id, i) => ({
      url: `/api/v1/media/${id}`,
      source_url: (s.hero_source_ids || '').split(',')[i]
        ? `/api/v1/media/${(s.hero_source_ids || '').split(',')[i]}`
        : null,
      crop: (s.hero_crops || '').split('|')[i]
        ? JSON.parse((s.hero_crops || '').split('|')[i])
        : null
    }));

  res.json({
    data: {
      ...s,
      store_open: s.store_open === '1',
      logo: media('logo'),
      hero: media('hero'),
      hero_images: heroImages
    }
  });
}));

r.put('/admin/settings', validate(Joi.object({
  cafe_name: Joi.string().trim().min(2).max(60).required(),
  tagline: Joi.string().trim().max(100).allow(''),
  address: Joi.string().trim().min(5).max(200).required(),
  hours_text: Joi.string().trim().max(60).required(),
  open_days: Joi.array().items(Joi.number().integer().min(0).max(6)).min(1).unique().required(),
  open_time: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
  close_time: Joi.string().pattern(/^\d{2}:\d{2}$/).required(),
  whatsapp: phone.required(),
  instagram: Joi.string().trim().max(40).allow(''),
  halal: Joi.string().trim().max(80).allow(''),
})), asyncH(async (req, res) => {
  const b = req.body;
  if (b.open_time >= b.close_time) throw bad('Jam tutup harus setelah jam buka.', { close_time: 'Jam tutup harus setelah jam buka.' });
  for (const [k, v] of Object.entries({ ...b, open_days: b.open_days.join(',') })) await db.setSetting(k, v);
  res.json({ data: { ok: true } });
}));

r.post('/admin/settings/image/:slot', upload.fields([{ name: 'image', maxCount: 1 }, { name: 'source', maxCount: 1 }]), asyncH(async (req, res) => {
  const slot = req.params.slot;
  const isHero = slot === 'hero';
  if (!['logo', 'hero'].includes(slot)) throw notFound();

  const s = await db.getSettings();

  // Logo tetap menggunakan satu gambar seperti sebelumnya.
  if (slot === 'logo') {
    const keepSource = req.files && req.files.source ? null : s.logo_source_id;
    const saved = await saveImages(req, keepSource);

    await db.setSetting('logo_id', saved.imageId);
    await db.setSetting('logo_source_id', saved.sourceId);
    await db.setSetting('logo_crop', saved.crop);

    await cleanupMedia();
    return res.json({ data: { url: `/api/v1/media/${saved.imageId}` } });
  }

  // Hero menyimpan maksimal 3 gambar.
  const ids = (s.hero_ids || '').split(',').filter(Boolean);
  const sources = (s.hero_source_ids || '').split(',');
  const crops = (s.hero_crops || '').split('|');

  if (ids.length >= 3) {
    throw Object.assign(new Error('Maksimal 3 foto utama beranda.'), { status: 400 });
  }

  const saved = await saveImages(req, null);

  ids.push(String(saved.imageId));
  sources.push(saved.sourceId ? String(saved.sourceId) : '');
  crops.push(saved.crop ? JSON.stringify(saved.crop) : '');

  await db.setSetting('hero_ids', ids.join(','));
  await db.setSetting('hero_source_ids', sources.join(','));
  await db.setSetting('hero_crops', crops.join('|'));

  await cleanupMedia();
  res.json({ data: { url: `/api/v1/media/${saved.imageId}` } });
}));

r.delete('/admin/settings/image/:slot', asyncH(async (req, res) => {
  const slot = req.params.slot;

  if (!['logo', 'hero'].includes(slot)) throw notFound();

  if (slot === 'logo') {
    for (const k of ['id', 'source_id', 'crop']) {
      await db.setSetting(`logo_${k}`, '');
    }
  } else {
    const s = await db.getSettings();
    const index = Number(req.query.index);

    const ids = (s.hero_ids || '').split(',').filter(Boolean);
    const sources = (s.hero_source_ids || '').split(',');
    const crops = (s.hero_crops || '').split('|');

    if (!Number.isInteger(index) || index < 0 || index >= ids.length) {
      throw notFound();
    }

    ids.splice(index, 1);
    sources.splice(index, 1);
    crops.splice(index, 1);

    await db.setSetting('hero_ids', ids.join(','));
    await db.setSetting('hero_source_ids', sources.join(','));
    await db.setSetting('hero_crops', crops.join('|'));
  }

  await cleanupMedia();
  res.json({ data: { ok: true } });
}));

/* ---------------- Katalog produk ---------------- */
r.get('/admin/products', asyncH(async (req, res) => {
  res.json({ data: { products: await loadProducts(), categories: await db.all('SELECT id, slug, label, kelompok FROM categories ORDER BY sort') } });
}));

const productSchema = Joi.object({
  name: Joi.string().trim().min(2).max(60).required().messages({ 'string.empty': 'Nama produk wajib diisi.' }),
  description: Joi.string().trim().max(300).allow('').default(''),
  price: Joi.number().integer().min(1000).max(10000000).required().messages({ 'number.min': 'Harga minimal Rp 1.000.', 'number.base': 'Harga harus angka.' }),
  category: Joi.string().required().messages({ 'string.empty': 'Pilih kategori.' }),
  badge: Joi.string().trim().max(20).allow('', null).default(null),
  serve_hot: Joi.boolean().default(false),
  serve_cold: Joi.boolean().default(false),
  variant_label: Joi.string().trim().max(20).allow('', null).default(null),
  variants: Joi.array().items(Joi.string().trim().min(1).max(40)).max(15).unique().default([]),
  is_available: Joi.boolean().default(true),
});
const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function upsertProduct(id, b) {
  const cat = await db.get('SELECT id FROM categories WHERE slug = ?', [b.category]);
  if (!cat) throw bad('Kategori tidak ditemukan.', { category: 'Kategori tidak ditemukan.' });
  return db.tx(async (h) => {
    let pid = id;
    const vals = [b.name, b.description, b.price, cat.id, b.badge || null, b.serve_hot ? 1 : 0, b.serve_cold ? 1 : 0, b.variants.length ? (b.variant_label || 'Varian') : null, b.is_available ? 1 : 0];
    if (id) {
      await h.run(`UPDATE products SET name=?, description=?, price=?, category_id=?, badge=?, serve_hot=?, serve_cold=?, variant_label=?, is_available=?, updated_at=${NOW} WHERE id=?`, [...vals, id]);
    } else {
      let slug = slugify(b.name) || 'menu';
      if (await h.get('SELECT 1 FROM products WHERE slug = ?', [slug])) slug = `${slug}-${Date.now().toString(36)}`;
      pid = (await h.run('INSERT INTO products (name, description, price, category_id, badge, serve_hot, serve_cold, variant_label, is_available, slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [...vals, slug])).id;
    }
    await h.run('DELETE FROM product_variants WHERE product_id = ?', [pid]);
    for (const [i, label] of b.variants.entries()) await h.run('INSERT INTO product_variants (product_id, label, sort) VALUES (?, ?, ?)', [pid, label, i]);
    return pid;
  });
}
async function activeProduct(id) {
  const p = await db.get('SELECT * FROM products WHERE id = ? AND is_active = 1', [Number(id)]);
  if (!p) throw notFound('Produk tidak ditemukan.');
  return p;
}
const productById = async (id) => (await loadProducts(`p.id = ${Number(id)}`))[0];

r.post('/admin/products', validate(productSchema), asyncH(async (req, res) => res.status(201).json({ data: await productById(await upsertProduct(null, req.body)) })));
r.put('/admin/products/:id', validate(productSchema), asyncH(async (req, res) => {
  const p = await activeProduct(req.params.id);
  await upsertProduct(p.id, req.body);
  res.json({ data: await productById(p.id) });
}));
r.patch('/admin/products/:id/availability', validate(Joi.object({ is_available: Joi.boolean().required() })), asyncH(async (req, res) => {
  const p = await activeProduct(req.params.id);
  await db.run(`UPDATE products SET is_available = ?, updated_at=${NOW} WHERE id = ?`, [req.body.is_available ? 1 : 0, p.id]);
  res.json({ data: await productById(p.id) });
}));
r.delete('/admin/products/:id', asyncH(async (req, res) => {
  const p = await activeProduct(req.params.id);
  // Soft delete: riwayat pesanan lama tetap menyimpan nama & harga.
  await db.run('UPDATE products SET is_active = 0, image_id = NULL, image_source_id = NULL, image_crop = NULL WHERE id = ?', [p.id]);
  await cleanupMedia();
  res.json({ data: { ok: true } });
}));
r.post('/admin/products/:id/image', upload.fields([{ name: 'image', maxCount: 1 }, { name: 'source', maxCount: 1 }]), asyncH(async (req, res) => {
  const p = await activeProduct(req.params.id);
  const keepSource = req.files && req.files.source ? null : p.image_source_id;
  const saved = await saveImages(req, keepSource);
  await db.run(`UPDATE products SET image_id=?, image_source_id=?, image_crop=?, updated_at=${NOW} WHERE id=?`, [saved.imageId, saved.sourceId, saved.crop, p.id]);
  await cleanupMedia();
  res.json({ data: await productById(p.id) });
}));
r.delete('/admin/products/:id/image', asyncH(async (req, res) => {
  const p = await activeProduct(req.params.id);
  await db.run('UPDATE products SET image_id = NULL, image_source_id = NULL, image_crop = NULL WHERE id = ?', [p.id]);
  await cleanupMedia();
  res.json({ data: await productById(p.id) });
}));

/* ---------------- Add-on ---------------- */
r.get('/admin/addons', asyncH(async (req, res) => res.json({ data: (await db.all('SELECT * FROM addons WHERE is_active = 1 ORDER BY sort, id')).map((a) => ({ ...a, is_available: !!a.is_available })) })));
const addonSchema = Joi.object({ name: Joi.string().trim().min(2).max(40).required(), price: Joi.number().integer().min(500).max(1000000).required(), applies_to: Joi.string().valid('makanan', 'kopi').required(), is_available: Joi.boolean().default(true) });
r.post('/admin/addons', validate(addonSchema), asyncH(async (req, res) => {
  const b = req.body;
  const a = await db.run('INSERT INTO addons (name, price, applies_to, is_available) VALUES (?, ?, ?, ?)', [b.name, b.price, b.applies_to, b.is_available ? 1 : 0]);
  res.status(201).json({ data: { id: a.id } });
}));
r.put('/admin/addons/:id', validate(addonSchema), asyncH(async (req, res) => {
  const b = req.body;
  const out = await db.run('UPDATE addons SET name=?, price=?, applies_to=?, is_available=? WHERE id=? AND is_active = 1', [b.name, b.price, b.applies_to, b.is_available ? 1 : 0, Number(req.params.id)]);
  if (!out.changes) throw notFound('Add-on tidak ditemukan.');
  res.json({ data: { ok: true } });
}));
r.delete('/admin/addons/:id', asyncH(async (req, res) => {
  await db.run('UPDATE addons SET is_active = 0 WHERE id = ?', [Number(req.params.id)]);
  res.json({ data: { ok: true } });
}));

/* ---------------- Feedback ---------------- */
r.get('/admin/feedback', asyncH(async (req, res) => {
  const list = await db.all('SELECT f.rating, f.comment, f.created_at, o.code, o.customer_name FROM feedback f JOIN orders o ON o.id = f.order_id ORDER BY f.id DESC LIMIT 200');
  const stat = await db.get('SELECT COUNT(*) n, AVG(rating) avg FROM feedback');
  res.json({ data: { list, stat } });
}));

/* ---------------- Insight bisnis (hasil tim Data Science) ---------------- */
const KOMISI = Number(process.env.INSIGHT_COMMISSION_PCT || 20) / 100;
const FEE = Number(process.env.INSIGHT_GATEWAY_FEE_PCT || 0.7) / 100;

r.get('/admin/insights', validate(Joi.object({ days: Joi.number().integer().valid(7, 30, 90).default(30) }), 'query'), asyncH(async (req, res) => {
  const days = req.validQuery.days;
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const paid = "o.payment_status = 'lunas' AND o.status != 'dibatalkan' AND o.created_at >= ?";
  const kpi = await db.get(`SELECT COUNT(*) orders, COALESCE(SUM(total),0) revenue, COALESCE(AVG(total),0) aov FROM orders o WHERE ${paid}`, [since]);
  const cancelled = await db.get("SELECT COUNT(*) n FROM orders WHERE status = 'dibatalkan' AND payment_status != 'kedaluwarsa' AND created_at >= ?", [since]);
  const daily = await db.all(`SELECT date(o.created_at, '+7 hours') day, COUNT(*) orders, SUM(total) revenue FROM orders o WHERE ${paid} GROUP BY day ORDER BY day`, [since]);
  const top = await db.all(`SELECT i.name, SUM(i.qty) qty, SUM(i.qty * i.unit_price) revenue FROM order_items i JOIN orders o ON o.id = i.order_id WHERE ${paid} GROUP BY i.name ORDER BY qty DESC LIMIT 8`, [since]);
  const byMethod = await db.all(`SELECT method, COUNT(*) n FROM orders o WHERE ${paid} GROUP BY method`, [since]);
  const byHour = await db.all(`SELECT CAST(strftime('%H', o.created_at, '+7 hours') AS INTEGER) hour, COUNT(*) n FROM orders o WHERE ${paid} GROUP BY hour ORDER BY hour`, [since]);
  const rating = await db.get('SELECT COUNT(*) n, AVG(rating) avg FROM feedback WHERE created_at >= ?', [since]);
  const intents = await db.all("SELECT COALESCE(intent,'lainnya') intent, COUNT(*) n FROM chat_messages WHERE role = 'assistant' AND created_at >= ? GROUP BY intent ORDER BY n DESC", [since]);
  const recentQuestions = await db.all(`SELECT u.content, a.intent, u.created_at FROM chat_messages u JOIN chat_messages a ON a.session_id = u.session_id AND a.id = (SELECT MIN(id) FROM chat_messages WHERE session_id = u.session_id AND id > u.id)
    WHERE u.role = 'user' AND u.created_at >= ? ORDER BY u.id DESC LIMIT 10`, [since]);

  // Rekomendasi paket hemat dari data katalog (analisis DS Q1): makanan berat + minuman termurah yang tersedia.
  const prods = (await loadProducts()).filter((p) => p.is_available);
  const mains = prods.filter((p) => ['main-course', 'rice-bowl'].includes(p.category)).sort((a, b) => a.price - b.price).slice(0, 3);
  const drinks = prods.filter((p) => p.kelompok === 'minuman' && p.price >= 15000).sort((a, b) => a.price - b.price).slice(0, 3);
  const combos = mains.flatMap((m) => drinks.map((d) => ({ makanan: m.name, minuman: d.name, total: m.price + d.price }))).sort((a, b) => a.total - b.total).slice(0, 3);

  res.json({ data: {
    days, kpi: { ...kpi, aov: Math.round(kpi.aov), cancelled: cancelled.n, rating_avg: rating.avg ? Number(rating.avg.toFixed(2)) : null, rating_count: rating.n },
    commission: { assumption_pct: KOMISI * 100, gateway_fee_pct: FEE * 100, saved_estimate: Math.round(kpi.revenue * (KOMISI - FEE)),
      note: 'Estimasi: komisi 20% dari pernyataan narasumber, biaya gateway perlu diverifikasi ke tarif Duitku.' },
    daily, top_products: top, by_method: byMethod, by_hour: byHour, chat: { intents, recent_questions: recentQuestions }, hemat_combos: combos,
    data_label: config.paymentProvider === 'simulator' ? 'Data uji/simulasi — belum transaksi nyata' : null,
  } });
}));

module.exports = { router: r };
