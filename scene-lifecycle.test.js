import test from "node:test";
import assert from "node:assert/strict";
import { SceneLifecycle } from "./scene-lifecycle.js";
import { SceneState } from "./scene-state.js";

class FakeObserver {
  constructor(callback) { this.callback = callback; this.targets = []; this.disconnected = false; }
  observe(target) { this.targets.push(target); }
  disconnect() { this.disconnected = true; }
}

function createHarness() {
  let frameId = 0;
  const frames = new Map();
  const cancelled = [];
  const windowListeners = new Map();
  const documentListeners = new Map();
  const window = {
    innerWidth: 1000,
    innerHeight: 800,
    addEventListener(type, handler) { windowListeners.set(type, handler); },
    removeEventListener(type) { windowListeners.delete(type); },
    requestAnimationFrame(handler) { const id = ++frameId; frames.set(id, handler); return id; },
    cancelAnimationFrame(id) { cancelled.push(id); frames.delete(id); },
  };
  const document = {
    hidden: false,
    addEventListener(type, handler) { documentListeners.set(type, handler); },
    removeEventListener(type) { documentListeners.delete(type); },
  };
  const stage = {
    closest: () => null,
    getBoundingClientRect: () => ({ top: 0, right: 500, bottom: 300, left: 0 }),
  };
  const canvas = {
    clientWidth: 500,
    clientHeight: 300,
  };
  const camera = { aspect: 0, updateProjectionMatrix() { this.updated = true; } };
  const renderer = { setSize(width, height, updateStyle) { this.size = { width, height, updateStyle }; } };
  const state = new SceneState();
  const renders = [];
  const observers = [];
  const lifecycle = new SceneLifecycle({
    window, document, stage, canvas, camera, renderer, state,
    render: (...args) => renders.push(args),
    resizeObserverFactory: callback => { const observer = new FakeObserver(callback); observers.push(observer); return observer; },
    intersectionObserverFactory: callback => { const observer = new FakeObserver(callback); observers.push(observer); return observer; },
  });
  return { window, document, stage, canvas, camera, renderer, state, renders, observers, lifecycle, frames, cancelled, windowListeners, documentListeners };
}

test("lifecycle measures initial size and schedules visible rendering", () => {
  const harness = createHarness();
  assert.equal(harness.camera.aspect, 500 / 300);
  assert.equal(harness.renderer.size.width, 500);
  assert.equal(harness.state.canRender(), true);
  assert.equal(harness.frames.size, 1);
});

test("frame loop clamps long delays and stops when the page becomes hidden", () => {
  const harness = createHarness();
  const [id, callback] = [...harness.frames.entries()][0];
  harness.frames.delete(id);
  callback(100);
  const [nextId, nextCallback] = [...harness.frames.entries()][0];
  harness.frames.delete(nextId);
  nextCallback(500);
  assert.equal(harness.renders.at(-1)[0], 0.05);
  harness.document.hidden = true;
  harness.documentListeners.get("visibilitychange")();
  assert.equal(harness.state.canRender(), false);
  assert.equal(harness.frames.size, 0);
});

test("hidden and off-screen scenes do not continue requesting frames", () => {
  const harness = createHarness();
  harness.stage.getBoundingClientRect = () => ({ top: 900, right: 100, bottom: 1000, left: 0 });
  harness.observers[1].callback();
  assert.equal(harness.state.canRender(), false);
  assert.equal(harness.frames.size, 0);
});

test("invalid dimensions are ignored and dispose removes observers and listeners", () => {
  const harness = createHarness();
  harness.canvas.clientWidth = 0;
  harness.observers[0].callback();
  assert.equal(harness.renderer.size.width, 500);
  harness.lifecycle.dispose();
  assert.ok(harness.observers.every(observer => observer.disconnected));
  assert.equal(harness.windowListeners.has("resize"), false);
  assert.equal(harness.documentListeners.has("visibilitychange"), false);
  assert.equal(harness.frames.size, 0);
});
