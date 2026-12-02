"""
Pipeline data menu NANAKOE Cafe & Pastry (role Data Science Specialist).

Dipakai oleh notebook (agar proses terlihat langkah demi langkah) dan oleh
`python src/pipeline.py` (agar semua output bisa dibuat ulang dengan 1 perintah).

Alur: load_raw -> assess -> clean_menu -> add_tags -> validate -> export
"""
from __future__ import annotations

import json
import re
from datetime import date
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
CLEAN = ROOT / "data" / "clean"

# ---------------------------------------------------------------------------
# Referensi hasil assessing
# ---------------------------------------------------------------------------

# Kategori tertulis di menu -> (slug, label, kelompok, urutan tampil)
KATEGORI = {
    "MAIN COURSE": ("main-course", "Main Course", "makanan", 1),
    "RICE BOWL": ("rice-bowl", "Rice Bowl", "makanan", 2),
    "SNACKS": ("snacks", "Snacks", "makanan", 3),
    "SIGNATURE": ("signature", "Signature", "minuman", 4),
    "CLASSIC COFFEE": ("classic-coffee", "Classic Coffee", "minuman", 5),
    "ALPHA COFFEE": ("alpha-coffee", "Alpha Coffee", "minuman", 6),
    "TEA BASED": ("tea-based", "Tea Based", "minuman", 7),
    "MOCKTAIL": ("mocktail", "Mocktail", "minuman", 8),
    "MISC": ("misc", "Misc", "minuman", 9),
    "ADD ON": ("add-on", "Add On", "tambahan", 10),
}

# Koreksi ejaan. Status "usulan" = WAJIB dikonfirmasi ke pihak cafe sebelum final
# (nama menu adalah keputusan cafe, bukan keputusan tim).
KOREKSI_NAMA = {
    "CAPPUCINO": "CAPPUCCINO",
    "V60 COFFE": "V60 COFFEE",
    "MOZARELLA": "MOZZARELLA",
    "EXTRA SHOOT ESPRESSO": "EXTRA SHOT ESPRESSO",
}
KOREKSI_DESKRIPSI = {
    "MILIKI": "MEMILIKI",
    "MOZARELLA": "MOZZARELLA",
    "ENGLISH BREAKFAST. MANGO": "ENGLISH BREAKFAST, MANGO",
}

# Kata yang harus tetap kapital setelah deskripsi diubah ke huruf kalimat
NAMA_DIRI = ["Pariaman", "Surabaya", "Bali", "Manado", "Ayam Pelalah", "Gochujang"]

# Item yang secara fungsi adalah tambahan walau tertulis di kategori lain
PINDAH_KE_ADDON = {"EXTRA SHOT ESPRESSO": "kopi"}
ADDON_BERLAKU_UNTUK = {  # add-on dari menu halaman 1 berlaku untuk makanan
    "default": "makanan",
}


# ---------------------------------------------------------------------------
# 1. Gathering
# ---------------------------------------------------------------------------
def load_raw() -> tuple[pd.DataFrame, dict, dict]:
    """Menu hasil transkripsi manual dari PDF + info cafe + asumsi biaya."""
    menu = pd.read_csv(RAW / "menu_raw.csv", dtype=str, keep_default_na=False)
    cafe = json.loads((RAW / "cafe_info.json").read_text(encoding="utf-8"))
    asumsi = json.loads((RAW / "asumsi_biaya.json").read_text(encoding="utf-8"))
    return menu, cafe, asumsi


