import { SCENE_CONFIG } from "./scene-config.js";
import { applySceneKeyAction, getControlAnnouncement, getSceneKeyAction, isEditableTarget } from "./scene-accessibility.js";
import { createCamera, createRenderer, createSceneAssembly } from "./scene-factory.js";
import { updateConstellationEffects, updateCoreEffects, updateCrystalEffects, projectCrystalLabels } from "./scene-effects.js";
import { SceneHud } from "./scene-hud.js";
import { SceneInteraction } from "./scene-interaction.js";
import { SceneLifecycle } from "./scene-lifecycle.js";
import { SceneState } from "./scene-state.js";
import { createAmbience } from "./scene-ambience.js";

function showFallback(stage, message) {
  const box = stage.ownerDocument.createElement("div");
  box.className = "scene-fallback";
  // Pesan selalu string statis internal (bukan input pengguna), aman untuk innerHTML.
  box.innerHTML = `<span class="scene-fallback-ic" aria-hidden="true">🪐</span>`
    + `<strong role="status">Peta 3D sedang tidak tersedia</strong><p>${message}</p>`;
  stage.classList?.add("scene-fallback-mode");
  stage.replaceChildren(box);
}

export async function createLearningScene({
  canvas,
  stage,
  subtests,
  openSubtest,
  onInspect = null,
  getScores = () => ({}),
  getPackageCounts = () => ({}),
  getMistakeCounts = () => ({}),
  importThree = () => import("three"),
  window: windowRef = globalThis.window,
  document: documentRef = globalThis.document,
} = {}) {
  if (!canvas || !stage || !Array.isArray(subtests)) throw new TypeError("Scene boot needs a canvas, stage and subtests");
  let THREE;
  try {
    THREE = await importThree();
  } catch {
    showFallback(stage, "Peta 3D memerlukan koneksi untuk memuat Three.js. Kartu subtes di bawah tetap dapat digunakan.");
    return unavailableScene("three-unavailable");
  }

  const scene = new THREE.Scene();
  let renderer;
  try {
    renderer = createRenderer(THREE, canvas, { devicePixelRatio: windowRef.devicePixelRatio });
  } catch {
    showFallback(stage, "WebGL tidak tersedia di perangkat ini. Gunakan kartu subtes di bawah untuk belajar.");
    return unavailableScene("webgl-unavailable");
  }

  const camera = createCamera(THREE, canvas.clientWidth, canvas.clientHeight);
  const state = new SceneState({ reducedMotion: windowRef.matchMedia("(prefers-reduced-motion: reduce)").matches });
  const assembly = createSceneAssembly(THREE, renderer, scene, subtests);
  // Lapisan kosmetik (nebula, glow, gelombang energi). Bila gagal, scene inti tetap jalan.
  let ambience = null;
  try {
    ambience = createAmbience(THREE, scene, assembly, { document: documentRef, pixelRatio: renderer.getPixelRatio?.() || 1 });
  } catch (error) {
    console.warn("Efek ambience 3D dinonaktifkan:", error);
  }
  const labelBox = documentRef.querySelector("#labels");
  const dock = documentRef.querySelector("#scene-dock");
  const tooltip = documentRef.querySelector("#scene-tooltip");
  const handleSelect = code => {
    if (typeof onInspect === "function") {
      if (state.selectedCode === code) {
        openSubtest?.(code);
        return;
      }
      const targetCrystal = assembly.crystals.find(c => c.code === code);
      state.focusNode(code, targetCrystal?.angle);
      if (autoSpinButton) {
        autoSpinButton.classList.remove("active");
        autoSpinButton.setAttribute("aria-pressed", "false");
      }
      onInspect(code);
      return;
    }
    openSubtest?.(code);
  };
  const hud = new SceneHud({
    document: documentRef,
    labelBox,
    dock,
    tooltip,
    onSelect: handleSelect,
    onHover: code => state.setHovered(code),
    scores: getScores,
    packageCounts: getPackageCounts,
    mistakeCounts: getMistakeCounts,
  });
  hud.render(assembly.layout);
  const raycaster = new THREE.Raycaster();
  const interaction = new SceneInteraction({
    canvas,
    camera,
    raycaster,
    hitMeshes: assembly.hitMeshes,
    state,
    onSelect: handleSelect,
    onHover: code => hud.setHovered(code),
    onPointer: pointer => state.setPointer(pointer.x, pointer.y),
  });
  const autoSpinButton = documentRef.querySelector("#scene-auto-spin");
  const announcer = documentRef.querySelector("#scene-announcer");
  const zoomIn = documentRef.querySelector("#scene-zoom-in");
  const zoomOut = documentRef.querySelector("#scene-zoom-out");
  const reset = documentRef.querySelector("#scene-reset");
  const listeners = [];
  const listen = (element, type, callback) => {
    if (!element) return;
    element.addEventListener(type, callback);
    listeners.push(() => element.removeEventListener(type, callback));
  };
  listen(zoomIn, "click", () => state.zoom(-1));
  listen(zoomOut, "click", () => state.zoom(1));
  listen(autoSpinButton, "click", () => {
    state.setAutoSpin(!state.autoSpin);
    autoSpinButton.classList.toggle("active", state.autoSpin);
    autoSpinButton.setAttribute("aria-pressed", String(state.autoSpin));
  });
  listen(reset, "click", () => {
    state.reset();
    hud.setHovered(null);
    if (typeof onInspect === "function") onInspect(null);
    if (autoSpinButton) {
      autoSpinButton.classList.add("active");
      autoSpinButton.setAttribute("aria-pressed", "true");
    }
  });
  const stageElement = stage;
  const onKeyDown = event => {
    if (isEditableTarget(event.target) || event.isComposing) return;
    const targetControl = event.target?.closest?.(".crystal-label, .dock-pill");
    const focused = event.target === stageElement || event.target?.closest?.("#scene-stage") === stageElement;
    if (targetControl && event.key === "Enter") return;
    if (!focused && !targetControl) return;
    const action = getSceneKeyAction(event.key, { focused: focused && !targetControl });
    if (!action) return;
    event.preventDefault();
    if (action === "activate" && targetControl) {
      targetControl.click();
      return;
    }
    if (!applySceneKeyAction(state, action)) return;
    if ((action === "toggle-spin" || action === "reset") && autoSpinButton) {
      autoSpinButton.classList.toggle("active", state.autoSpin);
      autoSpinButton.setAttribute("aria-pressed", String(state.autoSpin));
    }
    if (announcer) announcer.textContent = getControlAnnouncement(action, state);
  };
  listen(stage, "keydown", onKeyDown);
  stage.tabIndex = stage.tabIndex >= 0 ? stage.tabIndex : 0;
  const motionQuery = windowRef.matchMedia("(prefers-reduced-motion: reduce)");
  const onMotionChange = event => state.setReducedMotion(event.matches);
  motionQuery.addEventListener?.("change", onMotionChange);
  const renderFrame = (delta, time) => {
    const pose = state.update(delta);
    const reducedMotion = state.motionScale === 0;
    assembly.root.rotation.y = pose.yaw;
    assembly.root.rotation.x = pose.pitch;
    const targetX = reducedMotion ? 0 : state.pointer.x * 0.55;
    const targetY = pose.distance * 0.46 + (reducedMotion ? 0 : state.pointer.y * 0.35);
    camera.position.x += (targetX - camera.position.x) * 0.08;
    camera.position.y += (targetY - camera.position.y) * 0.08;
    camera.position.z += (pose.distance - camera.position.z) * 0.1;
    camera.lookAt(0, SCENE_CONFIG.camera.targetY, 0);
    const scores = getScores() || {};
    const scoreVals = subtests.map(s => scores[s.code]).filter(v => Number.isFinite(v));
    const overallMastery = scoreVals.length ? scoreVals.reduce((a, b) => a + b, 0) / subtests.length : 0;
    updateCoreEffects(assembly.core, assembly.stars, time, reducedMotion, overallMastery);
    updateCrystalEffects(assembly.crystals, time, state.hoveredCode, reducedMotion, { scores, selectedCode: state.selectedCode });
    updateConstellationEffects(assembly.constellation, assembly.crystals, time, scores, reducedMotion);
    projectCrystalLabels({ crystals: assembly.crystals, labels: [...hud.labels].map(([code, el]) => ({ code, el })), camera, width: canvas.clientWidth, height: canvas.clientHeight, hoveredCode: state.hoveredCode || state.selectedCode });
    ambience?.update({ time, rootYaw: pose.yaw, reducedMotion, activeCode: state.hoveredCode || state.selectedCode });
    renderer.render(scene, camera);
  };
  const lifecycle = new SceneLifecycle({
    window: windowRef,
    document: documentRef,
    stage,
    canvas,
    camera,
    renderer,
    state,
    render: renderFrame,
  });
  let disposed = false;

  return {
    available: true,
    state,
    scene,
    camera,
    renderer,
    assembly,
    hud,
    refreshProgress() { hud.refreshProgress(); },
    setVisible(visible) { state.setVisible(visible); lifecycle.reconcile(); },
    focusSubtest(code) { hud.focusCode(code); },
    selectSubtest(code) { handleSelect(code); },
    clearSelection() {
      state.clearFocus();
      if (autoSpinButton) {
        autoSpinButton.classList.add("active");
        autoSpinButton.setAttribute("aria-pressed", "true");
      }
      if (typeof onInspect === "function") onInspect(null);
    },
    renderFrame,
    dispose() {
      if (disposed) return;
      disposed = true;
      motionQuery.removeEventListener?.("change", onMotionChange);
      listeners.forEach(remove => remove());
      lifecycle.dispose();
      interaction.dispose();
      hud.destroy();
      ambience?.dispose();
      assembly.dispose();
      renderer.dispose();
      state.dispose();
    },
  };
}

// Objek pengganti saat peta 3D tidak bisa jalan (CDN gagal / tanpa WebGL):
// API-nya sama dengan scene asli supaya pemanggil (pindah tab, dsb.) tidak crash.
function unavailableScene(reason) {
  const noop = () => {};
  return {
    available: false,
    reason,
    refreshProgress: noop,
    setVisible: noop,
    focusSubtest: noop,
    selectSubtest: noop,
    clearSelection: noop,
    renderFrame: noop,
    dispose: noop,
  };
}
