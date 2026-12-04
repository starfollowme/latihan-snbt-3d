import { getFrameMotion, getHoverScale, getOrbitPosition, labelDepthOpacity, labelDepthScale, projectNdcToPixels } from "./scene-logic.js";

export function getMasteryTier(score) {
  if (!Number.isFinite(score)) return 0;
  if (score >= 80) return 3; // Mastered
  if (score >= 60) return 2; // Berkembang
  if (score > 0) return 1;   // Pemula
  return 0;
}

export function updateCrystalEffects(crystals, time, hoveredCode, reducedMotion = false, options = {}) {
  const scores = options?.scores || null;
  const selectedCode = options?.selectedCode || null;
  const activeCode = hoveredCode || selectedCode;
  for (let index = 0; index < crystals.length; index++) {
    const crystal = crystals[index];
    const hovered = crystal.code === hoveredCode || crystal.code === selectedCode;
    const rawScore = scores ? scores[crystal.code] : undefined;
    const tier = getMasteryTier(rawScore);
    const masteryBonus = tier === 3 ? 0.08 : tier === 2 ? 0.03 : 0;
    const targetScale = getHoverScale(hovered, Boolean(activeCode)) + masteryBonus;
    crystal.scale += (targetScale - crystal.scale) * 0.14;
    crystal.root.scale.setScalar(crystal.scale);

    const baseEmissive = tier === 3 ? 0.65 : tier === 2 ? 0.42 : tier === 1 ? 0.28 : 0.15;
    const baseHalo = tier === 3 ? 0.66 : tier === 2 ? 0.40 : tier === 1 ? 0.25 : 0.14;
    const baseTether = tier === 3 ? 0.36 : tier === 2 ? 0.20 : tier === 1 ? 0.14 : 0.08;

    crystal.outerMaterial.emissiveIntensity = hovered ? 0.88 : baseEmissive;
    crystal.haloMaterial.opacity = hovered ? 0.85 : baseHalo;
    crystal.tetherMaterial.opacity = hovered ? 0.78 : activeCode ? 0.05 : baseTether;
    if (crystal.innerGem?.material?.color?.setHex) {
      crystal.innerGem.material.color.setHex(tier === 3 ? 0xfbbf24 : 0xffffff);
    }

    const motion = getFrameMotion({ time, index, hovered, reducedMotion });
    if (reducedMotion) continue;
    const floatY = getOrbitPosition({ y: crystal.baseY }, time, index);
    crystal.root.position.y = floatY;
    crystal.outerMesh.rotation.y = motion.rotation * (tier === 3 ? 1.25 : 1);
    crystal.outerMesh.rotation.x = Math.sin(time * 0.5 + index) * 0.25;
    crystal.innerGem.rotation.y = -time * (tier === 3 ? 1.8 : 1.1);
    crystal.halo.rotation.z = time * motion.haloSpeed * (tier === 3 ? 1.4 : 1);
    crystal.satellite.position.set(
      Math.cos(motion.satelliteAngle) * 0.98,
      Math.sin(motion.satelliteAngle) * 0.28,
      Math.sin(motion.satelliteAngle) * 0.98,
    );
    const position = crystal.tetherGeometry.attributes.position;
    position.setXYZ(1, crystal.root.position.x, floatY, crystal.root.position.z);
    position.needsUpdate = true;
  }
}

