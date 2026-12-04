#!/usr/bin/env node
/**
 * split-questions.mjs — Pecah `questions.json` menjadi `data/index.json`
 * dan `data/<SUBTEST>.json` (lazy-load per subtes).
 */

import { seedFromLegacyIfEmpty } from './data-store.mjs';

const idx = seedFromLegacyIfEmpty();
if (!idx) {
  console.error('[split] questions.json tidak ditemukan.');
  process.exit(1);
}
console.log(`[split] Selesai -> data/index.json (${idx.totalQuestions} soal total):`);
for (const s of idx.subtests) {
  console.log(`  - ${s.code}: ${s.questionCount} soal -> ${s.file}`);
}
