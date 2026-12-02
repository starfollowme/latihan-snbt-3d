#!/usr/bin/env node
/**
 * make-sample-pdf.mjs — Membuat PDF contoh untuk menguji parser sync-drive.
 *
 * Menghasilkan dua file di scripts/test-fixtures/:
 *  - soal-pu-contoh.pdf  : PDF berbasis teks (3 soal PU + kunci + pembahasan)
 *  - soal-pu-scan.pdf    : PDF hasil "scan" (1 soal PU sebagai gambar saja,
 *                          tanpa lapisan teks) untuk menguji jalur OCR.
 *
 * Jalankan: npm run make-sample
 * Gambar untuk PDF scan dibuat dulu dengan Python + PIL (lihat make-scan-png.py).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, 'test-fixtures');
fs.mkdirSync(OUT_DIR, { recursive: true });

const TEXT_LINES = [
  'Latihan Soal Penalaran Umum - Paket Contoh',
  '',
  '1. Semua buku di rak A adalah buku pelajaran. Sebagian buku pelajaran',
  'berwarna biru. Kesimpulan yang paling tepat adalah ...',
  'A. Semua buku di rak A berwarna biru',
  'B. Sebagian buku di rak A berwarna biru',
  'C. Semua buku berwarna biru ada di rak A',
  'D. Tidak ada buku di rak A yang berwarna biru',
  'E. Sebagian buku pelajaran tidak ada di rak A',
  '',
  '2. Jika semua siswa kelas 12 mengikuti tryout dan sebagian siswa kelas 12',
  'lulus SNBT, maka ...',
  'A. Semua peserta tryout lulus SNBT',
  'B. Sebagian peserta tryout lulus SNBT',
  'C. Semua yang lulus SNBT mengikuti tryout',
  'D. Tidak ada peserta tryout yang lulus SNBT',
  'E. Sebagian siswa kelas 12 tidak mengikuti tryout',
  '',
  '3. Pola bilangan berikut: 2, 6, 12, 20, 30, ... Bilangan berikutnya adalah ...',
  'A. 36',
  'B. 40',
  'C. 42',
  'D. 44',
  'E. 48',
  '',
  'Kunci Jawaban',
  '1. B',
  '2. B',
  '3. C',
  '',
  'Pembahasan',
  '1. B. Sebagian buku pelajaran berwarna biru, dan semua buku di rak A',
  'adalah buku pelajaran, jadi sebagian buku di rak A berwarna biru.',
  '2. B. Sebagian siswa kelas 12 lulus, dan semua siswa kelas 12 mengikuti',
  'tryout, jadi sebagian peserta tryout lulus SNBT.',
  '3. C. Selisihnya 4, 6, 8, 10, jadi selisih berikutnya 12; 30 + 12 = 42.',
];

async function makeTextPdf() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  let y = 800;
  for (const line of TEXT_LINES) {
    page.drawText(line, { x: 50, y, size: 12, font, color: rgb(0, 0, 0) });
    y -= 18;
  }
  const bytes = await doc.save();
  const out = path.join(OUT_DIR, 'soal-pu-contoh.pdf');
  fs.writeFileSync(out, bytes);
  console.log('Ditulis:', out);
}

async function makeScanPdf() {
  const pngPath = path.join(OUT_DIR, 'soal-pu-scan.png');
  if (!fs.existsSync(pngPath)) {
    console.error('Gambar scan tidak ditemukan. Jalankan dulu: python3 scripts/make-scan-png.py');
    process.exitCode = 1;
    return;
  }
  const doc = await PDFDocument.create();
  const png = await doc.embedPng(fs.readFileSync(pngPath));
  const page = doc.addPage([png.width, png.height]);
  page.drawImage(png, { x: 0, y: 0, width: png.width, height: png.height });
  const bytes = await doc.save();
  const out = path.join(OUT_DIR, 'soal-pu-scan.pdf');
  fs.writeFileSync(out, bytes);
  console.log('Ditulis:', out);
}

await makeTextPdf();
await makeScanPdf();
