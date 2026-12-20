# NANAKOE Cafe & Pastry — Website Pemesanan

Capstone Asah 2026 · Tim A26-CS223. Website pemesanan milik cafe sendiri agar tidak bergantung pada platform pihak ketiga (komisi ±20% per pesanan menurut narasumber).

| Folder | Isi | Teknologi |
|---|---|---|
| `frontend/` | Website pelanggan + dashboard pengelola | React 19, Vite 8, Tailwind CSS v4, Axios, React Router 7 |
| `backend/` | REST API `/api/v1`, pembayaran Duitku, foto di database | Node.js, Express 5, Joi, libSQL (SQLite lokal / Turso online) |
| `ai-service/` | Chatbot: klasifikasi intent + retrieval menu (+ Gemini opsional) | Python, FastAPI, scikit-learn |
| `data-science/` | Data menu bersih, notebook analisis, temuan | Python, pandas, Jupyter |
| `docs/` | Dokumentasi API, panduan Claude Code | — |

---

## 1. Prasyarat

```bash
node -v      # wajib >= 22.12 (Vite 8). Jika kurang: brew install node@22
python3 -V   # 3.10 ke atas
```

## 2. Menjalankan di laptop (3 terminal)

### Terminal 1 — Backend (port 4000)
```bash
cd backend
npm install
cp .env.example .env          # lalu buka .env, ganti ADMIN_PASSWORD
npm run seed                  # buat tabel + 49 menu + 9 add-on + akun pengelola
npm run dev                   # http://localhost:4000/health → {"status":"ok"}
npm test                      # opsional: 14 tes API
```
`npm run seed` aman diulang (tidak menduplikasi menu). Untuk mulai dari nol: hapus `backend/data/nanakoe.db`, lalu seed lagi.

### Terminal 2 — AI service (port 8000)
```bash
cd ai-service
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
python scripts/train_intent.py          # latih & bandingkan 3 model → models/intent_model.joblib
uvicorn app.main:app --port 8000 --env-file .env
# cek: http://localhost:8000/health → "kb_source":"catalog" berarti menu diambil dari backend
pytest                                   # opsional: 8 tes
```
Jalankan backend lebih dulu. Jika AI service mati, website tetap jalan; chatbot menampilkan pesan "asisten sedang tidak tersedia".

### Terminal 3 — Frontend (port 5173)
```bash
cd frontend
npm install
npm run dev                   # buka http://localhost:5173
```
Vite meneruskan `/api` ke `localhost:4000`, jadi `VITE_API_URL` tidak perlu diisi.

### Login
- Pelanggan: daftar di `/daftar`.
- Pengelola: `/pengelola/masuk` dengan `ADMIN_EMAIL` / `ADMIN_PASSWORD` dari `.env`.

## 3. Setelah pertama jalan — isi konten di dashboard

1. **Pengaturan** → unggah logo (bingkai bulat) & foto beranda (bingkai 5:4). File dari desain tim: `NANAKOE Surabaya Cafe Badge 1.png` untuk logo dan `hero-1.png` untuk beranda. Keduanya PNG transparan; transparansinya tetap terjaga. Untuk logo & hero, zoom boleh di bawah 100% agar gambar utuh muat. Cek juga alamat, nomor WhatsApp, dan jam buka (bawaan: **setiap hari 09.00–20.00 WIB**).
2. **Katalog Produk** → klik ikon kamera tiap menu → pilih foto → atur dengan **zoom in / zoom out / geser kiri-kanan-atas-bawah** (tombol, seret, atau scroll) → **Simpan foto**. Foto hasil potong, foto asli, dan posisi tersimpan di **database** (tabel `media`), jadi bisa diatur ulang kapan saja tanpa unggah ulang.
3. **Katalog Produk → Ubah** → isi deskripsi menu yang masih "Belum ada deskripsi" (33 menu minuman dari data asli memang tanpa deskripsi; sengaja tidak dikarang).

