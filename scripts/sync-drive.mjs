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
 *  --limit N        Proses maksimal N file PDF.
 *  --local-dir DIR  Baca PDF dari folder lokal, bukan dari Drive.
 *  --subtest CODE   Subtes untuk file di --local-dir (PU/PKU/PM/PPU/PBM/LBI/LBE).
 *  --out FILE       Tulis hasil merge ke FILE (default: questions.json di root proyek).
 *  --no-ocr         Jangan jalankan OCR (halaman scan dilaporkan gagal).
 *
 * Kredensial TIDAK PERNAH dicetak ke log. Jangan commit .env.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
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
  const args = { dryRun: false, limit: 0, localDir: null, subtest: null, out: DEFAULT_OUT, ocr: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (a === '--no-ocr') args.ocr = false;
    else if (a === '--limit') args.limit = parseInt(argv[++i], 10) || 0;
    else if (a === '--local-dir') args.localDir = argv[++i];
    else if (a === '--subtest') args.subtest = (argv[++i] || '').toUpperCase();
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

async function collectDrivePdfs(drive, stats) {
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
    await walk(folder.id, folder.name, code, false);
  }
  await walk(TRYOUT_FOLDER.id, TRYOUT_FOLDER.name, null, true);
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

async function extractText(pdfPath, { useOcr }) {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const pdf = await getDocument({ data, isEvalSupported: false }).promise;
  const pages = [];
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'snbt-ocr-'));
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      let text = content.items.map((it) => it.str).join('\n');
      let ocrUsed = false;
      if (text.trim().length < 30 && useOcr) {
        try {
          const ocrText = await ocrPage(pdfPath, n, tmpDir);
          if (ocrText.trim().length > text.trim().length) {
            text = ocrText;
            ocrUsed = true;
          }
        } catch (e) {
          pages.push({ num: n, text, ocrUsed, ocrError: e.message });
          continue;
        }
      }
      pages.push({ num: n, text, ocrUsed });
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  return { numPages: pdf.numPages, text: pages.map((p) => p.text).join('\n'), pages };
}

// ---------------------------------------------------------------------------
// Parsing soal dari teks
// ---------------------------------------------------------------------------
const QUESTION_START = /^(?:Soal\s+)?(\d{1,3})[\.\)]\s*(.*)$/;
const OPTION_LINE = /^([A-E])[\.\)]\s*(.*)$/;
const OPTION_INLINE = /\b([A-E])[\.\)]\s*/g;
const SECTION_HEADER = /^(kunci\s+jawaban|kunci|pembahasan|jawaban)\b/i;

function parseKeySection(text) {
  // Mengembalikan Map nomor -> huruf kunci, dari bagian "Kunci Jawaban".
  const keys = new Map();
  const lines = text.split('\n');
  let inKeySection = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^kunci\s+jawaban/i.test(line)) { inKeySection = true; continue; }
    if (inKeySection && SECTION_HEADER.test(line) && !/^kunci\s+jawaban/i.test(line)) break;
    if (!inKeySection) continue;
    // Format: "1. B", "1 B", "1. B - ...", "1. B. ..." ; juga "1. B  2. C" sebaris
    const matches = [...line.matchAll(/(\d{1,3})\s*[\.\)\-:]\s*([A-E])\b/g)];
    for (const m of matches) keys.set(parseInt(m[1], 10), m[2]);
  }
  return keys;
}

function parsePembahasanSection(text) {
  // Mengembalikan Map nomor -> { key, explanation } dari bagian "Pembahasan".
  const out = new Map();
  const lines = text.split('\n');
  let idx = -1;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^pembahasan/i.test(line)) { idx = 0; continue; }
    if (idx === -1) continue;
    const m = line.match(/^(\d{1,3})[\.\)]\s*(?:([A-E])[\.\)]?\s*)?(.*)$/);
    if (m && m[3]) {
      out.set(parseInt(m[1], 10), { key: m[2] || null, explanation: m[3].trim() });
    } else if (out.size > 0 && line) {
      const last = [...out.values()].pop();
      if (last && last.explanation.length < 1000) last.explanation += ' ' + line;
    }
  }
  return out;
}

function splitInlineOptions(text) {
  // ".... A. xxx B. yyy C. zzz" -> { prompt, options }
  const parts = text.split(OPTION_INLINE);
  if (parts.length < 3) return null;
  const prompt = parts[0].trim();
  const options = [];
  for (let i = 1; i + 1 < parts.length; i += 2) {
    options.push(parts[i + 1].trim());
  }
  return options.length >= 2 ? { prompt, options } : null;
}

