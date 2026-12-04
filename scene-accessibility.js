export const SCENE_CONTROL_IDS = Object.freeze({
  zoomIn: "scene-zoom-in",
  zoomOut: "scene-zoom-out",
  autoSpin: "scene-auto-spin",
  reset: "scene-reset",
});

export const SCENE_KEY_BINDINGS = Object.freeze({
  ArrowLeft: "rotate-left",
  ArrowRight: "rotate-right",
  ArrowUp: "tilt-up",
  ArrowDown: "tilt-down",
  "+": "zoom-in",
  "=": "zoom-in",
  "-": "zoom-out",
  "0": "reset",
  " ": "toggle-spin",
  Enter: "activate",
});

export function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || "").toLowerCase();
  return target.isContentEditable === true || ["input", "textarea", "select", "option"].includes(tag);
}

export function getSceneKeyAction(key, options = {}) {
  if (typeof key !== "string" || options.editable || options.composing) return null;
  const action = SCENE_KEY_BINDINGS[key];
  if (!action) return null;
  if (action === "activate" && !options.focused) return null;
  return action;
}

export function applySceneKeyAction(state, action, step = 0.12) {
  if (!state || typeof action !== "string") return false;
  switch (action) {
    case "rotate-left": state.yaw -= step; return true;
    case "rotate-right": state.yaw += step; return true;
    case "tilt-up": state.pitch = Math.max(-0.26, state.pitch - step); return true;
    case "tilt-down": state.pitch = Math.min(0.55, state.pitch + step); return true;
    case "zoom-in": state.zoom(-1); return true;
    case "zoom-out": state.zoom(1); return true;
    case "reset": state.reset(); return true;
    case "toggle-spin": state.setAutoSpin(!state.autoSpin); return true;
    default: return false;
  }
}

export function getControlAnnouncement(action, state) {
  if (!state) return "";
  if (action === "zoom-in" || action === "zoom-out") return `Zoom ${state.targetDistance.toFixed(1)}`;
  if (action === "toggle-spin") return state.autoSpin ? "Rotasi otomatis aktif" : "Rotasi otomatis dijeda";
  if (action === "reset") return "Tampilan orbit diatur ulang";
  return "Posisi orbit diperbarui";
}
