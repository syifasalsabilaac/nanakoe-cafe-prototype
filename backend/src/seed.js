'use strict';
/**
 * Mengisi database dari hasil tim Data Science (data-science/data/clean/knowledge_base.json):
 * kategori, 49 menu, varian, penyajian panas/dingin, tag, dan add-on. Aman dijalankan ulang.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const db = require('./db');

const KB = process.env.KB_PATH || path.join(__dirname, '..', '..', 'data-science', 'data', 'clean', 'knowledge_base.json');

async function seed({ quiet = false } = {}) {
  const log = (...a) => !quiet && console.log(...a);
  await db.migrate();
  const kb = JSON.parse(fs.readFileSync(KB, 'utf8'));
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  for (const k of kb.kategori.filter((c) => c.kelompok !== 'tambahan')) {
    await db.run('INSERT INTO categories (slug, label, kelompok, sort) VALUES (?, ?, ?, ?) ON CONFLICT(slug) DO UPDATE SET label=excluded.label, kelompok=excluded.kelompok, sort=excluded.sort', [k.slug, k.label, k.kelompok, k.urutan]);
  }
  if ((await db.get('SELECT COUNT(*) c FROM products')).c === 0) {
    for (const [i, m] of kb.menu.entries()) {
      const cat = await db.get('SELECT id FROM categories WHERE label = ?', [m.kategori]);
      const pen = m.penyajian || [];
      const p = await db.run(`INSERT INTO products (slug, name, description, price, category_id, tags, price_band, serve_hot, serve_cold, variant_label, is_available, sort)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m.id, m.nama, m.deskripsi || '', m.harga, cat.id, JSON.stringify(m.tag || []), m.rentang_harga || null, pen.includes('panas') ? 1 : 0, pen.includes('dingin') ? 1 : 0,
          m.varian.length ? (m.kelompok === 'makanan' ? 'Saus' : 'Rasa') : null, m.tersedia ? 1 : 0, i]);
      for (const [j, v] of m.varian.entries()) await db.run('INSERT INTO product_variants (product_id, label, sort) VALUES (?, ?, ?)', [p.id, v, j]);
    }
    log(`✓ ${kb.menu.length} menu NANAKOE ditambahkan dari data tim Data Science.`);
  } else log('• Menu sudah ada, tidak ditambahkan ulang.');
  if ((await db.get('SELECT COUNT(*) c FROM addons')).c === 0) {
    for (const [i, a] of kb.add_on.entries()) await db.run('INSERT INTO addons (name, price, applies_to, sort) VALUES (?, ?, ?, ?)', [a.nama, a.harga, a.berlaku_untuk, i]);
    log(`✓ ${kb.add_on.length} add-on ditambahkan.`);
  }
  if (!(await db.get("SELECT 1 FROM users WHERE role = 'admin'"))) {
    const email = process.env.ADMIN_EMAIL || 'admin@nanakoe.local';
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    await db.run("INSERT INTO users (name, email, phone, password_hash, role) VALUES ('Staf NANAKOE', ?, '6281234567890', ?, 'admin')", [email, await bcrypt.hash(password, 12)]);
    log(`✓ Akun pengelola: ${email} / ${process.env.ADMIN_PASSWORD ? '(password dari ADMIN_PASSWORD)' : password}`);
    if (!process.env.ADMIN_PASSWORD) log('  Simpan password ini — tidak ditampilkan lagi.');
  }
}

if (require.main === module) seed().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
module.exports = { seed };
