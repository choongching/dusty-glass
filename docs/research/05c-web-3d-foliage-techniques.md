# 05c: Photoreal 3D foliage on the web: geometry, shading, wind, pipeline

Research spike, 18 December 2026. No app code written.

Scope: how photoreal leaves, plants and trees are built, shaded and animated in real-time 3D, with a focus on three.js r187 `WebGPURenderer` + TSL. The target is Dusty Glass: tropical foliage (palm fronds, monstera, banana, bipinnate rain tree or tamarind canopy, bamboo), 40 cm to 4 m behind a dusty pane, often backlit, moving in wind. Today the plants are flat 2D canvas sprites on a 2D spring skeleton. The user says they look "too stiff, too stale, all alike, not natural".

Tags: **[V]** verified on the cited source. **[I]** my inference. **[U]** unverified (from memory or a secondary summary I could not check).

---

## Summary: the techniques that matter most for us, ranked

1. **Real curved leaf meshes, not flat cards, for anything nearer than about 2 m.** Each leaf is a small grid (about 8×4 to 16×6 quads) bent by five shape controls: arch and droop along the midrib, V-fold (keel), edge curl or cup, twist, and edge waves. A flat sprite cannot show a leaf turning edge-on, catching light on one half, or folding. These are the cues that read as "real" [I]. The strongest recent web references do this: Indoor Garden (r187, December 2026) bends about 2,500 instanced planes on the CPU with "arch, cupping, twist, wavy edges" [V]. three-living-trees curves its leaves, giving 12 triangles instead of 2 [V]. SpeedTree fronds use Fold, Curl, Gravity and Roll, each with per-section variance [V].
2. **Randomise every parameter, every leaf, from a seed.** Vary size, outline, droop, fold, twist, hue and value, age, damage (banana tears, monstera holes) and phyllotaxis jitter. This directly answers "all alike" [I]. ez-tree gets all its variety from seeded randomness in the skeleton pass [V]. SpeedTree exposes left/right and per-section variance [V]. Build each leaf once on the CPU as unique geometry and merge it into one mesh per species. A few thousand leaves × about 100 vertices is only a few hundred thousand vertices [I].
3. **Hierarchical wind: stem, then petiole or rachis, then leaf, then flutter. Each level is slower and heavier than the one below.** SpeedTree says shared motion is slower than branch motion, which is slower than leaf and ripple motion [V]. Crysis uses main bending (whole plant) plus detail bending (edge flutter plus branch up/down), with a per-leaf phase stored in vertex colour [V]. Horizon Zero Dawn and Book of the Dead use the same three tiers [V].
4. **Keep the damped springs, but move them to 3D and drive them with a spatial gust field.** Our 2D springs give inertia and gust release, which pure sine sway lacks [I]. Make wind a function of position and time, so a gust front sweeps across plants with a delay (`t − dot(x, windDir)/c`). Ghost of Tsushima varies wind magnitude over space with time-varying Perlin noise, so gusts visibly cross fields [V]. Bone transforms go to the GPU, and leaves are rigidly skinned to one bone (the Pivot Painter idea) [V for Pivot Painter; I for our use].
5. **Two-sided translucent leaf shading with a view-dependent backlit glow.** The back face gets wrapped diffuse from the reversed normal, plus a forward-scatter lobe when the camera looks toward the sun. Both are tinted a saturated yellow-green and masked by a vein and thickness map. This is the Crysis leaf model [V] and the Frostbite translucency approximation. three.js already ships the Frostbite formula as `MeshSSSNodeMaterial` [V]. This matters most for us, because the scene is "often backlit by soft daylight".
6. **Procedural leaf surface in the shader.** Draw the midrib and lateral veins (parallel S-veins for banana, pinnate for monstera), plus albedo mottling, a paler and more matte underside, waxy specular on top, and vein-masked transmission. Indoor Garden draws veins in TSL and says "the veins block some of that glow, which sells the effect" [V].
7. **Leaf flip and ripple.** At the top level of motion, leaves roll about the petiole to show their paler undersides, and edges ripple along the normal. SpeedTree splits leaf motion into ripple (move along the normal) and tumble (rotate about the anchor) [V]. Real leaf flutter is about 1–5 Hz [V].
8. **Soft edges without shimmer: geometry outlines first, alpha-to-coverage only where needed.** Shape the leaf outline with the mesh itself, so no alpha is needed. Use `opacityNode` plus `alphaToCoverage` (which needs MSAA) only for monstera holes, banana tears and small leaflets. three.js WebGPU enables `alphaToCoverageEnabled` only when `material.alphaToCoverage && sampleCount > 1` [V].
9. **Crown-level normal and AO tricks for small-leaf canopies (rain tree, tamarind, bamboo at the far layers).** Blend each card's normal toward "away from crown centre" (Bruno Simon folio-2025 lerps 85% [V]; the SpeedTree "Parent Puffiness" control does the same [V]). Add per-vertex AO that darkens the crown interior (Crysis stores AO in vertex alpha [V]).
10. **Render each depth layer at the resolution its blur deserves.** Use MSAA 4× and half-float targets. Far, heavily blurred layers render at ½ or ¼ resolution [I]. The budget allows a few thousand curved leaves on mobile WebGPU if fill rate is controlled [I].

**Recommended foundation.** Use procedural, seeded plant generators per species that output one merged, unique, curved mesh per plant. Each vertex carries `boneId`, `leafPivot`, `leafAxis`, `leafPhase`, `uvLeaf`, `ao` and `thickness` attributes. A CPU 3D spring skeleton of a few hundred bones per scene runs on a position-dependent gust field. Each frame it uploads bone matrices to a storage buffer or `DataTexture`. A TSL `positionNode` skins each vertex to its bone, then adds procedural leaf tumble, flutter and ripple. A custom leaf node material adds a back-face transmission term (the `MeshSSSNodeMaterial` formula) and procedural veins. Render per depth layer with MSAA, then blur as already planned in [04](04-diffuser-blur-and-leaves.md). Blur comes last, after the leaves look right sharp. [I]