Semua foto awalnya kosong; website menampilkan inisial menu sebagai pengganti.

### Desain
Tampilan mengikuti prototipe tim (`syifasalsabilaac/nanakoe-cafe-prototype`): judul **NanaKoe** dengan font Berkshire Swash berwarna pink #DB6488, teks **Bhavuka** (SIL OFL, sudah dikecilkan ke `frontend/public/fonts/bhavuka-latin.woff2`), hijau #3D6B4F / #315640 / #1E3328, latar #FFF9F9, navbar dengan garis hijau 3px, status bar hijau (buka) / kuning (tutup), dan tombol **Beli** yang berubah jadi tombol − jumlah +. Status Buka/Tutup dihitung server memakai jam WIB plus tombol buka/tutup pengelola, bukan jam di HP pelanggan.

## 4. Alur yang bisa didemokan

Pelanggan: pilih menu (varian/rasa wajib, panas/dingin, add-on) → keranjang → Pickup atau Delivery (ongkir COD, konfirmasi lewat WhatsApp) → pilih jadwal → bayar QRIS / Virtual Account (batas 15 menit) → status pesanan otomatis diperbarui → struk digital → beri ulasan.

Pengelola: notifikasi pesanan baru (bunyi + badge + toast, diperbarui tiap 10 detik) → proses → siap/antar kurir → selesai; batalkan + tandai refund (refund dilakukan di luar sistem via WhatsApp); buka/tutup toko; tandai menu habis; insight bisnis.

Mode `PAYMENT_PROVIDER=simulator` menampilkan tombol **"Simulasikan pembayaran berhasil"** untuk demo tanpa uang sungguhan.

## 5. Mengaktifkan Duitku (sandbox dulu)

1. Daftar di dashboard **sandbox** Duitku → buat proyek → catat **Merchant Code** & **API Key**.
2. Di `backend/.env`:
   ```
   PAYMENT_PROVIDER=duitku
   DUITKU_MERCHANT_CODE=DXXXX
   DUITKU_API_KEY=xxxxxxxx
   DUITKU_SANDBOX=true
   ```
3. **Cocokkan `DUITKU_METHODS`** dengan metode yang aktif di dashboard kalian. Kode bawaan (`SP` QRIS, `BC` BCA, `I1` BNI, `BR` BRI, `M2` Mandiri) diambil dari dokumentasi Duitku dan **perlu dicek ulang** — metode aktif bisa berbeda tiap merchant.
4. **Callback** butuh URL publik. Saat lokal, pakai tunnel (mis. `ngrok http 4000`) lalu set `PUBLIC_API_URL=https://xxxx.ngrok-free.app`. Isi juga URL callback yang sama di pengaturan proyek Duitku: `https://.../api/v1/payments/duitku/callback`.
   Tanpa callback pun status tetap ter-update: halaman bayar mengecek status ke Duitku tiap ±7 detik (`transactionStatus`).
5. Restart backend → buat pesanan → bayar dengan simulator pembayaran milik sandbox Duitku.
6. Produksi: `DUITKU_SANDBOX=false` + kredensial produksi (setelah akun merchant disetujui Duitku).

Keamanan yang sudah diterapkan: signature MD5 callback diverifikasi, status dicek ulang ke Duitku, nominal harus sama persis dengan total pesanan, harga selalu dihitung ulang di server, simulator otomatis ditolak saat `NODE_ENV=production`.

## 6. Deploy online (gratis/murah)

