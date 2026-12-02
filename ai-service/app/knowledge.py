"""
Basis pengetahuan chatbot + retrieval (RAG ringan: TF-IDF + cosine similarity).

Sumber data:
1. Katalog live dari backend (CATALOG_URL) → harga/ketersediaan selalu sama dengan website.
2. Jika backend tidak bisa diakses → data/knowledge_base.json dari tim Data Science.
"""
from __future__ import annotations

import json
import os
import re
import time
from dataclasses import dataclass, field
from pathlib import Path

import httpx
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .preprocess import normalize

ROOT = Path(__file__).resolve().parents[1]
KB_FILE = ROOT / "data" / "knowledge_base.json"
CATALOG_URL = os.getenv("CATALOG_URL", "")  # contoh: http://localhost:4000/api/v1/catalog
CACHE_SECONDS = int(os.getenv("CATALOG_CACHE_SECONDS", "60"))


def rupiah(n: int) -> str:
    return "Rp " + f"{int(n):,}".replace(",", ".")


@dataclass
class Item:
    id: str
    nama: str
    kategori: str
    kelompok: str
    harga: int
    deskripsi: str = ""
    varian: list[str] = field(default_factory=list)
    penyajian: list[str] = field(default_factory=list)
    tag: list[str] = field(default_factory=list)
    tersedia: bool = True

    def describe(self) -> str:
        bagian = [f"{self.nama} ({self.kategori}) — {rupiah(self.harga)}"]
        if self.deskripsi:
            bagian.append(self.deskripsi)
        if self.varian:
            bagian.append("pilihan: " + ", ".join(self.varian))
        if self.penyajian:
            bagian.append("tersedia " + " & ".join(self.penyajian))
        if not self.tersedia:
            bagian.append("SEDANG HABIS")
        return "; ".join(bagian)


@dataclass
class Knowledge:
    cafe: dict
    items: list[Item]
    addons: list[dict]
    source: str
    docs: list[str] = field(default_factory=list)
    doc_ids: list[str] = field(default_factory=list)

    def __post_init__(self):
        self.docs, self.doc_ids = [], []
        for it in self.items:
            self.docs.append(normalize(f"{it.nama} {it.kategori} {it.deskripsi} {' '.join(it.varian)} {' '.join(it.tag).replace('_', ' ')}"))
            self.doc_ids.append(f"menu:{it.id}")
        for a in self.addons:
            self.docs.append(normalize(f"add on tambahan {a['nama']}"))
            self.doc_ids.append(f"addon:{a['nama']}")
        for key, text in self.info_docs().items():
            self.docs.append(normalize(text))
            self.doc_ids.append(f"info:{key}")
        self.vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), sublinear_tf=True).fit(self.docs)
        self.matrix = self.vec.transform(self.docs)

    def info_docs(self) -> dict:
        c = self.cafe
        return {
            "alamat": f"alamat lokasi cafe di mana {c.get('alamat', '')}",
            "jam": f"jam buka tutup operasional hari {c.get('jam_buka', '')}",
            "halal": f"halal sertifikat msg {c.get('sertifikat_halal', '')} {c.get('tagline', '')}",
            "instagram": f"instagram ig media sosial {c.get('instagram', '')}",
            "delivery": "delivery antar kurir ongkir cod whatsapp " + c.get("delivery", ""),
            "pembayaran": "bayar pembayaran qris virtual account va transfer " + c.get("pembayaran", ""),
            "fasilitas": "fasilitas meeting room ruang rapat acara kantor wfa kerja " + ", ".join(c.get("fasilitas", [])),
            "pemesanan": "cara pesan order website keranjang pickup ambil sendiri",
        }

    def search(self, query: str, k: int = 5) -> list[tuple[str, float]]:
        sims = cosine_similarity(self.vec.transform([normalize(query)]), self.matrix)[0]
        best = sims.argsort()[::-1][:k]
        return [(self.doc_ids[i], float(sims[i])) for i in best]

    def item(self, doc_id: str) -> Item | None:
        return next((it for it in self.items if f"menu:{it.id}" == doc_id), None)

    GENERIC = {"coffee", "rice", "nasi", "ayam", "chicken", "fresh", "premium", "kopi", "tea", "crispy", "original", "khas", "with", "dengan", "soup"}

    def mentioned_items(self, query: str) -> list[Item]:
        """Menu yang disebut pelanggan. Nama lengkap diutamakan; jika tidak ada, cocokkan kata khas nama menu."""
        q = f" {normalize(query)} "
        brand = normalize(self.cafe.get("nama", "nanakoe")).split()[0]

        def ok(it: Item) -> bool:
            # "Nanakoe" juga nama cafe → dianggap menu hanya jika ada petunjuk minuman
            return normalize(it.nama) != brand or any(w in q for w in (" klepon ", " signature ", " minuman nanakoe ", " es nanakoe "))

        found = [it for it in self.items if f" {normalize(it.nama)} " in q and ok(it)]
        if found:
            return found
        best, score = [], 0
        for it in self.items:
            kata = [w for w in normalize(it.nama).split() if len(w) > 3 and w not in self.GENERIC]
            hit = sum(1 for w in kata if f" {w} " in q)
            if hit and ok(it):
                if hit > score:
                    best, score = [it], hit
                elif hit == score:
                    best.append(it)
        return best if len(best) <= 3 else []


