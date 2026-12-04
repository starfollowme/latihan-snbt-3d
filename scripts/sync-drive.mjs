#!/usr/bin/env node
/**
 * sync-drive.mjs — Tarik soal SNBT dari Google Drive ke questions.json.
 *
 * Cara kerja:
 *  1. Membaca daftar file PDF dari folder-folder Drive (lihat FOLDERS) lewat
 *     Google Drive API v3 — butuh kredensial di .env (lihat .env.example).
 *  2. Mengunduh PDF (dengan cache di scripts/.cache/), mengekstrak teks
 *     dengan pdfjs-dist; halaman hasil scan (hampir tanpa teks) di-OCR
 *     dengan tesseract.js (ind+eng) setelah diraster oleh `pdftoppm`
 *     (poppler-utils — wajib terpasang untuk OCR).
 *  3. Mem-parse teks menjadi soal (nomor, pertanyaan, pilihan A–E, kunci,
 *     pembahasan), lalu menggabungkan ke questions.json yang sudah ada
 *     (soal lama dipertahankan, soal baru ditambahkan, duplikat dibuang).
 *  4. Menulis laporan ke scripts/sync-report.md setiap kali jalan.
 *
 * Mode tanpa kredensial (untuk menguji parser):
 *  node scripts/sync-drive.mjs --local-dir <folder berisi PDF> --subtest PU [--dry-run] [--out <file>]
 *
 * Flag:
 *  --dry-run        List + parse + tulis laporan saja; questions.json tidak diubah.
 *  --limit N        Proses maksimal N file soal (file pembahasan yang cocok tidak dihitung).
 *  --ocr-max-pages N  Maksimal halaman yang di-OCR per file (default 30; 0 = tanpa batas).
 *  --local-dir DIR  Baca PDF dari folder lokal, bukan dari Drive.
 *  --subtest CODE   Subtes untuk file di --local-dir, atau untuk membatasi
 *                    folder Drive yang diproses (PU/PK/PM/PPU/PBM/LBI/LBE).
 *  --name POLA      Hanya proses file soal yang namanya mengandung POLA
 *                    (tidak peka huruf besar/kecil), mis. "[Soal-PK]".
 *  --out FILE       Tulis hasil merge ke FILE (default: questions.json di root proyek).
 *  --no-ocr         Jangan jalankan OCR (halaman scan dilaporkan gagal).
 *
 * Kredensial TIDAK PERNAH dicetak ke log. Jangan commit .env.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import dotenv from 'dotenv';
import { google } from 'googleapis';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(__dirname, '.cache');
const REPORT_PATH = path.join(__dirname, 'sync-report.md');
const DEFAULT_OUT = path.join(PROJECT_ROOT, 'questions.json');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

// ---------------------------------------------------------------------------
// Folder Drive (jangan diubah tanpa memeriksa tautan di README)
// ---------------------------------------------------------------------------
const FOLDERS = {
  PU: { id: '1ngFS4qDmGoJ77LiZxOL6BpsMdIGWpY7B', name: 'PU' },
  PK: { id: '1yjHPExx2PklxPrOmIeVGQnRL-KuFgCNQ', name: 'PK' },
  PM: { id: '1IT-lHyq01C3nEp4dNM1wv6ZpoYZVeNRQ', name: 'PM' },
  PPU: { id: '1-bV-CcsKlG3fY9m3Emu93Q5sJ27SRrRT', name: 'PPU' },
  PBM: { id: '1FBNhgmjGoDBN0XjoWB-vQnXPdbZNeyAS', name: 'PBM' },
  LBI: { id: '1lfW26Le_eaxOC-zl843xwyRGlv1jPegf', name: 'LBI' },
  LBE: { id: '1fRMzDh8ExhbsDJWvkoYW4ba_vuVqzpEU', name: 'LBE' },
};
const TRYOUT_FOLDER = { id: '1m1bhCgEVX0ilFikJF9KP2WsjKQnrtGrE', name: 'Tryout' };
const ROOT_FOLDER = { id: '1zzAkjKvvCm5YTdSCNC5H_pefV_eiTED8', name: 'SNBT' };
const SUBTEST_CODES = Object.keys(FOLDERS);

const DRIVE_FILE_URL = (id) => `https://drive.google.com/file/d/${id}/view`;
const DRIVE_FOLDER_URL = (id) => `https://drive.google.com/drive/folders/${id}`;

// ---------------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const args = { dryRun: false, limit: 0, localDir: null, subtest: null, nameFilter: null, out: DEFAULT_OUT, ocr: true, ocrMaxPages: 30 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--no-ocr') args.ocr = false;
    else if (a === '--limit') args.limit = parseInt(argv[++i], 10) || 0;
    else if (a === '--ocr-max-pages') args.ocrMaxPages = parseInt(argv[++i], 10) || 0;
    else if (a === '--local-dir') args.localDir = argv[++i];
    else if (a === '--subtest') args.subtest = (argv[++i] || '').toUpperCase();
    else if (a === '--name') args.nameFilter = (argv[++i] || '').toLowerCase();
    else if (a === '--out') args.out = path.resolve(argv[++i]);
    else if (a === '--help' || a === '-h') args.help = true;
    else console.warn(`[sync] Flag tidak dikenal, diabaikan: ${a}`);
  }
  return args;
}

function printHelp() {
  console.log(`
Penggunaan:
  npm run sync -- [--dry-run] [--limit N] [--no-ocr]
  node scripts/sync-drive.mjs --local-dir <folder PDF> --subtest PU [--dry-run] [--out <file>]

Kredensial (di .env, JANGAN di-commit):
  GOOGLE_DRIVE_API_KEY=...            untuk file Drive yang dibagikan publik
  GOOGLE_SERVICE_ACCOUNT_JSON=...     path ke file JSON service account
`);
}

function normalizeText(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[“”"']/g, '"')
    .replace(/[^a-z0-9\u00C0-\u024F ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------------------------------------------------------------------------
// Autentikasi Drive
// ---------------------------------------------------------------------------
function buildDriveClient() {
  const saPath = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  if (saPath) {
    const abs = path.resolve(PROJECT_ROOT, saPath);
    if (!fs.existsSync(abs)) throw new Error(`File service account tidak ditemukan: ${saPath}`);
    const credentials = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/drive.readonly'],
    });
    return google.drive({ version: 'v3', auth });
  }
  if (apiKey) {
    return google.drive({ version: 'v3', auth: apiKey });
  }
  return null; // mode lokal
}

// ---------------------------------------------------------------------------
// Listing Drive (rekursif, dengan paginasi)
// ---------------------------------------------------------------------------
async function listFolderFiles(drive, folderId) {
  const files = [];
  let pageToken = undefined;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, mimeType, modifiedTime, size, shortcutDetails)',
      pageSize: 100,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    files.push(...(res.data.files || []));
    pageToken = res.data.nextPageToken;
  } while (pageToken);
  return files;
}

async function collectDrivePdfs(drive, stats, { subtest: onlySubtest } = {}) {
  const found = []; // {id, name, subtest, isTryout, isPembahasan, folderPath, modifiedTime, size}
  async function walk(folderId, folderPath, subtest, isTryout) {
    const items = await listFolderFiles(drive, folderId);
    for (const item of items) {
      const childPath = folderPath ? `${folderPath}/${item.name}` : item.name;
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        const isPembahasan = /pembahasan/i.test(item.name);
        const codeInName = SUBTEST_CODES.find((c) => new RegExp(`\\b${c}\\b`, 'i').test(item.name));
        await walk(item.id, childPath, codeInName || subtest, isTryout);
        // tandai folder pembahasan lewat nama saat file diproses di bawah
        void isPembahasan;
      } else if (item.mimeType === 'application/vnd.google-apps.shortcut') {
        stats.skippedShortcuts++;
      } else if (item.mimeType === 'application/pdf') {
        found.push({
          id: item.id,
          name: item.name,
          subtest,
          isTryout,
          isPembahasan: /pembahasan/i.test(childPath),
          folderPath: childPath,
          modifiedTime: item.modifiedTime,
          size: item.size,
        });
      } else {
        stats.skippedNonPdf++;
      }
    }
  }
  for (const [code, folder] of Object.entries(FOLDERS)) {
    if (onlySubtest && code !== onlySubtest) continue;
    await walk(folder.id, folder.name, code, false);
  }
  if (!onlySubtest) await walk(TRYOUT_FOLDER.id, TRYOUT_FOLDER.name, null, true);
  return found;
}

// ---------------------------------------------------------------------------
// Download + cache
// ---------------------------------------------------------------------------
async function downloadPdf(drive, file, stats) {
  ensureDir(CACHE_DIR);
  const pdfPath = path.join(CACHE_DIR, `${file.id}.pdf`);
  const metaPath = path.join(CACHE_DIR, `${file.id}.json`);
  if (fs.existsSync(pdfPath) && fs.existsSync(metaPath)) {
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta.modifiedTime === file.modifiedTime && String(meta.size) === String(file.size)) {
        stats.cacheHits++;
        return pdfPath;
      }
    } catch { /* cache rusak -> unduh ulang */ }
  }
  const res = await drive.files.get({ fileId: file.id, alt: 'media' }, { responseType: 'arraybuffer' });
  fs.writeFileSync(pdfPath, Buffer.from(res.data));
  fs.writeFileSync(metaPath, JSON.stringify({ modifiedTime: file.modifiedTime, size: file.size }));
  stats.downloaded++;
  return pdfPath;
}