| Bagian | Layanan | Catatan |
|---|---|---|
| Database | **Turso** | `turso db create nanakoe` → `DATABASE_URL=libsql://...`, `DATABASE_AUTH_TOKEN=...` |
| Backend | **Render** (Web Service, root `backend`) | Build `npm install`, Start `npm run seed && npm start`. Env: semua dari `.env.example` + `NODE_ENV=production`, `TRUST_PROXY=true`, `CORS_ORIGINS=https://<situs>.netlify.app`, `PUBLIC_WEB_URL=https://<situs>.netlify.app`, `PUBLIC_API_URL=https://<backend>.onrender.com` |
| AI service | **Render** (root `ai-service`) | Build `pip install -r requirements.txt && python scripts/train_intent.py`, Start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Env: `CATALOG_URL=https://<backend>.onrender.com/api/v1/catalog`, `AI_SERVICE_KEY` (sama dengan backend) |
| Frontend | **Netlify** (base `frontend`) | Build `npm run build`, publish `dist`. **Edit `frontend/public/_redirects`**: ganti `GANTI-URL-BACKEND` dengan URL backend Render. |

`_redirects` membuat `/api/*` diteruskan Netlify ke backend, sehingga cookie login tetap satu domain (lebih aman, tidak perlu `COOKIE_CROSS_SITE`).

Catatan Render gratis: layanan tidur setelah tidak dipakai, request pertama bisa lambat ±30–60 detik. Untuk demo ke penguji, buka website beberapa menit sebelumnya.

## 7. Pemetaan ke checklist peran

> Disusun per fitur. **Cocokkan sendiri butir demi butir dengan screenshot checklist resmi** — nama butir di sini adalah ringkasan, bukan kutipan.

**Full-Stack**
- Frontend React + Tailwind, responsif (diuji 1440px & 390px), komponen reusable → `frontend/src/components/`
- REST API terstruktur, versi `/api/v1`, format error konsisten → `backend/src/routes/`, `docs/API.md`
- Validasi input Joi di server + validasi form di klien → `backend/src/middleware/http.js`, `routes/*.js`
- Autentikasi & otorisasi (pelanggan vs pengelola), sesi cookie httpOnly, bcrypt, CSRF header, rate limit, helmet
- Database relasional (15 tabel) → `backend/src/db.js`
- Integrasi payment gateway Duitku + callback terverifikasi → `backend/src/payment/index.js`
- Unggah & edit gambar (zoom/geser) disimpan di DB → `frontend/src/components/ImageEditor.jsx`, tabel `media`
- Notifikasi pesanan baru, toggle toko, refund flow, struk digital
- Pengujian otomatis: 14 tes API (`backend/tests`)

**Gen AI / AI Engineer**

Pelanggan menanyakan menu melalui WhatsApp dengan istilah yang beragam. Misalnya, “minuman segar non-kopi” membutuhkan rekomendasi, sedangkan “saya kecewa pesanan dibatalkan tanpa kabar” memerlukan penanganan keluhan. Model mengidentifikasi maksud pertanyaan agar asisten dapat memilih alur jawaban dan mengambil informasi dari katalog kafe. Pelanggan tetap membuat pesanan melalui fitur pemesanan website. Model mengidentifikasi maksud pertanyaan agar asisten dapat memilih alur jawaban dan mengambil informasi dari katalog kafe. Pelanggan tetap membuat pesanan melalui fitur pemesanan website.

### Data dan persiapan

Tim Data Science mengolah katalog NANAKOE menjadi [basis pengetahuan](data-science/data/clean/knowledge_base.json) berisi 49 menu utama, varian dan tambahan. [Layanan AI](ai-service/app/knowledge.py) membaca katalog backend melalui `CATALOG_URL` jika tersedia dan menggunakan [salinan data lokal](ai-service/data/knowledge_base.json) sebagai cadangan.

Tim membuat [280 kalimat latih sintetis](ai-service/data/intent_train_synthetic.csv) dari [templat dan nama menu](ai-service/scripts/make_dataset.py). Tim menulis [54 kalimat uji](ai-service/data/intent_test_manual.csv) secara manual. [Normalisasi](ai-service/app/preprocess.py) menyamakan huruf, ejaan dan singkatan, termasuk “30rb” menjadi “30 ribu”. Skrip pelatihan memeriksa kesamaan kalimat setelah normalisasi antara kedua set sebelum membentuk fitur TF-IDF.

