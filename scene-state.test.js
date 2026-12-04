import test from "node:test";
import assert from "node:assert/strict";
import { SceneState } from "./scene-state.js";

test("state starts with clamped defaults and controlled motion settings", () => {
  const state = new SceneState();
  assert.equal(state.distance, 10.6);
  assert.equal(state.autoSpin, true);
  assert.equal(state.canRender(), false);
  const still = new SceneState({ reducedMotion: true, distance: 100, pitch: 20 });
  assert.equal(still.motionScale, 0);
  assert.equal(still.distance, 14.5);
  assert.equal(still.pitch, 0.55);
});

test("visibility combines document, viewport and disposal state", () => {
  const state = new SceneState();
  state.setVisible(true);
  assert.equal(state.canRender(), true);
  state.setPageVisible(false);
  assert.equal(state.canRender(), false);
  state.setPageVisible(true);
  assert.equal(state.canRender(), true);
  state.dispose();
  assert.equal(state.canRender(), false);
});

test("subscriptions receive immutable state changes and unsubscribe cleanly", () => {
  const state = new SceneState();
  const events = [];
  const unsubscribe = state.subscribe(event => events.push(event));
  state.zoom(-1);
  assert.equal(events.at(-1).reason, "zoom");
  assert.ok(Object.isFrozen(events.at(-1).snapshot));
  unsubscribe();
  const count = events.length;
  state.reset();
  assert.equal(events.length, count);
});

test("zoom, spin, hover and reset update public state consistently", () => {
  const state = new SceneState();
  assert.equal(state.zoom(1), 11.9);
  state.setAutoSpin(false);
  assert.equal(state.autoSpin, false);
  assert.equal(state.setHovered("PU"), true);
  assert.equal(state.setHovered("PU"), false);
  assert.equal(state.snapshot().hoveredCode, "PU");
  state.reset();
  assert.equal(state.distance, 10.6);
  assert.equal(state.targetDistance, 10.6);
  assert.equal(state.autoSpin, true);
  assert.equal(state.snapshot().hoveredCode, null);
});

test("drag inertia is isolated to active drags and cancel clears momentum", () => {
  const state = new SceneState();
  assert.equal(state.beginDrag(), true);
  assert.equal(state.autoSpin, false);
  assert.equal(state.dragBy(10, 10), true);
  assert.equal(state.dragBy(0, 1000), true);
  assert.equal(state.pitch, 0.55);
  assert.equal(state.endDrag(true), true);
  assert.equal(state.velocityYaw, 0);
  assert.equal(state.dragBy(10, 10), false);
});

test("updates damp velocity, ease zoom and honor reduced motion", () => {
  const state = new SceneState();
  state.targetDistance = 8;
  const snapshot = state.update(0.016);
  assert.ok(snapshot.distance < 10.6 && snapshot.distance > 7.2);
  state.beginDrag();
  state.dragBy(20, 2);
  state.endDrag();
  const before = state.yaw;
  state.update(0.016);
  assert.notEqual(state.yaw, before);
  state.setReducedMotion(true);
  const still = state.yaw;
  state.update(0.016);
  assert.equal(state.yaw, still);
});

test("invalid delta and updates after disposal are safe", () => {
  const state = new SceneState();
  assert.equal(state.update(NaN).distance, state.distance);
  state.dispose();
  assert.equal(state.update(1).distance, state.distance);
  assert.equal(state.subscribe(() => {}) instanceof Function, true);
});