# ---------------------------------------------------------------------------
# 2. Assessing
# ---------------------------------------------------------------------------
def assess(raw: pd.DataFrame) -> pd.DataFrame:
    """Daftar masalah kualitas data. Satu baris = satu temuan."""
    temuan = []

    def add(jenis, kolom, contoh, jumlah, dampak):
        temuan.append({"jenis_masalah": jenis, "kolom": kolom, "contoh": contoh, "jumlah": jumlah, "dampak": dampak})

    harga_teks = raw[raw["harga_tertulis"].str.contains(",")]
    add("Format harga berupa teks ribuan (\"44,5\")", "harga_tertulis", ", ".join(harga_teks["harga_tertulis"].head(3)), len(harga_teks),
        "Tidak bisa dihitung; \"44,5\" berarti Rp 44.500")

    spasi = raw[raw["kategori_tertulis"].ne(raw["kategori_tertulis"].str.strip()) | raw["nama_tertulis"].str.contains("  ")]
    add("Spasi berlebih / kategori ganda", "kategori_tertulis, nama_tertulis", "; ".join(spasi["nama_tertulis"].head(3)), len(spasi),
        "\"SNACKS\" dan \"SNACKS \" terbaca sebagai 2 kategori berbeda")

    typo = raw[raw["nama_tertulis"].isin(KOREKSI_NAMA) | raw["deskripsi_tertulis"].str.contains("|".join(map(re.escape, KOREKSI_DESKRIPSI)))]
    add("Kemungkinan salah ejaan", "nama_tertulis, deskripsi_tertulis", ", ".join(typo["nama_tertulis"].head(5)), len(typo),
        "Nama tampil salah di website & sulit dicari chatbot (perlu konfirmasi cafe)")

    minuman = raw["kategori_tertulis"].str.strip().map(lambda k: KATEGORI.get(k, (None, None, None))[2]) == "minuman"
    varian = raw[(raw["deskripsi_tertulis"].str.contains(",") & minuman) | raw["deskripsi_tertulis"].str.contains("PILIHAN:")]
    add("Varian rasa/saus tergabung di deskripsi", "deskripsi_tertulis", ", ".join(varian["nama_tertulis"].head(4)), len(varian),
        "Chatbot & website tidak bisa menampilkan pilihan varian secara terstruktur")

    kosong = raw[raw["deskripsi_tertulis"].str.strip().eq("") & raw["kategori_tertulis"].str.strip().ne("ADD ON")]
    add("Deskripsi kosong (bukan add-on)", "deskripsi_tertulis", ", ".join(kosong["nama_tertulis"].head(4)), len(kosong),
        "Tidak boleh dikarang; tandai dan minta deskripsi ke cafe")

    ikon = raw[minuman & raw["ikon_dingin"].eq("") & raw["ikon_panas"].eq("")]
    add("Penyajian panas/dingin hanya berupa ikon / tidak ada ikon", "ikon_dingin, ikon_panas", ", ".join(ikon["nama_tertulis"]), len(ikon),
        "Perlu kolom boolean; minuman tanpa ikon perlu dikonfirmasi")

    salah_kategori = raw[raw["nama_tertulis"].isin(PINDAH_KE_ADDON) | raw["nama_tertulis"].isin([k.replace("SHOT", "SHOOT") for k in PINDAH_KE_ADDON])]
    add("Item tambahan tercampur di kategori menu", "kategori_tertulis", ", ".join(salah_kategori["nama_tertulis"]), len(salah_kategori),
        "Extra shot espresso bukan minuman berdiri sendiri")

    dup = raw[raw.duplicated("nama_tertulis", keep=False)]
    add("Nama menu duplikat", "nama_tertulis", ", ".join(dup["nama_tertulis"].unique()), len(dup), "Tidak ada" if dup.empty else "Perlu dicek")
    return pd.DataFrame(temuan)


# ---------------------------------------------------------------------------
# 3. Cleaning
# ---------------------------------------------------------------------------
def _rapikan(teks: str) -> str:
    return re.sub(r"\s+", " ", str(teks)).strip()


def _judul(teks: str) -> str:
    """Huruf judul, tapi kata dalam tanda kurung & kode seperti V60 tetap rapi."""
    return " ".join(w if re.match(r"^[A-Z]?\d", w) else w.capitalize() if not w.startswith("(") else "(" + w[1:].capitalize() for w in teks.split())


def _kalimat(teks: str) -> str:
    if not teks:
        return ""
    t = teks.lower()
    t = t[0].upper() + t[1:]
    for nama in NAMA_DIRI:
        t = re.sub(re.escape(nama), nama, t, flags=re.IGNORECASE)
    return t


