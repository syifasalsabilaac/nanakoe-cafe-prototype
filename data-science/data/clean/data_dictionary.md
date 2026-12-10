# Kamus Data — NANAKOE

Dibuat otomatis oleh pipeline (2026-11-22).

| File | Kolom | Tipe | Arti | Contoh |
|---|---|---|---|---|
| menu_clean.csv | id | teks | Slug unik dari nama menu | nasi-rendang-khas-pariaman |
| menu_clean.csv | nama | teks | Nama menu baku (ejaan sudah dikoreksi, lihat koreksi_nama) | Nasi Rendang Khas Pariaman |
| menu_clean.csv | kategori / kategori_label | teks | Slug & label kategori sesuai menu cafe | main-course / Main Course |
| menu_clean.csv | kelompok | teks | makanan / minuman | makanan |
| menu_clean.csv | urutan_kategori | angka | Urutan tampil kategori di website | 1 |
| menu_clean.csv | harga | angka (rupiah) | Harga dalam rupiah penuh ("44,5" di menu = 44500) | 44500 |
| menu_clean.csv | deskripsi | teks | Deskripsi dari menu; kosong jika cafe tidak menulis deskripsi (tidak dikarang) | Rendang kaya rempah autentik khas Pariaman |
| menu_clean.csv | deskripsi_tersedia | boolean | False = perlu minta deskripsi ke cafe | True |
| menu_clean.csv | jumlah_varian | angka | Banyaknya pilihan rasa/saus (detail di menu_variants.csv) | 7 |
| menu_clean.csv | bisa_dingin / bisa_panas | boolean / kosong | Penyajian minuman dari ikon menu; kosong untuk makanan | True / False |
| menu_clean.csv | penyajian_dikonfirmasi | boolean | False = minuman tanpa ikon, perlu konfirmasi cafe | True |
| menu_clean.csv | tersedia | boolean | Status stok awal (diubah pengelola di website) | True |
| menu_clean.csv | koreksi_nama / nama_tertulis / harga_tertulis | boolean / teks | Jejak data asli untuk audit koreksi | True / CAPPUCINO / 27,5 |
| menu_tagged.csv | tag_* | boolean | Label untuk rekomendasi chatbot (pedas, ayam, kopi, non_kopi, segar_buah, cocok_sharing, dll.) | tag_pedas=True |
| menu_tagged.csv | rentang_harga | teks | hemat / sedang / premium berdasarkan tertil harga per kelompok | hemat |
| menu_variants.csv | menu_id, jenis_varian, varian, urutan | teks/angka | Satu baris per pilihan varian | mojito-sparkling, rasa, Lychee, 1 |
| addons.csv | id, nama, harga, berlaku_untuk | teks/angka | Item tambahan; berlaku_untuk = makanan / kopi | telur-asin, Telur Asin, 8500, makanan |
| knowledge_base.json | - | JSON | Sumber jawaban chatbot (info cafe + menu + varian + add-on + tag) | - |
| products_seed.json | slug, name, description, price, category, category_label, group, is_available | JSON | Format import ke database website | - |

**Sumber:** menu PDF dari cafe (ditranskripsi manual ke data/raw/menu_raw.csv), Instagram @nanakoe_surabaya, wawancara 26 Okt 2026.
**Batasan:** koreksi ejaan dan minuman tanpa ikon penyajian masih perlu konfirmasi cafe; belum ada data transaksi.
