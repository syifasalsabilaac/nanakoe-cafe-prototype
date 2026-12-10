'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createClient } = require('@libsql/client');
const config = require('./config');

// libSQL: file lokal saat pengembangan (file:...), Turso saat online (libsql://...). Kode sama.
if (config.db.url.startsWith('file:')) fs.mkdirSync(path.dirname(config.db.url.slice(5)), { recursive: true });
const client = createClient({ url: config.db.url, authToken: config.db.authToken });

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  phone TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'pelanggan' CHECK (role IN ('pelanggan','admin')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  width INTEGER, height INTEGER,
  bytes INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  kelompok TEXT NOT NULL CHECK (kelompok IN ('makanan','minuman')),
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER NOT NULL CHECK (price > 0),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  badge TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  price_band TEXT,
  serve_hot INTEGER NOT NULL DEFAULT 0,
  serve_cold INTEGER NOT NULL DEFAULT 0,
  variant_label TEXT,
  is_available INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  image_id INTEGER REFERENCES media(id),
  image_source_id INTEGER REFERENCES media(id),
  image_crop TEXT,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS product_variants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS addons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price > 0),
  applies_to TEXT NOT NULL CHECK (applies_to IN ('makanan','kopi')),
  is_available INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('pickup','delivery')),
  address TEXT,
  scheduled_at TEXT NOT NULL,
  note TEXT,
  total INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('menunggu_pembayaran','pesanan_masuk','diproses','siap','selesai','dibatalkan')),
  payment_status TEXT NOT NULL DEFAULT 'menunggu' CHECK (payment_status IN ('menunggu','lunas','kedaluwarsa','dibatalkan')),
  payment_method TEXT,
  payment_deadline TEXT NOT NULL,
  paid_at TEXT,
  cancel_reason TEXT,
  refund_status TEXT CHECK (refund_status IN ('perlu_refund','sudah_refund')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id INTEGER REFERENCES products(id),
  name TEXT NOT NULL,
  unit_price INTEGER NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  variant TEXT,
  temperature TEXT,
  addons TEXT NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  method_code TEXT NOT NULL,
  method_type TEXT NOT NULL CHECK (method_type IN ('qris','va')),
  merchant_order_id TEXT NOT NULL UNIQUE,
  reference TEXT,
  amount INTEGER NOT NULL,
  va_number TEXT,
  qr_string TEXT,
  payment_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS chat_sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  intent TEXT,
  source TEXT,
  latency_ms INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
`;

const DEFAULT_SETTINGS = {
  store_open: '1',
  cafe_name: 'NANAKOE Cafe & Pastry',
  tagline: 'Healthy vibes. Tasty life. No MSG.',
  address: 'Puri Indah Ketintang, SOHO 12, Jl. Ketintang Madya No.144, Surabaya',
  hours_text: 'Setiap hari · 09.00–20.00 WIB',
  open_days: '0,1,2,3,4,5,6',
  open_time: '09:00',
  close_time: '20:00',
  whatsapp: process.env.CAFE_WHATSAPP || '6281234567890',
  instagram: '@nanakoe_surabaya',
  halal: 'Halal Indonesia ID35410024842030725',
  logo_id: '', logo_source_id: '', logo_crop: '',
  hero_id: '', hero_source_id: '', hero_crop: '',
};

/* ---------- helper query ---------- */
const norm = (v) => (typeof v === 'bigint' ? Number(v) : v);
const toObj = (row, columns) => Object.fromEntries(columns.map((c) => [c, norm(row[c])]));
async function all(sql, args = []) { const r = await client.execute({ sql, args }); return r.rows.map((row) => toObj(row, r.columns)); }
async function get(sql, args = []) { return (await all(sql, args))[0] || null; }
async function run(sql, args = []) { const r = await client.execute({ sql, args }); return { changes: r.rowsAffected, id: norm(r.lastInsertRowid) }; }
/** Transaksi: fn menerima objek {all,get,run}; commit jika sukses, rollback jika error. */
async function tx(fn) {
  const t = await client.transaction('write');
  const h = {
    all: async (sql, args = []) => { const r = await t.execute({ sql, args }); return r.rows.map((row) => toObj(row, r.columns)); },
    get: async (sql, args = []) => (await h.all(sql, args))[0] || null,
    run: async (sql, args = []) => { const r = await t.execute({ sql, args }); return { changes: r.rowsAffected, id: norm(r.lastInsertRowid) }; },
  };
  try { const out = await fn(h); await t.commit(); return out; } catch (e) { await t.rollback(); throw e; } finally { t.close(); }
}

async function migrate() {
  await client.execute('PRAGMA foreign_keys = ON');
  await client.executeMultiple(SCHEMA);
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) await run('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)', [k, v]);
}

async function getSettings() {
  const rows = await all('SELECT key, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
const setSetting = (k, v) => run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [k, String(v)]);

module.exports = { client, all, get, run, tx, migrate, getSettings, setSetting };
