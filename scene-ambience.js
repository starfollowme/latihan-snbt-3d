// Lapisan visual tambahan untuk Galaksi Belajar 3D: langit nebula, glow kristal,
// gelombang energi platform, sorotan lantai, dan sabuk debu bintang.
// Modul ini murni kosmetik: tidak mengubah layout, interaksi, atau hit-test.

const NEBULA_VERTEX = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const NEBULA_FRAGMENT = `
  uniform float uTime;
  varying vec3 vDir;
  float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
  void main() {
    vec3 d = normalize(vDir);
    float t = uTime * 0.012;
    float n1 = fbm(d * 2.4 + vec3(t, 0.0, -t));
    float n2 = fbm(d * 4.2 - vec3(0.0, t * 1.4, t));
    float horizon = 1.0 - abs(d.y);
    vec3 base = mix(vec3(0.012, 0.035, 0.06), vec3(0.03, 0.09, 0.13), smoothstep(-0.2, 0.6, horizon));
    vec3 teal = vec3(0.03, 0.55, 0.62) * smoothstep(0.48, 0.82, n1) * 0.55;
    vec3 violet = vec3(0.32, 0.18, 0.62) * smoothstep(0.52, 0.85, n2) * 0.42;
    vec3 ember = vec3(0.95, 0.42, 0.12) * smoothstep(0.62, 0.9, n1 * n2 * 1.9) * 0.22;
    vec3 col = base + (teal + violet + ember) * (0.8 + 0.6 * horizon);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const WAVE_VERTEX = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

const WAVE_FRAGMENT = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform vec3 uAccent;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float edgeFade = smoothstep(1.0, 0.82, r) * smoothstep(0.16, 0.34, r);
    // Gelombang konsentris yang menyebar keluar dari inti
    float waves = pow(0.5 + 0.5 * sin(r * 26.0 - uTime * 2.2), 14.0);
    // Sapuan radar
    float ang = atan(p.y, p.x);
    float sweep = pow(fract((ang / 6.28318) + uTime * 0.07), 7.0);
    // Grid halus (garis jari-jari)
    float spokes = smoothstep(0.985, 1.0, cos(ang * 24.0)) * 0.35;
    vec3 col = uColor * (waves * 0.55 + spokes * 0.4) + uAccent * sweep * 0.35;
    float alpha = edgeFade * (waves * 0.5 + sweep * 0.35 + spokes * 0.25);
    gl_FragColor = vec4(col, alpha);
  }
`;

