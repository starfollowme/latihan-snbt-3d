import test from "node:test";
import assert from "node:assert/strict";
import {
  PTN_PROGRAMS,
  PTN_NAMES,
  findTargetProgram,
  evaluatePtnChance,
  scheduleSrsReview,
  getNextSrsLabel,
  getDueSrsIds,
  getSrsStats,
  evaluateDailyQuests,
  computeStreakWithFreeze,
  getDayKey,
} from "./study-addons.js";

test("PTN_PROGRAMS catalog has 60+ programs and evaluatePtnChance computes accurate passing-grade gaps", () => {
  assert.ok(PTN_PROGRAMS.length >= 60, `expected >= 60 programs, got ${PTN_PROGRAMS.length}`);
  assert.ok(PTN_NAMES.includes("UI") && PTN_NAMES.includes("ITB") && PTN_NAMES.includes("UGM"));

  const matched = findTargetProgram("ITB", "Informatika");
  assert.equal(matched.ptn, "ITB");
  assert.equal(matched.matched, true);
  assert.ok(matched.score >= 720);

  const chance = evaluatePtnChance(640, "ITB", "Informatika", [
    { code: "PU", pct: 75, tested: true },
    { code: "PK", pct: 45, tested: true },
    { code: "PM", pct: 50, tested: true },
  ]);
  assert.equal(chance.gap, matched.score - 640);
  assert.deepEqual(chance.priorityCodes, ["PK", "PM"]);
  assert.match(chance.advice, /PK & PM/);

  const safe = evaluatePtnChance(760, "UI", "Ilmu Hukum", []);
  assert.equal(safe.tone, "ok");
  assert.ok(safe.gap <= 0);
});

test("SRS scheduling progresses through 1-3-7-14-30d intervals and resets on forget", () => {
  const t0 = Date.UTC(2026, 11, 9, 8, 0, 0);
  let srs = {};
  assert.equal(getNextSrsLabel(srs, "w1"), "+1 hari");

  ({ map: srs } = scheduleSrsReview(srs, "w1", true, t0));
  assert.equal(srs.w1.box, 1);
  assert.equal(srs.w1.intervalDays, 1);
  assert.equal(getDueSrsIds(srs, ["w1"], t0 + 1000).length, 0);
  assert.equal(getDueSrsIds(srs, ["w1"], t0 + 86400000 + 1000).length, 1);

  ({ map: srs } = scheduleSrsReview(srs, "w1", true, t0 + 86400000));
  assert.equal(srs.w1.box, 2);
  assert.equal(srs.w1.intervalDays, 3);
  assert.equal(getNextSrsLabel(srs, "w1"), "+7 hari");

  ({ map: srs } = scheduleSrsReview(srs, "w1", false, t0 + 2 * 86400000));
  assert.equal(srs.w1.box, 0);
  assert.equal(getSrsStats(srs, t0 + 2 * 86400000).dueCount, 1);
});

test("Daily quests track 3 missions and unlock +50 XP bonus claim once per day", () => {
  const q1 = evaluateDailyQuests({ "2026-12-09": { questions: 3, vocab: 5, focus: 0 } }, "2026-12-09");
  assert.equal(q1.completedCount, 1);
  assert.equal(q1.canClaim, false);

  const q2 = evaluateDailyQuests({ "2026-12-09": { questions: 6, vocab: 5, focus: 1 } }, "2026-12-09");
  assert.equal(q2.allDone, true);
  assert.equal(q2.canClaim, true);
  assert.equal(q2.bonusXp, 50);

  const q3 = evaluateDailyQuests({ "2026-12-09": { questions: 6, vocab: 5, focus: 1, claimed: true } }, "2026-12-09");
  assert.equal(q3.canClaim, false);
});

test("computeStreakWithFreeze auto-protects a 1-day gap once per week and resets weekly", () => {
  // Today = Wed 2026-12-09, active Mon 12-07 & Sun 12-06, missed Tue 12-08!
  const wed = new Date(2026, 11, 9);
  const dailyLog = {
    [getDayKey(new Date(2026, 11, 6))]: 5,
    [getDayKey(new Date(2026, 11, 7))]: 8,
    [getDayKey(new Date(2026, 11, 9))]: 4,
  };
  const res = computeStreakWithFreeze(dailyLog, {}, wed);
  assert.equal(res.freezeAutoApplied, true);
  assert.equal(res.freezeRemaining, 0);
  assert.equal(res.streak, 4);

  // If freeze already used this week, missing yesterday breaks the streak to 1 (today only)
  const resNoFreeze = computeStreakWithFreeze(dailyLog, { weekKey: res.nextFreezeState.weekKey, usedThisWeek: 1, usedDates: [] }, wed);
  assert.equal(resNoFreeze.freezeAutoApplied, false);
  assert.equal(resNoFreeze.streak, 1);
});
