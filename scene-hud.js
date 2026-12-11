import { formatProgress, getSubtestProgress, sanitizeColor } from "./scene-logic.js";

function createButton(documentRef, className, label, title) {
  const button = documentRef.createElement("button");
  button.type = "button";
  button.className = className;
  button.setAttribute("aria-label", label);
  button.title = title || label;
  return button;
}

export class SceneHud {
  constructor({ document: documentRef = globalThis.document, labelBox, dock, tooltip, onSelect, onHover, scores = () => ({}), packageCounts = () => ({}), mistakeCounts = () => ({}) }) {
    if (!documentRef || !labelBox || !dock) throw new TypeError("Scene HUD needs a document, label container and dock");
    this.document = documentRef;
    this.labelBox = labelBox;
    this.dock = dock;
    this.tooltip = tooltip || null;
    this.onSelect = onSelect || (() => {});
    this.onHover = onHover || (() => {});
    this.scores = scores;
    this.packageCounts = packageCounts;
    this.mistakeCounts = mistakeCounts;
    this.labels = new Map();
    this.mistakeBadges = new Map();
    this.dockButtons = new Map();
    this.layout = [];
    this.selectedCode = null;
    this.destroyed = false;
  }

  render(layout) {
    if (this.destroyed) return;
    this.layout = layout;
    this.labelBox.replaceChildren();
    this.dock.replaceChildren();
    this.labels.clear();
    this.mistakeBadges.clear();
    this.dockButtons.clear();
    for (const node of layout) {
      this.labels.set(node.code, this.createLabel(node));
      this.dockButtons.set(node.code, this.createDockButton(node));
    }
    this.refreshProgress();
  }

  createLabel(node) {
    const button = createButton(this.document, "crystal-label", `Buka ${node.code}, ${node.name}`, `Masuk ke subtes ${node.code}`);
    button.dataset.code = node.code;
    button.style.setProperty("--c", sanitizeColor(node.color));
    const dot = this.document.createElement("span");
    dot.className = "crystal-dot";
    dot.setAttribute("aria-hidden", "true");
    const code = this.document.createElement("span");
    code.textContent = node.code;
    const score = this.document.createElement("span");
    score.className = "crystal-score";
    score.setAttribute("aria-label", "Progres terbaik");
    const mistake = this.document.createElement("span");
    mistake.className = "crystal-mistake";
    mistake.hidden = true;
    this.mistakeBadges.set(node.code, mistake);
    button.append(dot, code, score, mistake);
    button.addEventListener("pointerenter", () => this.setHovered(node.code));
    button.addEventListener("pointerleave", () => this.clearHovered(node.code));
    button.addEventListener("focus", () => this.setHovered(node.code));
    button.addEventListener("blur", () => this.clearHovered(node.code));
    button.addEventListener("click", () => this.onSelect(node.code));
    this.labelBox.append(button);
    return button;
  }

  createDockButton(node) {
    const button = createButton(this.document, "dock-pill", `Pilih subtes ${node.code}, ${node.name}`);
    button.dataset.code = node.code;
    button.style.setProperty("--c", sanitizeColor(node.color));
    const dot = this.document.createElement("i");
    dot.setAttribute("aria-hidden", "true");
    const text = this.document.createElement("span");
    text.textContent = node.code;
    button.append(dot, text);
    button.addEventListener("pointerenter", () => this.setHovered(node.code));
    button.addEventListener("pointerleave", () => this.clearHovered(node.code));
    button.addEventListener("focus", () => this.setHovered(node.code));
    button.addEventListener("blur", () => this.clearHovered(node.code));
    button.addEventListener("click", () => this.onSelect(node.code));
    this.dock.append(button);
    return button;
  }

  setSelected(code) {
    if (this.destroyed) return;
    this.selectedCode = typeof code === "string" && code.length ? code : null;
    for (const [key, element] of this.dockButtons) element.classList.toggle("is-selected", key === this.selectedCode);
    if (this.selectedCode && this.tooltip) this.tooltip.hidden = true;
  }

  setHovered(code) {
    if (this.destroyed) return;
    this.onHover(code);
    for (const [key, element] of this.labels) element.classList.toggle("is-hovered", key === code);
    for (const [key, element] of this.dockButtons) element.classList.toggle("active", key === code);
    if (this.selectedCode && code === this.selectedCode) {
      if (this.tooltip) this.tooltip.hidden = true;
      return;
    }
    this.renderTooltip(code);
  }

  clearHovered(code) {
    if (this.destroyed) return;
    const active = this.document.activeElement;
    if (active && active.dataset?.code === code) return;
    this.onHover(null);
    for (const element of this.labels.values()) element.classList.remove("is-hovered");
    for (const element of this.dockButtons.values()) element.classList.remove("active");
    if (this.tooltip) this.tooltip.hidden = true;
  }

  renderTooltip(code) {
    if (!this.tooltip) return;
    const node = this.layout.find(item => item.code === code);
    if (!node) {
      this.tooltip.hidden = true;
      return;
    }
    const best = getSubtestProgress(code, this.scores());
    const packages = this.packageCounts()[code] || 0;
    this.tooltip.replaceChildren();
    const heading = this.document.createElement("div");
    heading.className = "scene-tooltip-head";
    const dot = this.document.createElement("span");
    dot.className = "crystal-dot";
    dot.style.setProperty("--c", sanitizeColor(node.color));
    dot.setAttribute("aria-hidden", "true");
    const title = this.document.createElement("strong");
    title.textContent = `${node.code} | ${node.name}`;
    heading.append(dot, title);
    const summary = this.document.createElement("span");
    summary.textContent = `${formatProgress(best)} | ${node.questionCount} soal | ${packages} modul`;
    const action = this.document.createElement("em");
    action.textContent = "Pilih untuk masuk Ruang Subtes";
    this.tooltip.append(heading, summary, action);
    this.tooltip.hidden = false;
  }

  refreshProgress() {
    const progress = this.scores();
    const mistakes = typeof this.mistakeCounts === "function" ? (this.mistakeCounts() || {}) : {};
    for (const [code, label] of this.labels) {
      const score = getSubtestProgress(code, progress);
      const scoreNode = label.querySelector(".crystal-score");
      scoreNode.textContent = score === null ? "" : `• ${score}%`;
      scoreNode.setAttribute("aria-label", score === null ? "Belum diuji" : `Skor terbaik ${score} persen`);
      const mNode = this.mistakeBadges.get(code);
      if (mNode) {
        const cnt = Number(mistakes[code] || 0);
        mNode.hidden = cnt <= 0;
        mNode.textContent = cnt > 0 ? `${cnt} salah` : "";
      }
    }
  }

  setBusy(busy) {
    for (const button of [...this.labels.values(), ...this.dockButtons.values()]) button.disabled = Boolean(busy);
  }

  focusCode(code) {
    const target = this.labels.get(code) || this.dockButtons.get(code);
    target?.focus();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.labelBox.replaceChildren();
    this.dock.replaceChildren();
    if (this.tooltip) this.tooltip.hidden = true;
    this.labels.clear();
    this.dockButtons.clear();
    this.layout = [];
  }
}