// ---------------------------------------------------------------------------
// Ekstraksi teks PDF (+ OCR fallback untuk halaman hasil scan)
// ---------------------------------------------------------------------------
let ocrWorker = null;
async function getOcrWorker() {
  if (!ocrWorker) {
    ocrWorker = await createWorker(['ind', 'eng']);
  }
  return ocrWorker;
}

async function ocrPage(pdfPath, pageNum, tmpDir) {
  const prefix = path.join(tmpDir, `page-${pageNum}`);
  await execFileAsync('pdftoppm', ['-png', '-r', '200', '-f', String(pageNum), '-l', String(pageNum), pdfPath, prefix]);
  const png = fs.readdirSync(tmpDir).find((f) => f.startsWith(`page-${pageNum}-`) && f.endsWith('.png'));
  if (!png) throw new Error('pdftoppm tidak menghasilkan gambar');
  const worker = await getOcrWorker();
  const { data } = await worker.recognize(path.join(tmpDir, png));
  return data.text || '';
}

async function extractText(pdfPath, { useOcr, ocrMaxPages = 30 }) {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const pdf = await getDocument({ data, isEvalSupported: false }).promise;
  const pages = [];
  const cap = ocrMaxPages > 0 ? ocrMaxPages : Infinity;
  let ocrUsedPages = 0;
  let ocrSkippedPages = 0;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'snbt-ocr-'));
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      let text = content.items.map((it) => it.str).join('\n');
      let ocrUsed = false;
      if (text.trim().length < 30 && useOcr) {
        if (ocrUsedPages >= cap) {
          ocrSkippedPages++;
        } else {
          try {
            const ocrText = await ocrPage(pdfPath, n, tmpDir);
            if (ocrText.trim().length > text.trim().length) {
              text = ocrText;
              ocrUsed = true;
              ocrUsedPages++;
            }
          } catch (e) {
            pages.push({ num: n, text, ocrUsed, ocrError: e.message });
            continue;
          }
        }
      }
      pages.push({ num: n, text, ocrUsed });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return { numPages: pdf.numPages, text: pages.map((p) => p.text).join('\n'), pages, ocrUsedPages, ocrSkippedPages };
}

// ---------------------------------------------------------------------------
// Parsing soal dari teks
// ---------------------------------------------------------------------------
const QUESTION_START = /^(?:Soal\s+)?(\d{1,3})\.\s*(.*)$/;
const OPTION_LINE = /^\(?([A-Ea-e])[\)\.]\s*(.*)$/;
const OPTION_INLINE = /\b([A-E])[\.\)]\s*/g;
const SECTION_HEADER = /^(kunci\s+jawaban|kunci|pembahasan|jawaban)\b/i;
const PASSAGE_INTRO = /^(perhatikan|berikut adalah|teks\s+\d|bacaan berikut|gambar\s+\d|tabel\s+\d)/i;
// Label/angka grafik yang terselip di antara opsi (pdfjs membaca label chart
// setelah opsi soal lain) - bukan isi opsi. Mis. "Divisi A", "Tidak diterima",
// "Axis Title", deret angka "20 30 40 ...".
const CHART_JUNK = /^(axis title|tidak diterima|diterima|divisi [a-e]|sumbu [xy])$/i;
// Soal yang merujuk tabel/grafik ("tabel berikut", "perhatikan tabel") tapi
// prompt-nya tidak memuat angka data tabel itu - soal tersebut tidak bisa
// dijawab dari teksnya saja. Angka nomor soal ("nomor 10 dan 11") bukan data,
// jadi dihapus dulu sebelum dicek. "Gambar"/"diagram" tidak ikut: datanya
// bisa berupa deskripsi kata, bukan angka.
const FIGURE_REF = /(tabel|grafik) berikut|perhatikan (tabel|grafik)/i;
// Baris header/footer yang bukan isi soal (muncul sendiri di halaman slide).
const PAKET_NOISE_LINE = /^(penalaran umum|penalaran matematika|pengetahuan kuantitatif|pengetahuan dan pemahaman umum|pemahaman bacaan.*|literasi.*|oleh:.*|live class|waktunya|bersama:.*|persiapan snbt|terima kasih|terima|kasih|fida|(kak )?lucy|airdrop.*|qr|code|bagian \d+|paket|our social media|@\w+|@\d{4}.*|.*all rights reserved.*|doc[.:].*|kompilasi.*soal.*|www\.\S+)$/i;

