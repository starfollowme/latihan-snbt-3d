import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  pctToUtbk,
  calculateUtbkProfile,
  buildBackupPayload,
  restoreBackupPayload,
  UTBK_BLOCK_PRESETS,
  analyzeTimeTraps,
  renderRadarChartSvg,
  renderHeatmapSvg,
} from "./study-tools.js";
import { sanitizePdfText, detectDiagramRef, classifyTopic } from "./scripts/enrich-questions.mjs";
import { BEGINNER_TRACKS, TRACK_BY_ID, buildVocabQuiz } from "./data/beginner-curriculum.js";
import { getMasteryTier } from "./scene-effects.js";
import { SceneState } from "./scene-state.js";

test("getMasteryTier maps scores to 4 mastery tiers accurately", () => {
  assert.equal(getMasteryTier(undefined), 0);
  assert.equal(getMasteryTier(null), 0);
  assert.equal(getMasteryTier(0), 0);
  assert.equal(getMasteryTier(1), 1);
  assert.equal(getMasteryTier(59), 1);
  assert.equal(getMasteryTier(60), 2);
  assert.equal(getMasteryTier(79), 2);
  assert.equal(getMasteryTier(80), 3);
  assert.equal(getMasteryTier(100), 3);
});

test("pctToUtbk produces bounded UTBK scores in 200-1000 range", () => {
  const low = pctToUtbk(0, "PU");
  const mid = pctToUtbk(60, "PU");
  const high = pctToUtbk(100, "PM");
  assert.ok(low >= 200 && low <= 260, `low=${low}`);
  assert.ok(mid > low && mid < high, `mid=${mid}`);
  assert.ok(high >= 880 && high <= 1000, `high=${high}`);
  assert.equal(pctToUtbk(-20, "PU"), low);
  assert.equal(pctToUtbk(150, "PM"), high);
});

test("calculateUtbkProfile handles empty and partially tested subtests", () => {
  const subtests = [
    { code: "PU", name: "Penalaran Umum" },
    { code: "PK", name: "Pengetahuan Kuantitatif" },
    { code: "PM", name: "Penalaran Matematika" },
  ];
  const empty = calculateUtbkProfile(subtests, {});
  assert.equal(empty.averageUtbk, 0);
  assert.equal(empty.testedCount, 0);
  assert.equal(empty.tier, "Belum Terukur");

  const partial = calculateUtbkProfile(subtests, { PU: 85, PK: 50 });
  assert.equal(partial.testedCount, 2);
  assert.ok(partial.averageUtbk > 500 && partial.averageUtbk < 900);
  assert.match(partial.advice, /PM/);

  const full = calculateUtbkProfile(subtests, { PU: 90, PK: 85, PM: 88 });
  assert.equal(full.testedCount, 3);
  assert.ok(full.averageUtbk >= 720);
  assert.match(full.tier, /Sangat Kuat/);
});

test("SceneState focusNode flies smoothly toward crystal angle and clearFocus resumes orbit", () => {
  const state = new SceneState({ reducedMotion: false });
  state.focusNode("PU", Math.PI);
  assert.equal(state.selectedCode, "PU");
  assert.equal(state.autoSpin, false);
  assert.ok(state.targetYaw !== null);

  for (let i = 0; i < 60; i++) state.update(0.016);
  assert.ok(Math.abs(state.distance - 8.2) < 0.25);

  state.clearFocus();
  assert.equal(state.selectedCode, null);
  assert.equal(state.targetYaw, null);
  assert.equal(state.autoSpin, true);
});