---

## 1. Geometry

### 1.1 Cards vs. modelled leaves

- **Cards** are alpha-cut quads, often crossed in pairs. ez-tree emits one quad per leaf, or two quads at 90° in "Double" billboard mode [V]. Codrops' fluffiest grass uses two or more intersecting planes per clump [V]. Cards are cheap, but they are flat. Seen edge-on they vanish or become a line, and their alpha edges shimmer in motion [V for shimmer anecdote on gamedev.net; I in general].
- **Modelled leaves** use real geometry shaped to the outline. Horizon Zero Dawn's trees and plants are real geometry, and only grass is planes [U: auto transcript]. three-living-trees curves each leaf to 12 triangles, and also offers opaque low-poly leaves of 13 to 23 triangles [V]. Indoor Garden bends a plane per leaf on the CPU [V].
- **For us:** monstera (40–90 cm), banana (1–2 m) and palm fronds are large and near. Cards would read as flat paper. Use modelled leaves for these. Use cards only for the small leaflets of the bipinnate canopy and for far bamboo, and bend the cards too [I].

### 1.2 Giving a leaf its shape (the five controls)

Use a leaf-local frame: `s ∈ [0,1]` along the midrib (base to tip), `t ∈ [−1,1]` across, `w(s)` = half-width from the outline function, and `x = t·w(s)` across. Up is the leaf normal `z` [I].

```
// Outline (half-width), per species. Examples:
//   banana:  w(s) = W * pow(sin(π s), 0.35)              long, near-parallel sides
//   monstera: w(s) = W * sin(π * pow(s, 0.8)) + cordate lobes near s≈0
//   palm leaflet: w(s) = W * pow(sin(π s), 0.6)          lanceolate strip
// 1. Arch and droop along the midrib: integrate curvature so length is preserved.
θ(s)  = κ0*s + 0.5*κg*s²            // κ0 = initial arch, κg = gravity droop that grows to the tip
mid(s) = ∫0..s (0, cos θ, sin θ) L ds    // tabulate on the CPU over the grid rows
// 2. V-fold (keel): rotate each half about the midrib by ±α (α≈5–35°)
xf = x*cos α ;  zf = |x|*sin α
// 3. Cup or curl: edges up (cup, c>0) or down (convex, c<0)
zc = c * x²
// 4. Edge waves (banana, older monstera)
zw = a * sin(2π f s + φ) * smoothstep(0.6, 1.0, |t|)
// 5. Twist about the midrib
rotate (xf, zf+zc+zw) by τ*s about the midrib tangent
```

- Recompute normals after deforming (finite differences on the grid, or `computeVertexNormals()` once on the CPU) [I].
- These five controls match SpeedTree's frond properties: **Fold** ("folds each side toward the other"), **Curl** (edges inward), **Gravity** (edges to the ground), **Roll** (rotate around the spine), each with "Left-Right Variance" and "Section Variance" [V].
- The VPalm oil-palm model uses a **leaflet lamina V-angle of 140°** (that is, each half is about 20° from flat) [V].
- **Droop is not uniform.** Thin parts bend more. ez-tree rotates each section toward the force direction by `strength / sectionRadius`, and adds "gnarliness" of `max(1, 1/√radius) × g` [V]. Apply the same rule to midribs and rachises: droop grows toward the thin tip [I].

### 1.3 Stems and branches as tubes along curves

- ez-tree builds each branch as `sectionCount` rings of `segmentCount` vertices. The ring radius tapers by `1 − taper·(i/sectionCount)`. Each section is perturbed (gnarliness), twisted about Y, and turned toward a growth force with quaternions. The tip radius is 0.001 [V].
- Children are placed at `start ∈ [start[level], 1]` along the parent. They are rotated radially by `2π(radialOffset + i/count)` and tilted by `angle[level]` [V]. Leaves use stratified heights and shuffled angle slots so height and angle do not correlate [V].
- For our species [I]:
  - **Palm trunk:** a slightly bent tube with leaf-scar rings in the shader. The crown has 10–25 fronds at a phyllotactic divergence of about 137°. VPalm's oil palm uses 136.67° ± 0.48° [V].
  - **Banana:** a pseudostem (overlapping sheaths as a tapered tube). Petioles rise steeply, and blades arch and droop outward.
  - **Monstera:** long petioles from a short stem. Each petiole is a tube with a kink (the geniculum) where the blade attaches.
  - **Bamboo:** a segmented culm (tube rings with a node bulge). Short branchlets carry fans of 5–12 lanceolate leaves that droop.
  - **Rain tree:** a big branching skeleton (Weber–Penn or ez-tree style). At the tips are bipinnate leaves: rachis, then pinnae, then leaflets.

### 1.4 Procedural palm frond (from VPalm parameters)

The XPalm.jl VPalm module is an open botanical "automaton that builds 3D mockups of palm plants from architectural parameters and allometric equations" [V]. Its documented defaults are calibrated on oil palm [V]:

| What | Parameter (default) |
|---|---|
| Leaflet count | `leaflets_nb_max` 171.7, `leaflets_nb_min` 20 |
| Leaflet length profile along rachis | first 0.18, last 0.52 of max, max at relative position 0.52 |
| Leaflet width profile | first 0.22, last 0.53 of max, max at 0.61 |
| Leaflet axial (insertion) angle | 78.2° at the C point (base) to 10.4° at the A point (tip), SD 8° |
| Leaflet radial angle | "high" leaflets point up (a0 about 17–26°, max to 60°), "low" leaflets point down (about −8 to −34°), in mixed groups |
| Leaflet V-angle | 140° |
| Rachis twist | initial angle 4° |
| Petiole : rachis length | 0.25 |
| Phyllotaxis | 136.67° |

A practical frond generator, adapted for coconut and areca, which are flatter and more regular than oil palm [I]:

