import { DEFAULT_CAMERA, SCENE_LIMITS, clamp, clampPitch, createSceneSnapshot, dampVelocity, lerp, shouldRender, zoomDistance } from "./scene-logic.js";

export class SceneState {
  constructor(options = {}) {
    this.yaw = Number.isFinite(options.yaw) ? options.yaw : DEFAULT_CAMERA.yaw;
    this.pitch = clampPitch(Number.isFinite(options.pitch) ? options.pitch : DEFAULT_CAMERA.pitch);
    this.distance = clamp(Number.isFinite(options.distance) ? options.distance : DEFAULT_CAMERA.distance, SCENE_LIMITS.minDistance, SCENE_LIMITS.maxDistance);
    this.targetDistance = this.distance;
    this.velocityYaw = 0;
    this.velocityPitch = 0;
    this.autoSpin = options.autoSpin !== false;
    this.hoveredCode = null;
    this.selectedCode = null;
    this.targetYaw = null;
    this.dragging = false;
    this.motionScale = options.reducedMotion ? 0 : 1;
    this.visible = false;
    this.pageVisible = true;
    this.disposed = false;
    this.pointer = { x: 0, y: 0 };
    this.listeners = new Set();
  }

  subscribe(listener) {
    if (typeof listener !== "function") throw new TypeError("Listener must be a function");
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(reason) {
    const event = Object.freeze({ reason, snapshot: this.snapshot() });
    for (const listener of [...this.listeners]) listener(event);
  }

  snapshot() {
    return createSceneSnapshot({
      yaw: this.yaw,
      pitch: this.pitch,
      distance: this.targetDistance,
      autoSpin: this.autoSpin,
      hoveredCode: this.hoveredCode,
    });
  }

  setVisible(visible) {
    this.visible = Boolean(visible);
    this.publish("visibility");
  }

  setPageVisible(visible) {
    this.pageVisible = Boolean(visible);
    this.publish("page-visibility");
  }

  canRender() {
    return shouldRender(this);
  }

  setReducedMotion(reduced) {
    this.motionScale = reduced ? 0 : 1;
    if (reduced) {
      this.velocityYaw = 0;
      this.velocityPitch = 0;
    }
    this.publish("motion-preference");
  }

  setPointer(x, y) {
    this.pointer = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }

  setHovered(code) {
    const next = typeof code === "string" && code.length ? code : null;
    if (this.hoveredCode === next) return false;
    this.hoveredCode = next;
    this.publish("hover");
    return true;
  }

  setAutoSpin(enabled) {
    this.autoSpin = Boolean(enabled);
    this.publish("auto-spin");
  }

  zoom(direction) {
    this.targetDistance = zoomDistance(this.targetDistance, direction);
    this.publish("zoom");
    return this.targetDistance;
  }

  reset() {
    this.yaw = DEFAULT_CAMERA.yaw;
    this.pitch = DEFAULT_CAMERA.pitch;
    this.distance = DEFAULT_CAMERA.distance;
    this.targetDistance = DEFAULT_CAMERA.distance;
    this.velocityYaw = 0;
    this.velocityPitch = 0;
    this.autoSpin = true;
    this.hoveredCode = null;
    this.selectedCode = null;
    this.targetYaw = null;
    this.dragging = false;
    this.pointer = { x: 0, y: 0 };
    this.publish("reset");
  }

  focusNode(code, angle) {
    if (this.disposed || typeof code !== "string" || !code) return false;
    this.selectedCode = code;
    this.autoSpin = false;
    this.velocityYaw = 0;
    this.velocityPitch = 0;
    if (Number.isFinite(angle)) {
      const desired = angle - Math.PI / 2;
      const twoPi = Math.PI * 2;
      const delta = ((((desired - this.yaw) % twoPi) + Math.PI * 3) % twoPi) - Math.PI;
      this.targetYaw = this.yaw + delta;
    }
    this.targetDistance = clamp(9.4, SCENE_LIMITS.minDistance, SCENE_LIMITS.maxDistance);
    this.publish("focus");
    return true;
  }

  clearFocus() {
    if (this.disposed) return false;
    this.selectedCode = null;
    this.targetYaw = null;
    this.targetDistance = DEFAULT_CAMERA.distance;
    this.autoSpin = true;
    this.publish("clear-focus");
    return true;
  }

  beginDrag() {
    if (this.disposed || this.dragging) return false;
    this.dragging = true;
    this.targetYaw = null;
    this.velocityYaw = 0;
    this.velocityPitch = 0;
    this.setAutoSpin(false);
    return true;
  }

  dragBy(deltaX, deltaY, sensitivity = 1) {
    if (!this.dragging || this.disposed) return false;
    this.velocityYaw = deltaX * 0.0075 * sensitivity;
    this.velocityPitch = deltaY * 0.0038 * sensitivity;
    this.yaw += this.velocityYaw;
    this.pitch = clampPitch(this.pitch + this.velocityPitch);
    return true;
  }

  endDrag(cancelled = false) {
    if (!this.dragging) return false;
    this.dragging = false;
    if (cancelled) {
      this.velocityYaw = 0;
      this.velocityPitch = 0;
    }
    this.publish("drag-end");
    return true;
  }

  update(deltaSeconds, options = {}) {
    if (this.disposed) return this.snapshot();
    const dt = clamp(Number.isFinite(deltaSeconds) ? deltaSeconds : 0, 0, 0.05);
    const scale = this.motionScale;
    const easing = 1 - Math.pow(0.9, dt * 60);
    if (!this.dragging && this.targetYaw !== null) {
      if (scale === 0) {
        this.yaw = this.targetYaw;
        this.pitch = clampPitch(0.04);
        this.targetYaw = null;
      } else {
        this.yaw = lerp(this.yaw, this.targetYaw, Math.min(1, easing * 1.35));
        this.pitch = clampPitch(lerp(this.pitch, 0.04, easing));
        if (Math.abs(this.targetYaw - this.yaw) < 0.004) {
          this.yaw = this.targetYaw;
          this.targetYaw = null;
        }
      }
    } else if (!this.dragging && scale > 0) {
      this.yaw += this.velocityYaw * (dt * 60);
      this.pitch = clampPitch(this.pitch + this.velocityPitch * (dt * 60));
      const friction = Math.pow(0.92, dt * 60);
      this.velocityYaw = dampVelocity(this.velocityYaw * friction, 1);
      this.velocityPitch = dampVelocity(this.velocityPitch * Math.pow(0.9, dt * 60), 1);
      if (this.autoSpin && Math.abs(this.velocityYaw) < 0.001) {
        this.yaw += (this.hoveredCode ? 0.0005 : 0.002) * (dt * 60);
      }
    }
    this.distance = lerp(this.distance, this.targetDistance, easing);
    if (options.emit) this.publish("frame");
    return this.snapshot();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.visible = false;
    this.listeners.clear();
  }
}
