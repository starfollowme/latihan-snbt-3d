import { SCENE_CONFIG, SCENE_PALETTE, getRendererPixelRatio } from "./scene-config.js";
import { buildSubtestLayout, buildTetherEndpoints } from "./scene-layout.js";

export function createRenderer(THREE, canvas, options = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: options.antialias !== false,
    alpha: true,
    powerPreference: options.powerPreference || "high-performance",
  });
  renderer.setPixelRatio(getRendererPixelRatio(options.devicePixelRatio || globalThis.devicePixelRatio || 1, options.maxPixelRatio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = SCENE_CONFIG.renderer.exposure;
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export function createCamera(THREE, width, height, config = SCENE_CONFIG.camera) {
  const camera = new THREE.PerspectiveCamera(config.fov, Math.max(1, width) / Math.max(1, height), config.near, config.far);
  camera.position.set(0, 4.9, 10.6);
  camera.lookAt(0, config.targetY, 0);
  return camera;
}

export function createEnvironment(THREE, renderer, scene) {
  let pmrem;
  let envRT;
  const resources = [];
  try {
    pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(SCENE_CONFIG.environment.background);
    const panelGeo = new THREE.PlaneGeometry(SCENE_CONFIG.environment.size, SCENE_CONFIG.environment.height);
    resources.push(panelGeo);
    for (const panel of SCENE_CONFIG.environmentPanels) {
      const material = new THREE.MeshBasicMaterial({ color: panel.color });
      resources.push(material);
      const mesh = new THREE.Mesh(panelGeo, material);
      mesh.position.set(...panel.position);
      mesh.lookAt(0, 0, 0);
      envScene.add(mesh);
    }
    envRT = pmrem.fromScene(envScene, SCENE_CONFIG.environment.blur);
    scene.environment = envRT.texture;
  } catch {
    if (envRT) envRT.dispose();
    envRT = null;
  } finally {
    resources.forEach(resource => resource.dispose());
    if (pmrem) pmrem.dispose();
  }
  return { envRT, dispose: () => envRT?.dispose() };
}

export function createLighting(THREE, scene) {
  const lights = [];
  const hemisphere = new THREE.HemisphereLight(0x99f6e4, 0x091622, 0.9);
  scene.add(hemisphere);
  lights.push(hemisphere);
  const directional = new THREE.DirectionalLight(0xffffff, 1.35);
  directional.position.set(6, 10, 8);
  scene.add(directional);
  lights.push(directional);
  const teal = new THREE.PointLight(0x14c5d4, 2.6, 30);
  teal.position.set(0, 2.8, 0);
  scene.add(teal);
  lights.push(teal);
  const orange = new THREE.PointLight(0xf97316, 1.8, 28);
  orange.position.set(-6, 4.5, -5);
  scene.add(orange);
  lights.push(orange);
  return lights;
}

export function createStarfield(THREE, scene, options = {}) {
  const count = Number.isInteger(options.count) ? Math.max(0, options.count) : SCENE_CONFIG.stars.count;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const palette = [0x5eead4, 0x38bdf8, 0xfdba74, 0xe2e8f0].map(color => new THREE.Color(color));
  const random = options.random || Math.random;
  for (let index = 0; index < count; index++) {
    const radius = SCENE_CONFIG.stars.minRadius + random() * SCENE_CONFIG.stars.radiusRange;
    const theta = random() * Math.PI * 2;
    const phi = Math.acos(2 * random() - 1);
    positions[index * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[index * 3 + 1] = radius * Math.cos(phi) * SCENE_CONFIG.stars.verticalScale + SCENE_CONFIG.stars.verticalOffset;
    positions[index * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    const color = palette[index % palette.length];
    colors[index * 3] = color.r;
    colors[index * 3 + 1] = color.g;
    colors[index * 3 + 2] = color.b;
    phases[index] = random() * Math.PI * 2;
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
        vAlpha = 0.45 + 0.55 * sin(uTime * 1.6 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (18.0 * uPR) / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float glow = smoothstep(0.5, 0.04, d);
        if (glow < 0.02) discard;
        gl_FragColor = vec4(vColor, glow * vAlpha * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });
  const points = new THREE.Points(geometry, material);
  scene.add(points);
  return { points, geometry, material, phases, dispose() { geometry.dispose(); material.dispose(); } };
}

export function createPlatform(THREE, parent) {
  const resources = [];
  const grid = new THREE.PolarGridHelper(5.2, 10, 4, 64, SCENE_PALETTE.teal, 0x0f3b4d);
  grid.position.y = -0.72;
  const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
  gridMaterials.filter(Boolean).forEach(material => {
    material.transparent = true;
    material.opacity = 0.18;
  });
  parent.add(grid);
  const platformMaterial = new THREE.MeshStandardMaterial({ color: SCENE_PALETTE.platform, metalness: 0.72, roughness: 0.32, emissive: SCENE_PALETTE.platformEmissive, emissiveIntensity: 0.6 });
  const platform = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.16, 96), platformMaterial);
  platform.position.y = -0.82;
  parent.add(platform);
  resources.push(platform.geometry, platformMaterial);
  const topMaterial = new THREE.MeshBasicMaterial({ color: SCENE_PALETTE.platformTop, transparent: true, opacity: 0.55 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(3.95, 4.3, 0.035, 96), topMaterial);
  top.position.y = -0.72;
  parent.add(top);
  resources.push(top.geometry, topMaterial);
  const rings = [
    { radius: 4.56, tube: 0.025, color: SCENE_PALETTE.teal, emissive: 0x0891b2, intensity: 0.7, y: -0.72, opacity: 1 },
    { radius: 3.55, tube: 0.012, color: SCENE_PALETTE.blue, emissive: 0, intensity: 0, y: -0.68, opacity: 0.22 },
  ].map(spec => {
    const material = spec.emissive
      ? new THREE.MeshStandardMaterial({ color: spec.color, emissive: spec.emissive, emissiveIntensity: spec.intensity, metalness: 0.6, roughness: 0.25 })
      : new THREE.MeshBasicMaterial({ color: spec.color, transparent: true, opacity: spec.opacity });
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(spec.radius, spec.tube, 12, 128), material);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.y = spec.y;
    parent.add(mesh);
    resources.push(mesh.geometry, material);
    return mesh;
  });
  return { grid, platform, top, rings, resources };
}

export function createCore(THREE, parent) {
  const root = new THREE.Group();
  root.position.y = SCENE_CONFIG.core.y;
  parent.add(root);
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(SCENE_CONFIG.core.radius, 48, 32),
    new THREE.MeshPhysicalMaterial({ color: SCENE_PALETTE.tealDark, emissive: 0x063b46, emissiveIntensity: 0.9, metalness: 0.28, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 }),
  );
  root.add(core);
  const lines = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.84, 1),
    new THREE.MeshBasicMaterial({ color: SCENE_PALETTE.tealGlow, wireframe: true, transparent: true, opacity: 0.18 }),
  );
  root.add(lines);
  const auraMaterial = new THREE.MeshBasicMaterial({ color: SCENE_PALETTE.teal, transparent: true, opacity: 0.1, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const aura = new THREE.Mesh(new THREE.SphereGeometry(SCENE_CONFIG.core.auraRadius, 32, 24), auraMaterial);
  root.add(aura);
  const ringOneMaterial = new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 0.55, metalness: 0.5, roughness: 0.25 });
  const ringOne = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.018, 10, 90), ringOneMaterial);
  ringOne.rotation.set(Math.PI / 3, 0.3, 0);
  root.add(ringOne);
  const ringTwoMaterial = new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 0.42, transparent: true, opacity: 0.56 });
  const ringTwo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.012, 8, 90), ringTwoMaterial);
  ringTwo.rotation.set(-Math.PI / 3.2, -0.4, 0.2);
  root.add(ringTwo);
  return {
    root, core, lines, aura, auraMaterial, ringOne, ringTwo,
    resources: [core.geometry, core.material, lines.geometry, lines.material, aura.geometry, auraMaterial, ringOne.geometry, ringOneMaterial, ringTwo.geometry, ringTwoMaterial],
  };
}

