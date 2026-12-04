# Latihan SNBT 3D

Web latihan SNBT interaktif dengan peta 3D: tujuh kristal subtes (PU, PPU, PBM, LBI, LBE, PK, PM) mengorbit di atas platform bercincin — seret untuk memutar, klik kristal untuk mulai latihan.

## Isi

- **4.375 soal latihan** — 140 soal orisinal + 4.235 soal dari bank soal Drive, masing-masing dengan 5 opsi dan kunci jawaban terverifikasi. Soal orisinal dibuat khusus untuk web ini; bukan soal resmi SNPMB.
- **Pilihan jumlah soal** — latihan per subtes: 5 / 10 / 15 / 20 / semua soal (diacak tiap sesi).
- **Tryout Campuran** — 7 / 14 / 21 / 28 / 35 soal dari ketujuh subtes sekaligus, lengkap dengan timer hitung mundur.
- **Navigasi nomor soal**, layar skor akhir, dan pembahasan per soal (kunci, jawabanmu, penjelasan).
- **Progres tersimpan** di `localStorage` perangkat (skor terbaik per subtes + 30 percobaan terakhir).
- **Materi & Bank Soal di Drive** — tautan ke folder Google Drive berisi bank soal lengkap (ribuan file PDF soal + pembahasan) per subtes dan folder Tryout.

## Cara memakai

Buka `index.html` lewat GitHub Pages (atau server statis apa pun). Tidak perlu build step.

File:

| File | Isi |
| --- | --- |
| `index.html` | Struktur halaman |
| `styles.css` | Tampilan |
| `app.js` | Logika kuis, timer, 3D, progres |
| `questions.json` | Bank soal: 4.375 soal, 7 subtes (PU 816, PPU 329, PBM 380, LBI 1.179, LBE 504, PK 717, PM 450) |

Three.js dimuat sebagai ES module dari CDN (jsDelivr) lewat importmap + `import()`. Tanpa internet, peta 3D tidak tampil tetapi latihan tetap berfungsi.

## Sinkronisasi soal dari Drive

Soal di `questions.json` bisa ditambah otomatis dari PDF di folder Drive di atas, tanpa mengetik soal satu per satu. Caranya: script `scripts/sync-drive.mjs` mengunduh PDF lewat Google Drive API, mengekstrak teksnya (OCR untuk halaman hasil scan), mem-parse-nya menjadi soal, lalu menggabungkannya ke `questions.json` (soal lama dipertahankan, duplikat dibuang).

### Sekali saja: buat kredensial Google

Tautan Drive saja tidak cukup — halaman web statis tidak bisa membaca isi PDF di dalam folder Drive. Yang dibutuhkan:

1. Buka [Google Cloud Console](https://console.cloud.google.com/), buat project, aktifkan **Google Drive API**.
2. Pilih salah satu:
   - **API key** (paling mudah, hanya untuk file yang dibagikan publik): Credentials → Create Credentials → API key.
   - **Service account** (untuk folder yang dibagikan ke service account): Credentials → Create Credentials → Service account → buat key JSON. Bagikan folder Drive SNBT ke alamat email service account itu (Viewer).
3. Salin `.env.example` menjadi `.env` dan isi salah satu kredensial. **Jangan pernah commit `.env` atau file JSON service account.**

### Menjalankan sync

```bash
npm install
npm run sync            # tarik dari Drive dan gabungkan ke questions.json
npm run sync:dry        # atau: node scripts/sync-drive.mjs --dry-run
```

Flag lain: `--limit N` (proses maksimal N file, untuk mencoba), `--no-ocr` (lewati OCR), `--local-dir <folder> --subtest PU` (uji parser dengan PDF lokal tanpa kredensial).

Setiap kali jalan, script menulis laporan ke `scripts/sync-report.md`: jumlah PDF, soal baru, dan file yang gagal diparse beserta alasannya. PDF yang sudah diunduh di-cache di `scripts/.cache/` (tidak di-commit) dan hanya diunduh ulang bila berubah.

### Otomatis tiap minggu

Workflow `.github/workflows/sync-soal.yml` menjalankan sync seminggu sekali (dan bisa dijalankan manual dari tab Actions). Isi dulu secret repo-nya: `GOOGLE_DRIVE_API_KEY` atau `GOOGLE_SERVICE_ACCOUNT_JSON`. Bila `questions.json` berubah, workflow otomatis commit hasilnya.

### Batasan (jujur)

- **Tidak semua PDF bisa diubah jadi soal otomatis.** PDF hasil scan butuh OCR (lebih lambat dan bisa salah baca); soal yang formatnya tidak beraturan (tabel, gambar, soal bergambar) bisa gagal diparse — periksa `scripts/sync-report.md`.
- **Kunci jawaban** dicocokkan dengan nomor soal dari bagian "Kunci Jawaban"/"Pembahasan". Soal tanpa kunci tidak dimasukkan; soal yang kuncinya tidak cocok ditandai `keyVerified: false`.
- **OCR butuh `poppler-utils`** (`pdftoppm`) terpasang — di GitHub Actions sudah dipasang otomatis oleh workflow.
- Live Drive belum dites tanpa kredensial — isi `.env` dulu, lalu jalankan `npm run sync`.

## Bank soal di Drive

- Folder utama SNBT: https://drive.google.com/drive/folders/1zzAkjKvvCm5YTdSCNC5H_pefV_eiTED8
- PU: https://drive.google.com/drive/folders/1ngFS4qDmGoJ77LiZxOL6BpsMdIGWpY7B
- PK: https://drive.google.com/drive/folders/1yjHPExx2PklxPrOmIeVGQnRL-KuFgCNQ
- PM: https://drive.google.com/drive/folders/1IT-lHyq01C3nEp4dNM1wv6ZpoYZVeNRQ
- PPU: https://drive.google.com/drive/folders/1-bV-CcsKlG3fY9m3Emu93Q5sJ27SRrRT
- PBM: https://drive.google.com/drive/folders/1FBNhgmjGoDBN0XjoWB-vQnXPdbZNeyAS
- LBI: https://drive.google.com/drive/folders/1lfW26Le_eaxOC-zl843xwyRGlv1jPegf
- LBE: https://drive.google.com/drive/folders/1fRMzDh8ExhbsDJWvkoYW4ba_vuVqzpEU
- Tryout: https://drive.google.com/drive/folders/1m1bhCgEVX0ilFikJF9KP2WsjKQnrtGrE
