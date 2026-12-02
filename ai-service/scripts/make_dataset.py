"""
Membuat dataset intent pertanyaan pelanggan NANAKOE.

PENTING (label data): dataset LATIH ini SINTETIS — dibuat tim dari template kalimat + nama menu asli
NANAKOE (knowledge_base.json dari tim Data Science), karena cafe belum memiliki arsip chat pelanggan.
Dataset UJI (data/intent_test_manual.csv) ditulis manual dengan gaya kalimat berbeda dan TIDAK
dibuat dari template, agar evaluasi tidak bocor.

Jalankan: python scripts/make_dataset.py
"""
import csv
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
random.seed(42)
kb = json.loads((ROOT / "data" / "knowledge_base.json").read_text(encoding="utf-8"))
MENU = [m["nama"] for m in kb["menu"]]
KAT = [k["label"] for k in kb["kategori"] if k["kelompok"] != "tambahan"]
ADDON = [a["nama"] for a in kb["add_on"]]

T = {
    "tanya_produk": [
        "berapa harga {m}", "{m} harganya berapa", "harga {m} brp kak", "{m} ada rasa apa aja", "{m} bisa panas?",
        "{m} ada yang dingin ga", "menu {k} apa saja", "isi menu {k} apa aja kak", "ada menu pedas?", "rekomendasi minuman segar dong",
        "makanan di bawah 30 ribu apa", "yang paling enak apa ya", "ada kopi apa aja", "{m} itu apa sih", "minuman non kopi ada?",
        "menu buat rame-rame apa", "add on nya apa saja", "bisa tambah {a}?", "{a} harganya berapa", "ada makanan berat yang murah?",
        "rekomendasi kopi manis", "ada teh apa aja", "{m} pakai apa aja", "menu andalan apa", "saya mau yang ada ayamnya, apa ya",
        "{m} enak ga", "ada minuman yang ga terlalu manis?", "bedanya {m} sama {m2} apa", "menu paling murah apa", "ada snack apa aja",
    ],
    "info_cafe": [
        "alamatnya di mana", "lokasi cafenya dimana kak", "jam buka cafe kapan", "buka hari minggu ga", "tutup jam berapa",
        "sudah halal belum", "ada sertifikat halal?", "ig nya apa", "instagram cafe apa", "bisa delivery?", "ongkirnya berapa",
        "bayar bisa pakai apa", "bisa bayar qris?", "bisa transfer va?", "ada ruang meeting?", "bisa buat acara kantor?",
        "ada wifi ga", "parkirnya luas?", "pakai msg ga", "nomor whatsapp cafe berapa", "cafe deket mana", "bisa wfa di sana?",
        "buka sekarang ga", "ada gofood?", "cafe ini di surabaya mana",
    ],
    "pemesanan": [
        "mau pesan {m}", "cara order gimana", "pesanan saya kok belum diproses", "bisa pre order?", "gimana cara bayar pesanan saya",
        "pesan 2 {m} ya", "tolong pesankan {m}", "mau order buat besok", "status pesanan saya gimana", "mau batalin pesanan",
        "refund gimana caranya", "bisa ambil sendiri?", "pesanan saya sudah siap belum", "bisa pesan lewat chat ini?", "mau checkout",
        "saya sudah bayar tapi belum masuk", "pesan untuk 10 orang bisa?", "bisa ganti jam ambil?", "cara pakai website ini gimana",
    ],
    "keluhan": [
        "pesanan saya salah", "makanannya dingin", "kurirnya lama banget", "kecewa sama pelayanannya", "rasanya beda dari biasanya",
        "kok mahal banget", "pesanan belum sampai dari tadi", "uang saya belum dikembalikan", "{m} nya kurang enak", "porsinya sedikit",
        "minumannya tumpah", "pelayanannya jutek", "saya dapat menu yang salah", "nunggunya lama sekali", "aplikasinya error terus",
        "kok pesanan saya dibatalkan", "{m} saya basi", "kecewa banget hari ini",
    ],
    "sapaan": [
        "halo", "hai kak", "selamat pagi", "selamat siang", "selamat malam", "terima kasih", "makasih ya", "permisi", "hallo admin",
        "oke siap", "thanks", "halo nanakoe", "met sore", "assalamualaikum", "pagi kak",
    ],
    "di_luar_konteks": [
        "siapa presiden indonesia", "resep rendang gimana", "cuaca hari ini gimana", "bikinin puisi dong", "rekomendasi film bagus",
        "harga bitcoin berapa", "cara coding python", "berapa 2 tambah 2", "cafe lain yang murah di surabaya", "jelaskan teori relativitas",
        "kerjain pr matematika saya", "siapa pemenang piala dunia", "buatkan caption instagram", "jam berapa sekarang di jepang",
        "apa itu machine learning", "cara bikin kopi di rumah", "berita hari ini apa", "translate ke bahasa inggris dong",
        "rekomendasi hp murah", "kamu pakai model ai apa",
    ],
}
GAYA = [lambda s: s, lambda s: s + "?", lambda s: "kak " + s, lambda s: s + " dong", lambda s: s.capitalize(), lambda s: "min, " + s, lambda s: s.replace("berapa", "brp")]
TARGET = {"tanya_produk": 70, "info_cafe": 50, "pemesanan": 45, "keluhan": 40, "sapaan": 30, "di_luar_konteks": 45}

rows, seen = [], set()
for intent, temps in T.items():
    tries = 0
    while sum(1 for r in rows if r[1] == intent) < TARGET[intent] and tries < 5000:
        tries += 1
        m, m2 = random.sample(MENU, 2)
        s = random.choice(temps).format(m=m.lower(), m2=m2.lower(), k=random.choice(KAT).lower(), a=random.choice(ADDON).lower())
        s = random.choice(GAYA)(s)
        if s.lower() not in seen:
            seen.add(s.lower())
            rows.append((s, intent))

out = ROOT / "data" / "intent_train_synthetic.csv"
with out.open("w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["text", "intent"])
    w.writerows(rows)
print(f"{len(rows)} contoh sintetis → {out.relative_to(ROOT)}")
