"""Jalankan seluruh pipeline data: python src/pipeline.py"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from nanakoe_data import run_pipeline  # noqa: E402

if __name__ == "__main__":
    hasil = run_pipeline()
    print(json.dumps(hasil, indent=2, ensure_ascii=False))
    print("\n✓ Semua validasi lulus. Output ada di folder data/clean/")