function parseQuestionsFromText(text, { fileName, subtest }) {
  const keys = parseKeySection(text);
  const pembahasan = parsePembahasanSection(text);
  const lines = text.split('\n').map((l) => l.trimEnd());
  const blocks = []; // { num, lines: [] }
  let current = null;
  let inKeyOrPembahasan = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (/^kunci\s+jawaban/i.test(line) || /^pembahasan/i.test(line)) { inKeyOrPembahasan = true; current = null; continue; }
    if (inKeyOrPembahasan && QUESTION_START.test(line) && !SECTION_HEADER.test(line)) {
      // Nomor di dalam bagian pembahasan: bukan soal baru.
      if (current) current.lines.push(line);
      continue;
    }
    if (inKeyOrPembahasan && SECTION_HEADER.test(line)) continue;
    if (inKeyOrPembahasan) { if (current) current.lines.push(line); continue; }
    const qm = line.match(QUESTION_START);
    if (qm) {
      current = { num: parseInt(qm[1], 10), lines: qm[2] ? [qm[2]] : [] };
      blocks.push(current);
      continue;
    }
    if (current) current.lines.push(line);
  }

  const questions = [];
  const skipped = [];
  for (const block of blocks) {
    const joined = block.lines.join('\n');
    // Kumpulkan opsi dari baris "A. ..." / "A) ..."
    let promptLines = [];
    let options = [];
    let currentOpt = -1;
    for (const line of block.lines) {
      const om = line.trim().match(OPTION_LINE);
      if (om) {
        currentOpt = 'ABCDE'.indexOf(om[1]);
        options[currentOpt] = om[2].trim();
      } else if (currentOpt >= 0 && line.trim()) {
        options[currentOpt] += ' ' + line.trim();
      } else {
        promptLines.push(line);
      }
    }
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
    if (options.length !== 5) { skipped.push({ num: block.num, reason: `pilihan jawaban hanya ${options.length} (butuh 5)` }); continue; }
    if (!keyLetter) { skipped.push({ num: block.num, reason: 'kunci jawaban tidak ditemukan' }); continue; }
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
  return { questions, skipped, keyCount: keys.size, pembahasanCount: pembahasan.size };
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
  lines.push(`- PDF ditemukan: ${stats.pdfsFound}`);
  lines.push(`- PDF diunduh: ${stats.downloaded} (dari cache: ${stats.cacheHits})`);
  lines.push(`- PDF berhasil diparse menjadi soal: ${stats.pdfsParsed}`);
  lines.push(`- Soal baru ditambahkan: ${stats.added}`);
  lines.push(`- Duplikat dilewati: ${stats.duplicates}`);
  lines.push(`- Shortcut dilewati: ${stats.skippedShortcuts}`);
  lines.push(`- File non-PDF dilewati: ${stats.skippedNonPdf}`);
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
  lines.push('- Kunci jawaban dicocokkan dengan nomor soal dari bagian "Kunci Jawaban"/"Pembahasan"; soal tanpa kunci tidak dimasukkan.');
  lines.push('- Live Drive belum dites tanpa kredensial; isi .env dulu (lihat README) lalu jalankan `npm run sync`.');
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
    pdfsFound: 0, downloaded: 0, cacheHits: 0, pdfsParsed: 0,
    added: 0, duplicates: 0, skippedShortcuts: 0, skippedNonPdf: 0,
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
    const found = await collectDrivePdfs(drive, stats);
    filesToProcess = found.map((f) => ({
      pdfPath: null, name: f.name, subtest: f.subtest, isTryout: f.isTryout,
      isPembahasan: f.isPembahasan, source: DRIVE_FILE_URL(f.id), driveFile: f,
    }));
    console.log(`[sync] Ditemukan ${found.length} PDF.`);
  }

  if (args.limit > 0) filesToProcess = filesToProcess.slice(0, args.limit);
  stats.pdfsFound = filesToProcess.length;

  // Kumpulkan entri pembahasan per subtes (untuk mencocokkan kunci soal lain).
  const pembahasanBySubtest = new Map(); // subtest -> Map<num, {key, explanation}>
  const parsedQuestions = [];

  for (const file of filesToProcess) {
    try {
      let pdfPath = file.pdfPath;
      if (file.driveFile) pdfPath = await downloadPdf(drive, file.driveFile, stats);
      const { text, pages } = await extractText(pdfPath, { useOcr: args.ocr });
      const ocrPages = pages.filter((p) => p.ocrUsed).length;
      const { questions, skipped, keyCount } = parseQuestionsFromText(text, {
        fileName: file.name, subtest: file.subtest,
      });

      if (file.isPembahasan) {
        // File pembahasan: simpan kunci + penjelasan per nomor untuk dipakai soal lain.
        const pb = parsePembahasanSection(text);
        const keys = parseKeySection(text);
        const map = pembahasanBySubtest.get(file.subtest) || new Map();
        for (const [num, entry] of pb) map.set(num, entry);
        for (const [num, letter] of keys) {
          if (!map.has(num)) map.set(num, { key: letter, explanation: '' });
          else if (!map.get(num).key) map.get(num).key = letter;
        }
        pembahasanBySubtest.set(file.subtest, map);
        if (questions.length === 0 && keyCount === 0 && pb.size === 0) {
          stats.failures.push({ file: file.name, reason: 'tidak ada kunci/pembahasan yang bisa dibaca' });
        }
        continue;
      }

      if (!file.subtest) {
        stats.failures.push({ file: file.name, reason: 'subtes tidak bisa ditentukan (bukan dari folder subtes / Tryout campuran)' });
        continue;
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
      console.log(`[sync] ${file.name}: ${questions.length} soal${ocrPages ? ` (OCR di ${ocrPages} halaman)` : ''}`);
    } catch (e) {
      stats.failures.push({ file: file.name, reason: `error: ${e.message}` });
      console.error(`[sync] GAGAL ${file.name}: ${e.message}`);
    }
  }

  // Lengkapi kunci/penjelasan soal dari file pembahasan di subtes yang sama.
  let completedFromPembahasan = 0;
  for (const q of parsedQuestions) {
    const map = pembahasanBySubtest.get(q.subtest);
    if (!map) continue;
    const entry = map.get(q.num);
    if (entry) {
      if (entry.key) q.answer = 'ABCDE'.indexOf(entry.key);
      if (entry.explanation && !q.explanation) q.explanation = entry.explanation;
      completedFromPembahasan++;
    }
  }
  if (completedFromPembahasan) console.log(`[sync] ${completedFromPembahasan} soal dilengkapi dari file pembahasan.`);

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

main().catch((e) => {
  console.error('[sync] FATAL:', e.message);
  process.exitCode = 1;
});