function parseKeySection(text) {
  // Mengembalikan Map nomor -> huruf kunci, dari bagian "Kunci Jawaban".
  const keys = new Map();
  const lines = text.split('\n');
  let inKeySection = false;
  let pendingNum = null; // nomor di baris sendiri ("1."), kunci di baris berikut
  for (const raw of lines) {
    const line = raw.trim();
    if (/^kunci\s+jawaban/i.test(line)) { inKeySection = true; pendingNum = null; continue; }
    if (inKeySection && SECTION_HEADER.test(line) && !/^kunci\s+jawaban/i.test(line)) break;
    if (!inKeySection) continue;
    const bare = line.match(/^(\d{1,3})[\.\)]\s*$/);
    if (bare) { pendingNum = parseInt(bare[1], 10); continue; }
    if (pendingNum !== null) {
      const lm = line.match(/^\(?([A-E])\)?\s*$/);
      if (lm) { keys.set(pendingNum, lm[1]); pendingNum = null; continue; }
      pendingNum = null;
    }
    // Format: "1. B", "1 B", "1. (B)", "1. B - ...", "1. B. ..." ; juga "1. B  2. C" sebaris
    const matches = [...line.matchAll(/(\d{1,3})\s*[\.\)\-:]\s*\(?([A-E])\)?\b/g)];
    for (const m of matches) keys.set(parseInt(m[1], 10), m[2]);
  }
  return keys;
}

function parsePembahasanSection(text, { forceAll = false } = {}) {
  // Mengembalikan Map nomor -> { key, explanation } dari bagian "Pembahasan".
  // Format entri: "1. (C) <penjelasan...>", "1. C. <penjelasan...>", "1. (D) ...".
  // Dengan forceAll=true (file pembahasan), entri dikumpulkan dari seluruh
  // teks - banyak file pembahasan tidak punya baris judul "Pembahasan".
  // Kunci harus diikuti pemisah ("(C) " atau "C. ") supaya kata seperti
  // "Alat" di awal penjelasan tidak salah dibaca sebagai kunci A.
  // Teks PDF sering memecah entri ke beberapa baris ("1." / "(C)" / teks),
  // jadi entri dilacak dengan state machine, bukan satu regex per baris.
  const out = new Map();
  const lines = text.split('\n');
  let collecting = forceAll;
  let cur = null; // { num, key, explanation }
  // Entri pertama yang punya kunci menang: file pembahasan bisa memuat
  // baris "N." lain di dalam penjelasan (mis. "2. . Demikian...") dan
  // penanda opsi bernomor "1)".."5)" dari soal lain di file yang sama -
  // baris-baris itu tidak boleh menimpa kunci yang sudah terverifikasi.
  // Bila entri pertama belum punya kunci, entri berkunci berikutnya boleh
  // menggantikannya (urutan baca PDF bisa teracak antar kolom).
  const flush = () => {
    if (cur && (cur.key || cur.explanation)) {
      const existing = out.get(cur.num);
      if (!existing) out.set(cur.num, { key: cur.key, explanation: cur.explanation.trim() });
      else if (!existing.key && cur.key) out.set(cur.num, { key: cur.key, explanation: cur.explanation.trim() });
    }
    cur = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (/^pembahasan/i.test(line)) { collecting = true; continue; }
    if (!collecting) continue;
    // Nomor entri memakai titik ("1.", "2.") - bukan kurung ("1)"), karena
    // "1)".."5)" adalah penanda opsi soal lain di dalam file yang sama.
    let m = line.match(/^(\d{1,3})\.\s*$/);
    if (m) { flush(); cur = { num: parseInt(m[1], 10), key: null, explanation: '' }; continue; }
    m = line.match(/^(\d{1,3})\.\s+(?:\(([A-E])\)\s+|([A-E])[\.\)]\s+)?(.*)$/);
    if (m) { flush(); cur = { num: parseInt(m[1], 10), key: m[2] || m[3] || null, explanation: (m[4] || '').trim() }; continue; }
    if (!cur) continue;
    if (!cur.key && !cur.explanation) {
      const km = line.match(/^(?:\(([A-E])\)|([A-E])[\.\)])\s*(.*)$/);
      if (km) { cur.key = km[1] || km[2]; cur.explanation = (km[3] || '').trim(); continue; }
    }
    if (line && cur.explanation.length < 1000) cur.explanation += (cur.explanation ? ' ' : '') + line;
  }
  flush();
  return out;
}