```
rachis: cubic Bézier from petiole base; pitch up by leafAngle (old fronds 60–100° from vertical),
        then droop: θ(s) = θ0 + droop * s^1.5   // tip hangs more on old fronds
for i in 0..N-1 (N ≈ 80–200 per frond):
    s_i  = (i + jitter) / N, clustered near base (VPalm: leaflet_position_shape_coefficient)
    len  = Lmax * piecewise-lerp(0.18 @0, 1.0 @0.52, 0.52 @1)      // length parabola
    axialAngle = lerp(78°, 10°, s_i) ± 8°                          // swept toward tip
    side = ±1 (alternate);  radial = side * (coconut ≈ 0–20° V, keel of the whole frond)
    leaflet = curved strip: arch + droop (more for long leaflets), fold 10–20°, twist 0–30°
    hang: rotate leaflet down about the rachis tangent by hang * (len / Lmax)  // older fronds hang
```

- Pick 4–6 frond ages per crown: young (erect, folded, lighter), mature (arching) and old (drooping, yellow-brown tips, torn) [I].
- Commercial Blender generators expose only frond-level controls (count, resolution, curve factor, "gravity factor" for sag) [V for the Stylized Palm Generator listing]. VPalm gives more botany.

### 1.5 Phyllotaxis and placement

- Use a golden-angle divergence of about 137.5° between successive organs. Vogel's spiral for discs is `φ_n = n·137.5°`, `r_n = c·√n` [U: standard ABOP result]. Add ±3–8° jitter so it does not look machined [I].
- Weber & Penn's 1995 parameters per level are `Curve`, `CurveBack` (reverse curve on the second half, giving an S-shape), `CurveV` (random per segment), `DownAngle(V)`, `Rotate(V)` (spiral angle), `Branches`, `SegSplits`, `AttractionUp`, `Leaves`, `LeafScale` and `LeafScaleX` [V for the parameter list and labels via a reproduced table; U for exact semantics]. These names map well onto our species presets [I].
- The L-system classic, *The Algorithmic Beauty of Plants*, remains the reference for branching grammars. Parametric presets like ez-tree or Weber–Penn are easier to art-direct for a few species [I].

### 1.6 Variation checklist (fixes "all alike")

Each plant and leaf draws from a seed [I]:

- Size ±15–25%. Outline shape parameters ±10%.
- Droop, fold, curl, twist and edge waves, each with its own random amount and a left/right asymmetry.
- Age: young leaves are lighter, glossier, flatter and less torn. Old ones are darker, have brown margins and holes, and droop more.
- Damage: banana tears along veins. Banana leaf tissue "is destitute of mechanical elements which might resist a tear parallel to its veins", so wind shreds it into strips [V, Skutch 1927 via search snippet]. Monstera hole count grows with leaf size [I].
- Colour: hue ±4°, value ±10%, and an occasional yellowing leaf.
- Orientation: phyllotaxis with jitter, plus each leaf tilting toward the light (Weber–Penn turn leaves toward light [U]).

### 1.7 Reference code worth reading (not copying blindly)

- **ez-tree** (`@dgreenheck/ez-tree`, MIT): skeleton → meshing, LOD, leaf quads, "rounded normals" option [V].
- **Casmo tree.js** (MIT): `WebGPURenderer` + TSL. Has "realistic", "stylized" and "low-poly" styles, a shared `sceneWind` with `burst()` gusts, a GPU-compute LOD that picks Full, Light or Impostor, and impostors baked from 12×12 directions. No palm presets [V].
- **three-living-trees** (Pablo Mesquida, Nov 2026): WebGPU and TSL. Curved leaves, compute-shader falling leaves, `alphaToCoverage` on textured leaves, and wind displacement that grows with height² [V].
- **Procedural Instanced Forest** (three.js forum, Dec 2025): see §4 [V].
- A "three.js TreeGenerator example" does not exist in the official examples list (`examples/files.json` has no tree, leaf or foliage entry) [V].

---

## 2. Shading leaves

### 2.1 What a real leaf does with light

- Leaves are thin and strongly forward-scattering. Light passing through is more saturated and yellow-green than reflected light, and veins block it. Habel et al. 2007 treat translucency "as an image convolution" expressed in the Half-Life 2 basis, which allows real-time rendering [V for approach; U for details]. Wang et al. 2005 model leaves as spatially varying BRDF plus BTDF parameter maps that can be measured from real leaves [V].
- The underside (abaxial) is paler and more matte than the top (adaxial). One source reports adaxial reflectance of about 4.5% against abaxial 7–13% [V for the snippet; U for wavelength]. Chlorophyll absorption has its minimum near 550 nm, so both reflection and transmission peak in green [V].

### 2.2 Production formulas we can use

**Crysis (GPU Gems 3, ch. 16)** [V for structure and vertex channels]:

- Render double-sided. Leaves use alpha test and grass uses alpha blend.
- The back face is "wrapped slightly": `fLdotNBack = saturate(dot(-N, L) * 0.6 + 0.4)`.
- This blends with a view-dependent term through an artist-tunable "view dependency". It is multiplied by a painted subsurface (thickness) map and by the shadow or light-filter factor.
- The front face uses Lambert plus Phong specular. The authors note leaf specular "is not isotropic" in reality.

**Frostbite translucency (Barré-Brisebois & Bouchard, GDC 2011).** three.js `MeshSSSNodeMaterial` implements it exactly [V, from the three.js source]:

```js
// three.js src/materials/nodes/MeshSSSNodeMaterial.js (direct light)
scatteringHalf = lightDirection.add( normalView.mul( thicknessDistortion ) ).normalize();
scatteringDot  = positionViewDirection.dot( scatteringHalf.negate() ).saturate()
                   .pow( thicknessPower ).mul( thicknessScale );
directDiffuse += ( scatteringDot + thicknessAmbient ) * thicknessColor * thicknessAttenuation * lightColor;
```

The official `webgpu_materials_sss` example uses distortion 0.1, ambient 0.4, attenuation 0.8, power 2.0 and scale 16.0, with a thickness texture [V].

