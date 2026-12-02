# Mengembangkan NANAKOE dengan Claude Code

Dua alat bantu yang diminta, sudah dicek dari sumber resminya (November 2026). Keduanya **pihak ketiga** — perintah bisa berubah, jadi cek README masing-masing jika ada error.

## A. Persiapan
Jika Claude Code belum terpasang, ikuti petunjuk instalasi resmi di https://docs.claude.com (Claude Code → Setup).
```bash
cd nanakoe-app
claude          # buka Claude Code di root proyek
```
Jalankan Claude Code dari **root `nanakoe-app`** agar ia melihat ketiga layanan dan README.

## B. modern-web-guidance (Google Chrome, Edge, Firefox, MDN)

Fungsinya: memberi agen panduan API web modern (CSS layout, View Transitions, Popover/dialog, performa INP, aksesibilitas) agar tidak menulis pola lama.

**Cara 1 — wizard (yang Anda sebut):**
```bash
npx modern-web-guidance@latest install
```
Wizard interaktif akan menanyakan agen tujuan → pilih **Claude Code**.

**Cara 2 — plugin Claude Code** (di dalam sesi `claude`):
```
/plugin marketplace add GoogleChrome/modern-web-guidance
/plugin install modern-web-guidance@googlechrome
/reload-plugins
```

**Coba tanpa instal:**
```bash
npx modern-web-guidance@latest legacy-scan frontend/src     # cari pola lama di kode
npx modern-web-guidance@latest search "dialog modal animation"
```

## C. ui-ux-pro-max-skill

Fungsinya: membuat design system (gaya, palet, font, aturan UX) dari jenis produk. Butuh **Python 3** (sudah ada di Mac).

**Cara 1 — plugin** (di dalam sesi `claude`):
```
/plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
/plugin install ui-ux-pro-max@ui-ux-pro-max-skill
```

**Cara 2 — CLI** (dari root proyek):
```bash
npx ui-ux-pro-max-cli init --ai claude
```

Skill aktif **otomatis** saat Anda meminta pekerjaan UI/UX (tidak perlu slash command).

> Catatan: saya hanya bisa membaca ringkasan halaman GitHub-nya (halaman terpotong), jadi perintah bagian C **perlu diverifikasi** di README repo jika gagal.

## D. Prompt siap salin

Tempel satu per satu, review hasilnya sebelum lanjut. Selalu minta tes dijalankan.

**1. Kenalkan proyek (wajib pertama)**
```
Baca README.md, docs/API.md, backend/src/db.js, frontend/src/index.css. Jelaskan singkat arsitektur
proyek ini dan aturan keamanan yang sudah ada (CSRF header, cookie httpOnly, hitung harga di server,
verifikasi signature Duitku). Jangan ubah apa pun dulu.
```

**2. Audit web modern (modern-web-guidance)**
```
Pakai skill modern-web-guidance. Audit frontend/src untuk pola lama yang punya padanan modern
(dialog/modal, animasi, layout, validasi form, aksesibilitas keyboard). Buat daftar temuan dengan
prioritas dan dampaknya. JANGAN ubah kode dulu. Pertahankan React 19 + Tailwind v4 dan dukungan
Safari iOS 16+.
```

**3. Terapkan perbaikan terpilih**
```
Terapkan temuan nomor [isi nomor] saja. Setelah itu jalankan `cd frontend && npm run build`
dan pastikan tidak ada error. Jangan ubah backend dan jangan ubah alur pemesanan/pembayaran.
```

**4. Haluskan desain (ui-ux-pro-max)**
```
Pakai skill ui-ux-pro-max. Produk: website pemesanan cafe & pastry halal di Surabaya
("Healthy vibes. Tasty life. No MSG"). Stack: React + Tailwind v4. PERTAHANKAN token warna di
frontend/src/index.css (hijau #3D6B4F/#315640/#1E3328, pink #DB6488, latar #FFF9F9) dan font Poppins + Berkshire Swash + Bhavuka karena
sudah sesuai desain tim (repo nanakoe-cafe-prototype). Beri rekomendasi perbaikan hierarki visual, spacing, dan state
(kosong/loading/error) untuk halaman Home, Checkout, Pay. Tampilkan dulu rekomendasinya, jangan
langsung ubah.
```

**5. Uji ulang setelah perubahan**
```
Jalankan: cd backend && npm test ; cd ../ai-service && pytest ; cd ../frontend && npm run build.
Lalu cek tampilan di lebar 390px dan 1440px: tidak boleh ada scroll horizontal. Laporkan hasilnya
apa adanya, termasuk yang gagal.
```

**6. Aktifkan Duitku sandbox**
```
Saya sudah punya Merchant Code & API Key sandbox Duitku. Bantu saya mengisi backend/.env
(PAYMENT_PROVIDER=duitku) dan mencocokkan DUITKU_METHODS dengan metode aktif di dashboard saya:
[tempel daftar metode dari dashboard]. Jangan tulis API key ke file selain .env dan jangan commit .env.
```

**Aturan saat memakai Claude Code**
- Jangan minta "rombak semua" sekaligus; satu fitur per prompt.
- Minta ia menjalankan tes setelah tiap perubahan.
- Jangan biarkan ia menghapus validasi Joi, cek signature Duitku, atau pengecekan role admin.
- Commit ke git sebelum perubahan besar agar mudah kembali.
