// duo-vocab.js — Engine kartu belajar interaktif bergaya Duolingo
// untuk seluruh kosakata Bahasa Inggris (2.997 kata) & Bahasa Indonesia (1.361 kata).

export const DUO_ROUND_SIZE = 10;
export const DUO_MAX_HEARTS = 5;

export function isDuoTrack(trackId) {
  return trackId === "en" || trackId === "id";
}

export function getDuoRoundCount(totalItems, roundSize = DUO_ROUND_SIZE) {
  const total = Math.max(0, Number(totalItems) || 0);
  const size = Math.max(1, Number(roundSize) || DUO_ROUND_SIZE);
  return total === 0 ? 0 : Math.ceil(total / size);
}

export function getDuoRoundSlice(list, roundIdx = 0, roundSize = DUO_ROUND_SIZE) {
  const safeList = Array.isArray(list) ? list : [];
  const size = Math.max(1, Number(roundSize) || DUO_ROUND_SIZE);
  const totalRounds = getDuoRoundCount(safeList.length, size);
  if (totalRounds === 0) {
    return { roundIdx: 0, totalRounds: 0, startIdx: 0, endIdx: 0, items: [] };
  }
  const clamped = Math.max(0, Math.min(Math.floor(Number(roundIdx) || 0), totalRounds - 1));
  const startIdx = clamped * size;
  const items = safeList.slice(startIdx, startIdx + size);
  return {
    roundIdx: clamped,
    totalRounds,
    startIdx,
    endIdx: startIdx + items.length,
    items,
  };
}

export function findNextUnmasteredRound(list, knownMap = {}, roundSize = DUO_ROUND_SIZE) {
  const safeList = Array.isArray(list) ? list : [];
  const size = Math.max(1, Number(roundSize) || DUO_ROUND_SIZE);
  const totalRounds = getDuoRoundCount(safeList.length, size);
  if (totalRounds === 0) return 0;
  for (let r = 0; r < totalRounds; r++) {
    const start = r * size;
    const end = Math.min(safeList.length, start + size);
    for (let i = start; i < end; i++) {
      if (!knownMap[safeList[i]?.id]) return r;
    }
  }
  return 0;
}

export function primaryTermText(term) {
  return String(term || "")
    .split("/")[0]
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function matchCasing(sample, target) {
  const s = String(sample || "").trim();
  const t = String(target || "").trim();
  if (!s || !t) return t;
  const first = s[0];
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return t[0].toUpperCase() + t.slice(1);
  }
  return t[0].toLowerCase() + t.slice(1);
}

export function extractNonStandardForm(pos) {
  const text = String(pos || "");
  const m = text.match(/bukan\s*:\s*([^)]+)/i);
  if (!m) return null;
  const raw = m[1].split(/[\/,;]/)[0].trim();
  return raw.length >= 2 ? raw : null;
}

export function shortLabel(text, maxLen = 46) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const firstClause = clean.split(/[;•]/)[0].trim();
  if (firstClause.length >= 8 && firstClause.length <= maxLen) return firstClause;
  const sliced = clean.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return (lastSpace > 14 ? sliced.slice(0, lastSpace) : sliced).trim() + "…";
}

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function makeClozeSentence(item) {
  const example = String(item?.example || "").trim();
  if (!example || example.length < 10) return null;
  const rawTerm = primaryTermText(item?.term);
  if (!rawTerm || rawTerm.length < 2 || rawTerm.includes("...") || rawTerm.includes(",")) return null;
  const re = new RegExp(`(?<![A-Za-zÀ-ÿ])${escapeRegExp(rawTerm)}(?![A-Za-zÀ-ÿ])`, "i");
  const match = example.match(re);
  if (!match) return null;
  return {
    masked: example.replace(re, "______"),
    answer: match[0],
    translation: String(item?.translation || ""),
  };
}