def _from_kb_file() -> Knowledge:
    kb = json.loads(KB_FILE.read_text(encoding="utf-8"))
    c = kb["cafe"]
    cafe = {"nama": c["nama"], "alamat": c["alamat"], "instagram": c["instagram"], "sertifikat_halal": c["sertifikat_halal"], "tagline": c["tagline"],
            "jam_buka": c["jam_buka"], "delivery": c["kanal_pemesanan"]["delivery"], "pembayaran": c["kanal_pemesanan"]["website"],
            "pembatalan": c["pembatalan"], "fasilitas": c.get("fasilitas", []), "whatsapp": c.get("whatsapp", ""), "buka_sekarang": None}
    items = [Item(m["id"], m["nama"], m["kategori"], m["kelompok"], m["harga"], m.get("deskripsi") or "", m.get("varian", []), m.get("penyajian") or [], m.get("tag", []), m.get("tersedia", True)) for m in kb["menu"]]
    addons = [{"nama": a["nama"], "harga": a["harga"], "untuk": a["berlaku_untuk"]} for a in kb["add_on"]]
    return Knowledge(cafe, items, addons, "file")


def _from_catalog(data: dict, base: Knowledge) -> Knowledge:
    s = data["settings"]
    cafe = dict(base.cafe)
    cafe.update({"nama": s["cafe_name"], "alamat": s["address"], "instagram": s["instagram"], "sertifikat_halal": s.get("halal", ""), "tagline": s.get("tagline", ""),
                 "jam_buka": s["hours_text"], "whatsapp": s["whatsapp"], "buka_sekarang": s["store_open"]})
    items = []
    for p in data["products"]:
        pen = [x for x, ok in (("panas", p["serve_hot"]), ("dingin", p["serve_cold"])) if ok]
        items.append(Item(p["slug"], p["name"], p["category_label"], p["kelompok"], p["price"], p["description"], [v["label"] for v in p["variants"]], pen, p.get("tags", []), p["is_available"]))
    addons = [{"nama": a["name"], "harga": a["price"], "untuk": a["applies_to"]} for a in data["addons"] if a["is_available"]]
    return Knowledge(cafe, items, addons, "catalog")


_cache: dict = {"kb": None, "at": 0.0}


def get_knowledge() -> Knowledge:
    now = time.time()
    if _cache["kb"] is not None and now - _cache["at"] < CACHE_SECONDS:
        return _cache["kb"]
    base = _cache["kb"] if _cache["kb"] is not None and _cache["kb"].source == "file" else _from_kb_file()
    kb = base
    if CATALOG_URL:
        try:
            r = httpx.get(CATALOG_URL, timeout=5)
            r.raise_for_status()
            kb = _from_catalog(r.json()["data"], base)
        except Exception:  # backend tidak bisa diakses → tetap jalan dengan file DS
            kb = base
    _cache.update(kb=kb, at=now)
    return kb


PRICE_RE = re.compile(r"(?:di ?bawah|kurang dari|maksimal|max|budget|<)\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(ribu|rb|k)?", re.I)


def price_limit(text: str) -> int | None:
    """'di bawah 30 ribu' / 'budget 25rb' / 'maksimal Rp 30.000' -> 30000"""
    m = PRICE_RE.search(text.lower())
    if not m:
        return None
    num = m.group(1)
    if re.fullmatch(r"\d{1,3}(\.\d{3})+", num):
        num = num.replace(".", "")
    n = float(num.replace(",", "."))
    return int(n * 1000) if (m.group(2) or n < 1000) else int(n)