export function createCrystalGeometry(THREE, name) {
  const factories = {
    octahedron: () => new THREE.OctahedronGeometry(0.72, 0),
    dodecahedron: () => new THREE.DodecahedronGeometry(0.68, 0),
    icosahedron: () => new THREE.IcosahedronGeometry(0.7, 0),
    tetrahedron: () => new THREE.TetrahedronGeometry(0.76, 0),
    "octahedron-detail": () => new THREE.OctahedronGeometry(0.7, 1),
  };
  return (factories[name] || factories.octahedron)();
}

export function createCrystal(THREE, node, index, parent) {
  const root = new THREE.Group();
  root.position.set(node.x, node.y, node.z);
  parent.add(root);
  const innerMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
  const innerGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 0), innerMaterial);
  root.add(innerGem);
  const outerMaterial = new THREE.MeshPhysicalMaterial({ color: node.color, emissive: node.color, emissiveIntensity: 0.32, metalness: 0.22, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 0.35, flatShading: true });
  const outerMesh = new THREE.Mesh(createCrystalGeometry(THREE, SCENE_CONFIG.shapes[index % SCENE_CONFIG.shapes.length]), outerMaterial);
  outerMesh.userData = { code: node.code, subtest: node.subtest };
  root.add(outerMesh);
  const haloMaterial = new THREE.MeshBasicMaterial({ color: node.color, transparent: true, opacity: 0.28 });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.012, 8, 64), haloMaterial);
  halo.rotation.set(Math.PI / 2.4 + index * 0.35, index * 0.5, 0);
  root.add(halo);
  const satelliteMaterial = new THREE.MeshBasicMaterial({ color: node.color });
  const satellite = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), satelliteMaterial);
  root.add(satellite);
  const tetherGeometry = new THREE.BufferGeometry();
  const endpoints = buildTetherEndpoints([node])[0];
  tetherGeometry.setFromPoints([
    new THREE.Vector3(endpoints.start.x, endpoints.start.y, endpoints.start.z),
    new THREE.Vector3(endpoints.end.x, endpoints.end.y, endpoints.end.z),
  ]);
  const tetherMaterial = new THREE.LineBasicMaterial({ color: node.color, transparent: true, opacity: 0.12 });
  const tether = new THREE.Line(tetherGeometry, tetherMaterial);
  parent.add(tether);
  return {
    code: node.code,
    subtest: node.subtest,
    root,
    innerGem,
    outerMesh,
    outerMaterial,
    halo,
    haloMaterial,
    satellite,
    satelliteMaterial,
    tether,
    tetherGeometry,
    tetherMaterial,
    baseY: node.y,
    angle: node.angle,
    scale: 1,
    resources: [innerGem.geometry, innerMaterial, outerMesh.geometry, outerMaterial, halo.geometry, haloMaterial, satellite.geometry, satelliteMaterial, tetherGeometry, tetherMaterial],
  };
}

