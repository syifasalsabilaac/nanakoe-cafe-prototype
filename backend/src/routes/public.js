'use strict';
const express = require('express');
const Joi = require('joi');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const db = require('../db');
const config = require('../config');
const { scheduleSlots, normalizePhone, isOpenNow } = require('../lib/util');
const { validate, asyncH, createSession, destroySession, ApiError, notFound, bad } = require('../middleware/http');

const r = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: config.isTest ? 1000 : 10, standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: { code: 'RATE_LIMIT', message: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' } }) });

const phone = Joi.string().trim().max(20).custom((v, h) => normalizePhone(v) || h.error('any.invalid')).messages({ 'any.invalid': 'Nomor WhatsApp tidak valid (contoh: 0812 3456 7890).', 'string.empty': 'Nomor WhatsApp wajib diisi.' });

/* ---------------- Auth ---------------- */
const DUMMY = bcrypt.hashSync('nanakoe-dummy', 10);
const publicUser = (u) => u && { id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role };

r.post('/auth/register', limiter, validate(Joi.object({
  name: Joi.string().trim().min(2).max(60).required().messages({ 'string.min': 'Nama minimal 2 karakter.', 'any.required': 'Nama wajib diisi.', 'string.empty': 'Nama wajib diisi.' }),
  email: Joi.string().trim().lowercase().email({ tlds: false }).max(120).required().messages({ 'string.email': 'Format email tidak valid.', 'string.empty': 'Email wajib diisi.' }),
  phone: phone.required(),
  password: Joi.string().min(8).max(72).required().messages({ 'string.min': 'Password minimal 8 karakter.', 'string.empty': 'Password wajib diisi.' }),
})), asyncH(async (req, res) => {
  const b = req.body;
  if (await db.get('SELECT 1 FROM users WHERE email = ?', [b.email])) throw new ApiError(409, 'EMAIL_TAKEN', 'Email sudah terdaftar. Gunakan email lain atau masuk.', { email: 'Email sudah terdaftar.' });
  const u = await db.run("INSERT INTO users (name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'pelanggan')", [b.name, b.email, b.phone, await bcrypt.hash(b.password, 12)]);
  await createSession(res, u.id);
  res.status(201).json({ data: publicUser(await db.get('SELECT * FROM users WHERE id = ?', [u.id])) });
}));

r.post('/auth/login', limiter, validate(Joi.object({ email: Joi.string().trim().lowercase().max(120).required(), password: Joi.string().max(72).required() })
  .messages({ 'any.required': 'Email dan password wajib diisi.', 'string.empty': 'Email dan password wajib diisi.' })), asyncH(async (req, res) => {
  const u = await db.get('SELECT * FROM users WHERE email = ?', [req.body.email]);
  const ok = await bcrypt.compare(req.body.password, u ? u.password_hash : DUMMY);
  if (!u || !ok) throw new ApiError(401, 'INVALID_LOGIN', 'Email atau password salah.');
  await db.run('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?', [u.id, new Date().toISOString()]);
  await createSession(res, u.id);
  res.json({ data: publicUser(u) });
}));

r.post('/auth/logout', asyncH(async (req, res) => { await destroySession(req, res); res.json({ data: { ok: true } }); }));
r.get('/auth/me', (req, res) => res.json({ data: publicUser(req.user) }));

/* ---------------- Katalog (publik) ---------------- */
const PUBLIC_SETTINGS = ['store_open', 'cafe_name', 'tagline', 'address', 'hours_text', 'whatsapp', 'instagram', 'halal', 'logo_id', 'hero_id'];

async function publicSettings() {
  const s = await db.getSettings();
  const out = Object.fromEntries(PUBLIC_SETTINGS.map((k) => [k, s[k] || '']));

  out.store_open = s.store_open === '1';
  out.open_now = isOpenNow(s);
  out.open_time = s.open_time;
  out.close_time = s.close_time;
  out.logo_url = s.logo_id ? `/api/v1/media/${s.logo_id}` : null;
  out.hero_url = s.hero_id ? `/api/v1/media/${s.hero_id}` : null;

  // Mengambil maksimal 3 foto utama beranda.
  out.hero_images = (s.hero_ids || '')
    .split(',')
    .filter(Boolean)
    .map((id) => ({
      url: `/api/v1/media/${id}`
    }));

  return out;
}

async function loadProducts(where = 'p.is_active = 1') {
  const products = await db.all(`SELECT p.*, c.slug AS category, c.label AS category_label, c.kelompok FROM products p JOIN categories c ON c.id = p.category_id WHERE ${where} ORDER BY c.sort, p.sort, p.name`);
  const variants = await db.all('SELECT id, product_id, label FROM product_variants ORDER BY sort, id');
  return products.map((p) => ({
    id: p.id, slug: p.slug, name: p.name, description: p.description, price: p.price, category: p.category, category_label: p.category_label, kelompok: p.kelompok,
    badge: p.badge, tags: JSON.parse(p.tags || '[]'), price_band: p.price_band, serve_hot: !!p.serve_hot, serve_cold: !!p.serve_cold,
    variant_label: p.variant_label, variants: variants.filter((v) => v.product_id === p.id).map(({ id, label }) => ({ id, label })),
    is_available: !!p.is_available, image_url: p.image_id ? `/api/v1/media/${p.image_id}` : null,
    image_source_url: p.image_source_id ? `/api/v1/media/${p.image_source_id}` : null, image_crop: p.image_crop ? JSON.parse(p.image_crop) : null,
  }));
}

r.get('/catalog', asyncH(async (req, res) => {
  const [settings, categories, products, addons] = await Promise.all([
    publicSettings(),
    db.all('SELECT slug, label, kelompok FROM categories ORDER BY sort'),
    loadProducts(),
    db.all('SELECT id, name, price, applies_to, is_available FROM addons WHERE is_active = 1 ORDER BY sort, id'),
  ]);
  res.set('Cache-Control', 'no-store');
  res.json({ data: { settings, categories, products: products.map(({ image_source_url, image_crop, ...p }) => p), addons: addons.map((a) => ({ ...a, is_available: !!a.is_available })) } });
}));

r.get('/slots', asyncH(async (req, res) => res.json({ data: scheduleSlots(await db.getSettings()) })));

r.get('/media/:id', asyncH(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) throw bad('ID tidak valid.');
  const m = await db.get('SELECT mime, data FROM media WHERE id = ?', [id]);
  if (!m) throw notFound('Gambar tidak ditemukan.');
  // Gambar tidak pernah diubah (upload baru = id baru) → aman di-cache lama.
  res.set({ 'Content-Type': m.mime, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'" });
  res.send(Buffer.from(m.data));
}));

module.exports = { router: r, loadProducts, publicSettings, phone };
