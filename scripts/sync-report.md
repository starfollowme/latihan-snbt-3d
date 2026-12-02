# Laporan Sinkronisasi Soal dari Drive

- Waktu: 2026-12-02T17:02:03.537Z (dijalankan dalam mode --dry-run (questions.json TIDAK diubah))
- PDF ditemukan: 2
- PDF diunduh: 0 (dari cache: 0)
- PDF berhasil diparse menjadi soal: 2
- Soal baru ditambahkan: 4
- Duplikat dilewati: 0
- Shortcut dilewati: 0
- File non-PDF dilewati: 0

## Soal per subtes (total setelah merge)
- PU: 24
- PPU: 20
- PBM: 20
- LBI: 20
- LBE: 20
- PK: 20
- PM: 20

## File gagal diparse
Tidak ada.

## Soal dilewati (tanpa kunci / format tidak lengkap)
Tidak ada.

## Catatan
- Halaman hasil scan di-OCR dengan tesseract.js (ind+eng); hasil OCR bisa salah baca — periksa soal yang ditandai dari OCR di questions.json.
- Kunci jawaban dicocokkan dengan nomor soal dari bagian "Kunci Jawaban"/"Pembahasan"; soal tanpa kunci tidak dimasukkan.
- Live Drive belum dites tanpa kredensial; isi .env dulu (lihat README) lalu jalankan `npm run sync`.