function shuffleWith(arr, random = Math.random) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pickDistractors(item, fullPool, getLabel, count = 3, random = Math.random) {
  const answerKey = getLabel(item).trim().toLowerCase();
  const seen = new Set([answerKey]);
  const sameCat = [];
  const other = [];
  for (const cand of fullPool) {
    if (!cand || cand.id === item.id) continue;
    const lbl = getLabel(cand).trim();
    const key = lbl.toLowerCase();
    if (!lbl || seen.has(key)) continue;
    seen.add(key);
    if (cand.category === item.category) sameCat.push({ item: cand, label: lbl });
    else other.push({ item: cand, label: lbl });
  }
  const picked = [
    ...shuffleWith(sameCat, random).slice(0, count),
  ];
  if (picked.length < count) {
    picked.push(...shuffleWith(other, random).slice(0, count - picked.length));
  }
  return picked.slice(0, count);
}

function makeIntroStep(item, trackId, idx) {
  return {
    stepId: `duo-${idx}-intro-${item.id}`,
    type: "intro",
    badge: trackId === "en" ? `KATA BARU${item.level ? ` • ${item.level}` : ""}` : `KARTU BELAJAR • ${item.category}`,
    prompt: "Kenali kata ini, dengarkan, lalu balik kartunya!",
    item,
    isRetry: false,
  };
}

function makeBakuDuelStep(item, idx, random) {
  const wrongRaw = extractNonStandardForm(item.pos);
  if (!wrongRaw) return null;
  const bakuText = primaryTermText(item.term);
  const wrongText = matchCasing(bakuText, wrongRaw);
  if (bakuText.toLowerCase() === wrongText.toLowerCase()) return null;
  const options = shuffleWith([
    { label: bakuText, correct: true, id: `${item.id}-baku` },
    { label: wrongText, correct: false, id: `${item.id}-nonbaku` },
  ], random);
  return {
    stepId: `duo-${idx}-baku-${item.id}`,
    type: "baku-duel",
    badge: "DUEL KBBI V",
    prompt: "Mana penulisan KATA BAKU yang benar?",
    item,
    options,
    isRetry: false,
  };
}

function makeClozeStep(item, fullPool, idx, random) {
  const cloze = makeClozeSentence(item);
  if (!cloze) return null;
  const getTerm = v => primaryTermText(v.term);
  const answerLbl = matchCasing(cloze.answer, getTerm(item));
  const distractors = pickDistractors(item, fullPool, getTerm, 3, random)
    .map(d => ({ label: matchCasing(cloze.answer, d.label), correct: false, id: d.item.id }));
  if (distractors.length < 2) return null;
  const options = shuffleWith([
    { label: answerLbl, correct: true, id: item.id },
    ...distractors,
  ], random);
  return {
    stepId: `duo-${idx}-cloze-${item.id}`,
    type: "cloze",
    badge: "LENGKAPI KALIMAT",
    prompt: "Pilih kata yang tepat untuk mengisi bagian kosong:",
    item,
    sentence: cloze,
    options,
    isRetry: false,
  };
}

function makeChoiceStep(item, fullPool, trackId, reverse, idx, random) {
  const getLbl = reverse
    ? v => primaryTermText(v.term)
    : v => shortLabel(v.meaning, 64);
  const answerLbl = getLbl(item);
  const distractors = pickDistractors(item, fullPool, getLbl, 3, random)
    .map(d => ({ label: d.label, correct: false, id: d.item.id }));
  if (distractors.length < 1) return makeIntroStep(item, trackId, idx);
  const options = shuffleWith([
    { label: answerLbl, correct: true, id: item.id },
    ...distractors,
  ], random);
  return {
    stepId: `duo-${idx}-${reverse ? "rev" : "choice"}-${item.id}`,
    type: "choice",
    reverse,
    badge: reverse
      ? (trackId === "en" ? "TEBAK KATA INGGRIS" : "TEBAK ISTILAH")
      : "TEBAK ARTI CEPAT",
    prompt: reverse
      ? (trackId === "en" ? "Pilih kata bahasa Inggris yang sesuai arti ini:" : "Pilih kata/istilah yang sesuai makna ini:")
      : "Pilih arti yang paling tepat:",
    item,
    options,
    isRetry: false,
  };
}

