export const SCENE_PALETTE = Object.freeze({
  background: 0x091a28,
  backgroundDeep: 0x050d16,
  stage: 0x123146,
  platform: 0x102536,
  platformEmissive: 0x06121c,
  platformTop: 0x123a4a,
  teal: 0x14c5d4,
  tealDark: 0x0e6471,
  tealGlow: 0x5eead4,
  blue: 0x38bdf8,
  orange: 0xf97316,
  ice: 0xe2e8f0,
});

export const SCENE_CONFIG = Object.freeze({
  camera: Object.freeze({ fov: 44, near: 0.1, far: 120, targetY: 0.72 }),
  renderer: Object.freeze({ maxPixelRatio: 2, exposure: 1.18 }),
  environment: Object.freeze({ background: 0x0b1f2e, size: 10, height: 6, blur: 0.04 }),
  stars: Object.freeze({ count: 260, minRadius: 10, radiusRange: 14, verticalScale: 0.65, verticalOffset: 1.5 }),
  platform: Object.freeze({ radiusTop: 4.5, radiusBottom: 4.8, height: 0.16, segments: 96, edgeRadius: 4.56 }),
  orbit: Object.freeze({ radiusEven: 3.45, radiusOdd: 3.7, baseHeight: 0.9, heightSwing: 0.34 }),
  core: Object.freeze({ y: 1.18, radius: 0.82, auraRadius: 1.12 }),
  effects: Object.freeze({ floatAmplitude: 0.18, floatSpeed: 1.45, hoverScale: 1.28, idleScale: 1, distantScale: 0.93 }),
  shapes: Object.freeze(["octahedron", "dodecahedron", "icosahedron", "tetrahedron", "octahedron-detail", "dodecahedron", "icosahedron"]),
  environmentPanels: Object.freeze([
    Object.freeze({ color: 0x22d3ee, position: Object.freeze([8, 5, 4]) }),
    Object.freeze({ color: 0xf97316, position: Object.freeze([-8, 3, -5]) }),
    Object.freeze({ color: 0xe0f2fe, position: Object.freeze([0, 10, 0]) }),
  ]),
});

export function getRendererPixelRatio(devicePixelRatio = 1, max = SCENE_CONFIG.renderer.maxPixelRatio) {
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const cap = Number.isFinite(max) && max > 0 ? max : SCENE_CONFIG.renderer.maxPixelRatio;
  return Math.min(ratio, cap);
}

export function getCanvasSize(width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  return { width: Math.round(width), height: Math.round(height), aspect: width / height };
}

export function isSceneInViewport(rect, viewportWidth, viewportHeight) {
  if (!rect || ![rect.top, rect.right, rect.bottom, rect.left, viewportWidth, viewportHeight].every(Number.isFinite)) return false;
  return rect.bottom > 0 && rect.top < viewportHeight && rect.right > 0 && rect.left < viewportWidth;
}

export function getStarFieldPoint(random = Math.random, index = 0, count = 1) {
  const r = SCENE_CONFIG.stars.minRadius + random() * SCENE_CONFIG.stars.radiusRange;
  const theta = random() * Math.PI * 2;
  const phi = Math.acos(2 * random() - 1);
  const paletteIndex = count > 0 ? index % 4 : 0;
  return {
    position: [
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi) * SCENE_CONFIG.stars.verticalScale + SCENE_CONFIG.stars.verticalOffset,
      r * Math.sin(phi) * Math.sin(theta),
    ],
    phase: random() * Math.PI * 2,
    paletteIndex,
  };
}
