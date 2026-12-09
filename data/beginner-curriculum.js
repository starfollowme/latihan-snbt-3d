/* data/beginner-curriculum.js — Indeks Kurikulum Kelas Dasar Pemula (Inggris, B. Indo, PU, Matematika PK/PM)
   + Generator Kuis Hafalan Otomatis dari Bank Vocab / Kata Baku / Pola Logika / Rumus Matematika. */

import { EN_TRACK } from "./curriculum-en.js";
import { ID_TRACK } from "./curriculum-id.js";
import { PU_TRACK } from "./curriculum-pu.js";
import { MATH_TRACK } from "./curriculum-math.js";

export const BEGINNER_TRACKS = [EN_TRACK, ID_TRACK, PU_TRACK, MATH_TRACK];

export const TRACK_BY_ID = Object.fromEntries(BEGINNER_TRACKS.map(t => [t.id, t]));

export const SUBTEST_TO_TRACK = {
  LBE: "en",
  LBI: "id",
  PBM: "id",
  PPU: "id",
  PU: "pu",
  PK: "math",
  PM: "math",
};

function shuffleLocal(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Membangun kuis pilihan ganda otomatis dari bank vocab / kata baku / pola hafalan.
 * @param {object} track - salah satu objek track dari BEGINNER_TRACKS
 * @param {object} opts - { category: "ALL" | string, count: number, reverse: boolean }
 */
export function buildVocabQuiz(track, opts = {}) {
  const category = opts.category || "ALL";
  const count = Math.max(1, Number(opts.count) || 10);
  const reverse = Boolean(opts.reverse);
  const allItems = track?.vocab || [];
  const pool = category === "ALL" ? allItems : allItems.filter(v => v.category === category);
  if (pool.length < 4) return [];

  const selected = shuffleLocal(pool).slice(0, Math.min(count, pool.length));
  return selected.map((item, idx) => {
    const keyField = reverse ? "term" : "meaning";
    const normVal = (v) => String(v[keyField] || "").trim().toLowerCase();
    const answerVal = normVal(item);
    const sameCat = allItems.filter(v => v.id !== item.id && v.category === item.category && normVal(v) !== answerVal);
    const otherCat = allItems.filter(v => v.id !== item.id && v.category !== item.category && normVal(v) !== answerVal);
    const candidates = shuffleLocal(sameCat.length >= 6 ? sameCat : [...sameCat, ...otherCat]);
    const distractors = [];
    const usedVals = new Set([answerVal]);
    for (const c of candidates) {
      const nv = normVal(c);
      if (usedVals.has(nv)) continue;
      usedVals.add(nv);
      distractors.push(c);
      if (distractors.length === 3) break;
    }

    const choices = shuffleLocal([item, ...distractors]);
    const answerIdx = choices.findIndex(c => c.id === item.id);

    let prompt;
    let options;
    if (track.id === "id" && item.category === "Kata Baku" && !reverse) {
      const wrongHint = item.pos.replace(/^baku\s*\(bukan:\s*|\)$/gi, "").trim();
      prompt = `Manakah arti atau pemakaian yang tepat untuk kata baku "${item.term}"${wrongHint ? ` (bukan "${wrongHint}")` : ""}?`;
      options = choices.map(c => c.meaning);
    } else if (reverse) {
      prompt = track.id === "en"
        ? `Kata atau frasa bahasa Inggris yang berarti "${item.meaning}" adalah...`
        : `Istilah / pola yang sesuai dengan penjelasan "${item.meaning}" adalah...`;
      options = choices.map(c => c.term);
    } else {
      prompt = track.id === "en"
        ? `Apa arti dari "${item.term}" (${item.pos})?\nContoh: "${item.example}"`
        : `Apa maksud / aturan dari "${item.term}" (${item.pos})?`;
      options = choices.map(c => c.meaning);
    }

    return {
      id: `vq-${track.id}-${item.id}-${idx}`,
      subtest: track.code,
      topic: item.category,
      prompt,
      options,
      answer: answerIdx,
      explanation: `${item.term} (${item.pos}) = ${item.meaning}. Contoh: ${item.example} (${item.translation})`,
    };
  });
}
