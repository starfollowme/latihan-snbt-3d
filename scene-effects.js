import { getFrameMotion, getHoverScale, getOrbitPosition, labelDepthOpacity, labelDepthScale, projectNdcToPixels } from "./scene-logic.js";

export function updateCrystalEffects(crystals, time, hoveredCode, reducedMotion = false) {
  for (let index = 0; index < crystals.length; index++) {
    const crystal = crystals[index];
    const hovered = crystal.code === hoveredCode;
    const targetScale = getHoverScale(hovered, Boolean(hoveredCode));
    crystal.scale += (targetScale - crystal.scale) * 0.14;
    crystal.root.scale.setScalar(crystal.scale);
    crystal.outerMaterial.emissiveIntensity = hovered ? 0.72 : 0.24;
    crystal.haloMaterial.opacity = hovered ? 0.72 : 0.24;
    crystal.tetherMaterial.opacity = hovered ? 0.62 : hoveredCode ? 0.045 : 0.12;
    const motion = getFrameMotion({ time, index, hovered, reducedMotion });
    if (reducedMotion) continue;
    const floatY = getOrbitPosition({ y: crystal.baseY }, time, index);
    crystal.root.position.y = floatY;
    crystal.outerMesh.rotation.y = motion.rotation;
    crystal.outerMesh.rotation.x = Math.sin(time * 0.5 + index) * 0.25;
    crystal.innerGem.rotation.y = -time * 1.1;
    crystal.halo.rotation.z = time * motion.haloSpeed;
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

export function updateCoreEffects(core, stars, time, reducedMotion = false) {
  if (reducedMotion) {
    stars.material.uniforms.uTime.value = 0;
    return;
  }
  core.core.rotation.y = time * 0.55;
  core.core.rotation.x = time * 0.25;
  core.lines.rotation.y = -time * 0.22;
  core.auraMaterial.opacity = 0.075 + Math.sin(time * 1.5) * 0.025;
  core.ringOne.rotation.z = time * 0.45;
  core.ringTwo.rotation.z = -time * 0.32;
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
