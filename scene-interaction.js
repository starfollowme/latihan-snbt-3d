import { beginDrag, createDragState, endDrag, moveDrag, normalizePointer } from "./scene-logic.js";

export class SceneInteraction {
  constructor({ canvas, camera, raycaster, hitMeshes, state, onSelect, onHover, onPointer }) {
    if (!canvas || !camera || !raycaster || !state) throw new TypeError("Scene interaction needs a canvas, camera, raycaster and state");
    this.canvas = canvas;
    this.camera = camera;
    this.raycaster = raycaster;
    this.hitMeshes = hitMeshes || [];
    this.state = state;
    this.onSelect = onSelect || (() => {});
    this.onHover = onHover || (() => {});
    this.onPointer = onPointer || (() => {});
    this.drag = createDragState();
    this.disposed = false;
    this.bound = {
      down: event => this.handlePointerDown(event),
      move: event => this.handlePointerMove(event),
      up: event => this.handlePointerEnd(event),
      cancel: event => this.handlePointerEnd(event, true),
      leave: () => this.handlePointerLeave(),
    };
    canvas.addEventListener("pointerdown", this.bound.down);
    canvas.addEventListener("pointermove", this.bound.move);
    canvas.addEventListener("pointerup", this.bound.up);
    canvas.addEventListener("pointercancel", this.bound.cancel);
    canvas.addEventListener("lostpointercapture", this.bound.cancel);
    canvas.addEventListener("pointerleave", this.bound.leave);
  }

  pointerCoordinates(event) {
    const coords = normalizePointer(event.clientX, event.clientY, this.canvas.getBoundingClientRect());
    if (!coords) return null;
    this.onPointer(coords);
    return coords;
  }

  hitTest(coords) {
    if (!coords) return null;
    this.raycaster.setFromCamera(coords, this.camera);
    const intersections = this.raycaster.intersectObjects(this.hitMeshes, false);
    return intersections.length ? intersections[0].object.userData.code || null : null;
  }

  handlePointerDown(event) {
    if (this.disposed || event.button !== 0 || !this.pointerCoordinates(event)) return;
    if (!beginDrag(this.drag, event.pointerId, event.clientX, event.clientY)) return;
    this.state.beginDrag();
    this.canvas.setPointerCapture?.(event.pointerId);
  }

  handlePointerMove(event) {
    if (this.disposed) return;
    const coords = this.pointerCoordinates(event);
    if (!coords) return;
    if (this.drag.pointerId !== null) {
      const delta = moveDrag(this.drag, event.pointerId, event.clientX, event.clientY);
      if (delta) this.state.dragBy(delta.dx, delta.dy);
      return;
    }
    const code = this.hitTest(coords);
    this.canvas.style.cursor = code ? "pointer" : "grab";
    this.state.setHovered(code);
    this.onHover(code);
  }

  handlePointerEnd(event, cancelled = false) {
    if (this.disposed) return;
    const result = endDrag(this.drag, event.pointerId, cancelled);
    if (!result.ended) return;
    this.state.endDrag(cancelled);
    if (result.clicked) {
      const code = this.hitTest(this.pointerCoordinates(event));
      if (code) this.onSelect(code);
    }
  }

  handlePointerLeave() {
    if (this.disposed) return;
    this.onPointer({ x: 0, y: 0 });
    if (this.drag.pointerId === null) {
      this.state.setHovered(null);
      this.onHover(null);
    }
  }

  replaceHitMeshes(meshes) {
    this.hitMeshes = Array.isArray(meshes) ? meshes : [];
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener("pointerdown", this.bound.down);
    this.canvas.removeEventListener("pointermove", this.bound.move);
    this.canvas.removeEventListener("pointerup", this.bound.up);
    this.canvas.removeEventListener("pointercancel", this.bound.cancel);
    this.canvas.removeEventListener("lostpointercapture", this.bound.cancel);
    this.canvas.removeEventListener("pointerleave", this.bound.leave);
    if (this.drag.pointerId !== null) this.state.endDrag(true);
    this.drag.pointerId = null;
  }
}