function parsePaketUnit(unit, subtest) {
  // Satu unit soal format "Paket": baris-baris teks satu soal (satu halaman
  // slide Fida, atau satu blok "LATIHAN SOAL n" pada slide Kak Lucy).
  // Mengembalikan { question } bila ada 5 opsi + kunci terverifikasi,
  // { pending } bila 5 opsi tapi belum ada kunci, { skip } bila tidak
  // memenuhi syarat. Kunci TIDAK pernah ditebak: tanpa "Jawaban: X" yang
  // eksplisit, soal masuk pending (bukan import).
  const promptLines = [];
  const options = [];
  let currentLetter = -1;
  let inPembahasan = false;
  let explanation = '';
  let keyLetter = null;
  for (const raw of unit.lines) {
    const line = raw.trim();
    if (!line) continue;
    if (PAKET_NOISE_LINE.test(line)) continue;
    // Kunci inline "Jawaban: X" - dicek di SETIAP baris, bukan hanya setelah
    // judul "PEMBAHASAN": sebagian slide pembahasan tidak punya judul itu
    // (mis. slide Kak Lucy langsung menulis "Jawaban: E" setelah opsi).
    const jm = line.match(/jawaban\s*:\s*\(?([A-E])\)?/i);
    if (jm) { if (!keyLetter) keyLetter = jm[1]; continue; }
    if (/^pembahasan/i.test(line)) { inPembahasan = true; continue; }
    if (inPembahasan) { explanation += (explanation ? ' ' : '') + line; continue; }
    const om = line.match(OPTION_LINE);
    if (om) {
      const idx = 'ABCDE'.indexOf(om[1].toUpperCase());
      // Penanda yang berulang: kemunculan terakhir menang. Di slide Lucy,
      // penanda "b." muncul dua kali - sekali dengan kata nyasar "Trees"
      // (label diagram) dan sekali dengan opsi sebenarnya; tanpa reset,
      // opsi B tercemar menjadi "Trees Aira tidak lolos UTBK".
      options[idx] = om[2].trim();
      currentLetter = idx;
      continue;
    }
    if (currentLetter >= 0) {
      const cur = options[currentLetter] || '';
      options[currentLetter] = (cur ? cur + ' ' : '') + line;
    } else {
      promptLines.push(line);
    }
  }
  let prompt = promptLines.join(' ').replace(/\s+/g, ' ').trim();
  let opts = options.filter((o) => o !== undefined && o !== null && String(o).trim() !== '');
  if (opts.length < 5) {
    const inline = splitInlineOptions(prompt);
    if (inline && inline.options.length === 5) { prompt = inline.prompt; opts = inline.options; }
  }
  if (!prompt || prompt.length < 10) return { skip: 'teks soal terlalu pendek' };
  if (FIGURE_REF.test(prompt) && !/\d/.test(prompt.replace(/nomor\s+\d+(\s+dan\s+\d+)?/gi, '').replace(/soal\s+\d+/gi, ''))) return { skip: 'soal merujuk tabel/grafik yang tidak terbaca di teks' };
  if (opts.length !== 5) return { skip: `pilihan jawaban hanya ${opts.length} (butuh 5)` };
  if (!keyLetter) return { pending: { num: unit.num, subtest, prompt, options: opts, explanation, keyVerified: false } };
  return { question: { num: unit.num, subtest, prompt, options: opts, answer: 'ABCDE'.indexOf(keyLetter), explanation, keyVerified: true } };
}

function normalizePaketCore(name) {
  // Inti nama paket untuk mencocokkan soal <-> pembahasan:
  // "[SNBT-PU] Paket Soal 001" dan "[PEMBAHASAN-PU] Paket Soal 001"
  // sama-sama -> "paket soal 1"; "[Soal-PU] Paket 003" dan
  // "[Pembahasan-PU] Paket 003" -> "paket 3"; "Paket 3. Penalaran Umum"
  // -> "paket 3 penalaran umum" (tidak cocok dengan "paket 3" - benar,
  // karena file Fida itu tidak punya pembahasan).
  return name.toLowerCase()
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/pembahasan/g, ' ')
    .replace(/\.pdf$/i, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b0+(\d)/g, '$1');
}

function parseUnnumberedPaket(pages, { subtest }) {
  // Format "Paket" tanpa nomor soal. Dua varian yang teramati:
  //  - Slide Fida: satu soal per halaman, diakhiri nomor halaman (footer).
  //  - Slide Kak Lucy: tiap soal diawali "LATIHAN SOAL n" dan diikuti
  //    "PEMBAHASAN : ... Jawaban: X" (bisa merentang beberapa halaman,
  //    dan slide yang sama bisa terulang — duplikat dibuang saat merge).
  const cleaned = (pages || []).map((p) => {
    const lines = p.text.split('\n').map((l) => l.trim()).filter((l) => l !== '');
    // Buang footer nomor halaman: baris terakhir yang hanya angka dan nilainya
    // sama dengan nomor halaman (atau satu kurangnya, karena halaman judul).
    while (lines.length && /^\d{1,3}$/.test(lines[lines.length - 1])) {
      const v = parseInt(lines[lines.length - 1], 10);
      if (v === p.num || v === p.num - 1) lines.pop();
      else break;
    }
    return { num: p.num, lines };
  });
  const hasHeaders = cleaned.some((pg) => pg.lines.some((l) => /latihan\s+soal\s+\d+/i.test(l)));
  const units = [];
  if (hasHeaders) {
    let cur = null;
    for (const pg of cleaned) {
      for (const line of pg.lines) {
        const hm = line.match(/latihan\s+soal\s+(\d+)/i);
        if (hm) { cur = { num: parseInt(hm[1], 10), lines: [] }; units.push(cur); continue; }
        if (cur) cur.lines.push(line);
      }
    }
  } else {
    let n = 0;
    for (const pg of cleaned) {
      const lines = pg.lines.filter((l) => !PAKET_NOISE_LINE.test(l));
      if (lines.length === 0) continue;
      units.push({ num: ++n, lines });
    }
  }
  const questions = [];
  const pending = [];
  const skipped = [];
  for (const unit of units) {
    const r = parsePaketUnit(unit, subtest);
    if (r.question) questions.push(r.question);
    else if (r.pending) pending.push(r.pending);
    else skipped.push({ num: unit.num, reason: r.skip });
  }
  // Slide yang sama bisa terulang (slide Kak Lucy mengulang tiap soal 2-5x):
  // pending yang prompt-nya sama dengan soal yang sudah terimport, atau sama
  // dengan pending lain, dibuang diam-diam - bukan kegagalan.
  const seenPrompts = new Set(questions.map((q) => normalizeText(q.prompt)));
  const dedupedPending = pending.filter((p) => {
    const n = normalizeText(p.prompt);
    if (seenPrompts.has(n)) return false;
    seenPrompts.add(n);
    return true;
  });
  return { questions, pending: dedupedPending, skipped };
}

function splitInlineOptions(prompt) {
  // Opsi yang tertulis sebaris di dalam prompt, mis. "A. 25 B. 26 C. 27
  // D. 28 E. 29" atau "... (A) x (B) y (C) z (D) w (E) v".
  // Mengembalikan { prompt, options } hanya bila tepat 5 penanda A-E
  // berurutan ditemukan; bila tidak, null (soal tetap di-skip, bukan ditebak).
  const re = /(?:^|\s)\(?([A-E])[.\)]\s+/g;
  const marks = [];
  let m;
  while ((m = re.exec(prompt)) !== null) marks.push({ letter: m[1], index: m.index, end: m.index + m[0].length });
  if (marks.length !== 5) return null;
  if (marks.map((x) => x.letter).join('') !== 'ABCDE') return null;
  const options = marks.map((mk, i) => {
    const end = i < 4 ? marks[i + 1].index : prompt.length;
    return prompt.slice(mk.end, end).trim();
  });
  if (options.some((o) => !o)) return null;
  return { prompt: prompt.slice(0, marks[0].index).trim(), options };
}

