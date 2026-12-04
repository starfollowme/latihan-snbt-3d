export const SCENE_LIMITS = Object.freeze({
  minDistance: 7.2,
  maxDistance: 14.5,
  zoomStep: 1.3,
  pitchMin: -0.26,
  pitchMax: 0.55,
  dragThreshold: 6,
  labelNear: 0.72,
  labelFar: 1,
});

export const DEFAULT_CAMERA = Object.freeze({ yaw: 0.25, pitch: 0.12, distance: 10.6 });

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function lerp(from, to, amount) {
  return from + (to - from) * clamp(amount, 0, 1);
}

export function wrapAngle(angle) {
  const turn = Math.PI * 2;
  return ((angle % turn) + turn) % turn;
}

export function normalizePointer(clientX, clientY, rect) {
  if (!rect || rect.width <= 0 || rect.height <= 0) return null;
  return {
    x: ((clientX - rect.left) / rect.width) * 2 - 1,
    y: -((clientY - rect.top) / rect.height) * 2 + 1,
  };
}

export function createDragState() {
  return { pointerId: null, x: 0, y: 0, distance: 0, velocityYaw: 0, velocityPitch: 0 };
}

export function beginDrag(state, pointerId, x, y) {
  if (state.pointerId !== null) return false;
  state.pointerId = pointerId;
  state.x = x;
  state.y = y;
  state.distance = 0;
  state.velocityYaw = 0;
  state.velocityPitch = 0;
  return true;
}

export function moveDrag(state, pointerId, x, y) {
  if (state.pointerId !== pointerId) return null;
  const dx = x - state.x;
  const dy = y - state.y;
  state.x = x;
  state.y = y;
  state.distance += Math.abs(dx) + Math.abs(dy);
  state.velocityYaw = dx * 0.0075;
  state.velocityPitch = dy * 0.0038;
  return { dx, dy, distance: state.distance, velocityYaw: state.velocityYaw, velocityPitch: state.velocityPitch };
}

export function endDrag(state, pointerId, cancelled = false) {
  if (state.pointerId !== pointerId) return { ended: false, clicked: false };
  const clicked = !cancelled && state.distance < SCENE_LIMITS.dragThreshold;
  state.pointerId = null;
  return { ended: true, clicked };
}

export function clampPitch(pitch) {
  return clamp(pitch, SCENE_LIMITS.pitchMin, SCENE_LIMITS.pitchMax);
}

export function zoomDistance(distance, direction) {
  return clamp(distance + direction * SCENE_LIMITS.zoomStep, SCENE_LIMITS.minDistance, SCENE_LIMITS.maxDistance);
}

export function dampVelocity(velocity, friction = 0.92) {
  return Math.abs(velocity * clamp(friction, 0, 1)) < 0.0001 ? 0 : velocity * clamp(friction, 0, 1);
}

export function projectNdcToPixels(x, y, width, height) {
  return { x: (x * 0.5 + 0.5) * width, y: (-y * 0.5 + 0.5) * height };
}

export function labelDepthScale(depth) {
  return clamp(1.15 - (depth - 0.72) * 1.3, 0.78, 1.12);
}

export function labelDepthOpacity(depth, hovered = false) {
  if (hovered) return 1;
  return clamp(1.15 - (depth - 0.7) * 1.6, 0.58, 1);
}

export function getOrbitLayout(count, options = {}) {
  const radiusEven = options.radiusEven === undefined ? 3.45 : options.radiusEven;
  const radiusOdd = options.radiusOdd === undefined ? 3.7 : options.radiusOdd;
  const baseHeight = options.baseHeight === undefined ? 0.9 : options.baseHeight;
  const heightSwing = options.heightSwing === undefined ? 0.34 : options.heightSwing;
  const phase = options.phase === undefined ? 0 : options.phase;
  if (!Number.isInteger(count) || count < 0) throw new RangeError("Orbit count must be a non-negative integer");
  if (![radiusEven, radiusOdd, baseHeight, heightSwing, phase].every(Number.isFinite)) {
    throw new TypeError("Orbit layout options must be finite numbers");
  }
  return Array.from({ length: count }, (_, index) => {
    const angle = phase + (index / Math.max(1, count)) * Math.PI * 2;
    const radius = index % 2 === 0 ? radiusEven : radiusOdd;
    return {
      index,
      angle,
      radius,
      x: Math.cos(angle) * radius,
      y: baseHeight + Math.sin(index * 1.85) * heightSwing,
      z: Math.sin(angle) * radius,
    };
  });
}

export function getOrbitPosition(layout, time, index, options = {}) {
  const speed = Number.isFinite(options.speed) ? options.speed : 1.45;
  const amplitude = Number.isFinite(options.amplitude) ? options.amplitude : 0.18;
  const phase = Number.isFinite(options.phase) ? options.phase : index * 1.35;
  return layout.y + Math.sin(time * speed + phase) * amplitude;
}

export function getCameraPose(state, distance, pointer = { x: 0, y: 0 }, reducedMotion = false) {
  const parallaxX = reducedMotion ? 0 : pointer.x * 0.55;
  const parallaxY = reducedMotion ? 0 : pointer.y * 0.35;
  return {
    x: parallaxX,
    y: distance * 0.46 + parallaxY,
    z: distance,
    lookX: 0,
    lookY: 0.72,
    lookZ: 0,
    yaw: state.yaw,
    pitch: clampPitch(state.pitch),
  };
}

export function getSubtestProgress(code, scores = {}) {
  const score = scores[code];
  return Number.isFinite(score) ? clamp(score, 0, 100) : null;
}

export function formatProgress(score) {
  return score === null ? "Belum diuji" : `Skor terbaik ${score}%`;
}

export function createSceneStatus() {
  return { visible: false, pageVisible: true, reducedMotion: false, disposed: false };
}

export function shouldRender(status) {
  return Boolean(status && status.visible && status.pageVisible && !status.disposed);
}

export function getFrameDelta(deltaSeconds, maxDelta = 0.05) {
  if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return 0;
  return Math.min(deltaSeconds, maxDelta);
}

export function getFrameMotion({ time, index, hovered = false, reducedMotion = false }) {
  if (reducedMotion) return { floatOffset: 0, rotation: 0, haloSpeed: 0, satelliteAngle: 0 };
  return {
    floatOffset: Math.sin(time * 1.45 + index * 1.35) * 0.18,
    rotation: time * 0.65 + index,
    haloSpeed: hovered ? 1.6 : 0.55,
    satelliteAngle: time * 1.8 + index,
  };
}

export function getHoverScale(hovered, anyHovered) {
  return hovered ? 1.28 : anyHovered ? 0.93 : 1;
}

export function sanitizeColor(color, fallback = "#14c5d4") {
  if (typeof color !== "string") return fallback;
  return /^#[\da-f]{3}(?:[\da-f]{3})?$/i.test(color) ? color : fallback;
}

export function createSceneSnapshot({ yaw, pitch, distance, autoSpin, hoveredCode = null }) {
  return Object.freeze({
    yaw: wrapAngle(yaw),
    pitch: clampPitch(pitch),
    distance: clamp(distance, SCENE_LIMITS.minDistance, SCENE_LIMITS.maxDistance),
    autoSpin: Boolean(autoSpin),
    hoveredCode: typeof hoveredCode === "string" ? hoveredCode : null,
  });
}