**Unreal "Two Sided Foliage".** Light passes through using a separate *Subsurface Color* input, which defaults to grey if unconnected. It was built because the generic subsurface model suits thick materials, not thin leaves [V for the docs summary]. It is not available on mobile [V forum; U current].

**Horizon Zero Dawn.** Specular uses fixed F0 ≈ 4%. Translucency has artist-set thickness, absorption and scattering whiteness, with a fixed diffusion for all vegetation. AO is in vertex colour. Normals are flipped with `abs(viewNormal.z)` so they never face away from the camera [U: from an auto-generated transcript].

**Book of the Dead (Unity HDRP).** Uses the "Translucent" material type with a thickness map and diffusion profile, plus non-PBR direct and indirect transmission sliders [V].

### 2.3 Recommended leaf material (TSL sketch) [I]

```
front/back: isFront = frontFacing; N = normalView (three.js flips it for back faces on DoubleSide)
albedo   = isFront ? topColor(uv, seed) : undersideColor(uv, seed)      // underside +15–30% value, less saturated
rough    = isFront ? 0.30–0.45 (waxy: banana, monstera, palm) : 0.6–0.8
F0       = 0.04
veins    = leafVeins(uvLeaf, species)          // 0..1 mask; midrib wide, laterals thin
thick    = mix(0.25, 1.0, veins) * ageThickness  // veins and old leaves transmit less
// per light (sun + soft sky approximated by hemisphere):
trans    = transColor * (1 - thick) * ( wrapDiffuse(dot(-N, L), 0.4)              // diffuse transmission
           + viewDep * pow(saturate(dot(V, -(L + N*0.1))), 2..8) * 4..16 )      // forward-scatter glow
         * sunVisibility(leafShadowMap) * aoCrown
color    = standardPBR(albedo, rough, F0, N, L) + trans
```

- **Implementation options in r187:**
  - Simplest: `MeshSSSNodeMaterial` with `thicknessColorNode` = transColor × (1 − thick) [V for API].
  - More control: a custom `LightingModel` subclass in TSL, which `MeshSSSNodeMaterial` itself does [V].
- **Do not use `MeshPhysicalMaterial.transmission` for leaves.** It refracts a screen-space copy of the scene behind, needs an extra pass, and does not model thin diffuse transmission [I].
- **Transmitted colour:** about #9acd32-ish yellow-green, scaled 1.5–3× over the reflected albedo in HDR. Backlit leaves then out-shine front-lit ones, as in photos [I].
- **Specular sheen:** waxy monstera and banana tops show broad, soft highlights. Palm leaflets show a bright streak along their length (anisotropic along veins, per the Crysis remark) [V remark; I application].
- **Veins in the shader:** Indoor Garden draws "a midrib plus lateral veins, with `bumpMap`, roughness variation and noise mottling" [V]. Banana: dense parallel S-shaped laterals from midrib to margin [V, care-guide level]. Monstera: pinnate laterals that run between the holes [I].

### 2.4 Normals for card clusters

- **Spherical (crown) normals:** each card's vertex normal is lerped toward `normalize(p − crownCentre)`. Bruno Simon's folio-2025 `Foliage.js` uses `position.lerp(normal, 0.85)` on 80 random planes per bush, in TSL [V]. ez-tree's "roundedNormals" adds vertex offsets to the face normal and skips three.js's back-face normal flip [V]. SpeedTree has "Parent Puffiness" plus Up/Right/Out normal adjustments [V].
- **Use:** only for far canopies (rain tree, bamboo beyond about 2.5 m). For big near leaves, real normals from the bent mesh are better, because the single-leaf shading is what sells realism [I].

### 2.5 Overlap darkening and self-shadow

- Per-vertex AO: darker toward the crown centre, the base of a frond, and lower leaves. Crysis stores this in vertex alpha [V].
- Sun shadow map from the planned sun-view leaf map, reused as `sunVisibility` for transmission. Leaves behind other leaves glow less [I]. Indoor Garden casts alpha-tested holes into shadows with `opacityNode` + `alphaTest` [V].

### 2.6 Edges: alpha test vs. hashed vs. alpha-to-coverage

- **Alpha test** is cheap and order-independent, but aliased, and it shimmers in motion. Hashed alpha (Wyman & McGuire 2017) gives "stable noise" thresholds that keep distant geometry without extra flicker [V]. three.js has `material.alphaHash` and a `webgpu_materials_alphahash` example [V].
- **Alpha-to-coverage** turns alpha into MSAA coverage, so edges get soft, sorted-free gradients. In three.js WebGPU it requires `sampleCount > 1` [V]. three-living-trees uses it, and advises `alpha: false` on the renderer "to avoid thin edge lines" [V].
- **For us:** outline the leaf in geometry, so no alpha is needed. Use alpha-to-coverage with 4× MSAA only for holes, tears and leaflets. Layers are blurred afterwards, so leftover aliasing is hidden away from focus. Near the focal plane, use MSAA [I].

---

## 3. Wind animation that looks natural

### 3.1 The hierarchy

| Level | What moves | Typical frequency | Source |
|---|---|---|---|
| Shared or trunk | whole plant sways, bends from base | slowest (about 0.1–0.5 Hz for big plants) | SpeedTree "slowest motion" [V]; Hz [I] |
| Branch, petiole, frond | each branch or frond on its own phase and spring | medium (about 0.3–1.5 Hz) | SpeedTree Branch Motion, Crysis detail branch term [V]; Hz [I] |
| Leaf tumble or flip | leaf rotates about its petiole or attachment | about 0.5–3 Hz | SpeedTree "tumble" [V] |
| Ripple or flutter | edges move along the normal, chaotic | about 1–5 Hz (aspen 3–5 Hz in 2–4 m/s wind) | SpeedTree ripple/flutter [V]; aspen data [V] |

- At low wind, single-leaf flutter dominates the motion. At higher speeds, branch buffeting takes over [V, wind-tunnel study].
- SpeedTree VFX mode adds "twitching", where leaves occasionally flutter more than their standard oscillation [V]. The wind simulation "is continuous and does not loop" [V].

