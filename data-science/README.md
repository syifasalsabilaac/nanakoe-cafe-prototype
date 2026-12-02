# NANAKOE — Data Science (Capstone Asah 2026, A26-CS223)

Pengolahan data menu NANAKOE Cafe & Pastry untuk website dan chatbot Gen AI.
Penanggung jawab: tim Data Science Specialist.

## Struktur
```
data/raw/      data mentah (JANGAN diedit kecuali ada data baru dari cafe)
  menu_raw.csv            transkripsi manual menu PDF, apa adanya (termasuk salah ketik)
  cafe_info.json          info usaha (alamat, halal, delivery, dll.)
  asumsi_biaya.json       asumsi komisi & biaya pembayaran (untuk analisis skenario)
  chatbot_questions.csv   pertanyaan uji chatbot + kata kunci jawaban benar
data/clean/    HASIL pipeline (dibuat otomatis) → ini yang dipakai tim lain
notebooks/nanakoe_data_science.ipynb   seluruh proses + analisis (untuk penilaian)
src/nanakoe_data.py       fungsi gathering → assessing → cleaning → tagging → validasi → export
src/pipeline.py           buat ulang semua output dengan 1 perintah
src/evaluate_chatbot.py   uji ketepatan chatbot lewat website
src/import_to_website.py  import menu bersih ke database website
reports/                  grafik + temuan.md + hasil evaluasi chatbot
```

## Menjalankan di Terminal
```bash
cd nanakoe-data
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

python src/pipeline.py          # membuat semua file di data/clean/ + validasi
jupyter notebook notebooks/nanakoe_data_science.ipynb   # lalu Kernel → Restart & Run All
```
(Bisa juga dibuka di VS Code dengan ekstensi Jupyter, pilih interpreter `.venv`.)

## Menjalankan di Google Colab
Upload folder ini ke GitHub tim, lalu di sel pertama Colab:
```python
!git clone https://github.com/<akun>/<repo>.git
%cd <repo>/nanakoe-data
!pip install -q -r requirements.txt
!python src/pipeline.py
```
Buka `notebooks/nanakoe_data_science.ipynb` dari panel file Colab, lalu Runtime → Run all.

## Kalau menu/harga berubah
1. Ubah `data/raw/menu_raw.csv` (atau `cafe_info.json`).
2. `python src/pipeline.py` → jika ada validasi gagal, pipeline berhenti dan menunjukkan masalahnya.
3. Import ulang ke website (lihat di bawah) dan kirim `knowledge_base.json` terbaru ke tim AI.

## Integrasi
**Website (tim Full-Stack)** — pakai `data/clean/products_seed.json`:
```bash
python src/import_to_website.py --db ../nanakoe-web/data/nanakoe.db            # pratinjau
python src/import_to_website.py --db ../nanakoe-web/data/nanakoe.db --replace --apply
```
Syarat: daftar kategori di website menerima slug `main-course, rice-bowl, snacks, signature,
classic-coffee, alpha-coffee, tea-based, mocktail, misc` (lihat `kategori` di knowledge_base.json).
Jika belum, script berhenti tanpa mengubah data.

**Chatbot (Next-Gen AI Engineer)** — `data/clean/knowledge_base.json` (untuk kode) atau
`knowledge_base.md` (teks ringkas untuk system prompt). Nilai `PERLU_KONFIRMASI` jangan dijawab sebagai fakta.

**Evaluasi chatbot** (setelah chatbot tersambung ke website yang berjalan):
```bash
python src/evaluate_chatbot.py --url http://localhost:3000 --split dev    # saat memperbaiki prompt
python src/evaluate_chatbot.py --url http://localhost:3000 --split test   # nilai akhir
```
Pertanyaan berstatus `review_manual` dinilai penguji di kolom `lulus_manual` (ya/tidak),
lalu jalankan ulang notebook bagian Q3.

## Yang masih perlu dikonfirmasi ke cafe
- Koreksi ejaan: Cappucino→Cappuccino, V60 Coffe→V60 Coffee, Mozarella→Mozzarella, Extra Shoot→Extra Shot.
- Jam buka, nomor WhatsApp, penyajian Mineral Water, deskripsi menu minuman.
- Asumsi biaya di `asumsi_biaya.json` (komisi 20% dari narasumber; biaya payment gateway perlu dicek ke tarif resmi).
