import test from "node:test";
import assert from "node:assert/strict";
import { SceneInteraction } from "./scene-interaction.js";
import { SceneState } from "./scene-state.js";

class FakeCanvas {
  constructor() {
    this.listeners = new Map();
    this.style = {};
    this.captured = [];
  }
  addEventListener(type, handler) { this.listeners.set(type, handler); }
  removeEventListener(type) { this.listeners.delete(type); }
  getBoundingClientRect() { return { left: 10, top: 20, width: 100, height: 100 }; }
  setPointerCapture(id) { this.captured.push(id); }
  fire(type, event) { this.listeners.get(type)?.({ button: 0, pointerId: 1, clientX: 60, clientY: 70, ...event }); }
}

function setup() {
  const canvas = new FakeCanvas();
  const state = new SceneState();
  const selected = [];
  const hovered = [];
  const pointer = [];
  let hits = [];
  const raycaster = {
    setFromCamera(coords) { this.coords = coords; },
    intersectObjects() { return hits; },
  };
  const interaction = new SceneInteraction({
    canvas,
    camera: {},
    raycaster,
    hitMeshes: [],
    state,
    onSelect: code => selected.push(code),
    onHover: code => hovered.push(code),
    onPointer: coords => pointer.push(coords),
  });
  return { canvas, state, selected, hovered, pointer, raycaster, interaction, setHits(value) { hits = value; } };
}

test("pointer down captures primary pointer and starts controlled drag", () => {
  const harness = setup();
  harness.canvas.fire("pointerdown", { pointerId: 3 });
  assert.deepEqual(harness.canvas.captured, [3]);
  assert.equal(harness.state.dragging, true);
  harness.canvas.fire("pointerdown", { pointerId: 4 });
  assert.deepEqual(harness.canvas.captured, [3]);
});

test("pointer hover raycasts and synchronizes scene highlight", () => {
  const harness = setup();
  harness.setHits([{ object: { userData: { code: "PU" } } }]);
  harness.canvas.fire("pointermove", { pointerId: 1 });
  assert.deepEqual(harness.raycaster.coords, { x: 0, y: 0 });
  assert.equal(harness.state.hoveredCode, "PU");
  assert.equal(harness.canvas.style.cursor, "pointer");
  assert.deepEqual(harness.hovered, ["PU"]);
});

test("click release selects hit while a drag does not trigger a selection", () => {
  const harness = setup();
  harness.setHits([{ object: { userData: { code: "PK" } } }]);
  harness.canvas.fire("pointerdown", { pointerId: 1 });
  harness.canvas.fire("pointerup", { pointerId: 1 });
  assert.deepEqual(harness.selected, ["PK"]);
  harness.canvas.fire("pointerdown", { pointerId: 2 });
  harness.canvas.fire("pointermove", { pointerId: 2, clientX: 80 });
  harness.canvas.fire("pointerup", { pointerId: 2, clientX: 80 });
  assert.deepEqual(harness.selected, ["PK"]);
});

test("cancelled pointer releases drag without selection and dispose removes handlers", () => {
  const harness = setup();
  harness.setHits([{ object: { userData: { code: "PM" } } }]);
  harness.canvas.fire("pointerdown", { pointerId: 1 });
  harness.canvas.fire("pointercancel", { pointerId: 1 });
  assert.equal(harness.state.dragging, false);
  assert.deepEqual(harness.selected, []);
  harness.interaction.dispose();
  assert.equal(harness.canvas.listeners.size, 0);
});
