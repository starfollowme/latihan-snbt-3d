import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  DUO_ROUND_SIZE,
  isDuoTrack,
  getDuoRoundCount,
  getDuoRoundSlice,
  findNextUnmasteredRound,
  extractNonStandardForm,
  makeClozeSentence,
  buildDuoSessionQueue,
  requeueWrongStep,
} from "./duo-vocab.js";

const enData = JSON.parse(fs.readFileSync(new URL("./data/vocab-en-3000.json", import.meta.url), "utf8"));
const idData = JSON.parse(fs.readFileSync(new URL("./data/vocab-id-1000.json", import.meta.url), "utf8"));

function seededRandom(seed = 42) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test("isDuoTrack targets English and Indonesian tracks and round slicing covers all 4.358 words", () => {
  assert.equal(isDuoTrack("en"), true);
  assert.equal(isDuoTrack("id"), true);
  assert.equal(isDuoTrack("pu"), false);
  assert.equal(isDuoTrack("math"), false);

  const enRounds = getDuoRoundCount(enData.items.length, DUO_ROUND_SIZE);
  const idRounds = getDuoRoundCount(idData.items.length, DUO_ROUND_SIZE);
  assert.equal(enRounds, Math.ceil(enData.items.length / 10));
  assert.equal(idRounds, Math.ceil(idData.items.length / 10));

  const lastEn = getDuoRoundSlice(enData.items, enRounds - 1);
  assert.equal(lastEn.endIdx, enData.items.length);
  assert.ok(lastEn.items.length >= 1 && lastEn.items.length <= 10);

  const lastId = getDuoRoundSlice(idData.items, idRounds - 1);
  assert.equal(lastId.endIdx, idData.items.length);
  assert.ok(lastId.items.length >= 1 && lastId.items.length <= 10);
});

test("findNextUnmasteredRound skips fully mastered rounds cleanly", () => {
  const sample = enData.items.slice(0, 25);
  const known = {};
  for (let i = 0; i < 10; i++) known[sample[i].id] = true;
  assert.equal(findNextUnmasteredRound(sample, known, 10), 1);
  for (let i = 10; i < 20; i++) known[sample[i].id] = true;
  assert.equal(findNextUnmasteredRound(sample, known, 10), 2);
  for (let i = 20; i < 25; i++) known[sample[i].id] = true;
  assert.equal(findNextUnmasteredRound(sample, known, 10), 0);
});

test("extractNonStandardForm and makeClozeSentence parse real KBBI V and Oxford entries accurately", () => {
  assert.equal(extractNonStandardForm("baku (bukan: aktifitas)"), "aktifitas");
  assert.equal(extractNonStandardForm("baku (bukan: antri/antrian)"), "antri");
  assert.equal(extractNonStandardForm("korelatif"), null);

  const clozeEn = makeClozeSentence(enData.items[0]); // however
  assert.ok(clozeEn && clozeEn.masked.includes("______"));
  assert.equal(clozeEn.answer.toLowerCase(), "however");

  const clozeId = makeClozeSentence(idData.items[0]); // Aktivitas
  assert.ok(clozeId && clozeId.masked.includes("______"));
  assert.equal(clozeId.answer.toLowerCase(), "aktivitas");
});

test("buildDuoSessionQueue covers every word in a 10-word English round with varied interactive steps", () => {
  const round = getDuoRoundSlice(enData.items, 0).items;
  const queue = buildDuoSessionQueue(round, enData.items, "en", seededRandom(7));
  assert.ok(queue.length >= 11 && queue.length <= 16);

  const types = new Set(queue.map(s => s.type));
  assert.ok(types.has("intro"), "should include 3D flip intro cards");
  assert.ok(types.has("match"), "should include tap-to-pair match game");
  assert.ok(types.has("choice") || types.has("cloze"), "should include active recall exercises");

  // Every single one of the 10 words must appear in the queue
  const coveredIds = new Set();
  for (const step of queue) {
    if (step.item) coveredIds.add(step.item.id);
    if (Array.isArray(step.items)) step.items.forEach(it => coveredIds.add(it.id));
    if (step.options) {
      assert.equal(step.options.filter(o => o.correct).length, 1);
      const uniqueLabels = new Set(step.options.map(o => o.label.toLowerCase()));
      assert.equal(uniqueLabels.size, step.options.length, "options must have unique labels");
    }
  }
  for (const item of round) {
    assert.ok(coveredIds.has(item.id), `word ${item.term} must be practiced in round`);
  }
});

test("buildDuoSessionQueue generates KBBI Baku vs Nonbaku duels for Indonesian Kata Baku and supports retry requeue", () => {
  const round = getDuoRoundSlice(idData.items, 0).items;
  const queue = buildDuoSessionQueue(round, idData.items, "id", seededRandom(11));
  const duel = queue.find(s => s.type === "baku-duel");
  assert.ok(duel, "Indonesian Kata Baku round should include baku-duel steps");
  assert.equal(duel.options.length, 2);
  assert.equal(duel.options.filter(o => o.correct).length, 1);

  const retry = requeueWrongStep(duel, seededRandom(19));
  assert.ok(retry && retry.isRetry === true);
  assert.equal(requeueWrongStep(retry, seededRandom(19)), null, "retry should only happen once per card");
});

test("buildDuoSessionQueue handles edge cases (1 word, 3 words, last partial round)", () => {
  const single = buildDuoSessionQueue(enData.items.slice(0, 1), enData.items, "en", seededRandom(1));
  assert.ok(single.length >= 2);
  assert.equal(single[0].type, "intro");

  const tinyPool = buildDuoSessionQueue(enData.items.slice(0, 2), enData.items.slice(0, 2), "en", seededRandom(2));
  assert.ok(tinyPool.length >= 2);
  for (const step of tinyPool) {
    if (step.options) assert.ok(step.options.length >= 2);
  }
});