### 3.2 Crysis bending (GPU Gems 3, ch. 16)

```hlsl
// Main bending (Listing 16-3): bend grows with height, keep length (stays on a sphere)
float fBF = vPos.z * fBendScale;
fBF += 1.0; fBF *= fBF; fBF = fBF * fBF - fBF;      // smooth, stiffer near the base
float3 vNewPos = vPos; vNewPos.xy += vWind.xy * fBF;
vPos.xyz = normalize(vNewPos.xyz) * fLength;

// Detail bending (Listing 16-2)
float fObjPhase = dot(worldPos.xyz, 1);
fBranchPhase += fObjPhase;
float fVtxPhase = dot(vPos.xyz, fDetailPhase + fBranchPhase);
float2 vWavesIn = fTime + float2(fVtxPhase, fBranchPhase);
float4 vWaves = (frac(vWavesIn.xxyy * float4(1.975, 0.793, 0.375, 0.193)) * 2.0 - 1.0) * fSpeed * fDetailFreq;
vWaves = SmoothTriangleWave(vWaves);                 // SmoothCurve(abs(frac(x+0.5)*2-1)), SmoothCurve(x)=x*x*(3-2x)
float2 vWavesSum = vWaves.xz + vWaves.yw;
vPos.xyz += vWavesSum.xxy * float3(fEdgeAtten * fDetailAmp * vNormal.xy, fBranchAtten * fBranchAmp);
```

[V for frequencies, wave functions, renormalisation, channel meanings (R edge stiffness, G per-leaf phase, B overall stiffness, A AO); U for exact line order, reconstructed from memory where the page summary was partial.]

### 3.3 Other production systems

- **SpeedTree** [V]:
  - Games mode: shared, then branch (one or two "Wind:Apply" levels only, for cost), then ripple along vertex normals from a noise pattern.
  - VFX mode: up to four branch levels. Leaves bend and oscillate, plus "flutter" unrelated to wind direction.
  - Gusts: frequency, strength, limits and duration. A "strength response time" lets small, wispy models react fast and big ones slowly.
- **Pivot Painter 2 (Unreal)** [V]: bakes per-element pivot position, parent index, hierarchy depth and an X-axis vector (pivot toward the mesh centre) into textures. The shader rotates each element about its own pivot, then about its parent's. This is the GPU equivalent of our bone chains.
- **Book of the Dead** [V]: trunk, then level A, then level B. The level is in vertex green. Per-level range and elasticity, plus flutter noise. Wind strength is driven by the wind sound volume.
- **Horizon Zero Dawn** [U]: a global multi-resolution wind field each frame. Trunks bend by height. Branch stiffness comes from distance to the trunk. Leaves get a phase from vertex green.
- **Ghost of Tsushima** [V]: one authored wind vector. Its magnitude varies across the map with time-varying Perlin noise, which makes visible gusts. Curl noise is added for swirl, and "vorticles" for local events. Grass blades are cubic Béziers whose control points wind moves [U, community re-implementations].
- **God of War (GDC 2019)**: a GPU fluid wind simulation with "wind motors", read by trees, leaves and ground plants [V, talk listing]. Details not checked.
- **Web examples:**
  - ez-tree: `sway = uv.y · strength · (0.5 sin(ft + n) + 0.3 sin(2ft + 1.3n) + 0.2 sin(5ft + 1.5n))`, with `n = 2π·simplex(p/scale)` [V]. Cheap, but the leaves all move in step, which is what "stiff, all alike" looks like [I].
  - PlayCanvas `gsplat-trees` (v2.21): a cantilever wave travelling up the tree (`sin(t·speed − height·waveTravel + phase)`), a slow gust and a cross-wind "flick" at 3.1× speed [V].

### 3.4 Recommended wind for Dusty Glass [I]

**A. Wind field, sampled per plant and per bone, not one global number.**

```
u(x,t) = dir * ( base(t) + gust(t - dot(x, dir)/c) * (1 + 0.3*fbm(x*0.5, t*0.2)) )
       + turb * curlNoise(x*k, t*0.7)
// c ≈ 3–6 m/s; with plants 0.4–4 m deep and spread across 2–4 m of frame,
// a gust visibly arrives at one plant 0.2–1 s before the next.
```

Keep our current `windAt()` gust envelope (fast rise, slow decay, never loops) as `gust(·)` [I].

**B. 3D damped springs per bone, on the CPU.**

- A few hundred bones total: palm fronds (3–6 bones per rachis), petioles, banana midribs, bamboo culm segments, rain-tree branches.
- State per bone: two bend angles (about the axes ⟂ to the bone) plus a torsion angle.
- `θ'' = −k(θ − θrest) − 2ζ√k θ' + τ_wind/I`, with `τ_wind ∝ dragArea · |u_rel|·u_rel⊥`. This is the same model as today's 2D springs, extended to 3D.
- Stiffness falls with thinness, and frequency falls with length (big fronds slow, petioles fast).
- Semi-implicit Euler at 60–120 Hz substeps. Cost is negligible on the CPU.
- If counts grow past about 5k bones, move this to a TSL compute pass on a storage buffer. three.js has `webgpu_compute_*` patterns. Not needed now.

**C. Upload bone world matrices to a storage buffer or `DataTexture` each frame.** Use a rigid one-bone skin per vertex (two-bone blend at joints for rachises).

**D. Vertex shader (TSL `positionNode`), per leaf.**

```
p   = skin(positionLocal, boneMatrix[boneId])
wLeaf = windAt(leafPivotWorld)                      // same field, sampled in TSL from uniforms
// tumble / flip about the petiole axis: roll grows with wind, rare big flips
roll  = rollAmp * wLeaf * (0.6*sin(ω1 t + phase) + 0.4*noise(t*0.8 + phase))
      + flipAmp * smoothstep(0.7, 1.0, noise(t*0.3 + phase)) * wLeaf      // occasional undersides
p   = rotateAbout(p, leafPivot, leafAxis, roll)
// lift / pitch of the blade against wind
p   = rotateAbout(p, leafPivot, cross(leafAxis, up), pitchAmp * wLeaf * (1 + 0.5*sin(ω2 t + phase)))
// ripple and flutter along the normal, stronger at edges and tip
p  += normal * rippleAmp * wLeaf * edgeMask(uvLeaf) * sin(ω3 t + 9*uvLeaf.x + phase)
```