function parseQuestionsFromText(text, { fileName, subtest, pages }) {
  const keys = parseKeySection(text);
  const pembahasan = parsePembahasanSection(text);
  // Buang footer nomor halaman per halaman (bila info halaman tersedia)
  // SEBELUM parsing: nilai opsi sering berupa angka polos ("4", "6", "8")
  // dan harus dipertahankan - jadi footer dibuang di sini, bukan dengan
  // melewati semua baris angka saat parsing opsi.
  let workText = text;
  if (pages && pages.length) {
    workText = pages.map((p) => {
      const ls = p.text.split('\n');
      while (ls.length) {
        const last = ls[ls.length - 1].trim();
        if (/^\d{1,3}$/.test(last)) {
          const v = parseInt(last, 10);
          if (v === p.num || v === p.num - 1) { ls.pop(); continue; }
        }
        break;
      }
      return ls.join('\n');
    }).join('\n');
  }
  const lines = workText.split('\n').map((l) => l.trimEnd());
  const blocks = []; // { num, lines: [] }
  let current = null;
  let inKeyOrPembahasan = false;
  const preLines = []; // bacaan sebelum nomor soal pertama (milik soal pertama)
  // Mulai blok soal baru bernomor n (dengan bacaan pendahulu bila ada).
  const startBlock = (n, firstLine) => {
    // Bacaan pendahulu ikut hanya bila cukup panjang (>= 150 karakter):
    // cover/sampul (nama penulis, "Persiapan SNBT 2025", "10 -15") pendek
    // dan harus dibuang, sedangkan bacaan soal sungguhan panjang.
    const pre = preLines.length > 0 && preLines.join(' ').length >= 150 ? [...preLines] : [];
    preLines.length = 0;
    current = { num: n, lines: [...pre, ...(firstLine ? [firstLine] : [])] };
    blocks.push(current);
  };
  // Nomor soal naik berurutan (toleransi satu nomor loncat, mis. 4 -> 6).
  // Baris "N." yang jauh lebih besar (mis. "64." dari nilai "menghasilkan
  // 64." di tengah kalimat soal) atau lebih kecil (baris tabel) bukan soal
  // baru - masukkan sebagai isi soal berjalan.
  const isNextQuestion = (n) => !current || (n > current.num && n <= current.num + 2);
  let pendingSoal = false; // baris "SOAL" lalu nomor di baris berikut ("SOAL" / "1")
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    // Awal bagian kunci/pembahasan di DALAM file soal: hanya baris yang
    // persis "Pembahasan" (atau "Kunci Jawaban"). Label "Pembahasan Soal"
    // yang muncul berulang sebelum kelompok soal (file kompilasi) BUKAN
    // bagian kunci - perlakukan sebagai batas blok, bukan pemicu mode kunci.
    if (/^kunci\s+jawaban/i.test(line) || /^pembahasan\s*[:.]?\s*$/i.test(line)) { inKeyOrPembahasan = true; current = null; continue; }
    if (/^pembahasan soal\b/i.test(line)) { current = null; continue; }
    if (inKeyOrPembahasan && QUESTION_START.test(line) && !SECTION_HEADER.test(line)) {
      // Nomor di dalam bagian pembahasan: bukan soal baru.
      if (current) current.lines.push(line);
      continue;
    }
    if (inKeyOrPembahasan && SECTION_HEADER.test(line)) continue;
    if (inKeyOrPembahasan) { if (current) current.lines.push(line); continue; }
    // Label "TIPE SOAL: ..." / "Materi: ..." bukan isi soal - jangan masuk ke prompt.
    if (/^(tipe soal|materi)\s*:/i.test(line)) continue;
    // Format "SOAL 1" (tanpa titik) atau "SOAL" lalu "1" di baris berikut.
    if (/^soal$/i.test(line)) { pendingSoal = true; continue; }
    if (pendingSoal) {
      pendingSoal = false;
      const nm = line.match(/^(\d{1,3})$/);
      if (nm) {
        const n = parseInt(nm[1], 10);
        if (!isNextQuestion(n)) { if (current) current.lines.push(line); continue; }
        startBlock(n, null);
        continue;
      }
      // Bukan nomor - proses baris ini seperti biasa di bawah.
    }
    const sm = line.match(/^soal\s+(\d{1,3})$/i);
    if (sm) {
      const n = parseInt(sm[1], 10);
      if (!isNextQuestion(n)) { if (current) current.lines.push(line); continue; }
      startBlock(n, null);
      continue;
    }
    // Nomor soal tanpa titik, dua digit berawalan nol ("01 Nilai dari") -
    // format kompilasi. Pola ini sempit (angka "01".."09" + teks) sehingga
    // kecil risiko salah tangkap baris isi.
    const zm = line.match(/^(0\d)\s+(.+)$/);
    if (zm) {
      const n = parseInt(zm[1], 10);
      if (!isNextQuestion(n)) { if (current) current.lines.push(line); continue; }
      startBlock(n, zm[2]);
      continue;
    }
    const qm = line.match(QUESTION_START);
    if (qm) {
      const n = parseInt(qm[1], 10);
      // isNextQuestion: nomor naik berurutan (toleransi satu loncat).
      if (!isNextQuestion(n)) { if (current) current.lines.push(line); continue; }
      startBlock(n, qm[2] || null);
      continue;
    }
    if (current) current.lines.push(line);
    else if (!PAKET_NOISE_LINE.test(line)) preLines.push(line);
  }

  const questions = [];
  const pending = []; // 5 opsi + prompt lengkap, tapi belum ada kunci -> dilengkapi dari file pembahasan paket yang sama
  const skipped = [];
  // Bila tidak ada satu pun blok bernomor, coba format "Paket" tanpa nomor.
  if (blocks.length === 0) {
    const un = parseUnnumberedPaket(pages || [{ num: 1, text }], { subtest });
    return { questions: un.questions, pending: un.pending, skipped: un.skipped, keyCount: keys.size, pembahasanCount: pembahasan.size };
  }
  let carryLines = []; // baris pengantar/bacaan sesudah opsi terakhir -> jadi prompt soal berikutnya
  for (const block of blocks) {
    const linesToParse = [...carryLines, ...block.lines];
    carryLines = [];
    let promptLines = [];
    let options = [];
    let currentOpt = -1;
    let trailing = false;
    let inChartJunk = false; // sedang melewati label/angka grafik
    const trailingLines = [];
    for (const line of linesToParse) {
      const t = line.trim();
      if (!t) continue;
      if (PAKET_NOISE_LINE.test(t)) continue; // header (footer angka sudah dibuang di atas)
      const om = t.match(OPTION_LINE);
      if (om) {
        trailing = false;
        inChartJunk = false;
        currentOpt = 'ABCDE'.indexOf(om[1].toUpperCase());
        options[currentOpt] = om[2].trim();
      } else if (currentOpt >= 0 && PASSAGE_INTRO.test(t)) {
        // Pengantar bacaan soal berikutnya muncul setelah opsi selesai
        // (mis. "Perhatikan teks berikut..." / "Berikut adalah...") -
        // bacaan itu milik soal berikutnya, bukan lanjutan opsi ini.
        trailing = true;
        inChartJunk = false;
        trailingLines.push(line);
        currentOpt = -1;
      } else if (trailing) {
        trailingLines.push(line);
      } else if (currentOpt >= 0) {
        const cur = options[currentOpt] || '';
        // Label grafik ("Divisi A", "Tidak diterima", "Axis Title") yang
        // terselip setelah opsi BERISI: buang baris itu beserta deret
        // angka/label grafik yang mengikutinya, supaya tidak mencemari opsi.
        // Syarat opsi sudah berisi penting: "Divisi A" juga bisa menjadi
        // ISI opsi yang sah (soal 10/11 paket 003) bila penanda opsi kosong.
        if (cur && CHART_JUNK.test(t)) { inChartJunk = true; continue; }
        if (inChartJunk) continue;
        // Opsi sudah selesai (diakhiri titik) lalu muncul baris baru -> itu
        // pengantar/bacaan soal berikutnya, bukan lanjutan opsi ini.
        if (/[.!?…]\s*$/.test(cur)) { trailing = true; trailingLines.push(line); currentOpt = -1; }
        else options[currentOpt] = (cur ? cur + ' ' : '') + t;
      } else {
        promptLines.push(line);
      }
    }
    carryLines = trailingLines;
    let prompt = promptLines.join(' ').replace(/\s+/g, ' ').trim();
    // Opsi sebaris di dalam prompt (mis. "A. x B. y C. z")
    if (options.filter(Boolean).length < 5) {
      const inline = splitInlineOptions(prompt);
      if (inline && inline.options.length === 5) {
        prompt = inline.prompt;
        options = inline.options;
      }
    }
    options = options.filter((o) => o !== undefined && o !== null && String(o).trim() !== '');
    const keyLetter = keys.get(block.num) || pembahasan.get(block.num)?.key || null;
    const explanation = pembahasan.get(block.num)?.explanation || '';
    if (!prompt || prompt.length < 10) { skipped.push({ num: block.num, reason: 'teks soal terlalu pendek / tidak terbaca' }); continue; }
    // Merujuk tabel/grafik tapi prompt tidak memuat angka data (setelah
    // nomor soal dihapus) -> tabelnya tidak terbaca, soal tidak bisa dijawab.
    if (FIGURE_REF.test(prompt) && !/\d/.test(prompt.replace(/nomor\s+\d+(\s+dan\s+\d+)?/gi, '').replace(/soal\s+\d+/gi, ''))) { skipped.push({ num: block.num, reason: 'soal merujuk tabel/grafik yang tidak terbaca di teks' }); continue; }
    if (options.length !== 5) { skipped.push({ num: block.num, reason: `pilihan jawaban hanya ${options.length} (butuh 5)` }); continue; }
    if (!keyLetter) {
      pending.push({ num: block.num, subtest, prompt, options, explanation, keyVerified: false });
      continue;
    }
    questions.push({
      num: block.num,
      subtest,
      prompt,
      options,
      answer: 'ABCDE'.indexOf(keyLetter),
      explanation,
      keyVerified: true,
    });
  }
  return { questions, pending, skipped, keyCount: keys.size, pembahasanCount: pembahasan.size };
}