function makeMatchStep(chunk, idx, random) {
  if (!Array.isArray(chunk) || chunk.length < 3) return null;
  const picked = chunk.slice(0, 4);
  const seenMeanings = new Set();
  const seenTerms = new Set();
  for (const it of picked) {
    const t = primaryTermText(it.term).toLowerCase();
    const m = shortLabel(it.meaning, 42).toLowerCase();
    if (!t || !m || seenTerms.has(t) || seenMeanings.has(m)) return null;
    seenTerms.add(t);
    seenMeanings.add(m);
  }
  const leftTiles = shuffleWith(picked.map(it => ({
    id: it.id,
    text: primaryTermText(it.term),
    item: it,
  })), random);
  const rightTiles = shuffleWith(picked.map(it => ({
    id: it.id,
    text: shortLabel(it.meaning, 42),
    item: it,
  })), random);
  return {
    stepId: `duo-${idx}-match-${picked.map(p => p.id).join("_")}`,
    type: "match",
    badge: "COCOKKAN PASANGAN",
    prompt: "Ketuk kata di kiri lalu pasangkan dengan artinya di kanan!",
    items: picked,
    leftTiles,
    rightTiles,
    isRetry: false,
  };
}

function pickActiveExercise(item, fullPool, trackId, slotIdx, idx, random) {
  if (trackId === "id" && slotIdx % 2 === 1) {
    const duel = makeBakuDuelStep(item, idx, random);
    if (duel) return duel;
  }
  if (slotIdx % 3 === 1) {
    const cloze = makeClozeStep(item, fullPool, idx, random);
    if (cloze) return cloze;
  }
  if (slotIdx % 3 === 2) {
    return makeChoiceStep(item, fullPool, trackId, true, idx, random);
  }
  if (trackId === "id") {
    const duel = makeBakuDuelStep(item, idx, random);
    if (duel && slotIdx % 4 === 0) return duel;
  }
  return makeChoiceStep(item, fullPool, trackId, false, idx, random);
}

/**
 * Membangun urutan latihan animasi ala Duolingo untuk 1 ronde (maks 10 kata).
 * Setiap kata di ronde dijamin mendapat latihan interaktif & tidak ada yang terlewat.
 */
export function buildDuoSessionQueue(roundItems, fullPool, trackId = "en", random = Math.random) {
  const items = Array.isArray(roundItems) ? roundItems.filter(Boolean) : [];
  if (!items.length) return [];
  const pool = Array.isArray(fullPool) && fullPool.length >= items.length ? fullPool : items;

  const queue = [];
  let seq = 0;

  if (items.length === 1) {
    queue.push(makeIntroStep(items[0], trackId, seq++));
    const active = pickActiveExercise(items[0], pool, trackId, 1, seq++, random);
    if (active.type !== "intro") queue.push(active);
    return queue;
  }

  for (let start = 0; start < items.length; start += 4) {
    const chunk = items.slice(start, start + 4);
    const wave = Math.floor(start / 4);

    // 1. Kenalkan kata pertama di tiap wave (+ kata kedua di wave pertama) lewat Kartu Flip 3D
    queue.push(makeIntroStep(chunk[0], trackId, seq++));
    if (wave === 0 && chunk[1]) {
      queue.push(makeIntroStep(chunk[1], trackId, seq++));
    }

    // 2. Uji aktif bergantian (Tebak Cepat / Duel KBBI / Lengkapi Kalimat / Tebak Balik)
    const activeStart = wave === 0 && chunk[1] ? 2 : 1;
    for (let j = activeStart; j < chunk.length; j++) {
      queue.push(pickActiveExercise(chunk[j], pool, trackId, start + j, seq++, random));
    }

    // 3. Mini-bos "Cocokkan Pasangan" untuk mengunci semua kata di chunk (3-4 pasang)
    const matchStep = makeMatchStep(chunk, seq++, random);
    if (matchStep) {
      queue.push(matchStep);
    } else {
      // Fallback bila chunk < 3 kata (mis. kata #9-#10 di ronde 10 kata): uji aktif kata #9
      queue.push(pickActiveExercise(chunk[0], pool, trackId, start + 2, seq++, random));
    }
  }

  return queue;
}

export function requeueWrongStep(step, random = Math.random) {
  if (!step || step.type === "intro" || step.type === "match" || step.isRetry) return null;
  return {
    ...step,
    stepId: `${step.stepId}-retry`,
    isRetry: true,
    badge: `ULANGI LAGI • ${step.badge}`,
    options: Array.isArray(step.options) ? shuffleWith(step.options, random) : step.options,
  };
}
