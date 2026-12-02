"""
Import menu bersih ke database website NANAKOE (SQLite, tabel `products`).

Lihat dulu rencananya (tidak mengubah apa pun):
    python src/import_to_website.py --db ../nanakoe-web/data/nanakoe.db

Jalankan sungguhan:
    python src/import_to_website.py --db ../nanakoe-web/data/nanakoe.db --apply

Tambahkan --replace untuk menyembunyikan (soft delete) produk lama yang tidak ada di menu baru,
misalnya data contoh dari "npm run seed".

Catatan untuk tim Full-Stack: kolom `category` di website harus menerima slug kategori dari
data/clean/knowledge_base.json ("main-course", "rice-bowl", "snacks", ...). Jika masih dibatasi
CHECK constraint lama, script ini berhenti dengan pesan yang jelas.
"""
from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SEED = ROOT / "data" / "clean" / "products_seed.json"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--db", required=True, help="path file database website")
    ap.add_argument("--apply", action="store_true", help="benar-benar menulis ke database")
    ap.add_argument("--replace", action="store_true", help="sembunyikan produk lama yang tidak ada di menu baru")
    a = ap.parse_args()

    db_path = Path(a.db)
    if not db_path.exists():
        raise SystemExit(f"Database tidak ditemukan: {db_path}. Jalankan website / npm run seed dulu.")
    seed = json.loads(SEED.read_text(encoding="utf-8"))
    con = sqlite3.connect(db_path)
    con.row_factory = sqlite3.Row
    cols = {r["name"] for r in con.execute("PRAGMA table_info(products)")}
    if not {"name", "description", "price", "category", "is_available", "is_active"} <= cols:
        raise SystemExit(f"Struktur tabel products berbeda dari yang diharapkan: {sorted(cols)}")

    existing = {r["name"].lower(): r for r in con.execute("SELECT * FROM products WHERE is_active = 1")}
    akan_tambah = [p for p in seed if p["name"].lower() not in existing]
    akan_ubah = [p for p in seed if p["name"].lower() in existing]
    nama_baru = {p["name"].lower() for p in seed}
    akan_sembunyi = [r["name"] for k, r in existing.items() if k not in nama_baru] if a.replace else []

    print(f"Tambah: {len(akan_tambah)} | Perbarui: {len(akan_ubah)} | Sembunyikan: {len(akan_sembunyi)}")
    if akan_sembunyi:
        print("  disembunyikan:", ", ".join(akan_sembunyi))
    if not a.apply:
        print("\nMode pratinjau. Tambahkan --apply untuk menulis ke database.")
        return

    try:
        with con:
            for p in akan_tambah:
                con.execute("INSERT INTO products (name, description, price, category, is_available) VALUES (?, ?, ?, ?, ?)",
                            (p["name"], p["description"], p["price"], p["category"], int(p["is_available"])))
            for p in akan_ubah:
                con.execute("UPDATE products SET description=?, price=?, category=?, updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
                            (p["description"], p["price"], p["category"], existing[p["name"].lower()]["id"]))
            for n in akan_sembunyi:
                con.execute("UPDATE products SET is_active = 0 WHERE id = ?", (existing[n.lower()]["id"],))
    except sqlite3.IntegrityError as e:
        raise SystemExit(f"Gagal (tidak ada data yang berubah): {e}\n"
                         "Kemungkinan kategori website masih dibatasi (pastry/cake/minuman). "
                         "Minta tim Full-Stack menyesuaikan daftar kategori sesuai knowledge_base.json.")
    print("✓ Menu berhasil diimpor. Foto produk diunggah lewat halaman Katalog pengelola.")


if __name__ == "__main__":
    main()
