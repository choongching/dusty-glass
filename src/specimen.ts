// Debug view: one plant on its own, sharp, under the same light, with an orbit camera.
// Used to judge shape and backlight before any blur or dust. Drag to orbit, scroll to zoom.
import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshBuilder, buildFrond, defaultFrondStyle } from './frond';
import { makeLeafUniforms, makeLeafMaterial } from './leafMaterial';
import { rng } from './util';
import { FrondWind } from './frondWind';

export class Specimen {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
  controls: OrbitControls;
  rt!: THREE.RenderTarget;
  u = makeLeafUniforms();
  wind = new FrondWind();
  private mesh: THREE.Mesh;
  private sunWorld = new THREE.Vector3(0.3, 0.35, -1).normalize();
  private bg = new THREE.Color();
  private builtSeed = -1;

  constructor(dom: HTMLElement) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), makeLeafMaterial(this.u, this.wind.positionNode()));
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
    this.camera.position.set(-20, -60, 190);
    this.controls = new OrbitControls(this.camera, dom);
    this.controls.target.set(0, -15, 0);
    this.controls.enableDamping = true;
    this.controls.enabled = false;
  }

  build(seed: number) {
    if (seed === this.builtSeed) return;
    this.builtSeed = seed;
    const r = rng(seed * 31 + 7);
    const mb = new MeshBuilder();
    const root = new THREE.Vector3(-55, 0, 0);
    this.wind.reset();
    this.wind.add(r, root, 125);
    buildFrond(mb, r, {
      root,
      heading: new THREE.Vector3(1, 0.55, 0.15).normalize(),
      length: 125,
      age: 0.45,
    }, defaultFrondStyle);
    this.mesh.geometry.dispose();
    this.mesh.geometry = mb.toGeometry();
  }

  /** sunWorld: direction toward the sun in world space (behind the plant by default). */
  setLight(sunWorld: THREE.Vector3, bg: THREE.Color) {
    this.sunWorld.copy(sunWorld).normalize();
    this.bg.copy(bg);
  }

  resize(size: number) {
    this.rt?.dispose();
    this.rt = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true });
  }

  render(renderer: THREE.WebGPURenderer) {
    this.controls.update();
    this.camera.updateMatrixWorld();
    // The leaf shader takes the sun in view space.
    this.u.sunDir.value.copy(this.sunWorld).transformDirection(this.camera.matrixWorldInverse);
    renderer.setClearColor(this.bg, 1);
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 0);
  }
}