test("buildBackupPayload and restoreBackupPayload round-trip snbt3d-* entries safely", () => {
  const store = new Map([
    ["snbt3d-xp", "450"],
    ["snbt3d-best", JSON.stringify({ PU: 80 })],
    ["other-key", "ignored"],
  ]);
  globalThis.localStorage = {
    get length() { return store.size; },
    key(i) { return [...store.keys()][i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
  };

  const backup = buildBackupPayload();
  assert.equal(backup.app, "ruangsnbt");
  assert.equal(Object.keys(backup.entries).length, 2);
  assert.equal(backup.entries["other-key"], undefined);

  store.clear();
  const restored = restoreBackupPayload(backup);
  assert.equal(restored, 2);
  assert.equal(store.get("snbt3d-xp"), "450");
  assert.throws(() => restoreBackupPayload({ app: "invalid" }));
});

test("sanitizePdfText cleans doubled Unicode math glyphs without corrupting normal text", () => {
  assert.equal(sanitizePdfText("Nilai 𝟑𝟑√𝟑𝟑 dan ∠AA CCBB"), "Nilai 3√3 dan ∠ACB");
  assert.equal(sanitizePdfText("Jika xx + yy = 10 pada tahun 2000"), "Jika x + y = 10 pada tahun 2000");
  assert.equal(sanitizePdfText("Semua siswa belajar di sekolah."), "Semua siswa belajar di sekolah.");
});

test("detectDiagramRef and classifyTopic label SNBT questions accurately", () => {
  assert.equal(detectDiagramRef("Perhatikan gambar di bawah ini! Hitung luas segitiga."), true);
  assert.equal(detectDiagramRef("Hitung nilai x jika 2x + 4 = 10."), false);
  assert.equal(classifyTopic("PK", "Putuskan apakah Pernyataan (1) dan Pernyataan (2) cukup untuk menjawab"), "Kecukupan Data");
  assert.equal(classifyTopic("PU", "Semua dokter pandai. Sebagian dokter suka kopi. Kesimpulan yang tepat adalah"), "Logika & Silogisme");
  assert.equal(classifyTopic("LBE", "What is the main idea of the passage above?"), "Main Idea & Purpose");
});

test("UTBK_BLOCK_PRESETS defines official 7-subtest block order", () => {
  const order = UTBK_BLOCK_PRESETS.mini.blocks.map(b => b.code);
  assert.deepEqual(order, ["PU", "PPU", "PBM", "PK", "LBI", "LBE", "PM"]);
  const fullTotal = UTBK_BLOCK_PRESETS.full.blocks.reduce((s, b) => s + b.count, 0);
  assert.equal(fullTotal, 160);
});

test("analyzeTimeTraps computes average speed and identifies slow/wrong traps", () => {
  const qs = [
    { id: "q1", subtest: "PK", topic: "Aljabar", prompt: "Soal cepat", answer: 0 },
    { id: "q2", subtest: "PK", topic: "Geometri", prompt: "Soal lambat dan salah", answer: 2 },
    { id: "q3", subtest: "PK", topic: "Fungsi", prompt: "Soal normal", answer: 1 },
  ];
  const res = analyzeTimeTraps(qs, [0, 1, 1], [20, 145, 30]);
  assert.equal(res.totalSec, 195);
  assert.equal(res.avgSec, 65);
  assert.equal(res.slowest.id, "q2");
  assert.equal(res.traps.length, 1);
  assert.equal(res.traps[0].id, "q2");
});

test("renderRadarChartSvg and renderHeatmapSvg generate valid SVG analytics", () => {
  const subtests = ["PU", "PPU", "PBM", "LBI", "LBE", "PK", "PM"].map(code => ({ code, name: code }));
  const radar = renderRadarChartSvg(subtests, { PU: 80, PK: 65 });
  assert.match(radar, /<svg[^>]+radar-svg/);
  assert.match(radar, />80%</);
  assert.match(radar, />PM</);

  const hm = renderHeatmapSvg({ "2026-12-04": 12, "2026-12-03": 4 }, 12, new Date(2026, 11, 4));
  assert.equal(hm.activeDays, 2);
  assert.equal(hm.totalPoints, 16);
  assert.equal((hm.svg.match(/hm-cell/g) || []).length, 84);
});

test("BEGINNER_TRACKS has complete 12-chapter structured lessons, unique IDs, valid quiz answers, and Drive refs", () => {
  assert.equal(BEGINNER_TRACKS.length, 3);
  const seenLessonIds = new Set();
  const seenQuestionIds = new Set();
  const seenVocabIds = new Set();

  for (const track of BEGINNER_TRACKS) {
    assert.equal(track.lessons.length, 12, `${track.id} should have 12 lessons`);
    assert.ok(track.vocab.length >= 4, `${track.id} fallback/inline vocab count`);
    for (const lesson of track.lessons) {
      assert.ok(!seenLessonIds.has(lesson.id), `duplicate lesson ${lesson.id}`);
      seenLessonIds.add(lesson.id);
      assert.ok(lesson.rules.length >= 3, `${lesson.id} rules`);
      assert.equal(lesson.quiz.length, 5, `${lesson.id} should have 5 questions`);
      assert.ok(Array.isArray(lesson.driveRefs) && lesson.driveRefs.length >= 1, `${lesson.id} driveRefs`);
      for (const q of lesson.quiz) {
        assert.ok(!seenQuestionIds.has(q.id), `duplicate question ${q.id}`);
        seenQuestionIds.add(q.id);
        assert.ok(q.answer >= 0 && q.answer < q.options.length, `valid answer for ${q.id}`);
      }
    }
    for (const v of track.vocab) {
      assert.ok(!seenVocabIds.has(v.id), `duplicate vocab ${v.id}`);
      seenVocabIds.add(v.id);
      assert.ok(v.term && v.meaning && v.example);
    }
  }
  assert.equal(seenLessonIds.size, 36);
  assert.equal(seenQuestionIds.size, 180);
  assert.equal(TRACK_BY_ID.id.vocab.length, 90);
  assert.equal(TRACK_BY_ID.pu.vocab.length, 40);
});

test("Oxford 3000 English vocab bank JSON is complete and powers buildVocabQuiz in normal and reverse modes", () => {
  const vocabPath = path.resolve("data/vocab-en-3000.json");
  assert.ok(fs.existsSync(vocabPath), "data/vocab-en-3000.json must exist");
  const data = JSON.parse(fs.readFileSync(vocabPath, "utf8"));
  assert.ok(Array.isArray(data.items) && data.items.length >= 2900, `expected >= 2900 vocab items, got ${data.items?.length}`);

  const ids = new Set();
  const categories = new Set();
  for (const item of data.items) {
    assert.ok(!ids.has(item.id), `duplicate Oxford vocab id ${item.id}`);
    ids.add(item.id);
    assert.ok(item.term && item.pos && item.level && item.category && item.meaning && item.example && item.translation, `complete fields for ${item.id}`);
    categories.add(item.category);
  }
  assert.ok(categories.has("Kata Sambung"));
  assert.ok(categories.has("Level A1 (Dasar)"));
  assert.ok(categories.has("Level B2 (Mahir SNBT)"));

  const enLoadedTrack = { ...TRACK_BY_ID.en, vocab: data.items };
  const enNormal = buildVocabQuiz(enLoadedTrack, { category: "Kata Sambung", count: 10, reverse: false });
  assert.equal(enNormal.length, 10);
  for (const q of enNormal) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map(o => o.toLowerCase())).size, 4, "distinct answer options");
    assert.ok(q.answer >= 0 && q.answer < 4);
  }

  const enAllRev = buildVocabQuiz(enLoadedTrack, { category: "ALL", count: 20, reverse: true });
  assert.equal(enAllRev.length, 20);
  for (const q of enAllRev) {
    assert.equal(q.options.length, 4);
    assert.equal(new Set(q.options.map(o => o.toLowerCase())).size, 4);
    assert.ok(q.answer >= 0 && q.answer < 4);
  }

  const idNormal = buildVocabQuiz(TRACK_BY_ID.id, { category: "Kata Baku", count: 10, reverse: false });
  assert.equal(idNormal.length, 10);

  const puRev = buildVocabQuiz(TRACK_BY_ID.pu, { category: "ALL", count: 8, reverse: true });
  assert.equal(puRev.length, 8);
  assert.match(puRev[0].prompt, /Istilah \/ pola/);
});


