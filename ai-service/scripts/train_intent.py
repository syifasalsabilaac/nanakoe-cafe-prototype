"""
Latih & bandingkan model klasifikasi intent pertanyaan pelanggan.

Konfigurasi yang dibandingkan (pemilihan berdasarkan macro-F1 cross-validation di data latih,
BUKAN berdasarkan data uji, supaya data uji tetap jujur):
  A. TF-IDF kata (1-2 gram) + Logistic Regression
  B. TF-IDF karakter (2-5 gram) + Linear SVM (dikalibrasi agar punya probabilitas)
  C. TF-IDF kata (1-2 gram) + Multinomial Naive Bayes

Jalankan: python scripts/train_intent.py
"""
import csv
import json
import sys
from pathlib import Path

import joblib
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, f1_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from app.preprocess import normalize  # noqa: E402


def load(name):
    with (ROOT / "data" / name).open(encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    return [normalize(r["text"]) for r in rows], [r["intent"] for r in rows], [r["text"] for r in rows]


X, y, _ = load("intent_train_synthetic.csv")
Xt, yt, raw_t = load("intent_test_manual.csv")
assert not set(X) & set(Xt), "Kebocoran: ada kalimat yang sama di data latih dan uji"

CONFIGS = {
    "A_tfidf_word_logreg": Pipeline([("tfidf", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True, min_df=1)),
                                      ("clf", LogisticRegression(max_iter=2000, C=5, class_weight="balanced"))]),
    "B_tfidf_char_svm": Pipeline([("tfidf", TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 5), sublinear_tf=True)),
                                   ("clf", CalibratedClassifierCV(LinearSVC(C=1, class_weight="balanced"), cv=3))]),
    "C_tfidf_word_nb": Pipeline([("tfidf", TfidfVectorizer(ngram_range=(1, 2), sublinear_tf=True)), ("clf", MultinomialNB(alpha=0.3))]),
}

cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
results = []
for name, pipe in CONFIGS.items():
    pred_cv = cross_val_predict(pipe, X, y, cv=cv)
    pipe.fit(X, y)
    pred_t = pipe.predict(Xt)
    results.append({
        "model": name,
        "cv_accuracy": round(accuracy_score(y, pred_cv), 3), "cv_macro_f1": round(f1_score(y, pred_cv, average="macro"), 3),
        "test_accuracy": round(accuracy_score(yt, pred_t), 3), "test_macro_f1": round(f1_score(yt, pred_t, average="macro"), 3),
    })

best = max(results, key=lambda r: r["cv_macro_f1"])
model = CONFIGS[best["model"]]
pred = model.predict(Xt)
report = classification_report(yt, pred, digits=3, zero_division=0)
salah = [(t, g, p) for t, g, p in zip(raw_t, yt, pred) if g != p]

(ROOT / "models").mkdir(exist_ok=True)
joblib.dump({"pipeline": model, "name": best["model"], "labels": sorted(set(y))}, ROOT / "models" / "intent_model.joblib")
(ROOT / "reports").mkdir(exist_ok=True)
(ROOT / "reports" / "model_comparison.json").write_text(json.dumps({"results": results, "best": best}, indent=2), encoding="utf-8")

md = ["# Perbandingan Model Klasifikasi Intent", "",
      f"Data latih: {len(X)} kalimat **sintetis** (template + nama menu asli). Data uji: {len(Xt)} kalimat **ditulis manual** dengan gaya berbeda.", "",
      "| Model | CV accuracy | CV macro-F1 | Test accuracy | Test macro-F1 |", "|---|---|---|---|---|"]
md += [f"| {r['model']}{' ✅' if r is best else ''} | {r['cv_accuracy']} | {r['cv_macro_f1']} | {r['test_accuracy']} | {r['test_macro_f1']} |" for r in results]
md += ["", f"**Dipilih:** `{best['model']}` (macro-F1 cross-validation tertinggi). Data uji tidak dipakai untuk memilih model.", "",
       "## Laporan per kelas (data uji manual)", "```", report, "```", "", "## Contoh yang salah diklasifikasi", ""]
md += [f"- \"{t}\" → seharusnya `{g}`, diprediksi `{p}`" for t, g, p in salah] or ["- (tidak ada)"]
md += ["", "**Catatan:** skor CV tinggi karena data latih sintetis berasal dari template; skor data uji manual lebih mencerminkan kondisi nyata."]
(ROOT / "reports" / "model_comparison.md").write_text("\n".join(md) + "\n", encoding="utf-8")
print("\n".join(md))
