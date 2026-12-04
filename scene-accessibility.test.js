import test from "node:test";
import assert from "node:assert/strict";
import { applySceneKeyAction, getControlAnnouncement, getSceneKeyAction, isEditableTarget } from "./scene-accessibility.js";

function stateHarness() {
  return {
    yaw: 0,
    pitch: 0,
    targetDistance: 10,
    autoSpin: true,
    zoom(direction) { this.targetDistance = Math.max(7.2, Math.min(14.5, this.targetDistance + direction * 1.3)); },
    reset() { this.yaw = 0.25; this.pitch = 0.12; this.targetDistance = 10.6; this.autoSpin = true; },
    setAutoSpin(value) { this.autoSpin = value; },
  };
}

test("keyboard map ignores text entry and accepts expected navigation controls", () => {
  assert.equal(isEditableTarget({ tagName: "TEXTAREA" }), true);
  assert.equal(isEditableTarget({ isContentEditable: true }), true);
  assert.equal(getSceneKeyAction("ArrowLeft", { editable: true }), null);
  assert.equal(getSceneKeyAction("ArrowRight"), "rotate-right");
  assert.equal(getSceneKeyAction("Escape"), null);
  assert.equal(getSceneKeyAction("Enter"), null);
  assert.equal(getSceneKeyAction("Enter", { focused: true }), "activate");
  assert.equal(getSceneKeyAction("ArrowUp", { composing: true }), null);
});

test("keyboard actions update rotation, tilt, zoom, reset and spin", () => {
  const state = stateHarness();
  assert.equal(applySceneKeyAction(state, "rotate-left"), true);
  assert.ok(state.yaw < 0);
  applySceneKeyAction(state, "tilt-down", 1);
  assert.equal(state.pitch, 0.55);
  applySceneKeyAction(state, "zoom-in");
  assert.equal(state.targetDistance, 8.7);
  applySceneKeyAction(state, "toggle-spin");
  assert.equal(state.autoSpin, false);
  applySceneKeyAction(state, "reset");
  assert.deepEqual([state.yaw, state.pitch, state.targetDistance, state.autoSpin], [0.25, 0.12, 10.6, true]);
  assert.equal(applySceneKeyAction(state, "unknown"), false);
});

test("announcements reflect current control state", () => {
  const state = stateHarness();
  assert.match(getControlAnnouncement("zoom-in", state), /10\.0/);
  assert.equal(getControlAnnouncement("toggle-spin", state), "Rotasi otomatis aktif");
  assert.equal(getControlAnnouncement("unknown", null), "");
});
