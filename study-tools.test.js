import test from "node:test";
import assert from "node:assert/strict";
import { pctToUtbk, calculateUtbkProfile, buildBackupPayload, restoreBackupPayload } from "./study-tools.js";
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
