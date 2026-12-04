/**
 * data-store.mjs — Helper untuk membaca, menggabungkan, deduplikasi, dan menyimpan
 * bank soal terpecah per subtes di `data/index.json` dan `data/<SUBTEST>.json`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..');
export const DATA_DIR = path.join(PROJECT_ROOT, 'data');
export const INDEX_PATH = path.join(DATA_DIR, 'index.json');
export const LEGACY_QUESTIONS_PATH = path.join(PROJECT_ROOT, 'questions.json');

export const DEFAULT_SUBTESTS = [
  { code: 'PU', short: 'PU', name: 'Penalaran Umum', blurb: 'Logika, pola, dan penarikan kesimpulan dari informasi.', color: '#a78bfa', minutesPerQuestion: 1.2 },
  { code: 'PPU', short: 'PPU', name: 'Pengetahuan & Pemahaman Umum', blurb: 'Makna kata, padanan, dan pemahaman wacana umum.', color: '#2dd4bf', minutesPerQuestion: 1.0 },
  { code: 'PBM', short: 'PBM', name: 'Pemahaman Bacaan & Menulis', blurb: 'Ejaan, kalimat efektif, dan kepaduan paragraf.', color: '#fb7185', minutesPerQuestion: 1.0 },
  { code: 'LBI', short: 'LBI', name: 'Literasi Bahasa Indonesia', blurb: 'Memahami, menganalisis, dan mengevaluasi teks Indonesia.', color: '#a3e635', minutesPerQuestion: 1.5 },
  { code: 'LBE', short: 'LBE', name: 'Literasi Bahasa Inggris', blurb: 'Reading comprehension and vocabulary in English texts.', color: '#38bdf8', minutesPerQuestion: 1.5 },
  { code: 'PK', short: 'PK', name: 'Pengetahuan Kuantitatif', blurb: 'Aritmetika, aljabar, geometri, dan analisis data dasar.', color: '#fbbf24', minutesPerQuestion: 1.5 },
  { code: 'PM', short: 'PM', name: 'Penalaran Matematika', blurb: 'Pemecahan masalah matematika kontekstual sehari-hari.', color: '#f472b6', minutesPerQuestion: 1.5 },
];

export const VALID_SUBTESTS = new Set(DEFAULT_SUBTESTS.map((s) => s.code));

export function normalizeDedupKey(prompt) {
  return String(prompt || '')
    .toLowerCase()
    .replace(/\$+/g, '')
    .replace(/[“”"'`]/g, '')
    .replace(/[^a-z0-9\u00C0-\u024F ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 220);
}

export function subtestFilePath(code) {
  return path.join(DATA_DIR, `${code}.json`);
}

export function readSubtestQuestions(code) {
  const file = subtestFilePath(code);
  if (!fs.existsSync(file)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    return Array.isArray(data.questions) ? data.questions : [];
  } catch {
    return [];
  }
}

export function writeSubtestQuestions(code, questions) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const payload = {
    subtest: code,
    updatedAt: new Date().toISOString(),
    count: questions.length,
    questions,
  };
  fs.writeFileSync(subtestFilePath(code), JSON.stringify(payload, null, 2), 'utf8');
}

/**
 * Rebuild `data/index.json` dari semua file `data/<SUBTEST>.json`.
 */
export function rebuildDataIndex() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  let existingMeta = {};
  if (fs.existsSync(LEGACY_QUESTIONS_PATH)) {
    try {
      const legacy = JSON.parse(fs.readFileSync(LEGACY_QUESTIONS_PATH, 'utf8'));
      for (const s of legacy.subtests || []) existingMeta[s.code] = s;
    } catch { /* abaikan */ }
  }

  let totalQuestions = 0;
  let aiParsedCount = 0;
  const subtests = DEFAULT_SUBTESTS.map((def) => {
    const base = { ...def, ...(existingMeta[def.code] || {}) };
    const list = readSubtestQuestions(def.code);
    const aiCnt = list.filter((q) => q.source === 'drive-ai' || q.source === 'drive-regex').length;
    totalQuestions += list.length;
    aiParsedCount += aiCnt;
    return {
      code: base.code,
      short: base.short || base.code,
      name: base.name,
      blurb: base.blurb,
      color: base.color,
      minutesPerQuestion: base.minutesPerQuestion,
      questionCount: list.length,
      driveQuestionCount: aiCnt,
      file: `data/${base.code}.json`,
    };
  });

  const indexPayload = {
    version: 2,
    updatedAt: new Date().toISOString(),
    totalQuestions,
    driveQuestionCount: aiParsedCount,
    subtests,
  };
  fs.writeFileSync(INDEX_PATH, JSON.stringify(indexPayload, null, 2), 'utf8');
  return indexPayload;
}

/**
 * Gabungkan soal baru ke `data/<SUBTEST>.json` dengan deduplikasi.
 * Jika `replaceOriginal = true`, soal bawaan (source !== 'drive-ai' && source !== 'drive-regex') akan dibuang.
 */
export function mergeQuestionsIntoSubtest(code, incoming, { replaceOriginal = false } = {}) {
  if (!VALID_SUBTESTS.has(code)) {
    throw new Error(`Kode subtes tidak valid: ${code}`);
  }
  let existing = readSubtestQuestions(code);
  if (replaceOriginal) {
    existing = existing.filter((q) => q.source === 'drive-ai' || q.source === 'drive-regex');
  }

  const seen = new Set(existing.map((q) => normalizeDedupKey(q.prompt)));
  let added = 0;
  let skippedDup = 0;

  for (const q of incoming) {
    const key = normalizeDedupKey(q.prompt);
    if (!key || key.length < 12) continue;
    if (seen.has(key)) {
      skippedDup++;
      continue;
    }
    seen.add(key);
    existing.push(q);
    added++;
  }

  writeSubtestQuestions(code, existing);
  return { total: existing.length, added, skippedDup };
}

/**
 * Seed awal `data/*.json` dari `questions.json` jika belum ada.
 */
export function seedFromLegacyIfEmpty() {
  if (!fs.existsSync(LEGACY_QUESTIONS_PATH)) return null;
  const legacy = JSON.parse(fs.readFileSync(LEGACY_QUESTIONS_PATH, 'utf8'));
  const bySub = new Map(DEFAULT_SUBTESTS.map((s) => [s.code, []]));
  for (const q of legacy.questions || []) {
    if (!bySub.has(q.subtest)) continue;
    bySub.get(q.subtest).push({
      ...q,
      source: q.source || 'original',
    });
  }
  for (const [code, list] of bySub.entries()) {
    const current = readSubtestQuestions(code);
    if (current.length === 0) {
      writeSubtestQuestions(code, list);
    } else {
      mergeQuestionsIntoSubtest(code, list);
    }
  }
  return rebuildDataIndex();
}