// ---------------------------------------------------------------------------
// File lokal (mode --local-dir)
// ---------------------------------------------------------------------------
function walkLocalPdfs(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkLocalPdfs(full));
    else if (entry.isFile() && /\.pdf$/i.test(entry.name)) out.push(full);
  }
  return out.sort();
}

function subtestFromPath(filePath, fallback) {
  const parts = filePath.split(path.sep);
  for (const part of parts) {
    const code = SUBTEST_CODES.find((c) => c.toLowerCase() === part.toLowerCase());
    if (code) return code;
  }
  return fallback || null;
}

// ---------------------------------------------------------------------------
// Merge + laporan
// ---------------------------------------------------------------------------
function loadBank(outPath) {
  if (!fs.existsSync(outPath)) return null;
  return JSON.parse(fs.readFileSync(outPath, 'utf8'));
}

function mergeBank(existing, parsed, stats) {
  const seen = new Set(existing.questions.map((q) => normalizeText(q.prompt)));
  const maxNum = {};
  for (const q of existing.questions) {
    const m = q.id.match(/^([a-z]+)(\d+)$/i);
    if (m) maxNum[q.subtest] = Math.max(maxNum[q.subtest] || 0, parseInt(m[2], 10));
  }
  const added = [];
  for (const q of parsed) {
    const norm = normalizeText(q.prompt);
    if (seen.has(norm)) { stats.duplicates++; continue; }
    seen.add(norm);
    maxNum[q.subtest] = (maxNum[q.subtest] || 0) + 1;
    const id = `${q.subtest.toLowerCase()}${maxNum[q.subtest]}`;
    added.push({
      id,
      subtest: q.subtest,
      prompt: q.prompt,
      options: q.options,
      answer: q.answer,
      explanation: q.explanation || '',
      ...(q.source ? { source: q.source } : {}),
      keyVerified: q.keyVerified === true,
    });
    stats.added++;
  }
  const bank = {
    ...existing,
    questions: [...existing.questions, ...added],
  };
  for (const st of bank.subtests) {
    st.questionCount = bank.questions.filter((q) => q.subtest === st.code).length;
  }
  return { bank, added };
}

