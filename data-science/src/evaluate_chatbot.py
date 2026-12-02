"""
Evaluasi ketepatan chatbot NANAKOE (Pertanyaan bisnis 3).

Mode A — tanya langsung ke website yang sedang jalan:
    python src/evaluate_chatbot.py --url http://localhost:3000

Mode B — jawaban sudah diisi manual di CSV (kolom "jawaban"):
    python src/evaluate_chatbot.py --from-csv reports/chatbot_eval_results.csv

Hasil: reports/chatbot_eval_results.csv + ringkasan akurasi per kategori.
Nilai akhir yang dilaporkan = split "test" saja (split "dev" dipakai untuk memperbaiki prompt).
"""
from __future__ import annotations

import argparse
import re
import time
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
QUESTIONS = ROOT / "data" / "clean" / "chatbot_questions_split.csv"
OUT = ROOT / "reports" / "chatbot_eval_results.csv"


def norm(teks: str) -> str:
    t = str(teks).lower().replace("rp", " ")
    t = re.sub(r"(?<=\d)[.,](?=\d{3}\b)", "", t)  # 44.500 -> 44500
    return re.sub(r"\s+", " ", t)


def grade(jawaban: str, kata_kunci: str):
    """kata_kunci: grup dipisah '|' (semua wajib), alternatif dalam grup dipisah '/' (salah satu cukup)."""
    if not str(kata_kunci).strip():
        return None  # perlu review manual
    j = norm(jawaban)
    return all(any(norm(alt).strip() in j for alt in grup.split("/")) for grup in kata_kunci.split("|"))


def ask_website(base: str, questions: pd.DataFrame, delay: float) -> list[str]:
    import requests

    s = requests.Session()
    page = s.get(f"{base}/asisten", timeout=15)
    m = re.search(r'name="csrf-token" content="([^"]+)"', page.text)
    if not m:
        raise SystemExit("Token CSRF tidak ditemukan. Pastikan website berjalan dan URL benar.")
    csrf, answers = m.group(1), []
    for i, q in enumerate(questions["pertanyaan"], 1):
        r = s.post(f"{base}/api/asisten", json={"message": q}, headers={"x-csrf-token": csrf}, timeout=30)
        answers.append(r.json().get("answer") or r.json().get("error", f"HTTP {r.status_code}"))
        print(f"[{i}/{len(questions)}] {q[:50]}")
        time.sleep(delay)  # website membatasi 15 pertanyaan/menit
    return answers


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", help="alamat website, mis. http://localhost:3000")
    ap.add_argument("--from-csv", help="CSV berisi kolom jawaban yang diisi manual")
    ap.add_argument("--split", default="all", choices=["all", "dev", "test"])
    ap.add_argument("--delay", type=float, default=4.5)
    a = ap.parse_args()

    if a.from_csv:
        df = pd.read_csv(a.from_csv, keep_default_na=False)
    else:
        if not a.url:
            raise SystemExit("Isi --url atau --from-csv")
        df = pd.read_csv(QUESTIONS, keep_default_na=False)
        if a.split != "all":
            df = df[df["split"] == a.split]
        df["jawaban"] = ask_website(a.url.rstrip("/"), df, a.delay)

    df["lulus_otomatis"] = [grade(j, k) for j, k in zip(df["jawaban"], df["kata_kunci"])]
    if "lulus_manual" not in df:
        df["lulus_manual"] = ""  # diisi penguji: ya/tidak untuk baris yang perlu review manual
    df["status"] = df["lulus_otomatis"].map({True: "lulus", False: "gagal", None: "review_manual"})
    OUT.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(OUT, index=False)

    auto = df[df["status"] != "review_manual"].copy()
    auto["lulus"] = auto["lulus_otomatis"].astype(bool)
    print("\nAkurasi (pertanyaan yang bisa dinilai otomatis):")
    print(auto.groupby(["split", "kategori"])["lulus"].agg(["mean", "count"]).rename(columns={"mean": "akurasi"}).round(2).to_string())
    for sp, g in auto.groupby("split"):
        print(f"  {sp}: {g['lulus'].mean():.0%} dari {len(g)} pertanyaan")
    print(f"\n{(df['status'] == 'review_manual').sum()} pertanyaan perlu dinilai manual (isi kolom lulus_manual).")
    print(f"Hasil disimpan di {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
