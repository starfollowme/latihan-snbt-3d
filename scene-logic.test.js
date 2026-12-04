import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CAMERA,
  SCENE_LIMITS,
  beginDrag,
  clamp,
  clampPitch,
  createDragState,
  createSceneSnapshot,
  createSceneStatus,
  dampVelocity,
  endDrag,
  formatProgress,
  getCameraPose,
  getFrameDelta,
  getFrameMotion,
  getHoverScale,
  getOrbitLayout,
  getOrbitPosition,
  getSubtestProgress,
  labelDepthOpacity,
  labelDepthScale,
  lerp,
  moveDrag,
  normalizePointer,
  projectNdcToPixels,
  sanitizeColor,
  shouldRender,
  wrapAngle,
  zoomDistance,
} from "./scene-logic.js";

test("clamp, interpolation and angles handle boundary values", () => {
  assert.equal(clamp(3, 0, 2), 2);
  assert.equal(clamp(-1, 0, 2), 0);
  assert.equal(lerp(2, 6, 0.5), 4);
  assert.equal(wrapAngle(-Math.PI), Math.PI);
  assert.ok(wrapAngle(17) >= 0 && wrapAngle(17) < Math.PI * 2);
});

test("camera controls stay within sensible limits", () => {
  assert.equal(clampPitch(-10), SCENE_LIMITS.pitchMin);
  assert.equal(clampPitch(10), SCENE_LIMITS.pitchMax);
  assert.equal(zoomDistance(7.2, -1), 7.2);
  assert.equal(zoomDistance(14.5, 1), 14.5);
  assert.equal(zoomDistance(10, -1), 10 - SCENE_LIMITS.zoomStep);
  assert.ok(dampVelocity(0.001, 0.1) <= 0.0001);
});

test("pointer coordinates reject missing dimensions and map canvas corners", () => {
  assert.equal(normalizePointer(10, 10, { left: 0, top: 0, width: 0, height: 1 }), null);
  assert.deepEqual(normalizePointer(0, 0, { left: 0, top: 0, width: 200, height: 100 }), { x: -1, y: 1 });
  assert.deepEqual(normalizePointer(200, 100, { left: 0, top: 0, width: 200, height: 100 }), { x: 1, y: -1 });
});

test("drag tracking distinguishes clicks, movement and pointer identity", () => {
  const state = createDragState();
  assert.equal(beginDrag(state, 7, 0, 0), true);
  assert.equal(beginDrag(state, 8, 0, 0), false);
  assert.equal(moveDrag(state, 8, 5, 0), null);
  assert.deepEqual(moveDrag(state, 7, 5, 0), { dx: 5, dy: 0, distance: 5, velocityYaw: 0.0375, velocityPitch: 0 });
  assert.deepEqual(endDrag(state, 7), { ended: true, clicked: true });
  beginDrag(state, 2, 0, 0);
  moveDrag(state, 2, 8, 0);
  assert.deepEqual(endDrag(state, 2), { ended: true, clicked: false });
  beginDrag(state, 3, 0, 0);
  assert.deepEqual(endDrag(state, 3, true), { ended: true, clicked: false });
});

test("orbit layout is deterministic, circular and validates input", () => {
  const layout = getOrbitLayout(4);
  assert.equal(layout.length, 4);
  assert.equal(layout[0].x, 3.45);
  assert.ok(Math.abs(layout[0].z) < 1e-10);
  assert.equal(layout[1].radius, 3.7);
  assert.throws(() => getOrbitLayout(-1), RangeError);
  assert.throws(() => getOrbitLayout(1, { radiusEven: NaN }), TypeError);
});

test("orbit position and camera pose support reduced motion", () => {
  const layout = getOrbitLayout(1)[0];
  assert.equal(getOrbitPosition(layout, 0, 0), layout.y);
  const pose = getCameraPose({ yaw: 2, pitch: 0.2 }, 10, { x: 1, y: 1 }, true);
  assert.equal(pose.x, 0);
  assert.ok(Math.abs(pose.y - 4.6) < 1e-10);
  assert.equal(pose.yaw, 2);
});

test("label projection and accessibility progress are bounded", () => {
  assert.deepEqual(projectNdcToPixels(-1, 1, 400, 200), { x: 0, y: 0 });
  assert.equal(labelDepthScale(-10), 1.12);
  assert.equal(labelDepthOpacity(2), 0.58);
  assert.equal(getSubtestProgress("PU", { PU: 130 }), 100);
  assert.equal(getSubtestProgress("PU", { PU: -5 }), 0);
  assert.equal(getSubtestProgress("PU", { PU: "bad" }), null);
  assert.equal(formatProgress(null), "Belum diuji");
});

test("motion and render gates handle missing or invalid values", () => {
  assert.equal(getFrameDelta(NaN), 0);
  assert.equal(getFrameDelta(1), 0.05);
  assert.deepEqual(getFrameMotion({ time: 12, index: 1, reducedMotion: true }), { floatOffset: 0, rotation: 0, haloSpeed: 0, satelliteAngle: 0 });
  assert.equal(getHoverScale(false, true), 0.93);
  assert.equal(shouldRender(createSceneStatus()), false);
  const status = createSceneStatus();
  status.visible = true;
  assert.equal(shouldRender(status), true);
  status.disposed = true;
  assert.equal(shouldRender(status), false);
});

test("colors and scene snapshots normalize external values", () => {
  assert.equal(sanitizeColor("#abc"), "#abc");
  assert.equal(sanitizeColor("red"), "#14c5d4");
  const snapshot = createSceneSnapshot({ yaw: -1, pitch: 10, distance: 100, autoSpin: 1, hoveredCode: 23 });
  assert.ok(snapshot.yaw >= 0);
  assert.equal(snapshot.pitch, SCENE_LIMITS.pitchMax);
  assert.equal(snapshot.distance, SCENE_LIMITS.maxDistance);
  assert.equal(snapshot.autoSpin, true);
  assert.equal(snapshot.hoveredCode, null);
  assert.equal(DEFAULT_CAMERA.distance, 10.6);
});
