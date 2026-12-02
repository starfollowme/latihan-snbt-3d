# Latihan SNBT 3D

Web latihan SNBT interaktif dengan peta 3D: tujuh kristal subtes (PU, PPU, PBM, LBI, LBE, PK, PM) mengorbit di atas platform bercincin — seret untuk memutar, klik kristal untuk mulai latihan.

## Isi

- **140 soal latihan orisinal** — 20 soal per subtes, masing-masing dengan kunci jawaban dan pembahasan. Soal di web ini dibuat khusus untuk web ini; bukan soal resmi SNPMB dan bukan isi file PDF di Drive.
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
| `questions.json` | Bank soal: 7 subtes × 20 soal |

Three.js dimuat dari CDN (cdnjs). Tanpa internet, peta 3D tidak tampil tetapi latihan tetap berfungsi.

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