function writeReport(stats, { dryRun, startedAt }) {
  const lines = [];
  lines.push('# Laporan Sinkronisasi Soal dari Drive');
  lines.push('');
  lines.push(`- Waktu: ${new Date(startedAt).toISOString()} (dijalankan ${dryRun ? 'dalam mode --dry-run (questions.json TIDAK diubah)' : 'normal'})`);
  lines.push(`- PDF ditemukan di Drive: ${stats.pdfsTotal || stats.pdfsFound} (diproses: ${stats.pdfsFound})`);
  lines.push(`- PDF diunduh: ${stats.downloaded} (dari cache: ${stats.cacheHits})`);
  lines.push(`- PDF berhasil diparse menjadi soal: ${stats.pdfsParsed}`);
  lines.push(`- Soal baru ditambahkan: ${stats.added}`);
  lines.push(`- Duplikat dilewati: ${stats.duplicates}`);
  lines.push(`- Shortcut dilewati: ${stats.skippedShortcuts}`);
  lines.push(`- File non-PDF dilewati: ${stats.skippedNonPdf}`);
  lines.push(`- File Tryout campuran dilewati (subtes per soal belum didukung): ${stats.tryoutSkipped}`);
  lines.push(`- File pembahasan diproses: ${stats.pembahasanFiles}`);
  lines.push(`- Soal dilengkapi kuncinya dari file pembahasan paket yang sama: ${stats.pendingCompleted}`);
  if (stats.ocrSkippedPages) lines.push(`- Halaman scan dilewati karena batas OCR per file: ${stats.ocrSkippedPages}`);
  lines.push('');
  lines.push('## Soal per subtes (total setelah merge)');
  for (const [code, n] of Object.entries(stats.perSubtest)) lines.push(`- ${code}: ${n}`);
  lines.push('');
  lines.push('## File gagal diparse');
  if (stats.failures.length === 0) lines.push('Tidak ada.');
  for (const f of stats.failures) lines.push(`- **${f.file}** — ${f.reason}`);
  lines.push('');
  lines.push('## Soal dilewati (tanpa kunci / format tidak lengkap)');
  if (stats.skippedQuestions.length === 0) lines.push('Tidak ada.');
  for (const s of stats.skippedQuestions) lines.push(`- ${s.file} soal no. ${s.num} — ${s.reason}`);
  lines.push('');
  lines.push('## Catatan');
  lines.push('- Halaman hasil scan di-OCR dengan tesseract.js (ind+eng); hasil OCR bisa salah baca — periksa soal yang ditandai dari OCR di questions.json.');
  lines.push('- Kunci jawaban dicocokkan dengan nomor soal dari bagian "Kunci Jawaban"/"Pembahasan" di file yang sama, atau dari file pembahasan dengan identitas paket yang SAMA (nama file yang dinormalisasi harus sama persis); soal tanpa kunci tidak dimasukkan.');
  lines.push('- File Tryout campuran dilewati karena satu file berisi banyak subtes; file non-PDF (mis. PPTX) tidak diparse.');
  fs.writeFileSync(REPORT_PATH, lines.join('\n'));
  return REPORT_PATH;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const startedAt = Date.now();
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { printHelp(); return; }
  if (args.subtest && !SUBTEST_CODES.includes(args.subtest)) {
    console.error(`[sync] Subtes tidak dikenal: ${args.subtest} (pilih: ${SUBTEST_CODES.join(', ')})`);
    process.exitCode = 2;
    return;
  }

  const stats = {
    pdfsFound: 0, pdfsTotal: 0, downloaded: 0, cacheHits: 0, pdfsParsed: 0,
    added: 0, duplicates: 0, skippedShortcuts: 0, skippedNonPdf: 0,
    tryoutSkipped: 0, pembahasanFiles: 0, pendingCompleted: 0, ocrSkippedPages: 0,
    perSubtest: {}, failures: [], skippedQuestions: [],
  };

  let filesToProcess = []; // {pdfPath, name, subtest, isTryout, isPembahasan, source, id?}
  let drive = null;

  if (args.localDir) {
    const dir = path.resolve(args.localDir);
    if (!fs.existsSync(dir)) { console.error(`[sync] Folder tidak ditemukan: ${dir}`); process.exitCode = 2; return; }
    const pdfs = walkLocalPdfs(dir);
    for (const p of pdfs) {
      const subtest = subtestFromPath(p, args.subtest);
      filesToProcess.push({
        pdfPath: p, name: path.basename(p), subtest,
        isTryout: /tryout/i.test(p), isPembahasan: /pembahasan/i.test(p),
        source: `local:${path.relative(PROJECT_ROOT, p)}`,
      });
    }
    console.log(`[sync] Mode lokal: ${pdfs.length} PDF di ${dir}`);
  } else {
    drive = buildDriveClient();
    if (!drive) {
      console.error('[sync] Tidak ada kredensial Drive di .env.\nIsi GOOGLE_DRIVE_API_KEY atau GOOGLE_SERVICE_ACCOUNT_JSON di .env (lihat .env.example),\natau uji parser dengan: node scripts/sync-drive.mjs --local-dir <folder PDF> --subtest PU --dry-run');
      process.exitCode = 2;
      return;
    }
    console.log('[sync] Mengumpulkan daftar PDF dari Drive…');
    const found = await collectDrivePdfs(drive, stats, { subtest: args.subtest });
    filesToProcess = found.map((f) => ({
      pdfPath: null, name: f.name, subtest: f.subtest, isTryout: f.isTryout,
      isPembahasan: f.isPembahasan, source: DRIVE_FILE_URL(f.id), driveFile: f,
    }));
    console.log(`[sync] Ditemukan ${found.length} PDF.`);
  }

  // Pisah file pembahasan & soal. --limit hanya membatasi soal (supaya kunci
  // dari file pembahasan tetap bisa dipakai); file pembahasan dipilih yang
  // identitas paketnya cocok dengan soal yang diproses.
  const totalFound = filesToProcess.length;
  const pbAll = filesToProcess.filter((f) => f.isPembahasan);
  let soalFiles = filesToProcess.filter((f) => !f.isPembahasan);
  // --name: hanya proses file soal yang namanya mengandung pola ini
  // (tidak peka huruf besar/kecil). Berguna untuk sampling / sync per seri,
  // mis. --name "[Soal-PK]" atau --name "Kompilasi".
  if (args.nameFilter) soalFiles = soalFiles.filter((f) => f.name.toLowerCase().includes(args.nameFilter));
  if (args.limit > 0) soalFiles = soalFiles.slice(0, args.limit);
  const wantedCores = new Set(
    soalFiles.filter((f) => f.subtest).map((f) => `${f.subtest}|${normalizePaketCore(f.name)}`),
  );
  const pbFiles = pbAll.filter((f) => f.subtest && wantedCores.has(`${f.subtest}|${normalizePaketCore(f.name)}`));
  stats.pdfsFound = soalFiles.length + pbFiles.length;
  stats.pdfsTotal = totalFound;

  // Fase 1 — file pembahasan dulu: kunci dicocokkan HANYA dalam paket yang
  // sama (subtes + identitas paket dari nama file). Nomor soal berulang antar
  // paket, jadi subtes+nomor saja tidak aman.
  const pembahasanByPaket = new Map(); // `${subtest}|${core}` -> Map<num, {key, explanation}>
  for (const file of pbFiles) {
    try {
      let pdfPath = file.pdfPath;
      if (file.driveFile) pdfPath = await downloadPdf(drive, file.driveFile, stats);
      const { text } = await extractText(pdfPath, { useOcr: args.ocr, ocrMaxPages: args.ocrMaxPages });
      const pb = parsePembahasanSection(text, { forceAll: true });
      const keys = parseKeySection(text);
      const mapKey = `${file.subtest}|${normalizePaketCore(file.name)}`;
      const map = pembahasanByPaket.get(mapKey) || new Map();
      for (const [num, entry] of pb) map.set(num, entry);
      for (const [num, letter] of keys) {
        if (!map.has(num)) map.set(num, { key: letter, explanation: '' });
        else if (!map.get(num).key) map.get(num).key = letter;
      }
      pembahasanByPaket.set(mapKey, map);
      stats.pembahasanFiles++;
      if (map.size === 0) stats.failures.push({ file: file.name, reason: 'tidak ada kunci/pembahasan yang bisa dibaca' });
      else console.log(`[sync] ${file.name}: ${map.size} kunci pembahasan`);
    } catch (e) {
      stats.failures.push({ file: file.name, reason: `error: ${e.message}` });
      console.error(`[sync] GAGAL ${file.name}: ${e.message}`);
    }
  }

  // Fase 2 — file soal.
  const parsedQuestions = [];
  for (const file of soalFiles) {
    if (!file.subtest) {
      // Tryout campuran: satu file berisi banyak subtes, subtes per soal belum
      // bisa ditentukan -> lewati tanpa mengunduh (bukan kegagalan parse).
      stats.tryoutSkipped++;
      continue;
    }
    try {
      let pdfPath = file.pdfPath;
      if (file.driveFile) pdfPath = await downloadPdf(drive, file.driveFile, stats);
      const { text, pages, ocrSkippedPages } = await extractText(pdfPath, { useOcr: args.ocr, ocrMaxPages: args.ocrMaxPages });
      stats.ocrSkippedPages += ocrSkippedPages || 0;
      const ocrPages = pages.filter((p) => p.ocrUsed).length;
      const { questions, pending, skipped } = parseQuestionsFromText(text, {
        fileName: file.name, subtest: file.subtest, pages,
      });
      // Lengkapi soal yang belum berkunci dari file pembahasan PAKET YANG SAMA.
      const map = pembahasanByPaket.get(`${file.subtest}|${normalizePaketCore(file.name)}`);
      let completed = 0;
      for (const q of pending) {
        const entry = map?.get(q.num);
        if (entry?.key) {
          q.answer = 'ABCDE'.indexOf(entry.key);
          q.keyVerified = true;
          if (entry.explanation && !q.explanation) q.explanation = entry.explanation;
          questions.push(q);
          completed++;
        } else {
          skipped.push({ num: q.num, reason: 'kunci jawaban tidak ditemukan' });
        }
      }
      if (completed) stats.pendingCompleted += completed;
      // Lengkapi penjelasan soal yang sudah berkunci (kunci dari file soal dipertahankan).
      for (const q of questions) {
        const entry = map?.get(q.num);
        if (entry?.explanation && !q.explanation) q.explanation = entry.explanation;
      }
      if (questions.length === 0) {
        stats.failures.push({ file: file.name, reason: skipped.length ? `tidak ada soal lolos parse (${skipped[0].reason})` : 'tidak ada soal terdeteksi di teks' });
      } else {
        stats.pdfsParsed++;
      }
      for (const s of skipped) stats.skippedQuestions.push({ file: file.name, num: s.num, reason: s.reason });
      for (const q of questions) {
        q.source = file.source;
        if (ocrPages > 0) q.ocrUsed = true;
        parsedQuestions.push(q);
      }
      console.log(`[sync] ${file.name}: ${questions.length} soal${completed ? ` (+${completed} dari pembahasan)` : ''}${ocrPages ? ` (OCR di ${ocrPages} halaman)` : ''}`);
    } catch (e) {
      stats.failures.push({ file: file.name, reason: `error: ${e.message}` });
      console.error(`[sync] GAGAL ${file.name}: ${e.message}`);
    }
  }
  if (stats.pendingCompleted) console.log(`[sync] ${stats.pendingCompleted} soal dilengkapi kuncinya dari file pembahasan.`);

  // Merge ke bank soal.
  const existing = loadBank(args.out);
  if (!existing) {
    console.error(`[sync] File bank soal tidak ditemukan: ${args.out}`);
    process.exitCode = 2;
    return;
  }
  const { bank, added } = mergeBank(existing, parsedQuestions, stats);
  for (const st of bank.subtests) stats.perSubtest[st.code] = st.questionCount;

  if (args.dryRun) {
    console.log(`[sync] DRY-RUN: ${added.length} soal baru akan ditambahkan (tidak ditulis).`);
  } else {
    fs.writeFileSync(args.out, JSON.stringify(bank, null, 2) + '\n');
    console.log(`[sync] questions.json diperbarui: ${existing.questions.length} -> ${bank.questions.length} soal (${added.length} baru).`);
  }

  const reportPath = writeReport(stats, { dryRun: args.dryRun, startedAt });
  console.log(`[sync] Laporan: ${path.relative(PROJECT_ROOT, reportPath)}`);
  console.log(`[sync] Selesai dalam ${((Date.now() - startedAt) / 1000).toFixed(1)} dtk. PDF: ${stats.pdfsFound}, soal baru: ${stats.added}, gagal: ${stats.failures.length}.`);

  if (ocrWorker) await ocrWorker.terminate();
}

// Hanya jalan otomatis bila dieksekusi langsung (bukan saat di-import untuk pengujian).
const isMainModule = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMainModule) {
  main().catch((e) => {
    console.error('[sync] FATAL:', e.message);
    process.exitCode = 1;
  });
}

// Diekspor untuk pengujian parser (tidak memengaruhi perilaku CLI).
export { parseQuestionsFromText, parseUnnumberedPaket, parsePembahasanSection, parseKeySection, normalizePaketCore, extractText };
