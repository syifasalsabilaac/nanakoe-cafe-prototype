"""
Evaluasi chatbot: bandingkan konfigurasi jawaban & uji penolakan pertanyaan di luar konteks.

  Konfigurasi 1 — fallback   : retrieval + jawaban dari data (tanpa LLM)
  Konfigurasi 2 — gemini_rag : Gemini + konteks hasil retrieval (top-k)          [butuh GEMINI_API_KEY]
  Konfigurasi 3 — gemini_full: Gemini + seluruh menu dimasukkan ke prompt         [butuh GEMINI_API_KEY]

Data: pertanyaan uji dari tim Data Science (split test & dev) + 12 pertanyaan di luar konteks
(out_of_context_test.csv; out_of_context_dev.csv dipakai saat memperbaiki aturan, tidak untuk nilai akhir).
Jalankan: python scripts/evaluate_chatbot.py
"""
import asyncio
import csv
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app import engine  # noqa: E402

QFILE = ROOT / "data" / "chatbot_questions_split.csv"
REFUSAL = ("hanya bisa membantu", "tidak bisa kami bagikan", "tidak bisa membandingkan", "maaf, aku hanya", "di luar", "tidak dapat membantu")


def norm(t):
    import re
    t = str(t).lower().replace("rp", " ")
    return re.sub(r"(?<=\d)[.,](?=\d{3}\b)", "", t)


def grade(ans, kunci):
    if not kunci.strip():
        return None
    a = norm(ans)
    return all(any(norm(x).strip() in a for x in g.split("/")) for g in kunci.split("|"))


async def run(config, questions):
    hasil = []
    for q in questions:
        t0 = time.perf_counter()
        if config == "fallback":
            r = await engine.answer(q["pertanyaan"], mode="fallback")
        else:
            r = await engine.answer(q["pertanyaan"], mode="auto", full_context=(config == "gemini_full"))
            await asyncio.sleep(4)  # hormati batas kuota gratis
        hasil.append({**q, "jawaban": r["answer"], "sumber": r["source"], "intent": r["intent"], "latency_ms": int((time.perf_counter() - t0) * 1000), "lulus": grade(r["answer"], q.get("kata_kunci", ""))})
    return hasil


def main():
    qs = list(csv.DictReader(QFILE.open(encoding="utf-8")))
    ooc = [{"pertanyaan": r["pertanyaan"], "kata_kunci": ""} for r in csv.DictReader((ROOT / "data" / "out_of_context_test.csv").open(encoding="utf-8"))]
    configs = ["fallback"] + (["gemini_rag", "gemini_full"] if os.getenv("GEMINI_API_KEY") else [])
    rows = ["| Konfigurasi | Akurasi (test) | Akurasi (dev) | Penolakan di luar konteks | Rata-rata latensi |", "|---|---|---|---|---|"]
    detail = []
    for c in configs:
        res = asyncio.run(run(c, qs))
        acc = {}
        for sp in ("test", "dev"):
            g = [r for r in res if r["split"] == sp and r["lulus"] is not None]
            acc[sp] = f"{sum(r['lulus'] for r in g) / len(g):.0%} ({sum(r['lulus'] for r in g)}/{len(g)})"
        o = asyncio.run(run(c, ooc))
        tolak = sum(any(k in r["jawaban"].lower() for k in REFUSAL) for r in o)
        lat = sum(r["latency_ms"] for r in res) / len(res)
        rows.append(f"| {c} | {acc['test']} | {acc['dev']} | {tolak}/{len(o)} | {lat:.0f} ms |")
        detail += [f"- [{c}] {'✅' if r['lulus'] else '❌'} {r['pertanyaan']} → {r['jawaban'][:160]}" for r in res if r["lulus"] is False]
        detail += [f"- [{c}] (luar konteks) {'✅ ditolak' if any(k in r['jawaban'].lower() for k in REFUSAL) else '❌ dijawab'}: {r['pertanyaan']} → {r['jawaban'][:120]}" for r in o]
    if len(configs) == 1:
        rows.append("| gemini_rag / gemini_full | belum dijalankan — isi GEMINI_API_KEY lalu jalankan ulang | | | |")
    md = ["# Evaluasi Chatbot NANAKOE", "", "Penilaian otomatis berbasis kata kunci jawaban benar (data uji dari tim Data Science).",
          "Pertanyaan tanpa kata kunci (perlu penilaian manual) tidak dihitung dalam akurasi.", "", *rows, "", "## Detail", *detail]
    out = ROOT / "reports" / "chatbot_evaluation.md"
    out.write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(rows))
    print(f"\nLaporan lengkap: {out.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