export function updateConstellationEffects(constellation, crystals, time, scores = null, reducedMotion = false) {
  if (!constellation || !Array.isArray(crystals) || crystals.length < 2) return;
  const ringPos = constellation.ringGeo?.attributes?.position;
  if (ringPos) {
    for (let i = 0; i < crystals.length; i++) {
      const p = crystals[i].root.position;
      ringPos.setXYZ(i, p.x, p.y, p.z);
    }
    const first = crystals[0].root.position;
    ringPos.setXYZ(crystals.length, first.x, first.y, first.z);
    ringPos.needsUpdate = true;
  }
  if (constellation.ringMat) {
    const pulse = reducedMotion ? 0 : Math.sin(time * 1.4) * 0.06;
    constellation.ringMat.opacity = 0.2 + pulse;
  }

  // Sorot jalur energi oranye ke kristal prioritas (skor terendah / belum diuji)
  let priority = crystals[0];
  let lowest = Infinity;
  for (const c of crystals) {
    const s = scores && Number.isFinite(scores[c.code]) ? scores[c.code] : -1;
    if (s < lowest) { lowest = s; priority = c; }
  }
  const beamPos = constellation.beamGeo?.attributes?.position;
  if (beamPos && priority) {
    const p = priority.root.position;
    beamPos.setXYZ(1, p.x, p.y, p.z);
    beamPos.needsUpdate = true;
  }
  if (constellation.beamMat) {
    const pulse = reducedMotion ? 0 : Math.sin(time * 2.6) * 0.2;
    constellation.beamMat.opacity = 0.48 + pulse;
  }
}

export function updateCoreEffects(core, stars, time, reducedMotion = false, overallMastery = 0) {
  const boost = Math.max(0, Math.min(1, (Number(overallMastery) || 0) / 100));
  if (core.core?.material) {
    core.core.material.emissiveIntensity = 0.75 + boost * 0.85;
  }
  if (reducedMotion) {
    stars.material.uniforms.uTime.value = 0;
    return;
  }
  core.core.rotation.y = time * (0.55 + boost * 0.35);
  core.core.rotation.x = time * 0.25;
  core.lines.rotation.y = -time * 0.22;
  core.auraMaterial.opacity = 0.08 + boost * 0.1 + Math.sin(time * 1.5) * 0.03;
  core.ringOne.rotation.z = time * (0.45 + boost * 0.35);
  core.ringTwo.rotation.z = -time * (0.32 + boost * 0.25);
  stars.points.rotation.y = time * 0.018;
  stars.material.uniforms.uTime.value = time;
}

export function projectCrystalLabels({ crystals, labels, camera, width, height, hoveredCode }) {
  if (width <= 0 || height <= 0) return;
  const world = crystals.length ? crystals[0].root.position.clone() : null;
  if (!world) return;
  crystals.forEach((crystal, index) => {
    const position = crystal.root.getWorldPosition(world);
    position.y += 1.05 * crystal.scale;
    position.project(camera);
    const label = labels[index]?.el;
    if (!label) return;
    if (position.z >= 1 || position.z <= -1) {
      label.style.display = "none";
      label.setAttribute("aria-hidden", "true");
      return;
    }
    const pixel = projectNdcToPixels(position.x, position.y, width, height);
    label.style.display = "inline-flex";
    label.style.left = `${pixel.x}px`;
    label.style.top = `${pixel.y}px`;
    label.style.setProperty("--lscale", labelDepthScale(position.z).toFixed(2));
    label.style.zIndex = String(Math.round((1 - position.z) * 100));
    label.style.opacity = String(crystal.code === hoveredCode ? 1 : labelDepthOpacity(position.z));
    label.setAttribute("aria-hidden", "false");
  });
}

export function updateCamera(camera, state, pointer, reducedMotion = false) {
  const pose = state.update(1 / 60);
  const x = reducedMotion ? 0 : pointer.x * 0.55;
  const y = pose.distance * 0.46 + (reducedMotion ? 0 : pointer.y * 0.35);
  camera.position.x += (x - camera.position.x) * 0.08;
  camera.position.y += (y - camera.position.y) * 0.08;
  camera.position.z += (pose.distance - camera.position.z) * 0.1;
  camera.lookAt(0, 0.72, 0);
  return pose;
}

export function setProgressLabel(label, score) {
  if (!label) return;
  const el = label.querySelector(".crystal-score");
  if (el) el.textContent = Number.isFinite(score) ? `• ${Math.round(score)}%` : "";
}
