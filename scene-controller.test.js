import test from "node:test";
import assert from "node:assert/strict";
import { createLearningScene } from "./scene-controller.js";

function createFakeBrowser({ width = 400, height = 300 } = {}) {
  const listeners = new Map();
  const documentListeners = new Map();
  const window = {
    devicePixelRatio: 1,
    innerWidth: 1000,
    innerHeight: 800,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    addEventListener(type, handler) { listeners.set(type, handler); },
    removeEventListener(type) { listeners.delete(type); },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
  };
  const document = {
    hidden: false,
    addEventListener(type, handler) { documentListeners.set(type, handler); },
    removeEventListener(type) { documentListeners.delete(type); },
    querySelector: () => null,
    createElement: () => ({ className: "", textContent: "" }),
  };
  const stage = {
    ownerDocument: document,
    replaceChildren() { this.replaced = true; },
    getBoundingClientRect: () => ({ top: 0, right: 400, bottom: 300, left: 0 }),
  };
  const canvas = { clientWidth: width, clientHeight: height };
  return { window, document, stage, canvas, listeners, documentListeners };
}

test("Three.js import failure leaves an accessible non-WebGL fallback", async () => {
  const browser = createFakeBrowser();
  const result = await createLearningScene({
    ...browser,
    subtests: [],
    importThree: async () => { throw new Error("offline"); },
  });
  assert.equal(result.available, false);
  assert.equal(result.reason, "three-unavailable");
  assert.equal(browser.stage.replaced, true);
});

test("invalid scene parameters fail before importing or creating resources", async () => {
  let imported = false;
  await assert.rejects(() => createLearningScene({
    canvas: {}, stage: {}, subtests: null,
    importThree: async () => { imported = true; return {}; },
  }), TypeError);
  assert.equal(imported, false);
});
