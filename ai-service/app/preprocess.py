"""Preprocessing teks pertanyaan pelanggan (dipakai saat latih DAN saat inferensi, agar konsisten)."""
import re
import unicodedata

# Normalisasi kata tidak baku/singkatan yang umum di chat pelanggan Indonesia
SLANG = {
    "brp": "berapa", "berapaan": "berapa", "brapa": "berapa", "gk": "tidak", "ga": "tidak", "gak": "tidak", "nggak": "tidak", "enggak": "tidak",
    "tdk": "tidak", "yg": "yang", "dgn": "dengan", "utk": "untuk", "bs": "bisa", "bsa": "bisa", "aja": "saja", "aj": "saja", "kak": "", "min": "",
    "kakak": "", "admin": "", "dong": "", "ya": "", "yah": "", "sih": "", "nih": "", "deh": "", "kah": "", "kok": "", "tolong": "",
    "makasih": "terima kasih", "makasi": "terima kasih", "thanks": "terima kasih", "thx": "terima kasih", "rb": "ribu", "k": "ribu",
    "order": "pesan", "pesen": "pesan", "mesen": "pesan", "ongkos": "ongkir", "ig": "instagram", "wa": "whatsapp", "jg": "juga", "udh": "sudah", "sdh": "sudah",
    "blm": "belum", "lg": "lagi", "gmn": "gimana", "gimana": "bagaimana", "kayak": "seperti", "kyk": "seperti", "pengen": "ingin", "pgn": "ingin", "mau": "ingin",
}

def normalize(text: str) -> str:
    t = unicodedata.normalize("NFKC", str(text)).lower()
    t = re.sub(r"(\d+)\s*(rb|k)\b", r"\1 ribu", t)          # 30rb / 30k -> 30 ribu
    t = re.sub(r"nnk-\w+-\w+", " kodepesanan ", t)          # kode pesanan -> token umum
    t = re.sub(r"[^a-z0-9\s]", " ", t)
    words = [SLANG.get(w, w) for w in t.split()]
    return re.sub(r"\s+", " ", " ".join(w for w in words if w)).strip()