function makeGlowTexture(THREE, documentRef, { inner = 1, mid = 0.45 } = {}) {
  const canvas = documentRef.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, `rgba(255,255,255,${inner})`);
  g.addColorStop(0.3, `rgba(255,255,255,${mid})`);
  g.addColorStop(0.62, "rgba(255,255,255,0.14)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  if ("colorSpace" in texture) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeDustBelt(THREE, count, random = Math.random) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const palette = [0x5eead4, 0x38bdf8, 0xa78bfa, 0xfdba74].map(c => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    const a = random() * Math.PI * 2;
    const r = 5.1 + Math.pow(random(), 1.6) * 2.4;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = -0.6 + (random() - 0.5) * 0.5 * (r - 4.6);
    positions[i * 3 + 2] = Math.sin(a) * r;
    const c = palette[i % palette.length];
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
    phases[i] = random() * Math.PI * 2;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPR: { value: 1 } },
    vertexShader: `
      attribute float aPhase;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPR;
      void main() {
        vColor = color;
        vAlpha = 0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * 2.0 + aPhase));
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (9.0 * uPR) / max(1.0, -mv.z * 0.35);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float glow = smoothstep(0.5, 0.0, d);
        if (glow < 0.02) discard;
        gl_FragColor = vec4(vColor, glow * vAlpha * 0.7);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });
  return { points: new THREE.Points(geometry, material), geometry, material };
}

export function createAmbience(THREE, scene, assembly, { document: documentRef = globalThis.document, pixelRatio = 1 } = {}) {
  const resources = [];
  const track = (...items) => { resources.push(...items); return items[0]; };

  // 1. Langit nebula (menggantikan latar hitam polos)
  const skyMaterial = track(new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: NEBULA_VERTEX,
    fragmentShader: NEBULA_FRAGMENT,
    side: THREE.BackSide,
    depthWrite: false,
  }));
  const sky = new THREE.Mesh(track(new THREE.SphereGeometry(60, 48, 24)), skyMaterial);
  sky.renderOrder = -10;
  scene.add(sky);

  // 2. Kabut tipis untuk kedalaman (tetap jernih di jarak kamera mobile)
  const previousFog = scene.fog;
  scene.fog = new THREE.FogExp2(0x06141f, 0.018);

  const glowTexture = track(makeGlowTexture(THREE, documentRef));
  const softTexture = track(makeGlowTexture(THREE, documentRef, { inner: 0.7, mid: 0.25 }));
  // Glow aditif dikecualikan dari tone mapping supaya tetap terang, lalu warnanya diperkuat.
  const glowColor = hex => new THREE.Color(hex).multiplyScalar(1.6);

  // 3. Glow inti
  const coreGlowMaterial = track(new THREE.SpriteMaterial({ map: glowTexture, color: glowColor(0x2dd4e2), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  const coreGlow = new THREE.Sprite(coreGlowMaterial);
  coreGlow.scale.setScalar(5.2);
  assembly.core.root.add(coreGlow);

  // 4. Glow, kilau tepi, dan sorotan lantai untuk tiap kristal
  const crystalFx = assembly.crystals.map(crystal => {
    const color = crystal.outerMaterial.color.getHex();
    const glowMaterial = track(new THREE.SpriteMaterial({ map: glowTexture, color: glowColor(color), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    const glow = new THREE.Sprite(glowMaterial);
    glow.scale.setScalar(3.6);
    crystal.root.add(glow);

    const edgeGeometry = track(new THREE.EdgesGeometry(crystal.outerMesh.geometry, 1));
    const edgeMaterial = track(new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
    edges.raycast = () => {};
    crystal.outerMesh.add(edges);

    crystal.outerMaterial.envMapIntensity = 1.6;

    const spotMaterial = track(new THREE.MeshBasicMaterial({ map: softTexture, color: glowColor(color), transparent: true, opacity: 0.56, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
    const spot = new THREE.Mesh(track(new THREE.PlaneGeometry(1.75, 1.75)), spotMaterial);
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(crystal.root.position.x * 0.94, -0.688, crystal.root.position.z * 0.94);
    spot.raycast = () => {};
    assembly.root.add(spot);

    return { crystal, glow, glowMaterial, edges, edgeMaterial, spot, spotMaterial, glowScale: 3.6 };
  });

  // 5. Gelombang energi di atas platform
  const waveMaterial = track(new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x22d3ee) }, uAccent: { value: new THREE.Color(0x5eead4) } },
    vertexShader: WAVE_VERTEX,
    fragmentShader: WAVE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const wave = new THREE.Mesh(track(new THREE.PlaneGeometry(9, 9)), waveMaterial);
  wave.rotation.x = -Math.PI / 2;
  wave.position.y = -0.695;
  wave.raycast = () => {};
  assembly.root.add(wave);

  // 6. Sabuk debu bintang di sekitar platform
  const dust = makeDustBelt(THREE, 520);
  dust.material.uniforms.uPR.value = pixelRatio;
  track(dust.geometry, dust.material);
  assembly.root.add(dust.points);

  return {
    sky, coreGlow, crystalFx, wave, dust,
    update({ time, rootYaw = 0, reducedMotion = false, activeCode = null }) {
      const t = reducedMotion ? 0 : time;
      skyMaterial.uniforms.uTime.value = t;
      sky.rotation.y = rootYaw * 0.25;
      waveMaterial.uniforms.uTime.value = t;
      dust.material.uniforms.uTime.value = t;
      if (!reducedMotion) dust.points.rotation.y = time * 0.03;
      coreGlowMaterial.opacity = 0.75 + (reducedMotion ? 0 : Math.sin(time * 1.5) * 0.1);
      for (let i = 0; i < crystalFx.length; i++) {
        const fx = crystalFx[i];
        const active = fx.crystal.code === activeCode;
        const dimmed = activeCode && !active;
        const pulse = reducedMotion ? 0 : Math.sin(time * 2 + i * 0.9) * 0.06;
        const targetGlow = active ? 0.95 : dimmed ? 0.25 : 0.82 + pulse;
        const targetScale = active ? 4.2 : 3.5;
        const targetEdge = active ? 0.68 : dimmed ? 0.12 : 0.32;
        const targetSpot = active ? 0.86 : dimmed ? 0.2 : 0.56;
        const ease = reducedMotion ? 1 : 0.14;
        fx.glowMaterial.opacity += (targetGlow - fx.glowMaterial.opacity) * ease;
        fx.glowScale += (targetScale - fx.glowScale) * ease;
        fx.glow.scale.setScalar(fx.glowScale);
        fx.edgeMaterial.opacity += (targetEdge - fx.edgeMaterial.opacity) * ease;
        fx.spotMaterial.opacity += (targetSpot - fx.spotMaterial.opacity) * ease;
      }
    },
    dispose() {
      scene.remove(sky);
      scene.fog = previousFog || null;
      coreGlow.removeFromParent?.();
      crystalFx.forEach(fx => { fx.glow.removeFromParent?.(); fx.edges.removeFromParent?.(); fx.spot.removeFromParent?.(); });
      wave.removeFromParent?.();
      dust.points.removeFromParent?.();
      resources.forEach(resource => resource?.dispose?.());
    },
  };
}