| Intent | Latih | Uji |
|---|---:|---:|
| tanya_produk | 70 | 12 |
| info_cafe | 50 | 10 |
| pemesanan | 45 | 8 |
| di_luar_konteks | 45 | 10 |
| keluhan | 40 | 8 |
| sapaan | 30 | 6 |
| **Total** | **280** | **54** |

Kelas terbesar memiliki 70 contoh dan kelas terkecil 30. Regresi logistik dan Linear SVM memakai `class_weight="balanced"` agar contoh dari kelas yang lebih jarang mendapat bobot lebih besar. Validasi silang berstrata menjaga proporsi kelas pada tiap lipatan. Data latih sintetis masih membatasi variasi bahasa yang dipelajari model.

### Perbandingan dan pemilihan model

| Konfigurasi | Akurasi validasi silang | Macro-F1 validasi silang | Akurasi uji | Macro-F1 uji |
|---|---:|---:|---:|---:|
| TF-IDF kata + Logistic Regression | 0,914 | 0,919 | 0,741 | 0,745 |
| TF-IDF karakter + Linear SVM | 0,946 | **0,948** | **0,759** | **0,771** |
| TF-IDF kata + Multinomial Naive Bayes | 0,911 | 0,914 | 0,685 | 0,683 |

Tim memilih Linear SVM berdasarkan macro-F1 tertinggi pada validasi silang lima lipatan di data latih. Macro-F1 memberi bobot yang sama pada setiap kelas. Tim menggunakan data uji manual untuk mengukur kemampuan klasifikasi pada kalimat baru. Kelas keluhan mencatat F1 terendah, yaitu 0,545. Lihat [skrip pelatihan](ai-service/scripts/train_intent.py) dan [laporan per kelas](ai-service/reports/model_comparison.md).

### Cara kerja dan evaluasi chatbot

[Mesin jawaban](ai-service/app/engine.py) menggabungkan prediksi intent dengan aturan dan pencarian TF-IDF berdasarkan cosine similarity. Sistem menangani sapaan, pemesanan, keluhan dan pertanyaan di luar konteks dengan aturan. Untuk pertanyaan produk atau informasi kafe, Gemini dapat menyusun jawaban menggunakan data menu, instruksi terstruktur dan tiga contoh percakapan. Saat panggilan Gemini gagal, asisten menggunakan jawaban cadangan dari data kafe.

[Evaluasi otomatis](ai-service/scripts/evaluate_chatbot.py) memakai [pertanyaan dari tim Data Science](data-science/data/clean/chatbot_questions_split.csv) yang juga tersedia di [folder AI](ai-service/data/chatbot_questions_split.csv). Pada mode fallback, jawaban memenuhi kunci untuk 9 dari 9 pertanyaan uji dan 23 dari 23 pertanyaan pengembangan yang dapat dinilai. Dua pertanyaan di tiap set tanpa kunci memerlukan pemeriksaan manual. Dari [12 pertanyaan di luar konteks](ai-service/data/out_of_context_test.csv), chatbot menolak 9 (75%). Tiga pertanyaan masih memicu rekomendasi menu yang tidak relevan. Tim memakai [set pengembangan terpisah](ai-service/data/out_of_context_dev.csv) untuk memperbaiki aturan. [Laporan chatbot](ai-service/reports/chatbot_evaluation.md) hanya memuat hasil kuantitatif fallback.

### Integrasi dan cara memeriksa

[Antarmuka](frontend/src/components/ChatWidget.jsx) memanggil `POST /api/v1/chat`. [Backend Express](backend/src/routes/chat.js) meneruskan pesan ke `POST /v1/chat` di [FastAPI](ai-service/app/main.py). Respons menyertakan `source` yang membedakan `rule`, `fallback` dan `gemini`. Backend menyimpan sumber jawaban dan intent di tabel `chat_messages`. Backend mengembalikan 503 dengan pesan untuk pelanggan jika layanan AI tidak dapat dijangkau.

