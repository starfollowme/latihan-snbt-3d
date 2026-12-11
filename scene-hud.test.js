import test from "node:test";
import assert from "node:assert/strict";
import { SceneHud } from "./scene-hud.js";

class FakeElement {
  constructor(tagName = "div") {
    this.tagName = tagName;
    this.children = [];
    this.listeners = new Map();
    this.attributes = new Map();
    this.dataset = {};
    this.style = { values: {}, setProperty: (key, value) => { this.style.values[key] = value; } };
    this.className = "";
    this.classList = {
      values: new Set(),
      add: value => this.classList.values.add(value),
      remove: value => this.classList.values.delete(value),
      toggle: (value, force) => {
        const shouldAdd = force ?? !this.classList.values.has(value);
        if (shouldAdd) this.classList.values.add(value);
        else this.classList.values.delete(value);
        return shouldAdd;
      },
    };
    this.textContent = "";
    this.hidden = false;
    this.disabled = false;
  }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = [...nodes]; }
  addEventListener(type, callback) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(callback);
  }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
  set innerHTML(value) { this._innerHTML = value; }
  get innerHTML() { return this._innerHTML || ""; }
  querySelector(selector) {
    if (selector === ".crystal-score") return this.children.find(child => child.className === "crystal-score") || null;
    return null;
  }
  focus() { this.ownerDocument.activeElement = this; }
  click() { for (const listener of this.listeners.get("click") || []) listener({ target: this }); }
}

class FakeDocument {
  constructor() { this.activeElement = null; }
  createElement(tagName) {
    const element = new FakeElement(tagName);
    element.ownerDocument = this;
    return element;
  }
}

function createHarness() {
  const document = new FakeDocument();
  const labelBox = new FakeElement();
  const dock = new FakeElement();
  const tooltip = new FakeElement();
  labelBox.ownerDocument = document;
  dock.ownerDocument = document;
  tooltip.ownerDocument = document;
  const selected = [];
  const hovered = [];
  const hud = new SceneHud({
    document,
    labelBox,
    dock,
    tooltip,
    scores: () => ({ PU: 88 }),
    packageCounts: () => ({ PU: 12 }),
    onSelect: code => selected.push(code),
    onHover: code => hovered.push(code),
  });
  const layout = [{ code: "PU", name: "Penalaran Umum", color: "#00a8b5", questionCount: 20 }];
  return { document, labelBox, dock, tooltip, selected, hovered, hud, layout };
}

test("HUD renders keyboard-operable labels and a fast selection dock", () => {
  const harness = createHarness();
  harness.hud.render(harness.layout);
  assert.equal(harness.labelBox.children.length, 1);
  assert.equal(harness.dock.children.length, 1);
  const label = harness.labelBox.children[0];
  assert.equal(label.getAttribute("aria-label"), "Buka PU, Penalaran Umum");
  assert.equal(label.querySelector(".crystal-score").textContent, "• 88%");
  label.click();
  assert.deepEqual(harness.selected, ["PU"]);
});

test("hover state synchronizes highlight, tooltip and callbacks", () => {
  const harness = createHarness();
  harness.hud.render(harness.layout);
  harness.hud.setHovered("PU");
  assert.equal(harness.labelBox.children[0].classList.values.has("is-hovered"), true);
  assert.equal(harness.dock.children[0].classList.values.has("active"), true);
  assert.equal(harness.tooltip.hidden, false);
  assert.match(harness.tooltip.children[1].textContent, /88%/);
  assert.deepEqual(harness.hovered, ["PU"]);
  harness.hud.clearHovered("PU");
  assert.equal(harness.tooltip.hidden, true);
  harness.hud.setSelected("PU");
  harness.hud.setHovered("PU");
  assert.equal(harness.tooltip.hidden, true);
  assert.equal(harness.dock.children[0].classList.values.has("is-selected"), true);
  harness.hud.setSelected(null);
});

test("progress refresh, focus and disabled control APIs update current elements", () => {
  const harness = createHarness();
  harness.hud.render(harness.layout);
  harness.hud.setBusy(true);
  assert.equal(harness.labelBox.children[0].disabled, true);
  harness.hud.setBusy(false);
  harness.hud.focusCode("PU");
  assert.equal(harness.document.activeElement, harness.labelBox.children[0]);
  harness.hud.refreshProgress();
  assert.equal(harness.labelBox.children[0].querySelector(".crystal-score").getAttribute("aria-label"), "Skor terbaik 88 persen");
});

test("destroy is idempotent and removes rendered controls", () => {
  const harness = createHarness();
  harness.hud.render(harness.layout);
  harness.hud.destroy();
  harness.hud.destroy();
  assert.equal(harness.labelBox.children.length, 0);
  assert.equal(harness.dock.children.length, 0);
  assert.equal(harness.tooltip.hidden, true);
});
