import { getOrbitLayout, sanitizeColor } from "./scene-logic.js";
import { SCENE_CONFIG } from "./scene-config.js";

export function buildSubtestLayout(subtests, options = {}) {
  if (!Array.isArray(subtests)) throw new TypeError("Subtests must be an array");
  const positions = getOrbitLayout(subtests.length, {
    radiusEven: options.radiusEven ?? SCENE_CONFIG.orbit.radiusEven,
    radiusOdd: options.radiusOdd ?? SCENE_CONFIG.orbit.radiusOdd,
    baseHeight: options.baseHeight ?? SCENE_CONFIG.orbit.baseHeight,
    heightSwing: options.heightSwing ?? SCENE_CONFIG.orbit.heightSwing,
    phase: options.phase ?? 0,
  });
  return subtests.map((subtest, index) => {
    if (!subtest || typeof subtest.code !== "string" || !subtest.code.trim()) {
      throw new TypeError(`Subtest at index ${index} must have a code`);
    }
    return Object.freeze({
      ...positions[index],
      code: subtest.code,
      name: String(subtest.name || subtest.code),
      blurb: String(subtest.blurb || ""),
      color: sanitizeColor(subtest.color),
      questionCount: Number.isFinite(subtest.questionCount) ? Math.max(0, subtest.questionCount) : 0,
      minutesPerQuestion: Number.isFinite(subtest.minutesPerQuestion) ? subtest.minutesPerQuestion : 0,
      subtest,
    });
  });
}

export function buildOrbitPath(radius, segments = 96, y = -0.68) {
  if (!Number.isFinite(radius) || radius <= 0) throw new RangeError("Orbit radius must be positive");
  if (!Number.isInteger(segments) || segments < 3) throw new RangeError("Orbit path needs at least three segments");
  return Array.from({ length: segments + 1 }, (_, index) => {
    const angle = (index / segments) * Math.PI * 2;
    return { x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius };
  });
}

export function buildTetherEndpoints(layout, coreY = SCENE_CONFIG.core.y + 0.07) {
  return layout.map(node => Object.freeze({
    code: node.code,
    start: Object.freeze({ x: 0, y: coreY, z: 0 }),
    end: Object.freeze({ x: node.x, y: node.y, z: node.z }),
  }));
}

export function getLayoutBounds(layout, padding = 0) {
  if (!Array.isArray(layout) || layout.length === 0) return null;
  const bounds = layout.reduce((acc, point) => ({
    minX: Math.min(acc.minX, point.x),
    maxX: Math.max(acc.maxX, point.x),
    minY: Math.min(acc.minY, point.y),
    maxY: Math.max(acc.maxY, point.y),
    minZ: Math.min(acc.minZ, point.z),
    maxZ: Math.max(acc.maxZ, point.z),
  }), {
    minX: Infinity, maxX: -Infinity,
    minY: Infinity, maxY: -Infinity,
    minZ: Infinity, maxZ: -Infinity,
  });
  return Object.fromEntries(Object.entries(bounds).map(([key, value]) => [
    key.startsWith("min") ? key : key,
    key.startsWith("min") ? value - padding : value + padding,
  ]));
}

export function getOrbitIndex(code, layout) {
  return layout.findIndex(entry => entry.code === code);
}

export function getNextOrbitCode(code, layout, direction = 1) {
  if (!layout.length) return null;
  const index = getOrbitIndex(code, layout);
  const start = index < 0 ? 0 : index;
  return layout[(start + Math.sign(direction || 1) + layout.length) % layout.length].code;
}
