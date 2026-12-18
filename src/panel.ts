// Hidden tuning panel. H toggles it. Every value in params.ts is exposed here.
import { Pane, type FolderApi } from 'tweakpane';
import * as Essentials from '@tweakpane/plugin-essentials';
import { type Params, SPECIES, saveParams, clearSaved, defaults, deepMerge } from './params';

export type ChangeKind = 'structure' | 'dust' | 'look' | 'finish' | 'resize' | 'debug';

export function buildPanel(p: Params, onChange: (k: ChangeKind) => void, actions: { clearWipe: () => void }) {
  const pane = new Pane({ title: 'Dusty Glass · Stage 1' });
  pane.registerPlugin(Essentials);
  const fps = pane.addBlade({ view: 'fpsgraph', label: 'fps', rows: 2 }) as any;

  let saveTimer = 0;
  const changed = (k: ChangeKind) => {
    onChange(k);
    clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => saveParams(p), 300);
  };
  const add = (f: FolderApi, obj: any, key: string, kind: ChangeKind, opts: any = {}) =>
    f.addBinding(obj, key, opts).on('change', () => changed(kind));

  // ---- Light -------------------------------------------------------------
  const L = pane.addFolder({ title: 'Light', expanded: true });
  add(L, p.light, 'skyTop', 'look', { label: 'sky top', view: 'color' });
  add(L, p.light, 'skyBottom', 'look', { label: 'sky bottom', view: 'color' });
  add(L, p.light, 'skyIntensity', 'look', { label: 'sky brightness', min: 0.2, max: 2.5 });
  add(L, p.light, 'sunX', 'look', { label: 'sun x', min: -0.3, max: 1.3 });
  add(L, p.light, 'sunY', 'look', { label: 'sun y', min: -0.3, max: 1.3 });
  add(L, p.light, 'sunSize', 'look', { label: 'sun size', min: 0.02, max: 0.5 });
  add(L, p.light, 'sunIntensity', 'look', { label: 'sun strength', min: 0, max: 4 });
  add(L, p.light, 'sunGlow', 'look', { label: 'sun glow', min: 0.05, max: 1.2 });
  add(L, p.light, 'warmth', 'look', { label: 'warmth', min: 0, max: 1 });
  add(L, p.light, 'frontIntensity', 'look', { label: 'front light', min: 0, max: 1 });
  add(L, p.light, 'frontWarmth', 'look', { label: 'front warmth', min: 0, max: 1 });
  add(L, p.light, 'frontShadow', 'look', { label: 'front shadows', min: 0, max: 1 });
  add(L, p.light, 'frontPenumbraCm', 'look', { label: 'shadow softness cm', min: 0.1, max: 6 });
  add(L, p.light, 'sunOnDust', 'look', { label: 'sun on dust', min: 0, max: 2 });
  add(L, p.light, 'sunDiscDeg', 'look', { label: 'sun disc °', min: 0.27, max: 8 });
  add(L, p.light, 'shadowOpacity', 'look', { label: 'leaf shadow opacity', min: 0, max: 1 });

  // ---- Leaves ------------------------------------------------------------
  const LV = pane.addFolder({ title: 'Leaves', expanded: false });
  add(LV, p.leaves, 'silhouette', 'look', { view: 'color' });
  add(LV, p.leaves, 'translucent', 'look', { label: 'backlit colour', view: 'color' });
  add(LV, p.leaves, 'translucency', 'look', { min: 0, max: 1.5 });
  add(LV, p.leaves, 'frontFill', 'look', { label: 'front fill', min: 0, max: 1 });
  add(LV, p.leaves, 'aerial', 'look', { label: 'depth haze', min: 0, max: 1 });
  add(LV, p.leaves, 'variation', 'look', { min: 0, max: 1 });
  const L3 = LV.addFolder({ title: '3D leaf optics', expanded: true });
  add(L3, p.leaves, 'leafTransmit', 'look', { label: 'through colour', view: 'color' });
  add(L3, p.leaves, 'leafReflect', 'look', { label: 'surface colour', view: 'color' });
  add(L3, p.leaves, 'transmittance', 'look', { label: 'glow through', min: 0, max: 3 });
  add(L3, p.leaves, 'shapeLight', 'look', { label: 'shape light', min: 0, max: 1 });
  add(L3, p.leaves, 'veins', 'look', { min: 0, max: 1 });
  add(L3, p.leaves, 'mottle', 'look', { min: 0, max: 1 });
  add(L3, p.leaves, 'wear', 'look', { min: 0, max: 1 });
  add(L3, p.leaves, 'overlap', 'look', { label: 'overlap shade', min: 0, max: 1 });
  add(L3, p.leaves, 'tipTouch', 'structure', { label: 'tip touch', min: 0, max: 1 });

  const speciesOpts = Object.fromEntries(SPECIES.map((s) => [s, s]));
  p.layers.forEach((ly, i) => {
    const f = LV.addFolder({ title: `Layer ${i + 1}`, expanded: false });
    add(f, ly, 'enabled', 'structure');
    add(f, ly, 'species', 'structure', { options: speciesOpts });
    add(f, ly, 'depthCm', 'structure', { label: 'depth cm', min: 0, max: 400 });
    add(f, ly, 'count', 'structure', { min: 0, max: 14, step: 1 });
    add(f, ly, 'scale', 'structure', { min: 0.3, max: 2.5 });
    add(f, ly, 'darkness', 'look', { min: 0, max: 1 });
    add(f, ly, 'seed', 'structure', { min: 0, max: 999, step: 1 });
  });
  const C = LV.addFolder({ title: 'Shadow caster (viewer side)', expanded: false });
  add(C, p.caster, 'enabled', 'structure');
  add(C, p.caster, 'species', 'structure', { options: speciesOpts });
  add(C, p.caster, 'count', 'structure', { min: 0, max: 8, step: 1 });
  add(C, p.caster, 'scale', 'structure', { min: 0.3, max: 2.5 });
  add(C, p.caster, 'seed', 'structure', { min: 0, max: 999, step: 1 });

  // ---- Wind --------------------------------------------------------------
  const W = pane.addFolder({ title: 'Wind', expanded: false });
  add(W, p.wind, 'strength', 'look', { min: 0, max: 2 });
  add(W, p.wind, 'gustiness', 'look', { min: 0, max: 2 });
  add(W, p.wind, 'gustRate', 'look', { label: 'gust rate', min: 0.02, max: 1 });
  add(W, p.wind, 'direction', 'look', { min: -1, max: 1 });
  add(W, p.wind, 'turbulence', 'look', { min: 0, max: 1.5 });
  add(W, p.wind, 'flutter', 'look', { min: 0, max: 2 });
  add(W, p.wind, 'stiffness', 'look', { min: 0.2, max: 3 });
  add(W, p.wind, 'damping', 'look', { min: 0.2, max: 4 });
  add(W, p.wind, 'depthDelay', 'look', { label: 'gust travel s', min: 0, max: 3 });

  // ---- Glass optics ------------------------------------------------------
  const O = pane.addFolder({ title: 'Glass optics', expanded: true });
  add(O, p.optics, 'dustDensity', 'look', { label: 'dust density', min: 0, max: 4 });
  add(O, p.optics, 'ballistic', 'look', { label: 'opacity', min: 0.1, max: 4 });
  add(O, p.optics, 'scatterDeg', 'look', { label: 'scatter angle °', min: 0.2, max: 25 });
  add(O, p.optics, 'absorption', 'look', { min: 0, max: 0.8 });
  add(O, p.optics, 'veil', 'look', { label: 'milky veil', min: 0, max: 0.6 });
  add(O, p.optics, 'frostThicknessMm', 'look', { label: 'frost thickness mm', min: 0, max: 10 });
  add(O, p.optics, 'apertureCm', 'look', { label: 'lens aperture cm', min: 0, max: 3 });
  add(O, p.scene, 'frameCm', 'structure', { label: 'frame width cm', min: 10, max: 120 });
  add(O, p.scene, 'viewCm', 'structure', { label: 'eye distance cm', min: 15, max: 150 });
  add(O, p.scene, 'viewPitchDeg', 'structure', { label: 'look up °', min: -30, max: 70 });

  // ---- Dust texture ------------------------------------------------------
  const D = pane.addFolder({ title: 'Dust texture', expanded: false });
  add(D, p.dust, 'base', 'dust', { label: 'thickness', min: 0, max: 3 });
  add(D, p.dust, 'patchiness', 'dust', { min: 0, max: 1 });
  add(D, p.dust, 'patchScale', 'dust', { label: 'patch scale', min: 0.5, max: 10 });
  add(D, p.dust, 'bottomBias', 'dust', { label: 'bottom build-up', min: 0, max: 2 });
  add(D, p.dust, 'grain', 'look', { label: 'specks', min: 0, max: 2 });
  add(D, p.dust, 'grainSize', 'look', { label: 'speck size', min: 0.4, max: 4 });
  add(D, p.dust, 'speckOpacity', 'look', { label: 'speck opacity', min: 0, max: 5 });
  add(D, p.dust, 'film', 'look', { label: 'fine film', min: 0, max: 1.5 });
  add(D, p.dust, 'glints', 'look', { min: 0, max: 1 });
  add(D, p.dust, 'frostGrain', 'look', { label: 'surface grain', min: 0, max: 0.4 });
  add(D, p.dust, 'frostGrainPx', 'look', { label: 'grain size px', min: 0.5, max: 4 });
  add(D, p.dust, 'frostMottle', 'look', { label: 'surface mottle', min: 0, max: 0.3 });
  add(D, p.dust, 'frostMottleCm', 'look', { label: 'mottle size cm', min: 0.1, max: 5 });
  add(D, p.dust, 'trails', 'dust', { label: 'rain trails', min: 0, max: 1 });
  add(D, p.dust, 'trailCount', 'dust', { label: 'trail count', min: 0, max: 24, step: 1 });
  add(D, p.dust, 'trailWobble', 'dust', { label: 'trail wobble', min: 0, max: 1.5 });
  add(D, p.dust, 'smears', 'dust', { label: 'old smears', min: 0, max: 1 });
  add(D, p.dust, 'smearCount', 'dust', { label: 'smear count', min: 0, max: 8, step: 1 });
  add(D, p.dust, 'seed', 'dust', { min: 0, max: 999, step: 1 });

  // ---- Finish ------------------------------------------------------------
  const F = pane.addFolder({ title: 'Camera finish', expanded: false });
  add(F, p.finish, 'toneMapping', 'finish', { label: 'tone map', options: { AgX: 'AgX', Neutral: 'Neutral', ACES: 'ACES' } });
  add(F, p.finish, 'exposure', 'finish', { min: 0.2, max: 3 });
  add(F, p.finish, 'bloom', 'finish', { min: 0, max: 1.5 });
  add(F, p.finish, 'bloomRadius', 'finish', { label: 'bloom radius', min: 0, max: 1 });
  add(F, p.finish, 'bloomThreshold', 'finish', { label: 'bloom threshold', min: 0, max: 2 });
  add(F, p.finish, 'halation', 'finish', { view: 'color' });
  add(F, p.finish, 'chromatic', 'finish', { label: 'chromatic ab.', min: 0, max: 1.5 });
  add(F, p.finish, 'vignette', 'finish', { min: 0, max: 1 });
  add(F, p.finish, 'grain', 'finish', { label: 'film grain', min: 0, max: 0.2 });
  add(F, p.finish, 'saturation', 'finish', { min: 0, max: 1.5 });
  add(F, p.finish, 'contrast', 'finish', { min: 0.5, max: 1.6 });
  add(F, p.finish, 'temperature', 'finish', { min: -1, max: 1 });

  // ---- Render & debug ----------------------------------------------------
  const R = pane.addFolder({ title: 'Render & debug', expanded: false });
  add(R, p.render, 'dprCap', 'resize', { label: 'max pixel ratio', min: 0.5, max: 3, step: 0.25 });
  add(R, p.render, 'layerScale', 'resize', { label: 'layer resolution', min: 0.25, max: 1, step: 0.05 });
  add(R, p.render, 'timeScale', 'look', { label: 'time speed', min: 0, max: 3 });
  add(R, p.render, 'maxSlices', 'look', { label: 'depth slices', min: 1, max: 10, step: 1 });
  add(R, p.render, 'maxFps', 'look', { label: 'max fps (120 = off)', min: 15, max: 120, step: 1 });
  add(R, p.render, 'batterySaver', 'look', { label: 'battery saver' });
  add(R, p.debug, 'view', 'debug', { options: { final: 'final', 'dust thickness': 'dust', 'clean glass only': 'sharp', 'scattered only': 'scattered', 'one frond (orbit)': 'frond' } });
  add(R, p.debug, 'wipe', 'debug', { label: 'crude wipe' });
  add(R, p.debug, 'brushCm', 'debug', { label: 'wipe size cm', min: 0.3, max: 6 });
  R.addButton({ title: 'Clear wipes' }).on('click', actions.clearWipe);
  const backend = new URLSearchParams(location.search).has('webgl') ? 'WebGL2 (forced)' : 'WebGPU (auto-fallback)';
  R.addButton({ title: backend.startsWith('WebGL') ? 'Switch to WebGPU' : 'Force WebGL2' }).on('click', () => {
    const u = new URL(location.href);
    if (u.searchParams.has('webgl')) u.searchParams.delete('webgl'); else u.searchParams.set('webgl', '');
    location.href = u.toString();
  });

  // ---- Presets -----------------------------------------------------------
  const P = pane.addFolder({ title: 'Settings', expanded: false });
  P.addButton({ title: 'Copy settings as JSON' }).on('click', () => navigator.clipboard.writeText(JSON.stringify(p, null, 2)));
  P.addButton({ title: 'Paste settings JSON' }).on('click', async () => {
    try {
      deepMerge(p, JSON.parse(await navigator.clipboard.readText()));
      pane.refresh();
      (['structure', 'dust', 'look', 'finish', 'resize'] as ChangeKind[]).forEach(changed);
    } catch (e) { console.warn('Paste failed', e); }
  });
  P.addButton({ title: 'Reset to defaults' }).on('click', () => {
    clearSaved();
    deepMerge(p, structuredClone(defaults));
    pane.refresh();
    (['structure', 'dust', 'look', 'finish', 'resize'] as ChangeKind[]).forEach(changed);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'h' || e.key === 'H') pane.hidden = !pane.hidden;
  });
  return { pane, fps };
}
