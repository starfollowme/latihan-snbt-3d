import test from "node:test";
import assert from "node:assert/strict";
import { SCENE_CONFIG, getCanvasSize, getRendererPixelRatio, isSceneInViewport } from "./scene-config.js";
import { buildOrbitPath, buildSubtestLayout, buildTetherEndpoints, getLayoutBounds, getNextOrbitCode, getOrbitIndex } from "./scene-layout.js";

const sample = [
  { code: "PU", name: "Penalaran Umum", color: "#00a8b5", questionCount: 20 },
  { code: "PK", name: "Pengetahuan Kuantitatif", color: "#fb923c", questionCount: 18 },
];

test("layout maps each subtest with stable position and safe display fields", () => {
  const layout = buildSubtestLayout(sample);
  assert.equal(layout.length, 2);
  assert.equal(layout[0].code, "PU");
  assert.equal(layout[0].color, "#00a8b5");
  assert.equal(layout[1].radius, SCENE_CONFIG.orbit.radiusOdd);
  assert.equal(layout[0].questionCount, 20);
  assert.equal(layout[0].subtest, sample[0]);
  assert.ok(Object.isFrozen(layout[0]));
});

test("layout validates records, colors and empty input", () => {
  assert.deepEqual(buildSubtestLayout([]), []);
  assert.equal(buildSubtestLayout([{ code: "LBI", color: "javascript:alert(1)" }])[0].color, "#14c5d4");
  assert.throws(() => buildSubtestLayout([{}]), TypeError);
  assert.throws(() => buildSubtestLayout(null), TypeError);
});

test("orbit paths close, and endpoint and bounds calculations are stable", () => {
  const path = buildOrbitPath(3, 12);
  assert.equal(path.length, 13);
  assert.ok(Math.abs(path[0].x - path.at(-1).x) < 1e-10);
  assert.throws(() => buildOrbitPath(0), RangeError);
  const layout = buildSubtestLayout(sample);
  const tethers = buildTetherEndpoints(layout);
  assert.equal(tethers[0].start.y, 1.25);
  assert.deepEqual(tethers[0].end, { x: layout[0].x, y: layout[0].y, z: layout[0].z });
  const bounds = getLayoutBounds(layout, 1);
  assert.ok(bounds.minX < layout[0].x);
  assert.ok(bounds.maxY > layout[0].y);
  assert.equal(getLayoutBounds([]), null);
});

test("orbit traversal wraps in both directions", () => {
  const layout = buildSubtestLayout(sample);
  assert.equal(getOrbitIndex("PK", layout), 1);
  assert.equal(getNextOrbitCode("PK", layout, 1), "PU");
  assert.equal(getNextOrbitCode("missing", layout, -1), "PK");
  assert.equal(getNextOrbitCode("PU", [], 1), null);
});

test("renderer and viewport helpers handle browser edge cases", () => {
  assert.equal(getRendererPixelRatio(3), 2);
  assert.equal(getRendererPixelRatio(0), 1);
  assert.equal(getRendererPixelRatio(2, 1.5), 1.5);
  assert.equal(getCanvasSize(0, 10), null);
  assert.deepEqual(getCanvasSize(500.5, 200), { width: 501, height: 200, aspect: 2.5025 });
  assert.equal(isSceneInViewport({ top: -20, right: 40, bottom: 30, left: 0 }, 100, 100), true);
  assert.equal(isSceneInViewport({ top: 110, right: 40, bottom: 130, left: 0 }, 100, 100), false);
});
