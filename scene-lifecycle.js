import { getCanvasSize, isSceneInViewport } from "./scene-config.js";

export class SceneLifecycle {
  constructor({ window: windowRef = globalThis.window, document: documentRef = globalThis.document, stage, canvas, camera, renderer, state, render, resizeObserverFactory, intersectionObserverFactory, requestFrame, cancelFrame }) {
    if (!windowRef || !documentRef || !stage || !canvas || !camera || !renderer || !state || typeof render !== "function") {
      throw new TypeError("Scene lifecycle is missing required browser resources");
    }
    this.window = windowRef;
    this.document = documentRef;
    this.stage = stage;
    this.canvas = canvas;
    this.camera = camera;
    this.renderer = renderer;
    this.state = state;
    this.renderFrame = render;
    this.requestFrame = requestFrame || windowRef.requestAnimationFrame.bind(windowRef);
    this.cancelFrame = cancelFrame || windowRef.cancelAnimationFrame.bind(windowRef);
    this.frameId = 0;
    this.lastTime = null;
    this.disposed = false;
    this.resizeObserverFactory = resizeObserverFactory || (callback => new windowRef.ResizeObserver(callback));
    this.intersectionObserverFactory = intersectionObserverFactory || (callback => new windowRef.IntersectionObserver(callback));
    this.resizeObserver = this.resizeObserverFactory(() => this.resize());
    this.visibilityObserver = this.intersectionObserverFactory(() => this.updateVisibility());
    this.bound = {
      resize: () => { this.resize(); this.updateVisibility(); },
      visibility: () => this.updatePageVisibility(),
      tick: time => this.tick(time),
    };
    this.resizeObserver.observe(canvas);
    this.visibilityObserver.observe(stage);
    this.window.addEventListener("resize", this.bound.resize, { passive: true });
    this.document.addEventListener("visibilitychange", this.bound.visibility);
    this.resize();
    this.updatePageVisibility();
    this.updateVisibility();
  }

  resize() {
    if (this.disposed) return false;
    const size = getCanvasSize(this.canvas.clientWidth, this.canvas.clientHeight);
    if (!size) return false;
    this.camera.aspect = size.aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(size.width, size.height, false);
    return true;
  }

  updatePageVisibility() {
    if (this.disposed) return;
    this.state.setPageVisible(!this.document.hidden);
    this.reconcile();
  }

  updateVisibility() {
    if (this.disposed) return;
    const rect = this.stage.getBoundingClientRect();
    this.state.setVisible(!this.stage.closest?.("[hidden]") && isSceneInViewport(rect, this.window.innerWidth, this.window.innerHeight));
    this.reconcile();
  }

  reconcile() {
    if (this.disposed) return;
    if (this.state.canRender()) {
      if (!this.frameId) {
        this.lastTime = null;
        this.frameId = this.requestFrame(this.bound.tick);
      }
      return;
    }
    if (this.frameId) this.cancelFrame(this.frameId);
    this.frameId = 0;
    this.lastTime = null;
  }

  tick(timestamp) {
    this.frameId = 0;
    if (this.disposed || !this.state.canRender()) return;
    const delta = this.lastTime === null ? 0 : Math.min(0.05, Math.max(0, (timestamp - this.lastTime) / 1000));
    this.lastTime = timestamp;
    this.renderFrame(delta, timestamp / 1000);
    if (this.state.canRender()) this.frameId = this.requestFrame(this.bound.tick);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.frameId) this.cancelFrame(this.frameId);
    this.frameId = 0;
    this.resizeObserver.disconnect();
    this.visibilityObserver.disconnect();
    this.window.removeEventListener("resize", this.bound.resize);
    this.document.removeEventListener("visibilitychange", this.bound.visibility);
    this.lastTime = null;
  }
}
