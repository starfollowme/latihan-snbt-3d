#!/usr/bin/env node
/**
 * sync-drive.mjs — Full Parse soal SNBT (PDF & PPTX) dari Google Drive / lokal
 * ke kuis interaktif native terpecah per subtes (`data/<SUBTEST>.json` + `data/index.json`).
 *
 * Fitur utama (Branch feat/ai-full-parse):
 *  1. Gemini AI Multimodal (`@google/genai` Interactions API, default `gemini-4-hydrogen`):
 *     - Membaca PDF (termasuk hasil scan!) dan PPTX langsung sebagai `document`.
 *     - Jika paket Soal punya file Pembahasan pasangan di `catalog.json`, KEDUANYA dikirim
 *       sekaligus agar kunci jawaban dan pembahasan 100% akurat.
 *     - Output JSON terstruktur dengan rumus matematika dalam LaTeX (`$...$` / `$$...$$`),
 *       wacana/stimulus utuh per soal, dan flag `hasDiagram` untuk soal bergambar.
 *  2. Output terpecah per subtes (`data/PU.json`, ..., `data/PM.json` + `data/index.json`)
 *     supaya web tetap ringan (lazy-load per subtes).
 *  3. Batch bertahap & resumable: progres tiap file dicatat di `scripts/.ai-state.json`
 *     dan langsung disimpan setelah tiap file selesai — aman dihentikan (Ctrl+C) & dilanjutkan.
 *  4. Fallback parser regex + pdfjs-dist jika dijalankan dengan `--regex-only`.
 *
 * Contoh penggunaan:
 *   npm run sync:ai -- --subtest PU --batch 5
 *   npm run sync:ai -- --subtest PK --batch 10 --model gemini-3.5-flash-lite
 *   npm run sync:ai:dry -- --subtest PU --batch 10
 *   node scripts/sync-drive.mjs --local-dir ./contoh-pdf --subtest PU --ai
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import dotenv from 'dotenv';
import { google } from 'googleapis';
import { GoogleGenAI } from '@google/genai';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createWorker } from 'tesseract.js';
import {
  PROJECT_ROOT,
  VALID_SUBTESTS,
  mergeQuestionsIntoSubtest,
  rebuildDataIndex,
  seedFromLegacyIfEmpty,
} from './data-store.mjs';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.join(__dirname, '.cache');
const CATALOG_PATH = path.join(PROJECT_ROOT, 'catalog.json');
const STATE_PATH = path.join(__dirname, '.ai-state.json');
const REPORT_PATH = path.join(__dirname, 'sync-report.md');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const INLINE_BYTE_LIMIT = 14 * 1024 * 1024; // 14 MB: di atas ini pakai Gemini Files API
const DEFAULT_AI_MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

const TYPE_TO_MIME = {
  PDF: 'application/pdf',
  PPTX: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  PPT: 'application/vnd.ms-powerpoint',
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  DOC: 'application/msword',
  SLIDES: 'application/pdf', // Google Slides diekspor sebagai PDF
  DOCS: 'application/pdf',   // Google Docs diekspor sebagai PDF
};

const EXT_TO_MIME = {
  '.pdf': 'application/pdf',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

const EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      description: 'Daftar semua soal pilihan ganda SNBT/UTBK yang diekstrak dari dokumen.',
      items: {
        type: 'object',
        properties: {
          number: { type: 'integer', description: 'Nomor urut soal di dokumen' },
          subtest: {
            type: 'string',
            enum: ['PU', 'PPU', 'PBM', 'LBI', 'LBE', 'PK', 'PM'],
            description: 'Kode subtes SNBT yang sesuai',
          },
          passage: {
            type: 'string',
            description: 'Teks bacaan/wacana/stimulus jika soal mengacu pada bacaan bersama; string kosong jika tidak ada.',
          },
          prompt: {
            type: 'string',
            description: 'Teks pertanyaan lengkap. Rumus matematika/simbol ilmiah wajib ditulis dalam LaTeX inline $...$ atau blok $$...$$.',
          },
          options: {
            type: 'array',
            items: { type: 'string' },
            minItems: 5,
            maxItems: 5,
            description: 'Tepat 5 pilihan jawaban A sampai E secara berurutan, TANPA awalan huruf "A. ", "B. ", dst.',
          },
          answerIndex: {
            type: 'integer',
            minimum: 0,
            maximum: 4,
            description: 'Indeks jawaban benar: 0=A, 1=B, 2=C, 3=D, 4=E.',
          },
          keyVerified: {
            type: 'boolean',
            description: 'true jika kunci jawaban tertulis jelas pada dokumen soal/pembahasan; false jika ditentukan dari penyelesaian AI.',
          },
          explanation: {
            type: 'string',
            description: 'Pembahasan ringkas namun jelas dan terstruktur (bahasa Indonesia, pakai LaTeX untuk rumus).',
          },
          hasDiagram: {
            type: 'boolean',
            description: 'true jika soal memerlukan gambar, grafik, bangun geometri, atau tabel visual yang tidak bisa direpresentasikan penuh dengan teks.',
          },
        },
        required: ['number', 'subtest', 'prompt', 'options', 'answerIndex', 'keyVerified', 'explanation', 'hasDiagram'],
      },
    },
  },
  required: ['questions'],
};

// ---------------------------------------------------------------------------
// CLI Args
// ---------------------------------------------------------------------------
function parseArgs(argv) {
  const args = {
    ai: null, // null = auto (AI jika GEMINI_API_KEY ada)
    regexOnly: false,
    dryRun: false,
    batch: 0,
    subtest: null,
    pairedOnly: false,
    pdfOnly: false,
    replace: false,
    retryFailed: false,
    resetState: false,
    delay: 1500,
    model: DEFAULT_AI_MODEL,
    localDir: null,
    noOcr: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--ai') args.ai = true;
    else if (a === '--regex-only') args.regexOnly = true;
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--paired-only') args.pairedOnly = true;
    else if (a === '--pdf-only') args.pdfOnly = true;
    else if (a === '--replace') args.replace = true;
    else if (a === '--retry-failed') args.retryFailed = true;
    else if (a === '--reset-state') args.resetState = true;
    else if (a === '--no-ocr') args.noOcr = true;
    else if (a === '--batch' || a === '--limit') args.batch = parseInt(argv[++i], 10) || 0;
    else if (a === '--delay') args.delay = parseInt(argv[++i], 10) || 0;
    else if (a === '--subtest') args.subtest = (argv[++i] || '').toUpperCase();
    else if (a === '--model') args.model = argv[++i] || DEFAULT_AI_MODEL;
    else if (a === '--local-dir') args.localDir = argv[++i];
    else if (a === '--help' || a === '-h') args.help = true;
    else console.warn(`[sync] Flag tidak dikenal, diabaikan: ${a}`);
  }
  return args;
}

function printHelp() {
  console.log(`
Penggunaan:
  npm run sync:ai -- [--subtest PU] [--batch 5] [--paired-only] [--model gemini-4-hydrogen]
  npm run sync:ai:dry -- [--subtest PU] [--batch 10]
  node scripts/sync-drive.mjs --local-dir <folder> --subtest PU [--ai | --regex-only]

Opsi:
  --ai                  Gunakan Gemini AI multimodal (default bila GEMINI_API_KEY tersedia)
  --regex-only          Paksa parser regex + pdfjs-dist tanpa Gemini AI
  --subtest CODE        Filter 1 subtes: PU, PPU, PBM, LBI, LBE, PK, PM, atau TRYOUT
  --batch N / --limit N Proses maksimal N file per batch (default AI: 10, regex: semua)
  --paired-only         Hanya proses paket Soal yang punya pasangan file Pembahasan (paling akurat)
  --pdf-only            Hanya proses file PDF (lewati PPTX)
  --model MODEL         Model Gemini (default: ${DEFAULT_AI_MODEL}; hemat: gemini-3.5-flash-lite)
  --delay MS            Jeda antar panggilan AI dalam milidetik (default: 1500)
  --replace             Hapus 140 soal bawaan saat merge (hanya simpan soal hasil Drive)
  --retry-failed        Coba ulang file yang sebelumnya gagal diparse
  --reset-state         Reset checkpoint scripts/.ai-state.json
  --dry-run             Tampilkan antrean file tanpa memanggil AI / mengubah data
  --local-dir DIR       Baca PDF/PPTX dari folder lokal (wajib bersama --subtest)
`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

// ---------------------------------------------------------------------------
// Checkpoint State (Resumable Batch)
// ---------------------------------------------------------------------------
function loadState() {
  if (!fs.existsSync(STATE_PATH)) return { processed: {}, updatedAt: null };
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
    return { processed: parsed.processed || {}, updatedAt: parsed.updatedAt || null };
  } catch {
    return { processed: {}, updatedAt: null };
  }
}

function saveState(state) {
  state.updatedAt = new Date().toISOString();
  fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 2), 'utf8');
}

// ---------------------------------------------------------------------------
// Google Drive Client & Download Cache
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
  return null;
}

async function downloadDriveFile(drive, fileEntry, stats) {
  ensureDir(CACHE_DIR);
  const isGoogleNative = fileEntry.type === 'SLIDES' || fileEntry.type === 'DOCS';
  const ext = isGoogleNative ? '.pdf' : `.${(fileEntry.type || 'pdf').toLowerCase()}`;
  const cachedPath = path.join(CACHE_DIR, `${fileEntry.id}${ext}`);
  if (fs.existsSync(cachedPath) && fs.statSync(cachedPath).size > 200) {
    stats.cacheHits++;
    return { localPath: cachedPath, mimeType: TYPE_TO_MIME[fileEntry.type] || 'application/pdf' };
  }

  let res;
  if (isGoogleNative) {
    res = await drive.files.export(
      { fileId: fileEntry.id, mimeType: 'application/pdf' },
      { responseType: 'arraybuffer' }
    );
  } else {
    res = await drive.files.get(
      { fileId: fileEntry.id, alt: 'media', supportsAllDrives: true },
      { responseType: 'arraybuffer' }
    );
  }
  fs.writeFileSync(cachedPath, Buffer.from(res.data));
  stats.downloaded++;
  return { localPath: cachedPath, mimeType: TYPE_TO_MIME[fileEntry.type] || 'application/pdf' };
}

// ---------------------------------------------------------------------------
// Gemini Multimodal Parser (Interactions API — @google/genai >= 3.5)
// ---------------------------------------------------------------------------
function buildGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
}

function buildExtractionPrompt({ subtest, title, hasPairedPembahasan }) {
  const subtestHint = VALID_SUBTESTS.has(subtest)
    ? `Semua soal berasal dari subtes "${subtest}" (gunakan "${subtest}" untuk field subtest).`
    : `File ini adalah paket Tryout campuran — klasifikasikan tiap soal ke kode subtes SNBT paling tepat: PU, PPU, PBM, LBI, LBE, PK, atau PM.`;

  const docDesc = hasPairedPembahasan
    ? `Kamu diberikan DUA dokumen: Dokumen 1 adalah SOAL ("${title}"), dan Dokumen 2 adalah PEMBAHASAN/KUNCI pasangannya. Cocokkan nomor soal dari Dokumen 1 dengan kunci & pembahasan di Dokumen 2.`
    : `Kamu diberikan SATU dokumen soal SNBT ("${title}"). Ekstrak semua soal pilihan ganda beserta kunci dan pembahasan jika tersedia di dokumen; jika kunci belum tertulis, selesaikan soalnya dengan teliti lalu set keyVerified=false.`;

  return `Tugas: Ekstrak SELURUH soal pilihan ganda UTBK-SNBT dari dokumen berikut menjadi JSON terstruktur sesuai skema.

${docDesc}
${subtestHint}

Aturan WAJIB:
1. Jangan mengarang soal baru; ekstrak hanya soal yang benar-benar ada di dokumen.
2. Jika ada teks wacana/bacaan bersama (mis. "Teks berikut untuk soal nomor 1–4"), salin teks bacaan relevan ke field "passage" di SETIAP soal yang mengacunya agar tiap soal tetap mandiri saat diacak! Jika tidak ada wacana, isi "".
3. Semua rumus matematika, pecahan, akar, pangkat, integral, matriks, atau simbol matematika WAJIB ditulis dengan sintaks LaTeX valid: inline $...$ (mis. $x^2 - 4x + 3 = 0$, $\\frac{1}{2}$, $\\sqrt{5}$) atau blok $$...$$.
4. Field "options" harus berisi tepat 5 string pilihan A–E secara berurutan, TANPA awalan huruf seperti "A. ", "B) ", dll. (Jika soal cuma punya 4 pilihan atau bukan pilihan ganda 5 opsi, lewati soal itu).
5. "answerIndex": 0=A, 1=B, 2=C, 3=D, 4=E. Pastikan 100% cocok dengan kunci di dokumen/pembahasan (jika ada, set keyVerified=true).
6. "explanation": tulis pembahasan langkah demi langkah yang mudah dipahami siswa SMA dalam bahasa Indonesia (gunakan LaTeX untuk perhitungan).
7. "hasDiagram": set true HANYA jika soal benar-benar bergantung pada gambar/grafik/diagram/bangun datar yang tidak terbaca dari teks saja.
8. Jika dokumen hanya berisi rangkuman materi tanpa soal pilihan ganda, kembalikan {"questions": []}.`;
}

function extractInteractionText(interaction) {
  if (interaction?.output_text) return interaction.output_text;
  if (Array.isArray(interaction?.steps)) {
    const chunks = [];
    for (const step of interaction.steps) {
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const c of step.content) {
          if (c.type === 'text' && c.text) chunks.push(c.text);
        }
      }
    }
    if (chunks.length) return chunks.join('\n');
  }
  return '';
}

async function prepareDocumentBlock(ai, localPath, mimeType, uploadedToClean) {
  const size = fs.statSync(localPath).size;
  if (size <= INLINE_BYTE_LIMIT) {
    const base64 = fs.readFileSync(localPath).toString('base64');
    return { type: 'document', data: base64, mime_type: mimeType };
  }
  const uploaded = await ai.files.upload({
    file: localPath,
    config: { mimeType },
  });
  uploadedToClean.push(uploaded.name);
  return { type: 'document', uri: uploaded.uri, mime_type: mimeType };
}

function cleanOptionText(s) {
  return String(s || '').replace(/^\s*[A-E][\.\)\-:]\s+/i, '').trim();
}

function sanitizeAiQuestions(rawList, { file, defaultSubtest }) {
  const valid = [];
  const seenLocal = new Set();
  for (const item of rawList || []) {
    if (!item || typeof item.prompt !== 'string') continue;
    const subtest = VALID_SUBTESTS.has(item.subtest) ? item.subtest : (VALID_SUBTESTS.has(defaultSubtest) ? defaultSubtest : null);
    if (!subtest) continue;
    if (!Array.isArray(item.options) || item.options.length !== 5) continue;
    const options = item.options.map(cleanOptionText);
    if (options.some((o) => !o)) continue;
    const answer = Number(item.answerIndex);
    if (!Number.isInteger(answer) || answer < 0 || answer > 4) continue;

    const passage = typeof item.passage === 'string' ? item.passage.trim() : '';
    const promptBody = item.prompt.trim();
    const fullPrompt = passage ? `${passage}\n\n${promptBody}` : promptBody;
    if (fullPrompt.length < 15) continue;

    const hash = crypto.createHash('sha1').update(`${file.id}:${item.number}:${fullPrompt.slice(0, 80)}`).digest('hex').slice(0, 10);
    if (seenLocal.has(hash)) continue;
    seenLocal.add(hash);

    valid.push({
      id: `ai_${subtest.toLowerCase()}_${hash}`,
      subtest,
      prompt: fullPrompt,
      options,
      answer,
      explanation: String(item.explanation || '').trim() || 'Lihat pembahasan pada dokumen sumber.',
      source: 'drive-ai',
      sourceFileId: file.id || null,
      sourcePairId: file.pairId || null,
      sourceTitle: file.title || file.name,
      hasDiagram: Boolean(item.hasDiagram),
      keyVerified: Boolean(item.keyVerified),
    });
  }
  return valid;
}

async function parseWithGemini(ai, { soalPath, soalMime, pembPath, pembMime, file, model }) {
  const uploadedToClean = [];
  try {
    const contentBlocks = [
      {
        type: 'text',
        text: buildExtractionPrompt({
          subtest: file.subtest,
          title: file.title || file.name,
          hasPairedPembahasan: Boolean(pembPath),
        }),
      },
      await prepareDocumentBlock(ai, soalPath, soalMime, uploadedToClean),
    ];
    if (pembPath) {
      contentBlocks.push(await prepareDocumentBlock(ai, pembPath, pembMime, uploadedToClean));
    }
    const input = [{ type: 'user_input', content: contentBlocks }];

    const fallbackModels = [model, 'gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite']
      .filter((m, idx, arr) => m && arr.indexOf(m) === idx);
    let lastErr = null;
    for (let attempt = 1; attempt <= 4; attempt++) {
      const activeModel = fallbackModels[Math.min(attempt - 1, fallbackModels.length - 1)];
      try {
        const interaction = await ai.interactions.create({
          model: activeModel,
          store: false,
          input,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: EXTRACTION_SCHEMA,
          },
        });
        const text = extractInteractionText(interaction).trim();
        if (!text) throw new Error('Gemini mengembalikan respons kosong');
        const cleaned = text.replace(/^```json\s*/i, '').replace(/```\s*$/, '');
        const parsed = JSON.parse(cleaned);
        return sanitizeAiQuestions(parsed.questions, { file, defaultSubtest: file.subtest });
      } catch (err) {
        lastErr = err;
        const msg = String(err?.message || err);
        const isRetryable = /429|rate|quota|503|500|404|timeout|network|ECONNRESET|high demand/i.test(msg);
        if (!isRetryable || attempt === 4) break;
        const waitMs = attempt * 3000;
        console.warn(`[sync:ai]   retry ${attempt}/4 (${activeModel} -> fallback) setelah ${waitMs / 1000}s: ${msg.slice(0, 100)}`);
        await sleep(waitMs);
      }
    }
    throw lastErr;
  } finally {
    for (const name of uploadedToClean) {
      try { await ai.files.delete({ name }); } catch { /* abaikan */ }
    }
  }
}

// ---------------------------------------------------------------------------
// Fallback Regex + PDF.js Parser (dipakai bila --regex-only)
// ---------------------------------------------------------------------------
let ocrWorker = null;
async function ocrPage(pdfPath, pageNum, tmpDir) {
  const prefix = path.join(tmpDir, `page-${pageNum}`);
  await execFileAsync('pdftoppm', ['-png', '-r', '200', '-f', String(pageNum), '-l', String(pageNum), pdfPath, prefix]);
  const png = fs.readdirSync(tmpDir).find((f) => f.startsWith(`page-${pageNum}-`) && f.endsWith('.png'));
  if (!png) throw new Error('pdftoppm tidak menghasilkan gambar');
  if (!ocrWorker) ocrWorker = await createWorker(['ind', 'eng']);
  const { data } = await ocrWorker.recognize(path.join(tmpDir, png));
  return data.text || '';
}

async function parsePdfWithRegex(pdfPath, { file, useOcr }) {
  const data = new Uint8Array(fs.readFileSync(pdfPath));
  const pdf = await getDocument({ data, isEvalSupported: false }).promise;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'snbt-ocr-'));
  let fullText = '';
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const tc = await page.getTextContent();
      let text = tc.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('');
      if (text.trim().length < 40 && useOcr) {
        try { text = await ocrPage(pdfPath, n, tmpDir); } catch { /* abaikan */ }
      }
      fullText += '\n' + text;
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const keys = new Map();
  let inKey = false;
  for (const raw of fullText.split('\n')) {
    const line = raw.trim();
    if (/^kunci\s+jawaban/i.test(line)) { inKey = true; continue; }
    if (inKey && /^pembahasan/i.test(line)) break;
    if (!inKey) continue;
    for (const m of line.matchAll(/(\d{1,3})\s*[\.\)\-:]\s*([A-E])\b/g)) {
      keys.set(parseInt(m[1], 10), m[2]);
    }
  }

  const blocks = [];
  let cur = null;
  for (const raw of fullText.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    if (/^(kunci\s+jawaban|pembahasan)\b/i.test(line)) { cur = null; continue; }
    const qm = line.match(/^(?:Soal\s+)?(\d{1,3})[\.\)]\s*(.*)$/);
    if (qm) {
      cur = { num: parseInt(qm[1], 10), lines: qm[2] ? [qm[2]] : [] };
      blocks.push(cur);
    } else if (cur) {
      cur.lines.push(line);
    }
  }

  const out = [];
  const LETTERS = ['A', 'B', 'C', 'D', 'E'];
  for (const b of blocks) {
    const opts = [];
    const promptLines = [];
    let activeOpt = -1;
    for (const l of b.lines) {
      const om = l.match(/^([A-E])[\.\)]\s*(.*)$/);
      if (om) {
        activeOpt = LETTERS.indexOf(om[1]);
        opts[activeOpt] = om[2].trim();
      } else if (activeOpt >= 0) {
        opts[activeOpt] = `${opts[activeOpt]} ${l}`.trim();
      } else {
        promptLines.push(l);
      }
    }
    const keyLetter = keys.get(b.num);
    if (opts.filter(Boolean).length !== 5 || !keyLetter || !VALID_SUBTESTS.has(file.subtest)) continue;
    const prompt = promptLines.join('\n').trim();
    const hash = crypto.createHash('sha1').update(`${file.id}:${b.num}:${prompt.slice(0, 60)}`).digest('hex').slice(0, 10);
    out.push({
      id: `rx_${file.subtest.toLowerCase()}_${hash}`,
      subtest: file.subtest,
      prompt,
      options: opts,
      answer: LETTERS.indexOf(keyLetter),
      explanation: 'Diekstrak otomatis dari PDF sumber.',
      source: 'drive-regex',
      sourceFileId: file.id || null,
      sourceTitle: file.title || file.name,
      hasDiagram: false,
      keyVerified: true,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Queue Builder (dari catalog.json atau --local-dir)
// ---------------------------------------------------------------------------
function buildQueueFromCatalog(args, state) {
  if (!fs.existsSync(CATALOG_PATH)) {
    throw new Error('catalog.json belum ada. Jalankan `npm run sync:catalog` terlebih dahulu.');
  }
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
  const byId = new Map((catalog.files || []).map((f) => [f.id, f]));

  const candidates = (catalog.files || []).filter((f) => {
    if (f.isPembahasan) return false; // Pembahasan ikut otomatis lewat pairId
    if (args.subtest && f.subtest !== args.subtest) return false;
    if (args.pairedOnly && !f.pairId) return false;
    if (args.pdfOnly && f.type !== 'PDF') return false;
    if (!TYPE_TO_MIME[f.type]) return false;

    const prev = state.processed[f.id];
    if (prev) {
      if (prev.status === 'ok') return false;
      if (prev.status === 'empty') return false;
      if (prev.status === 'failed' && !args.retryFailed) return false;
    }
    return true;
  });

  // Prioritaskan paket yang punya Pembahasan pasangan (pairId) di urutan paling atas!
  candidates.sort((a, b) => Number(Boolean(b.pairId)) - Number(Boolean(a.pairId)));

  return { candidates, byId, totalCatalog: catalog.totalFiles };
}

function buildQueueFromLocalDir(args) {
  if (!args.subtest || !VALID_SUBTESTS.has(args.subtest)) {
    throw new Error('Mode --local-dir wajib menyertakan --subtest (PU/PPU/PBM/LBI/LBE/PK/PM).');
  }
  const absDir = path.resolve(args.localDir);
  if (!fs.existsSync(absDir)) throw new Error(`Folder tidak ditemukan: ${absDir}`);
  const entries = fs.readdirSync(absDir).filter((name) => {
    const ext = path.extname(name).toLowerCase();
    return Boolean(EXT_TO_MIME[ext]);
  });
  return entries.map((name) => {
    const full = path.join(absDir, name);
    const ext = path.extname(name).toLowerCase();
    return {
      id: `local_${crypto.createHash('sha1').update(full).digest('hex').slice(0, 10)}`,
      title: name.replace(/\.[^.]+$/, ''),
      name,
      subtest: args.subtest,
      type: ext.slice(1).toUpperCase(),
      localPath: full,
      mimeType: EXT_TO_MIME[ext],
    };
  });
}

// ---------------------------------------------------------------------------
// Laporan Markdown
// ---------------------------------------------------------------------------
function writeReport({ mode, model, dryRun, stats, indexData, failures, remainingCount }) {
  const lines = [
    '# Laporan Sinkronisasi Soal SNBT (Full Parse)',
    '',
    `- Waktu: ${new Date().toISOString()}${dryRun ? ' (**--dry-run**, data tidak diubah)' : ''}`,
    `- Mode Parser: **${mode}**${mode === 'Gemini AI' ? ` (\`${model}\`)` : ''}`,
    `- File diproses batch ini: ${stats.processed}`,
    `- File diunduh: ${stats.downloaded} (cache hit: ${stats.cacheHits})`,
    `- Soal baru ditambahkan: **${stats.added}** (duplikat dilewati: ${stats.skippedDup})`,
    `- Soal ditandai butuh gambar/diagram: ${stats.diagramFlagged}`,
    `- File gagal: ${failures.length}`,
    `- Sisa antrean file belum diproses: ${remainingCount}`,
    '',
    '## Total Soal per Subtes (`data/<SUBTEST>.json`)',
    ...(indexData?.subtests || []).map(
      (s) => `- **${s.code}** (${s.name}): **${s.questionCount}** soal (${s.driveQuestionCount || 0} dari Drive) → \`${s.file}\``
    ),
    '',
    '## File Gagal pada Batch Ini',
    ...(failures.length
      ? failures.map((f) => `- \`${f.title}\` (${f.subtest}): ${f.error}`)
      : ['Tidak ada.']),
  ];
  fs.writeFileSync(REPORT_PATH, lines.join('\n') + '\n', 'utf8');
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { printHelp(); return; }

  const t0 = Date.now();
  // Pastikan `data/*.json` sudah ter-seed dari 140 soal bawaan jika belum ada
  seedFromLegacyIfEmpty();

  const state = args.resetState ? { processed: {}, updatedAt: null } : loadState();
  if (args.resetState && !args.dryRun) saveState(state);

  const ai = args.regexOnly ? null : buildGeminiClient();
  const useAi = args.regexOnly ? false : (args.ai === true ? true : Boolean(ai));
  if (useAi && !ai && !args.dryRun) {
    throw new Error('GEMINI_API_KEY belum diisi di .env! Ambil gratis di https://aistudio.google.com/apikey lalu isi GEMINI_API_KEY=... di .env (atau jalankan dengan --regex-only).');
  }
  if (useAi && !ai && args.dryRun) {
    console.log('[sync] Catatan: GEMINI_API_KEY belum diisi di .env (aman untuk --dry-run, wajib diisi saat menjalankan tanpa --dry-run).');
  }

  let queue = [];
  let byId = new Map();
  let drive = null;
  if (args.localDir) {
    queue = buildQueueFromLocalDir(args);
  } else {
    drive = buildDriveClient();
    if (!drive && !args.dryRun) {
      throw new Error('GOOGLE_DRIVE_API_KEY atau GOOGLE_SERVICE_ACCOUNT_JSON belum diisi di .env.');
    }
    const built = buildQueueFromCatalog(args, state);
    queue = built.candidates;
    byId = built.byId;
  }

  const batchSize = args.batch > 0 ? args.batch : (useAi ? 10 : queue.length);
  const toProcess = queue.slice(0, batchSize);
  const remainingAfter = Math.max(0, queue.length - toProcess.length);

  console.log(`[sync] Mode: ${useAi ? `Gemini AI (${args.model})` : 'Regex + PDF.js'}`);
  console.log(`[sync] Antrean cocok: ${queue.length} file | Batch ini: ${toProcess.length} file${args.dryRun ? ' (DRY-RUN)' : ''}`);

  if (args.dryRun) {
    toProcess.forEach((f, idx) => {
      const pairNote = f.pairId ? ' [+ Pembahasan]' : '';
      console.log(`  ${String(idx + 1).padStart(2, ' ')}. [${f.subtest}] [${f.type}] ${f.title}${pairNote}`);
    });
    const idxData = rebuildDataIndex();
    writeReport({
      mode: useAi ? 'Gemini AI' : 'Regex',
      model: args.model,
      dryRun: true,
      stats: { processed: 0, downloaded: 0, cacheHits: 0, added: 0, skippedDup: 0, diagramFlagged: 0 },
      indexData: idxData,
      failures: [],
      remainingCount: queue.length,
    });
    console.log(`[sync] DRY-RUN selesai. Laporan ditulis ke scripts/sync-report.md`);
    return;
  }

  const stats = { processed: 0, downloaded: 0, cacheHits: 0, added: 0, skippedDup: 0, diagramFlagged: 0 };
  const failures = [];
  let replaceApplied = new Set();

  for (let i = 0; i < toProcess.length; i++) {
    const file = toProcess[i];
    const tag = `[${i + 1}/${toProcess.length}] [${file.subtest}] ${file.title}`;
    console.log(`[sync] Memproses ${tag}${file.pairId ? ' (+ Pembahasan)' : ''}...`);

    try {
      let soalPath = file.localPath;
      let soalMime = file.mimeType;
      let pembPath = null;
      let pembMime = null;

      if (!soalPath) {
        const dl = await downloadDriveFile(drive, file, stats);
        soalPath = dl.localPath;
        soalMime = dl.mimeType;
        if (file.pairId && byId.has(file.pairId)) {
          const pairEntry = byId.get(file.pairId);
          try {
            const pdl = await downloadDriveFile(drive, pairEntry, stats);
            pembPath = pdl.localPath;
            pembMime = pdl.mimeType;
          } catch (e) {
            console.warn(`[sync]   gagal unduh file Pembahasan pasangan (${e.message}), lanjut pakai file Soal saja.`);
          }
        }
      }

      let extracted = [];
      if (useAi) {
        extracted = await parseWithGemini(ai, {
          soalPath,
          soalMime,
          pembPath,
          pembMime,
          file,
          model: args.model,
        });
      } else {
        if (soalMime !== 'application/pdf') {
          throw new Error('Mode --regex-only hanya mendukung file PDF (gunakan --ai untuk PPTX).');
        }
        extracted = await parsePdfWithRegex(soalPath, { file, useOcr: !args.noOcr });
      }

      // Kelompokkan per subtes (berguna untuk file TRYOUT campuran!)
      const bySub = new Map();
      for (const q of extracted) {
        if (!bySub.has(q.subtest)) bySub.set(q.subtest, []);
        bySub.get(q.subtest).push(q);
        if (q.hasDiagram) stats.diagramFlagged++;
      }

      let fileAdded = 0;
      for (const [code, list] of bySub.entries()) {
        const shouldReplace = args.replace && !replaceApplied.has(code);
        const res = mergeQuestionsIntoSubtest(code, list, { replaceOriginal: shouldReplace });
        if (shouldReplace) replaceApplied.add(code);
        stats.added += res.added;
        stats.skippedDup += res.skippedDup;
        fileAdded += res.added;
      }

      stats.processed++;
      state.processed[file.id] = {
        status: extracted.length > 0 ? 'ok' : 'empty',
        subtest: file.subtest,
        title: file.title,
        extracted: extracted.length,
        added: fileAdded,
        model: useAi ? args.model : 'regex',
        at: new Date().toISOString(),
      };
      // Checkpoint segera setelah tiap file agar aman di-Ctrl+C kapan saja
      saveState(state);
      rebuildDataIndex();
      console.log(`[sync]   -> ${extracted.length} soal diekstrak, ${fileAdded} baru disimpan.`);
    } catch (err) {
      const msg = err?.message || String(err);
      console.error(`[sync]   GAGAL: ${msg}`);
      failures.push({ id: file.id, subtest: file.subtest, title: file.title, error: msg });
      state.processed[file.id] = {
        status: 'failed',
        subtest: file.subtest,
        title: file.title,
        error: msg,
        at: new Date().toISOString(),
      };
      saveState(state);
    }

    if (useAi && args.delay > 0 && i < toProcess.length - 1) {
      await sleep(args.delay);
    }
  }

  if (ocrWorker) await ocrWorker.terminate();
  const idxData = rebuildDataIndex();
  writeReport({
    mode: useAi ? 'Gemini AI' : 'Regex',
    model: args.model,
    dryRun: false,
    stats,
    indexData: idxData,
    failures,
    remainingCount: remainingAfter,
  });

  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[sync] Selesai dalam ${sec} dtk. Total bank soal: ${idxData.totalQuestions} (+${stats.added} baru). Sisa antrean: ${remainingAfter}.`);
}

main().catch((err) => {
  console.error('[sync] Fatal:', err.message);
  process.exit(1);
});
