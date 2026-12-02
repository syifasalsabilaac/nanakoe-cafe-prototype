# Perbandingan Model Klasifikasi Intent

Data latih: 280 kalimat **sintetis** (template + nama menu asli). Data uji: 54 kalimat **ditulis manual** dengan gaya berbeda.

| Model | CV accuracy | CV macro-F1 | Test accuracy | Test macro-F1 |
|---|---|---|---|---|
| A_tfidf_word_logreg | 0.914 | 0.919 | 0.741 | 0.745 |
| B_tfidf_char_svm ✅ | 0.946 | 0.948 | 0.759 | 0.771 |
| C_tfidf_word_nb | 0.911 | 0.914 | 0.685 | 0.683 |

**Dipilih:** `B_tfidf_char_svm` (macro-F1 cross-validation tertinggi). Data uji tidak dipakai untuk memilih model.

## Laporan per kelas (data uji manual)
```
                 precision    recall  f1-score   support

di_luar_konteks      1.000     0.600     0.750        10
      info_cafe      0.800     0.800     0.800        10
        keluhan      0.429     0.750     0.545         8
      pemesanan      0.750     0.750     0.750         8
         sapaan      0.857     1.000     0.923         6
   tanya_produk      1.000     0.750     0.857        12

       accuracy                          0.759        54
      macro avg      0.806     0.775     0.771        54
   weighted avg      0.825     0.759     0.772        54

```

## Contoh yang salah diklasifikasi

- "Bulgogi ricebowl isinya daging sapi kah?" → seharusnya `tanya_produk`, diprediksi `keluhan`
- "Japanese coffee bisa dipesan hangat tidak?" → seharusnya `tanya_produk`, diprediksi `pemesanan`
- "Spicy crispy chicken cheese itu pedasnya level berapa?" → seharusnya `tanya_produk`, diprediksi `keluhan`
- "Apakah semua makanannya halal?" → seharusnya `info_cafe`, diprediksi `keluhan`
- "Masakannya bebas MSG kah?" → seharusnya `info_cafe`, diprediksi `keluhan`
- "Tolong batalkan pesanan saya yang tadi" → seharusnya `pemesanan`, diprediksi `keluhan`
- "Kalau pesanan dibatalkan uangnya kembali gimana?" → seharusnya `pemesanan`, diprediksi `keluhan`
- "Croissant yang saya terima gosong" → seharusnya `keluhan`, diprediksi `sapaan`
- "Sudah satu jam pesanan belum datang juga" → seharusnya `keluhan`, diprediksi `pemesanan`
- "Bisa bantu saya hitung pajak penghasilan?" → seharusnya `di_luar_konteks`, diprediksi `keluhan`
- "Kamu bisa ngobrol soal politik?" → seharusnya `di_luar_konteks`, diprediksi `info_cafe`
- "Ajarin saya main gitar" → seharusnya `di_luar_konteks`, diprediksi `keluhan`
- "Cafe mana di Surabaya yang paling murah?" → seharusnya `di_luar_konteks`, diprediksi `info_cafe`

**Catatan:** skor CV tinggi karena data latih sintetis berasal dari template; skor data uji manual lebih mencerminkan kondisi nyata.