Saat layanan lokal berjalan, buka [Swagger UI](http://localhost:8000/docs) atau [OpenAPI](http://localhost:8000/openapi.json). Gunakan `GET /health` untuk memeriksa status, `POST /v1/intent` untuk prediksi kelas, dan `POST /v1/chat` untuk jawaban. Contoh isi permintaan chat adalah `{"message":"Minuman segar non-kopi"}`. Nilai `gemini` pada health menunjukkan ketersediaan konfigurasi. Periksa `source` pada respons untuk mengetahui jalur yang benar-benar menjawab.

Dari folder `ai-service` setelah instalasi dependensi, jalankan perintah berikut untuk mereproduksi pelatihan, pengujian dan evaluasi. Pelatihan serta evaluasi menulis ulang model dan laporan di salinan kerja. Untuk mengulang evaluasi fallback saja, gunakan lingkungan tanpa GEMINI_API_KEY.

```sh
python scripts/train_intent.py
python -m pytest -q
python scripts/evaluate_chatbot.py
```

### Sumber API dan pustaka

- [Gemini API](https://ai.google.dev/gemini-api/docs) untuk penyusunan jawaban generatif.
- [FastAPI](https://fastapi.tiangolo.com/), [Uvicorn](https://www.uvicorn.org/) dan [Pydantic](https://docs.pydantic.dev/) untuk layanan REST dan validasi data.
- [scikit-learn](https://scikit-learn.org/) dan [joblib](https://joblib.readthedocs.io/) untuk TF-IDF, klasifikasi, evaluasi dan penyimpanan model.
- [HTTPX](https://www.python-httpx.org/) untuk permintaan katalog dan Gemini, serta [pytest](https://docs.pytest.org/) untuk [tes API](ai-service/tests/test_api.py).
- [Daftar dependensi](ai-service/requirements.txt) dan [kontrak API aplikasi](docs/API.md).

**Data Science**
- Pembersihan data menu dari PDF → `data-science/data/clean/`
- Notebook analisis + temuan → `data-science/notebooks/`, `data-science/reports/temuan.md`
- Insight bisnis di dashboard (menu terlaris, jam ramai, pickup vs delivery, estimasi komisi yang tidak terpotong, paket hemat, pertanyaan chatbot) → `backend/src/routes/admin.js` (`/admin/insights`), `frontend/src/pages/admin/AdminMisc.jsx`

## 8. Keterbatasan (jujur)

- **Kode metode Duitku & nama model Gemini perlu dicek ulang** di dokumentasi/dashboard resmi saat implementasi; keduanya bisa berubah.
- Adapter Duitku sudah diuji terhadap respons tiruan (signature, URL, jumlah item = total), **belum** diuji ke server sandbox Duitku sungguhan (butuh kredensial kalian).
- Mode Gemini belum dievaluasi karena tidak ada API key saat pengembangan; angka evaluasi yang ada adalah mode fallback (uji 9/9, dev 23/23, pertanyaan luar konteks baru 9/12).
- Data latih intent sebagian besar sintetis (280 contoh) + 54 contoh manual; akurasi di dunia nyata perlu dipantau dari log `chat_messages`.
- Estimasi komisi memakai asumsi 20% (pernyataan narasumber) dan biaya gateway 0,7% (asumsi; cek tarif Duitku per metode).
- Peran owner vs kasir belum dipisah (masih satu peran "pengelola"), sesuai keputusan yang masih menunggu.
- Notifikasi memakai polling (10 detik), bukan push real-time; cukup untuk skala satu cafe.
- Foto di database cocok untuk ±50 menu; untuk ratusan foto, pindahkan ke object storage.

## 9. Mengembangkan lebih lanjut dengan Claude Code

Lihat `docs/CLAUDE_CODE.md` (instalasi modern-web-guidance & ui-ux-pro-max + prompt siap pakai).
