// @ts-nocheck: TSL shader graph; three.js node types are too strict to model it. Validated at shader compile.
// Camera finish: halation-tinted bloom, chromatic aberration, tone mapping, grade, vignette, grain.
import * as THREE from 'three/webgpu';
import {
  Fn, float, vec2, vec3, vec4, uv, uniform, texture, renderOutput, mix, dot, length, pow, fract, sin,
  interleavedGradientNoise, screenCoordinate, time, clamp,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { chromaticAberration } from 'three/addons/tsl/display/ChromaticAberrationNode.js';
import type { Params } from './params';

const TONE: Record<Params['finish']['toneMapping'], THREE.ToneMapping> = {
  AgX: THREE.AgXToneMapping,
  Neutral: THREE.NeutralToneMapping,
  ACES: THREE.ACESFilmicToneMapping,
};

export class Finish {
  pipeline: THREE.RenderPipeline;
  private src: ReturnType<typeof texture>;
  private bloomNode: any;
  private tone: Params['finish']['toneMapping'] = 'AgX';
  u = {
    halation: uniform(new THREE.Color('#ffd9c0')), chromatic: uniform(0.12), vignette: uniform(0.22),
    grain: uniform(0.045), saturation: uniform(0.92), contrast: uniform(1), temperature: uniform(0),
  };

  constructor(private renderer: THREE.WebGPURenderer, input: THREE.Texture) {
    this.pipeline = new THREE.RenderPipeline(renderer);
    this.pipeline.outputColorTransform = false;
    this.src = texture(input);
    this.build();
  }

  setInput(t: THREE.Texture) { this.src.value = t; }

  private build() {
    const u = this.u;
    const ca = chromaticAberration(this.src, u.chromatic, vec2(0.5, 0.5), 1.1);
    this.bloomNode = bloom(this.src, 0.18, 0.55, 0.75);
    const hdr = ca.rgb.add(this.bloomNode.rgb.mul(vec3(u.halation)));
    const mapped = renderOutput(vec4(hdr, 1), TONE[this.tone], THREE.SRGBColorSpace);
    this.pipeline.outputNode = Fn(() => {
      const p = uv();
      let c = mapped.rgb.toVar();
      const l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c.assign(mix(vec3(l), c, u.saturation));
      c.assign(c.sub(0.5).mul(u.contrast).add(0.5));
      c.mulAssign(vec3(float(1).add(u.temperature.mul(0.06)), 1, float(1).sub(u.temperature.mul(0.06))));
      const v = pow(length(p.sub(0.5)).mul(1.35), 2.4);
      c.mulAssign(float(1).sub(u.vignette.mul(v)));
      const n = fract(sin(screenCoordinate.x.mul(12.9898).add(screenCoordinate.y.mul(78.233)).add(fract(time.mul(13.7)).mul(911))).mul(43758.5453)).sub(0.5);
      c.addAssign(n.mul(u.grain).mul(float(1).sub(l.mul(0.6))));
      c.addAssign(interleavedGradientNoise(screenCoordinate.xy).sub(0.5).div(255));
      return vec4(clamp(c, 0, 1), 1);
    })();
    this.pipeline.needsUpdate = true;
  }

  set(f: Params['finish']) {
    if (f.toneMapping !== this.tone) { this.tone = f.toneMapping; this.build(); }
    this.renderer.toneMappingExposure = f.exposure;
    this.bloomNode.strength.value = f.bloom;
    this.bloomNode.radius.value = f.bloomRadius;
    this.bloomNode.threshold.value = f.bloomThreshold;
    (this.u.halation.value as THREE.Color).set(f.halation);
    this.u.chromatic.value = f.chromatic;
    this.u.vignette.value = f.vignette;
    this.u.grain.value = f.grain;
    this.u.saturation.value = f.saturation;
    this.u.contrast.value = f.contrast;
    this.u.temperature.value = f.temperature;
  }

  render() { this.pipeline.render(); }
}