- ω1 ≈ 2π·0.8–2 Hz, ω3 ≈ 2π·3–6 Hz. Randomise each ±30% per leaf. Phase is per leaf (Crysis green channel) [I].
- Update normals approximately by applying the same rotations to the normal [I].

**E. Palm-specific motion [I, from observation; no primary source found].**

- The frond pitches at its base, and the tip lags (the spring chain does this).
- The rachis twists under side wind, so leaflets turn edge-on and show undersides.
- Leaflets stream downwind: rotate each about its insertion toward the wind by `stream · (1 − stiffness) · |u|`, and they clump together in strong wind.
- Fast leaflet flutter is 2–6 Hz. Leaflets near the tip and on old fronds move most.

**F. Banana and monstera.** Banana blades flap as large sheets. A low-frequency "sail" mode on the midrib bone, plus edge ripple, gives this. Torn strips flutter independently with their own phases. Monstera blades rock on the geniculum about the petiole axis, plus a slow pitch [I].

**G. Bamboo.** Tall culms whip with slow, large sway (spring chain, low damping). Leaf fans shiver fast [I].

---

## 4. Web showcases near photoreal foliage, and what they did

| Work | Date | Stack | What they did | Take-away for us |
|---|---|---|---|---|
| **Indoor Garden** ([forum](https://discourse.threejs.org/t/indoor-garden-a-sunlit-plant-room-in-webgpurenderer-tsl/98662), [live](https://indoor-garden-one.vercel.app/)) | Dec 2026 | r187 `WebGPURenderer` + TSL, one HTML file, no textures | About 2,500 instanced leaves, each a CPU-bent plane (arch, cup, twist, wavy edges). Shader veins with bump, roughness variation and mottling. Monstera holes and torn bird-of-paradise via `opacityNode` + `alphaTest`. Fake translucency projects back along the sun to the window to test whether a fragment is in the beam. Wind via per-instance phase and strength on `positionNode`, weighted to the tip. Custom Vogel-disk bokeh, AgX. [V] | Closest match to our stack and subject. Copy the ideas, not the code. |
| **Procedural Instanced Forest** ([forum](https://discourse.threejs.org/t/procedural-instanced-forest-high-performance-real-trees/88610)) | Dec 2025 | three.js WebGL | L-system-style trees, five presets. Two draw calls (bark and leaves `InstancedMesh`). Vertex-shader LOD culls far leaves with `gl_Position = vec4(0,0,0,1)`. Leaves shrink with distance, and bark tints green to hide it. Procedural vein texture. Per-leaf sway skipped past 50 units. Per-tree CPU frustum culling took an old iPhone from about 15 to 60 fps in limited-FOV views. [V] | Instancing plus cheap LOD plus per-leaf phase. Not photoreal, but shows the budget. |
| **Forest Environment / Grassworks** ([forum](https://discourse.threejs.org/t/forest-environment-built-with-three-js-and-webgpu/96126)) | Oct–Nov 2026 | r187 WebGPU, meshlets | Six ez-tree models × about 500 instances, Sketchfab plants, commercial Grassworks grass, colour grade, bloom, grain. 30–35 fps on M1 at 1080p, 40–50 fps on iPhone 16 Pro (high). [V] | Even "dense realistic" web scenes still use ez-tree cards. Grading and post do much of the realism. |
| **three-living-trees** ([GitHub](https://github.com/PabloMesquida/three-living-trees), [demo](https://tree-demo-ten.vercel.app/)) | Nov 2026 | WebGPU + TSL + compute | Curved leaves, `alphaToCoverage`, GPU-compute falling leaves, wind ∝ height², `LeafForest` few draw calls. [V] | Reference for TSL `positionNode` wind on GLB plants and alpha-to-coverage. |
| **Casmo tree.js** ([GitHub](https://github.com/Casmo/tree.js)) | 2026 | WebGPU + TSL | Library: realistic, stylized and low-poly styles. "Light glowing through leaves", darker interiors, global wind with local gust `burst()`, GPU LOD with impostors. MIT. [V] | A good TSL wind and crown-lighting reference. No palms. |
| **Bruno Simon folio-2025** ([Foliage.js](https://github.com/brunosimon/folio-2025/blob/main/sources/Game/World/Foliage.js)) | 2025 | WebGPU + TSL | 80 random planes per bush, normals lerped 85% to spherical, alpha from an SDF texture whose UVs rotate with wind, colour mixed by `normalWorld·lightDir`. [V] | Stylized, but the cleanest TSL example of crown normals. Use for far canopies only. |
| **ez-tree** ([GitHub](https://github.com/dgreenheck/ez-tree), [Codrops](https://tympanus.net/codrops/2025/01/27/fractals-to-forests-creating-realistic-3d-trees-with-three-js/)) | 2024–25 | three.js | See §1.3 and §3.3. [V] | Skeleton and meshing reference. Its wind is too uniform for us. |
| **Codrops "fluffiest grass"** ([article](https://tympanus.net/codrops/2025/02/04/how-to-make-the-fluffiest-grass-with-three-js/)) | Feb 2025 | three.js | Crossed alpha cards, dark-root fake AO, noise-mixed tip colours, sine plus scrolling-noise wind, chunked frustum culling, 3 LODs, a 2018 i3 laptop target. [V] | Colour variation by noise, and root AO. |
| **PlayCanvas gsplat-trees** ([script](https://unpkg.com/playcanvas@2.21.1/scripts/esm/gsplat/gsplat-trees.mjs)) | 2026 | PlayCanvas, Gaussian splats | Binds captured splats to per-tree spheres, then a cheap sway, travelling wave and flick per splat. [V] | An alternative path to *captured* photoreal plants. Motion is crude (no per-leaf hierarchy) [I]. |
| **Babylon.js forest WebGPU demo** | 2024 | Babylon.js | Forum says WebGPU mainly lowers CPU time versus WebGL2. [V] | No technical write-up found. |

Note: no published web demo was found that combines modelled tropical leaves, true thin-leaf translucency and hierarchical spring wind. We would be ahead of the field here, as with the dust [I].

---

## 5. Rendering pipeline and budgets for our case

### 5.1 Per-layer rendering [I]

- One perspective camera for all layers, so parallax is correct. Each depth layer (for example 0.4–0.8 m, 0.8–1.6 m, 1.6–4 m) renders only the plants whose bounds fall in its slab, with depth test and write inside the layer.
- Target per layer: `RenderTarget({ type: HalfFloatType, samples: 4 })` so `alphaToCoverage` works and silhouettes are smooth. Resolve, then mip or blur as in [04 §2.3](04-diffuser-blur-and-leaves.md).
- **Resolution follows blur:** `scale = clamp(1 / (1 + blurPx/4), 0.25, 1)`. A layer that will be blurred by 16 px at full resolution renders at about ⅓ resolution. The far layer is almost always ¼ [I].
- Composite back to front with premultiplied alpha.
- Watch the "layer seam": a plant crossing two slabs gets two blur levels. Assign whole plants to slabs, and pick slab boundaries in gaps. Or make slabs overlap and cross-fade per plant [I].
- **Lighting:** one sun directional light, a hemisphere or small PMREM for sky fill, and the leaf material from §2.3. One sun shadow map (1024–2048) covering the plants gives both self-shadowing and the dapples on the dust planned in [02](02-background-light-finishing.md). Leaf alpha holes go into the shadow map with `opacityNode` plus alpha test (Indoor Garden) [V for technique].

### 5.2 Budgets (mobile WebGPU, iPhone 13–16 or mid Android) [I unless noted]

| Item | Budget | Notes |
|---|---|---|
| Leaves total | 2,000–5,000 | Near monstera and banana: dozens. Palms: 10–25 fronds × 80–200 leaflets. Rain tree: card per pinna. |
| Vertices per frame | 200k–600k | Near big leaves 100–300 verts. Leaflets 8–16. Cards 4–8. |
| Draw calls (foliage) | ≤ 30 | One merged mesh per species per layer, plus shadow pass. |
| Bones | ≤ 1,000 on CPU | Storage buffer or `DataTexture` upload of about 64 kB per frame. |
| Overdraw | ≤ 3× at sharp-layer resolution | Opaque geometry leaves beat alpha cards here. HZD's alpha/depth pass was about 10% of frame [U]. |
| MSAA | 4× on layer targets | Cheap on tile-based mobile GPUs because resolve stays on-tile [U]. |
| Sharp-layer DPR | ≤ 1.5 | Blurred layers ¼–½. |

- **Reference points:** the Grassworks forest ran 40–50 fps on iPhone 16 Pro with far more geometry [V]. Indoor Garden's 2,500 leaves target desktop with heavy post [V]. The red-reddington forest reached 60 fps on an old iPhone with culling [V].
- **Skip work where it is invisible:** freeze flutter in layers blurred past about 20 px, and keep only branch sway. Reduce leaf grid density by layer (near 16×6, mid 8×3, far cards) [I].

### 5.3 Order of work (foundation first) [I]

1. One species (monstera) as a sharp, unblurred 3D scene: bent unique leaves, petiole tubes, the leaf material with veins and transmission, a sun and sky.
2. Add the 3D spring skeleton plus the position-dependent gust field. Check motion with no blur at all.
3. Add palm (VPalm-style frond), banana (with tears), bamboo and rain tree.
4. Only then reconnect the depth layers and the dust and blur pipeline.

### 5.4 Open-source plant models (brief)

No CC0 palm, monstera or banana models or atlases were found here or in [02](02-background-light-finishing.md). Marketplace models (CGTrader, TurboSquid) are royalty-free licences, not CC0 [V]. Procedural generation avoids both the licence issue and the "same mesh repeated" look. ez-tree and Casmo tree.js are MIT if code reuse is wanted [V].

---

## Sources

1. ez-tree source, `src/lib/tree.js` (wind shader, rounded normals, leaf placement). https://github.com/dgreenheck/ez-tree/blob/main/src/lib/tree.js
2. D. Greenheck, "Fractals to Forests – Creating Realistic 3D Trees with Three.js", Codrops, 27 Jan 2025. https://tympanus.net/codrops/2025/01/27/fractals-to-forests-creating-realistic-3d-trees-with-three-js/
3. "How to make the fluffiest grass with three js", Codrops, 4 Feb 2025. https://tympanus.net/codrops/2025/02/04/how-to-make-the-fluffiest-grass-with-three-js/
4. T. Sousa, "Vegetation Procedural Animation and Shading in Crysis", GPU Gems 3, ch. 16. https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis
5. R. Habel, A. Kusternig, M. Wimmer, "Physically Based Real-Time Translucency for Leaves", EGSR 2007. https://www.cg.tuwien.ac.at/research/publications/2007/Habel_2007_RTT/Habel_2007_RTT-Preprint.pdf
6. L. Wang et al., "Real-time rendering of plant leaves", ACM TOG 24 (SIGGRAPH 2005). https://graphics.cs.yale.edu/sites/default/files/leaf2005.pdf
7. C. Barré-Brisebois, M. Bouchard, "Approximating Translucency for a Fast, Cheap and Convincing Subsurface Scattering Look", GDC 2011 / Frostbite. https://www.ea.com/frostbite/news/approximating-translucency-for-a-fast-cheap-and-convincing-subsurface-scattering-look
8. three.js `MeshSSSNodeMaterial` source. https://github.com/mrdoob/three.js/blob/dev/src/materials/nodes/MeshSSSNodeMaterial.js
9. three.js example `webgpu_materials_sss`. https://github.com/mrdoob/three.js/blob/dev/examples/webgpu_materials_sss.html
10. three.js `WebGPUPipelineUtils.js` (alphaToCoverage needs sampleCount > 1). https://github.com/mrdoob/three.js/blob/dev/src/renderers/webgpu/utils/WebGPUPipelineUtils.js
11. three.js examples list (`files.json`). https://github.com/mrdoob/three.js/blob/dev/examples/files.json
12. C. Wyman, M. McGuire, "Hashed Alpha Testing", I3D 2017. https://research.nvidia.com/publication/hashed-alpha-testing
13. Unreal Engine, Shading Models (Two Sided Foliage). https://dev.epicgames.com/documentation/unreal-engine/shading-models-in-unreal-engine
14. Unreal forum, "Foliage shading in 4.7". https://forums.unrealengine.com/t/foliage-shading-in-4-7/17527
15. Unreal Engine, Pivot Painter Tool 2.0. https://dev.epicgames.com/documentation/unreal-engine/pivot-painter-tool-2.0-in-unreal-engine
16. SpeedTree Modeler 10, Wind (Games). https://docs.unity.com/en-us/speedtree-modeler/10/wind-games
17. SpeedTree Modeler 10, Wind (VFX). https://docs.unity.com/en-us/speedtree-modeler/10/wind-vfx
18. SpeedTree Modeler 10, Wind (Legacy). https://docs.unity.com/en-us/speedtree-modeler/10/wind-legacy
19. SpeedTree Runtime SDK, Wind shader configuration. https://docs.unity3d.com/speedtree-runtime-sdk/manual/wind-shader-configuration.html
20. SpeedTree Modeler 10, Frond generator properties. https://docs.unity.com/en-us/speedtree-modeler/10/frond-generator-properties
21. "Using vorticles to simulate wind in Ghost of Tsushima", Game Developer (GDC 2021, B. Rockenbeck). https://gamedeveloper.com/design/using-vorticles-to-simulate-wind-in-i-ghost-of-tsushima-i-
22. E. Wohllaib, "Procedural Grass in Ghost of Tsushima", GDC 2021 (listing). https://gdcvault.com/play/1027214/
23. S. Feeley, "Interactive Wind and Vegetation in God of War", GDC 2019 (listing). https://gdcvault.com/play/1026036/Interactive-Wind-and-Vegetation-in
24. G. Sanders, "Between Tech and Art: The Vegetation of Horizon Zero Dawn", GDC 2018 (listing). https://www.gdcvault.com/play/1025530 and auto-transcript summary https://www.cnblogs.com/cainiao001/p/10635721.html
25. Unity, "Book of the Dead: Quixel, wind, scene building, and content optimization tricks". https://unity.com/vn/blog/industry/book-of-the-dead-quixel-wind-scene-building-and-content-optimization-tricks
26. J. Weber, J. Penn, "Creation and rendering of realistic trees", SIGGRAPH 1995. https://courses.cs.duke.edu/fall02/cps124/resources/p119-weber.pdf and parameter table https://tcyla.github.io/internship-report-2023/Report/1/tg_wp.html
27. P. Prusinkiewicz, A. Lindenmayer, *The Algorithmic Beauty of Plants*. http://algorithmicbotany.org/papers/#abop
28. XPalm.jl / VPalm parameters (PalmStudio). https://palmstudio.github.io/XPalm.jl/dev/vpalm/parameters
29. Stylized Palm Generator (Blender, Superhive). https://superhivemarket.com/products/stylized-palm-generator
30. three.js forum, "Procedural Instanced Forest – High Performance 'Real' Trees", Dec 2025. https://discourse.threejs.org/t/procedural-instanced-forest-high-performance-real-trees/88610
31. three.js forum, "Indoor Garden — a sunlit plant room in WebGPURenderer + TSL", Dec 2026. https://discourse.threejs.org/t/indoor-garden-a-sunlit-plant-room-in-webgpurenderer-tsl/98662
32. three.js forum, "Forest Environment Built with Three.js and WebGPU", Oct–Nov 2026. https://discourse.threejs.org/t/forest-environment-built-with-three-js-and-webgpu/96126
33. three.js forum, "High-Performance Grass Rendering in Three.js + WebGPU" (Grassworks). https://discourse.threejs.org/t/high-performance-grass-rendering-in-three-js-webgpu/94175
34. P. Mesquida, three-living-trees. https://github.com/PabloMesquida/three-living-trees
35. Casmo, tree.js. https://github.com/Casmo/tree.js
36. B. Simon, folio-2025 `Foliage.js`. https://github.com/brunosimon/folio-2025/blob/main/sources/Game/World/Foliage.js
37. PlayCanvas `gsplat-trees.mjs` (v2.21.1). https://unpkg.com/playcanvas@2.21.1/scripts/esm/gsplat/gsplat-trees.mjs
38. Babylon.js forum, "Details about the forest WebGPU demo". https://forum.babylonjs.com/t/details-about-the-forest-webgpu-demo/47884
39. Codrops, "Exploring Procedural Geometry with Three.js and WebGPU", Aug 2026. https://tympanus.net/codrops/2026/08/11/exploring-procedural-geometry-with-three-js-and-webgpu/
40. Leaf flutter frequency (aspen 3–5 Hz; 1–2 Hz peak, up to 10 Hz; flutter vs. branch buffeting), via search snippets of PMC articles. https://pmc.ncbi.nlm.nih.gov/articles/PMC6000177 and https://pmc.ncbi.nlm.nih.gov/articles/PMC5234829
41. A. F. Skutch, "Anatomy of Leaf of Banana, Musa sapientum", Botanical Gazette 1927. https://journals.uchicago.edu/doi/abs/10.1086/333800
42. S. Jacquemoud, S. Ustin, leaf optics notes. https://sites.bu.edu/cliveg/files/2023/10/leaf-optics-jacquemoud-ustin.pdf
43. al-ro, real-time grass (two sine waves about blade base, 100k instances). https://al-ro.github.io/projects/grass
