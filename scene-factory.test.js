import test from "node:test";
import assert from "node:assert/strict";
import { SCENE_CONFIG } from "./scene-config.js";
import { createCrystalGeometry, createStarfield } from "./scene-factory.js";

class BufferGeometry {
  constructor() { this.attributes = {}; this.disposed = false; }
  setAttribute(name, value) { this.attributes[name] = value; }
  dispose() { this.disposed = true; }
}
class BufferAttribute { constructor(array, size) { this.array = array; this.itemSize = size; } }
class Color {
  constructor(value) { this.r = (value & 255) / 255; this.g = ((value >> 8) & 255) / 255; this.b = ((value >> 16) & 255) / 255; }
}
class ShaderMaterial { constructor(options) { Object.assign(this, options); this.disposed = false; } dispose() { this.disposed = true; } }
class Points { constructor(geometry, material) { this.geometry = geometry; this.material = material; this.rotation = { y: 0 }; } }
const THREE = {
  BufferGeometry,
  BufferAttribute,
  Color,
  ShaderMaterial,
  Points,
  AdditiveBlending: "additive",
  OctahedronGeometry: class { constructor(...args) { this.args = args; } },
  DodecahedronGeometry: class { constructor(...args) { this.args = args; } },
  IcosahedronGeometry: class { constructor(...args) { this.args = args; } },
  TetrahedronGeometry: class { constructor(...args) { this.args = args; } },
};

test("star field allocates finite attributes and exposes disposable materials", () => {
  const scene = { add(value) { this.value = value; } };
  const stars = createStarfield(THREE, scene, { count: 8, random: () => 0.5 });
  assert.equal(stars.phases.length, 8);
  assert.equal(stars.geometry.attributes.position.array.length, 24);
  assert.equal(stars.geometry.attributes.color.itemSize, 3);
  assert.equal(stars.material.uniforms.uTime.value, 0);
  assert.equal(scene.value, stars.points);
  stars.dispose();
  assert.equal(stars.geometry.disposed, true);
  assert.equal(stars.material.disposed, true);
});

test("star field accepts empty counts and deterministic random seeds", () => {
  const empty = createStarfield(THREE, { add() {} }, { count: 0 });
  assert.equal(empty.phases.length, 0);
  const a = createStarfield(THREE, { add() {} }, { count: 1, random: () => 0.25 });
  const b = createStarfield(THREE, { add() {} }, { count: 1, random: () => 0.25 });
  assert.deepEqual([...a.geometry.attributes.position.array], [...b.geometry.attributes.position.array]);
  assert.equal(SCENE_CONFIG.stars.count, 260);
});

test("crystal geometry factory returns each supported shape and safe fallback", () => {
  assert.deepEqual(createCrystalGeometry(THREE, "octahedron").args, [0.72, 0]);
  assert.deepEqual(createCrystalGeometry(THREE, "dodecahedron").args, [0.68, 0]);
  assert.deepEqual(createCrystalGeometry(THREE, "icosahedron").args, [0.7, 0]);
  assert.deepEqual(createCrystalGeometry(THREE, "tetrahedron").args, [0.76, 0]);
  assert.deepEqual(createCrystalGeometry(THREE, "octahedron-detail").args, [0.7, 1]);
  assert.deepEqual(createCrystalGeometry(THREE, "unknown").args, [0.72, 0]);
});
