# Kontrak API NANAKOE (`/api/v1`)

**Aturan umum**
- Semua request yang mengubah data (POST/PUT/PATCH/DELETE) wajib header `X-Requested-With: nanakoe` (perlindungan CSRF). Pengecualian: callback Duitku.
- Login memakai cookie `nk_sid` (httpOnly, SameSite=Lax). Axios di frontend sudah memakai `withCredentials`.
- Respons sukses: `{ "data": ... }`. Respons gagal: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": { "field": "pesan" } } }`.
- Harga selalu dihitung server; harga yang dikirim klien diabaikan.

## Publik
| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` (tanpa prefix) | Cek hidup |
| POST | `/auth/register` | `name, email, phone, password` |
| POST | `/auth/login` | `email, password` → set cookie |
| POST | `/auth/logout` | Hapus sesi |
| GET | `/auth/me` | User saat ini atau `null` |
| GET | `/catalog` | Kategori, produk (varian, panas/dingin, add-on), pengaturan toko, status buka |
| GET | `/slots` | Tanggal & jam yang masih tersedia (WIB), sesuai hari & jam buka |
| GET | `/media/:id` | Gambar dari database (cache panjang) |

## Pelanggan (login)
| Method | Path | Keterangan |
|---|---|---|
| POST | `/orders/quote` | Hitung total tanpa membuat pesanan |
| POST | `/orders` | Buat pesanan: `items[{product_id, qty, variant_id?, temperature?, addon_ids[]}]`, `name`, `phone`, `method` (pickup/delivery), `address` (wajib jika delivery, min 10 karakter), `date` (YYYY-MM-DD), `time` (HH:MM), `note?` |
| GET | `/orders` | Riwayat pesanan saya |
| GET | `/orders/:code` | Detail + riwayat status + pembayaran |
| POST | `/orders/:code/cancel` | Batal (sebelum dibayar) |
| POST | `/orders/:code/feedback` | `rating 1–5, comment?` (setelah selesai) |
| GET | `/payments/methods` | Daftar metode (QRIS/VA) |
| POST | `/orders/:code/payments` | Buat tagihan Duitku: `method_code` |
| POST | `/orders/:code/payments/check` | Cek status ke Duitku |
| POST | `/orders/:code/payments/simulate` | Hanya mode simulator (ditolak di produksi) |
| POST | `/chat` | `message, session_id?` → jawaban asisten |
| GET | `/chat/:id` | Riwayat sesi chat |

## Callback
| Method | Path | Keterangan |
|---|---|---|
| POST | `/payments/duitku/callback` | form-urlencoded dari Duitku; signature MD5 diverifikasi, status dicek ulang, nominal dicocokkan |

## Pengelola (role admin)
| Method | Path | Keterangan |
|---|---|---|
| GET | `/admin/orders?status=&q=&period=today\|all` | Daftar pesanan |
| GET | `/admin/orders/summary` | Ringkasan + pesanan terbaru (untuk notifikasi) |
| GET | `/admin/orders/:code` | Detail |
| POST | `/admin/orders/:code/status` | `next`: diproses / siap / selesai / dibatalkan, `reason` (wajib saat dibatalkan: Menu habis / Cafe tutup mendadak / Lainnya), `reason_text?`, `mark_sold_out?` |
| POST | `/admin/orders/:code/refund` | Tandai refund sudah dilakukan |
| PUT | `/admin/store` | `open: true/false` |
| GET/PUT | `/admin/settings` | Profil cafe, jam & hari buka, kontak |
| POST/DELETE | `/admin/settings/image/:slot` | `slot` = `logo` / `hero`; multipart `image`, `source`, `crop`, `width`, `height` |
| GET/POST | `/admin/products` | Daftar / tambah produk |
| PUT/DELETE | `/admin/products/:id` | Ubah / hapus (pesanan lama tetap aman) |
| PATCH | `/admin/products/:id/availability` | Tersedia / habis |
| POST/DELETE | `/admin/products/:id/image` | Foto produk (sama dengan slot di atas) |
| GET/POST/PUT/DELETE | `/admin/addons[/:id]` | Add-on (`applies_to`: makanan/kopi) |
| GET | `/admin/feedback` | Ulasan + rata-rata |
| GET | `/admin/insights?days=7\|30\|90` | Insight Data Science |

Unggahan gambar: foto hasil edit maks 2 MB, foto asli maks 6 MB (editor otomatis memperkecil foto asli ke sisi 2000px), hanya JPEG/PNG/WebP (dicek dari isi file, bukan nama). `crop` = JSON `{x, y, zoom, aspect, area}` agar bisa diedit ulang.