def _slug(teks: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", teks.lower()).strip("-")


def parse_harga(teks: str) -> int:
    """'44,5' -> 44500 ; '25' -> 25000 (harga di menu ditulis dalam ribuan)."""
    angka = float(str(teks).strip().replace(".", "").replace(",", "."))
    return int(round(angka * 1000))


def clean_menu(raw: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """Mengembalikan (menu, varian, addon)."""
    df = raw.copy()
    for col in ["kategori_tertulis", "nama_tertulis", "deskripsi_tertulis"]:
        df[col] = df[col].map(_rapikan)

    df["nama_baku"] = df["nama_tertulis"].replace(KOREKSI_NAMA)
    df["koreksi_nama"] = df["nama_baku"].ne(df["nama_tertulis"])
    desk = df["deskripsi_tertulis"]
    for salah, benar in KOREKSI_DESKRIPSI.items():
        desk = desk.str.replace(salah, benar, regex=False)
    df["deskripsi_baku"] = desk

    kat = df["kategori_tertulis"].map(KATEGORI)
    if kat.isna().any():
        raise ValueError(f"Kategori tidak dikenal: {df.loc[kat.isna(), 'kategori_tertulis'].unique()}")
    df["kategori"] = kat.str[0]
    df["kategori_label"] = kat.str[1]
    df["kelompok"] = kat.str[2]
    df["urutan_kategori"] = kat.str[3]
    df["harga"] = df["harga_tertulis"].map(parse_harga)

    # Pindahkan item yang sebenarnya add-on
    pindah = df["nama_baku"].isin(PINDAH_KE_ADDON)
    df.loc[pindah, ["kategori", "kategori_label", "kelompok", "urutan_kategori"]] = ["add-on", "Add On", "tambahan", 10]

    # Pisahkan varian dari deskripsi
    varian_rows, deskripsi_final = [], []
    for _, r in df.iterrows():
        d = r["deskripsi_baku"]
        pilihan = []
        if "PILIHAN:" in d:
            kepala, ekor = d.split("PILIHAN:", 1)
            pilihan = [p for p in re.split(r"[•,]", ekor) if p.strip()]
            d = kepala.strip() + " pilihan"
        elif r["kelompok"] == "minuman" and "," in d:
            pilihan, d = d.split(","), ""
        deskripsi_final.append(_kalimat(d))
        for i, p in enumerate(pilihan, 1):
            varian_rows.append({"menu_id": _slug(r["nama_baku"]), "jenis_varian": "saus" if r["kelompok"] == "makanan" else "rasa",
                                "varian": _judul(_rapikan(p)), "urutan": i})
    df["deskripsi"] = deskripsi_final
    df["deskripsi_tersedia"] = df["deskripsi"].ne("")

    df["id"] = df["nama_baku"].map(_slug)
    df["nama"] = df["nama_baku"].map(_judul)
    is_min = df["kelompok"].eq("minuman")
    df["bisa_dingin"] = (df["ikon_dingin"].eq("ya")).where(is_min)
    df["bisa_panas"] = (df["ikon_panas"].eq("ya")).where(is_min)
    df["penyajian_dikonfirmasi"] = (~is_min) | df["ikon_dingin"].eq("ya") | df["ikon_panas"].eq("ya")
    # Minuman tanpa ikon: penyajian tidak diketahui (jangan diisi False, nanti chatbot salah menjawab)
    df.loc[is_min & ~df["penyajian_dikonfirmasi"], ["bisa_dingin", "bisa_panas"]] = None
    df["tersedia"] = True

    varian = pd.DataFrame(varian_rows)
    df["jumlah_varian"] = df["id"].map(varian.groupby("menu_id").size()).fillna(0).astype(int)

    kolom = ["id", "nama", "kategori", "kategori_label", "kelompok", "urutan_kategori", "harga", "deskripsi", "deskripsi_tersedia",
             "jumlah_varian", "bisa_dingin", "bisa_panas", "penyajian_dikonfirmasi", "tersedia", "koreksi_nama", "nama_tertulis", "harga_tertulis"]
    addon_mask = df["kelompok"].eq("tambahan")
    addon = df.loc[addon_mask, ["id", "nama", "harga", "nama_tertulis", "koreksi_nama"]].copy()
    addon["berlaku_untuk"] = addon["nama"].map(lambda n: "kopi" if "Espresso" in n else ADDON_BERLAKU_UNTUK["default"])
    menu = df.loc[~addon_mask, kolom].sort_values(["urutan_kategori", "harga"]).reset_index(drop=True)
    return menu, varian, addon.reset_index(drop=True)


# ---------------------------------------------------------------------------
# 4. Feature engineering (tag untuk rekomendasi chatbot) — Side Quest: data untuk model AI
# ---------------------------------------------------------------------------
TAG_RULES = {
    "pedas": r"sambal|woku|pedas|gochujang|spicy",
    "ayam": r"ayam|chicken",
    "daging_sapi": r"rendang|beef|bulgogi|rawon",
    "seafood": r"udang",
    "berkuah": r"soup|rawon",
    "khas_nusantara": r"rendang|rawon|woku|pelalah|sambal matah|klepon|tubruk|klasik|cireng|siomay|traditional",
    "kopi": r"coffee|kopi|americano|cappuccino|latte|espresso|v60|vietnam|doppio",
    "teh": r"tea\b|teh",
    "segar_buah": r"mojito|strawberry|berry|ramoe|cucumber|lemon|lemonade|avocado|majestic|romano",
    "manis_creamy": r"aren|biscoff|choco|chocolate|okinawa|brown sugar|red velvet|matcha|klepon|mur regal|rum",
    "cocok_sharing": r"platter|sharing",
}


def add_tags(menu: pd.DataFrame, varian: pd.DataFrame) -> pd.DataFrame:
    m = menu.copy()
    teks = (m["nama"] + " " + m["deskripsi"] + " " + m["id"].map(varian.groupby("menu_id")["varian"].apply(" ".join)).fillna("")).str.lower()
    for tag, pola in TAG_RULES.items():
        m[f"tag_{tag}"] = teks.str.contains(pola, regex=True)
    m.loc[m["kelompok"].ne("minuman"), ["tag_kopi", "tag_teh", "tag_segar_buah", "tag_manis_creamy"]] = False
    m.loc[m["kelompok"].eq("minuman"), ["tag_pedas", "tag_ayam", "tag_daging_sapi", "tag_seafood", "tag_berkuah"]] = False
    m["tag_non_kopi"] = m["kelompok"].eq("minuman") & ~m["tag_kopi"]
    m["tag_makanan_berat"] = m["kategori"].isin(["main-course", "rice-bowl"])

    # Rentang harga berbasis data (tertil per kelompok), bukan angka tebakan
    m["rentang_harga"] = ""
    for kel, sub in m.groupby("kelompok"):
        q1, q2 = sub["harga"].quantile([1 / 3, 2 / 3])
        m.loc[sub.index, "rentang_harga"] = pd.cut(sub["harga"], [-1, q1, q2, 10**9], labels=["hemat", "sedang", "premium"]).astype(str)
    return m


def tags_of(row: pd.Series) -> list[str]:
    return [c[4:] for c in row.index if c.startswith("tag_") and bool(row[c])]


# ---------------------------------------------------------------------------
# 5. Validasi (cek ketepatan data sebelum dipakai)
# ---------------------------------------------------------------------------
def validate(raw: pd.DataFrame, menu: pd.DataFrame, varian: pd.DataFrame, addon: pd.DataFrame) -> pd.DataFrame:
    cek = []

    def c(nama, lulus, detail=""):
        cek.append({"pemeriksaan": nama, "lulus": bool(lulus), "detail": detail})

    c("Jumlah baris tidak hilang (menu + add-on = raw)", len(menu) + len(addon) == len(raw), f"{len(menu)} + {len(addon)} vs {len(raw)}")
    c("ID unik", menu["id"].is_unique and addon["id"].is_unique)
    c("Harga > 0 dan kelipatan 500", menu["harga"].gt(0).all() and (menu["harga"] % 500 == 0).all() and (addon["harga"] % 500 == 0).all())
    c("Harga dalam rentang wajar (Rp 5.000 – 100.000)", menu["harga"].between(5000, 100000).all(), f"min {menu['harga'].min()}, max {menu['harga'].max()}")
    total_raw = raw["harga_tertulis"].map(parse_harga).sum()
    c("Total harga sama dengan data mentah (tidak ada harga berubah)", total_raw == menu["harga"].sum() + addon["harga"].sum(), f"{total_raw}")
    c("Semua kategori valid", menu["kategori"].isin([v[0] for v in KATEGORI.values()]).all())
    c("Semua varian merujuk ke menu yang ada", varian["menu_id"].isin(menu["id"]).all())
    c("Minuman punya info penyajian (kecuali yang ditandai)", menu.loc[menu["kelompok"].eq("minuman") & ~menu["penyajian_dikonfirmasi"], "nama"].tolist() == ["Mineral Water"],
      ", ".join(menu.loc[~menu["penyajian_dikonfirmasi"], "nama"]))
    c("Tidak ada spasi ganda / spasi di tepi nama", ~menu["nama"].str.contains(r"\s{2,}|^\s|\s$").any())
    return pd.DataFrame(cek)


# ---------------------------------------------------------------------------
# 6. Export untuk tim lain
# ---------------------------------------------------------------------------
def rupiah(n: int) -> str:
    return "Rp " + f"{int(n):,}".replace(",", ".")


def build_knowledge_base(menu: pd.DataFrame, varian: pd.DataFrame, addon: pd.DataFrame, cafe: dict) -> dict:
    var = varian.groupby("menu_id")["varian"].apply(list).to_dict()
    items = []
    for _, r in menu.iterrows():
        penyajian = None
        if r["kelompok"] == "minuman" and r["penyajian_dikonfirmasi"]:
            penyajian = [p for p, ok in (("dingin", r["bisa_dingin"]), ("panas", r["bisa_panas"])) if ok]
        items.append({
            "id": r["id"], "nama": r["nama"], "kategori": r["kategori_label"], "kelompok": r["kelompok"],
            "harga": int(r["harga"]), "harga_teks": rupiah(r["harga"]), "deskripsi": r["deskripsi"] or None,
            "varian": var.get(r["id"], []), "penyajian": penyajian, "tag": tags_of(r) if any(c.startswith("tag_") for c in r.index) else [],
            "rentang_harga": r.get("rentang_harga"), "tersedia": bool(r["tersedia"]),
        })
    return {
        "meta": {"versi": date.today().isoformat(), "sumber": "Menu PDF NANAKOE + Instagram + wawancara; dibersihkan oleh tim Data Science",
                 "catatan": "Harga dalam rupiah. Field bernilai PERLU_KONFIRMASI belum boleh dijawab chatbot sebagai fakta."},
        "cafe": {k: v for k, v in cafe.items() if not k.startswith("_")},
        "kategori": [{"slug": s, "label": l, "kelompok": g, "urutan": u} for s, l, g, u in sorted(set(KATEGORI.values()), key=lambda x: x[3])],
        "menu": items,
        "add_on": [{"id": a["id"], "nama": a["nama"], "harga": int(a["harga"]), "harga_teks": rupiah(a["harga"]), "berlaku_untuk": a["berlaku_untuk"]} for _, a in addon.iterrows()],
    }


def knowledge_base_markdown(kb: dict) -> str:
    """Versi teks ringkas untuk disisipkan ke system prompt chatbot."""
    c = kb["cafe"]
    baris = [f"# {c['nama']}", f"Alamat: {c['alamat']}", f"Instagram: {c['instagram']}", f"Halal: {c['sertifikat_halal']}", f"Tagline: {c['tagline']}",
             f"Jam buka: {c['jam_buka']}", f"Pemesanan website: {c['kanal_pemesanan']['website']}", f"Delivery: {c['kanal_pemesanan']['delivery']}",
             f"Pembatalan: {c['pembatalan']}", ""]
    for k in kb["kategori"]:
        items = [m for m in kb["menu"] if m["kategori"] == k["label"]]
        if not items:
            continue
        baris.append(f"## {k['label']}")
        for m in items:
            ext = []
            if m["deskripsi"]:
                ext.append(m["deskripsi"])
            if m["varian"]:
                ext.append("pilihan: " + ", ".join(m["varian"]))
            if m["penyajian"]:
                ext.append("tersedia " + " & ".join(m["penyajian"]))
            if not m["tersedia"]:
                ext.append("SEDANG HABIS")
            baris.append(f"- {m['nama']} — {m['harga_teks']}" + (f" ({'; '.join(ext)})" if ext else ""))
        baris.append("")
    baris.append("## Add On")
    baris += [f"- {a['nama']} — {a['harga_teks']} (untuk {a['berlaku_untuk']})" for a in kb["add_on"]]
    return "\n".join(baris) + "\n"


def build_products_seed(kb: dict) -> list[dict]:
    """Format untuk import ke database website (tabel produk)."""
    seed = []
    for m in kb["menu"]:
        desk = m["deskripsi"] or ""
        if m["varian"]:
            desk = (desk + ". " if desk else "") + "Pilihan: " + ", ".join(m["varian"]) + "."
        if m["penyajian"]:
            desk = (desk + " " if desk else "") + "Tersedia " + " & ".join(m["penyajian"]) + "."
        seed.append({"slug": m["id"], "name": m["nama"], "description": desk.strip(), "price": m["harga"], "category": m["kategori"].lower().replace(" ", "-"),
                     "category_label": m["kategori"], "group": m["kelompok"], "is_available": m["tersedia"]})
    return seed


def data_dictionary() -> str:
    rows = [
        ("menu_clean.csv", "id", "teks", "Slug unik dari nama menu", "nasi-rendang-khas-pariaman"),
        ("menu_clean.csv", "nama", "teks", "Nama menu baku (ejaan sudah dikoreksi, lihat koreksi_nama)", "Nasi Rendang Khas Pariaman"),
        ("menu_clean.csv", "kategori / kategori_label", "teks", "Slug & label kategori sesuai menu cafe", "main-course / Main Course"),
        ("menu_clean.csv", "kelompok", "teks", "makanan / minuman", "makanan"),
        ("menu_clean.csv", "urutan_kategori", "angka", "Urutan tampil kategori di website", "1"),
        ("menu_clean.csv", "harga", "angka (rupiah)", "Harga dalam rupiah penuh (\"44,5\" di menu = 44500)", "44500"),
        ("menu_clean.csv", "deskripsi", "teks", "Deskripsi dari menu; kosong jika cafe tidak menulis deskripsi (tidak dikarang)", "Rendang kaya rempah autentik khas Pariaman"),
        ("menu_clean.csv", "deskripsi_tersedia", "boolean", "False = perlu minta deskripsi ke cafe", "True"),
        ("menu_clean.csv", "jumlah_varian", "angka", "Banyaknya pilihan rasa/saus (detail di menu_variants.csv)", "7"),
        ("menu_clean.csv", "bisa_dingin / bisa_panas", "boolean / kosong", "Penyajian minuman dari ikon menu; kosong untuk makanan", "True / False"),
        ("menu_clean.csv", "penyajian_dikonfirmasi", "boolean", "False = minuman tanpa ikon, perlu konfirmasi cafe", "True"),
        ("menu_clean.csv", "tersedia", "boolean", "Status stok awal (diubah pengelola di website)", "True"),
        ("menu_clean.csv", "koreksi_nama / nama_tertulis / harga_tertulis", "boolean / teks", "Jejak data asli untuk audit koreksi", "True / CAPPUCINO / 27,5"),
        ("menu_tagged.csv", "tag_*", "boolean", "Label untuk rekomendasi chatbot (pedas, ayam, kopi, non_kopi, segar_buah, cocok_sharing, dll.)", "tag_pedas=True"),
        ("menu_tagged.csv", "rentang_harga", "teks", "hemat / sedang / premium berdasarkan tertil harga per kelompok", "hemat"),
        ("menu_variants.csv", "menu_id, jenis_varian, varian, urutan", "teks/angka", "Satu baris per pilihan varian", "mojito-sparkling, rasa, Lychee, 1"),
        ("addons.csv", "id, nama, harga, berlaku_untuk", "teks/angka", "Item tambahan; berlaku_untuk = makanan / kopi", "telur-asin, Telur Asin, 8500, makanan"),
        ("knowledge_base.json", "-", "JSON", "Sumber jawaban chatbot (info cafe + menu + varian + add-on + tag)", "-"),
        ("products_seed.json", "slug, name, description, price, category, category_label, group, is_available", "JSON", "Format import ke database website", "-"),
    ]
    out = ["# Kamus Data — NANAKOE", "", f"Dibuat otomatis oleh pipeline ({date.today().isoformat()}).", "",
           "| File | Kolom | Tipe | Arti | Contoh |", "|---|---|---|---|---|"]
    out += [f"| {a} | {b} | {c} | {d} | {e} |" for a, b, c, d, e in rows]
    out += ["", "**Sumber:** menu PDF dari cafe (ditranskripsi manual ke data/raw/menu_raw.csv), Instagram @nanakoe_surabaya, wawancara 26 Okt 2026.",
            "**Batasan:** koreksi ejaan dan minuman tanpa ikon penyajian masih perlu konfirmasi cafe; belum ada data transaksi."]
    return "\n".join(out) + "\n"


def export_all(menu, tagged, varian, addon, kb) -> list[Path]:
    CLEAN.mkdir(parents=True, exist_ok=True)
    files = {
        "menu_clean.csv": lambda p: menu.to_csv(p, index=False),
        "menu_tagged.csv": lambda p: tagged.to_csv(p, index=False),
        "menu_variants.csv": lambda p: varian.to_csv(p, index=False),
        "addons.csv": lambda p: addon.to_csv(p, index=False),
        "knowledge_base.json": lambda p: p.write_text(json.dumps(kb, ensure_ascii=False, indent=2), encoding="utf-8"),
        "knowledge_base.md": lambda p: p.write_text(knowledge_base_markdown(kb), encoding="utf-8"),
        "products_seed.json": lambda p: p.write_text(json.dumps(build_products_seed(kb), ensure_ascii=False, indent=2), encoding="utf-8"),
        "data_dictionary.md": lambda p: p.write_text(data_dictionary(), encoding="utf-8"),
    }
    paths = []
    for name, fn in files.items():
        p = CLEAN / name
        fn(p)
        paths.append(p)
    return paths


def split_questions(q: pd.DataFrame, test_size: float = 0.3, seed: int = 42) -> pd.DataFrame:
    """Bagi pertanyaan uji chatbot menjadi dev (untuk menyusun prompt) dan test (untuk nilai akhir), terstratifikasi per kategori."""
    q = q.copy()
    q["pertanyaan_norm"] = q["pertanyaan"].str.lower().str.replace(r"[^a-z0-9 ]", "", regex=True).str.strip()
    if q["pertanyaan_norm"].duplicated().any():
        raise ValueError("Ada pertanyaan duplikat — bisa bocor antara dev dan test.")
    test_idx = q.groupby("kategori", group_keys=False).sample(frac=test_size, random_state=seed).index
    q["split"] = "dev"
    q.loc[test_idx, "split"] = "test"
    return q.drop(columns="pertanyaan_norm")


def run_pipeline() -> dict:
    raw, cafe, _ = load_raw()
    menu, varian, addon = clean_menu(raw)
    tagged = add_tags(menu, varian)
    hasil = validate(raw, menu, varian, addon)
    if not hasil["lulus"].all():
        raise AssertionError("Validasi gagal:\n" + hasil[~hasil["lulus"]].to_string())
    kb = build_knowledge_base(tagged, varian, addon, cafe)
    paths = export_all(menu, tagged, varian, addon, kb)
    q = split_questions(pd.read_csv(RAW / "chatbot_questions.csv", keep_default_na=False))
    q.to_csv(CLEAN / "chatbot_questions_split.csv", index=False)
    paths.append(CLEAN / "chatbot_questions_split.csv")
    return {"menu": len(menu), "varian": len(varian), "addon": len(addon), "files": [str(p.relative_to(ROOT)) for p in paths]}