export function createConstellationPath(THREE, crystals, parent) {
  if (!Array.isArray(crystals) || crystals.length < 2) return null;
  const ringPoints = [...crystals, crystals[0]].map(c => new THREE.Vector3(c.root.position.x, c.root.position.y, c.root.position.z));
  const ringGeo = new THREE.BufferGeometry().setFromPoints(ringPoints);
  const ringMat = new THREE.LineBasicMaterial({
    color: SCENE_PALETTE.tealGlow,
    transparent: true,
    opacity: 0.22,
  });
  const ringLine = new THREE.Line(ringGeo, ringMat);
  parent.add(ringLine);

  const beamPoints = [
    new THREE.Vector3(0, SCENE_CONFIG.core.y, 0),
    new THREE.Vector3(crystals[0].root.position.x, crystals[0].root.position.y, crystals[0].root.position.z),
  ];
  const beamGeo = new THREE.BufferGeometry().setFromPoints(beamPoints);
  const beamMat = new THREE.LineBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0.55,
  });
  const priorityBeam = new THREE.Line(beamGeo, beamMat);
  parent.add(priorityBeam);

  return {
    ringLine,
    ringGeo,
    ringMat,
    priorityBeam,
    beamGeo,
    beamMat,
    resources: [ringGeo, ringMat, beamGeo, beamMat],
  };
}

export function createSceneAssembly(THREE, renderer, scene, subtests) {
  const root = new THREE.Group();
  scene.add(root);
  const layout = buildSubtestLayout(subtests);
  const platform = createPlatform(THREE, root);
  const core = createCore(THREE, root);
  const crystals = layout.map((node, index) => createCrystal(THREE, node, index, root));
  const constellation = createConstellationPath(THREE, crystals, root);
  const stars = createStarfield(THREE, scene, { count: SCENE_CONFIG.stars.count });
  const environment = createEnvironment(THREE, renderer, scene);
  createLighting(THREE, scene);
  return {
    root, layout, platform, core, crystals, constellation, stars, environment,
    hitMeshes: crystals.map(crystal => crystal.outerMesh),
    dispose() {
      const resources = [
        ...platform.resources,
        ...core.resources,
        ...crystals.flatMap(crystal => crystal.resources),
        ...(constellation?.resources || []),
      ];
      resources.forEach(resource => resource?.dispose?.());
      stars.dispose();
      environment.dispose();
      root.clear();
      scene.remove(root);
    },
  };
}
