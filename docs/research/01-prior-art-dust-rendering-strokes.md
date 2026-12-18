# 01 — Prior art, dust rendering and stroke simulation

Research spike for **Dusty Glass**. Scope: (1) who has built wipe/reveal effects and how, (2) how to render dust on glass that looks real when lit from behind and from the front, (3) how to simulate finger strokes, palm smears, resettling and a rain wash.

Date: 2026-12-17. No app code was written. Every claim carries a source number from the **Sources** list. Lines marked **[unverified]** could not be traced to a primary source. Lines marked **[estimate]** are my own working, not measurements.

---

## Summary: the findings that matter most

1. **The whole genre runs on the same core: a GPU "state map" (a ping-pong render target) that strokes write into and a full-screen shader reads to composite.** Shadertoy feedback buffers [S7], the Batman: Arkham Origins snow height map [S9], the misty-window app [S5], the OGL flowmap [S14] and two recent WebGL2 fog-wipe projects [S3][S4] all work this way. Nobody we found has built *dust*. Every public wipe demo is fog or condensation, and fog's look (blur plus milky lift) is exactly the "smooth fog" look the brief rejects.

2. **The best prior art is `fog-window` (Ralphbupt, Nov 2026) [S3].** It is very new, has 0 stars and no licence file, so read it but do not copy it. Its architecture transfers almost one-to-one: RGBA16F multi-render-target state, about 0.7× CSS-pixel resolution on desktop and 0.5× on phones (capped at 900k / 300k texels), strokes drawn as **instanced capsule segments** (no dotted strokes), a core-plus-**rim Gaussian** profile for pushed-aside material, MAX blending for "wipe" and additive blending for "deposit", re-fog that "creeps in from the edges", and a CPU drop simulation (contact-angle hysteresis, stick-slip, merging) fed by async readback at 1/4 resolution.

3. **There is a peer-reviewed optical model for exactly our subject: "Dirty Glass" (Gu, Ramamoorthi, Belhumeur, Nayar, EGSR 2007) [S16].** It treats dust as an *optically thin, single-scattering layer* on glass. It takes four parameters: optical thickness τ(x,y) (a texture), Henyey–Greenstein *g*, single-scatter albedo ω₀, and refractive index n₂. It splits light into an attenuated transmitted term `e^(−τ/μ)` and a diffuse scattered term `(1 − e^(−τ(1/μᵢ+1/μₜ)))·ω₀·p_HG`. It predicts the **contrast reversal** the brief describes (dust reads darker against bright sky and brighter against dark ground) and stronger scattering at grazing angles. The model is cheap enough to evaluate per pixel in a fragment shader.

4. **For granular speckle rather than fog, mass and texture must be separate.** Simulate a *low-frequency* mass field (≈1–1.5 CSS px per texel). At render time, use that mass to **threshold a pre-ranked, multi-scale grain texture** (blue-noise ordered, like halftoning [S27][S28]), not to scale opacity. Thin dust then shows *fewer grains*, not *fainter haze*. Add sparse HDR glints from random grain normals (Journey's sand glitter [S20][S21]).

5. **Ridges are a conservation problem.** Sumner, O'Brien and Hodgins (1999) [S11] and Persson (2019) [S12] move displaced material to the nearest uncovered column, then relax steep slopes (angle of repose). IMPaSTo (Baxter et al. 2004) [S13] moves paint with a *conservative* flux and adds a "squish" velocity `v = −c∇p` from brush penetration. A practical GPU version for us: each rim pixel collects the mass removed from the nearest centre-line point of the capsule, then 1–4 relaxation iterations run, limited to the dirty tile.

6. **A palm smear needs advection, not erasing.** Use an IMPaSTo-style velocity, `0.5·V_brush − c∇(penetration)`, splatted into a low-resolution RG16F field. That avoids a full Navier–Stokes pressure solve (Pavel Dobryakov's sim runs 20 Jacobi iterations at 128² [S17]). Advect mass with semi-Lagrangian plus a MacCormack correction [S19] so the smear stays sharp. Also advect *grain texture coordinates* (Neyret's advected textures [S33]) so grains streak along the smear rather than sliding under a static speckle.

7. **Pressure input is uneven across devices.** Pen gives real `pressure`. Mouse reports 0.5 while a button is down [S22]. A bare finger on iOS gives no reliable pressure **[unverified for current iOS]** [S24]. Contact size (`width`/`height`) defaults to 1 when the hardware can't report it [S23]. **Dwell time and speed must therefore stand in for pressure** (perfect-freehand already simulates pressure from velocity [S25]), and palm mode needs a fallback trigger. `getCoalescedEvents()` is supported in Safari from 18.2 [S26], so smooth strokes are possible everywhere.

8. **Rain wash has proven parts.** Heartfelt [S1] shows that a mip-level blur (`textureLod(…, focus)`), lowered along drop trails, is a cheap "cleared by water" look. Codrops' RainEffect [S2] encodes refraction offsets in the colour of drop sprites. Lagarde [S30] darkens wet porous albedo by `lerp(1, 0.2, porosity)` and dries it on a sigmoid. Deegan et al. [S32] explain why drying drops leave **dust rings** (pinned contact line plus outward capillary flow). That ring is the "dirty streaks when drying" detail.

9. **Platform:** WebGL2 with RGBA16F/RG16F render targets is the safe baseline. iOS supports EXT_color_buffer_float from iOS 15, but has historically **not** supported 32-bit float blending [S35], so keep blended targets at 16F. WebGPU ships by default in Safari 26 (iOS 26 / macOS Tahoe) [S36], which opens the door to compute shaders and particles. It is not needed for the core look.

10. **What nobody has published:** PowerWash Simulator's actual dirt tech. FuturLab has described only the design: three layers (Surface, Encrusted, Embedded) and seven dirt types, any three per surface [S8]. The common reconstruction (a per-mesh UV mask render target with one channel per dirt layer) comes from third-party asset listings **[unverified as FuturLab's method]**. No Lusion, Active Theory or Bruno Simon case study on wiping or reveals turned up.

---

## 1. Prior art catalogue

### 1.1 Table

| # | Work | Medium | Technique (short) | Strengths | Limits for us | Closeness |
|---|---|---|---|---|---|---|
| A | **Heartfelt**, BigWings / Martijn Steinrucken, 2017, Shadertoy `ltffzl` [S1] | Shader | Stateless procedural drops on grid layers (`DropLayer2`, `StaticDrops`). Normals by finite differences of the drop field (3 evaluations). Background through `textureLod(iChannel0, UV+n, focus)` with `focus = mix(maxBlur − trail, minBlur, S(.1,.2,drop))`, so the glass is "fogged" by mip level and trails lower the mip. | Cheap, beautiful refraction; mip-blur fog costs one fetch. | No persistent state, no interaction. Fog is blur, not particles. Licence CC BY-NC-SA unless stated otherwise [S1-note]. | Rain phase: high. Dust: low. |
| B | **Rain & Water Effect Experiments**, Lucas Bebber, Codrops 2015 [S2] | WebGL1 + Canvas2D | Drops drawn as sprites on a 2D canvas. **Colour encodes refraction** (R = y offset, G = x offset, B = thickness), alpha is a metaball-style mask. Big drops erase small droplets with `destination-out` circles to leave clean trails. The composite canvas is uploaded as a texture and a WebGL shader refracts a sharp foreground texture through it over a pre-blurred background. | Simple, proven, runs in any browser. Trails clear droplets. | CPU canvas upload every frame. Blur is pre-baked. Custom licence (free to use in projects, no redistribution as-is). | Rain phase: high. |
| C | **fog-window**, Ralphbupt, 2026 [S3] | WebGL2 | **State maps**, three RGBA16F (or 32F) MRT ping-pong at 0.7× CSS px desktop / 0.5× mobile, capped 900k / 300k texels. State A = fog density, droplet size/age, water film, finger-oil residue. State B = streak coordinate, streak strength, rim beads, humidity. **Stroke = instanced capsule quad** per segment. Profile `core = 1 − smoothstep(R, 1.12R, d)`, `rim = exp(−((d − 1.18R)/(0.12R + 0.7))²)·(1 − core)`. Radius jittered ±8% by value noise. Target 0 uses **MAX blend** (wipe, film, rim). Target 1 uses **additive** (streak coordinate, residue). Sim pass: upwind conservative film drainage along gravity, condensation that creeps from edges, oil residue that makes new fog nucleate coarse. CPU drops (`drops.js`) with hysteresis, stick-slip, coalescence, fog sweeping, residual beads. | Closest architecture to ours. Handles rims, residue, refog, drops. | Fog, not dust. Brand new and unlicensed (no licence = all rights reserved). Pressure is not handled. | **Architecture: very high.** |
| D | **fogged-glass**, JuPicker, 2026 [S4] | WebGL2 custom element, 18 KB gz | Fog mask erased by strokes; "fine droplets at stroke edges"; pushed water runs to the low points of a stroke; `data-refog` timer; DPR cap 1.5; pauses off-screen. | Good product hygiene: reduced-motion poster, context release, DPR cap. | Internals not documented. No licence. | Medium. |
| E | **misty-window**, Ole Friis, iOS Metal [S5] | Native | Blurred camera image (MPS Gaussian) mixed with sharp image by a 0–1 **mist map**. A compute pass adds a small increment each frame (refog). Finger sets the map to 0. CPU raindrops clear a trail. | The simplest possible version of the loop. | Linear refog looks uniform; the author says drops look too uniform. | Low–medium. |
| F | **mv_screen_fog**, waffvil [S6] | WebGL2 + MediaPipe | Fog density mask; **pointed finger = thin line, open palm = wide wipe** (hand landmarks); **Shift = palm** on mouse and touch; breath paints fog back. | A working precedent for a palm-versus-finger split on mouse. | Classifier not documented. | Medium (interaction). |
| G | **Shadertoy feedback buffers** [S7] | Shader | A buffer reads its own previous frame. Buffers are float (not clamped to [0,1]), initialised to 0, and invalidated on resize. | The canonical prototyping path. | Resize invalidation; `iMouse` gives integer coordinates. | Prototyping. |
| H | **PowerWash Simulator**, FuturLab [S8] | Unity, 3D | Officially: multilayer dirt (Surface → Encrusted → Embedded), seven types, up to three per surface; PWS2 reworked thresholds and added AO-backed realism. Technically: per-mesh **UV-space mask render targets** painted at the ray hit's UV, with a clean-percentage readback **[unverified; reconstructed from third-party assets]**. | Layered "stubbornness" maps well to our "longer dwell clears more". | Opaque dirt, not translucent dust. No primary tech source. | Medium (layering idea). |
| I | **Batman: Arkham Origins deformable snow**, Colin Barré-Brisebois, GDC 2014 [S9] | Console | Capture actors from *below* with an ankle-high ortho frustum into a mask (clear black, draw white). Pass 1: 4-tap bilinear Poisson blur. Pass 2: accumulate into the height map, **subtracting a small constant every update so snow refills**. Resolution `min(512, ¼·surface size)`, about 2–4 MB (FP16/FP32), **< 1.0 ms GPU on PS3/360**, two surfaces per frame. | The refill-by-constant-subtraction trick equals our "dust resettles". Low resolution is fine for low-frequency deformation, with detail added by normals. | No rims or berms. | High (state and refill pattern). |
| J | **God of War Ragnarök snow**, Paolo Surricchio, GDC 2023 [S10] | PS4/PS5 | Physics capsules carve snow every frame. Moved from screen-space parallax to tessellated displacement. Detail normals in carved areas. A runtime top-down alpha mask is written by VFX. A GPU system spawns meshes around carved areas. | Detail-normal layering in carved zones. | Formats and resolutions not public. | Low–medium. |
| K | **Sumner, O'Brien, Hodgins 1999, "Animating sand, mud and snow"** [S11]; **Persson 2019 thesis** [S12] | Research | Height field. Penetrated columns move material to the **nearest uncompressed column** (Persson uses a Jump Flooding distance transform, then atomics/SSBO to spread it over several columns to avoid tall contours). Then **erosion/relaxation**: for neighbours whose slope exceeds a threshold, move `avg Δh / n · roughness`. Persson: 4096² height map, displacement step 1.04–2.84 ms on a GTX 660. | The textbook answer for ridges that conserve mass. | Needs scatter writes (atomics), which WebGL2 lacks. Use a gather formulation. | **High for ridges.** |
| L | **IMPaSTo**, Baxter, Wendt, Lin, NPAR 2004 [S13] | Research, GPU | Paint = height field plus pigments. **Conservative advection** `qᵢⁿ⁺¹ = qᵢⁿ + Δt/Δx·(F₍ᵢ₋½₎ − F₍ᵢ₊½₎)`, cell-centred, CFL `|v| < Δx/Δt`. Velocity = **½ brush tangential velocity + (−c∇p)** with p the brush penetration depth, components clamped to [−1, 1]. Outgoing flux clamped to leave a minimum film (adhesion). Bidirectional brush↔canvas transfer (XFER_FRACTION 0.1). Half-float textures, 64×64 dirty tiles. ~77k texels/s at a 26² footprint on a 2004 GPU. | Exactly the model for palm smears and "squish" ridges, without a pressure solve. | Built for viscous paint, so it needs a granular-friction heuristic. | **High for smears.** |
| M | **WebGL Fluid Simulation**, Pavel Dobryakov [S17] (MIT) | WebGL1/2 | GPU Gems ch. 38 stable fluids [S18]. Velocity **RG16F** at SIM_RESOLUTION 128; dye **RGBA16F** at 1024 (512 without linear float filtering); curl → vorticity (CURL 30) → divergence → **20 Jacobi pressure iterations** → gradient subtract → semi-Lagrangian advection with `result / (1 + dissipation·dt)`. Manual bilinear fallback when `OES_texture_half_float_linear` is missing. | Battle-tested on mobile; vorticity gives swirl. | Too fluid-like for dust if used as is: incompressible, swirly, dissipative. | Medium (borrow splat and advection). |
| N | **Sandspiel**, Max Bittker [S15] | Rust/WASM + WebGL | Falling-sand cellular automaton on a **300×300** grid of 32-bit cells (species, ra, rb, clock), uploaded zero-copy as an RGBA texture. Wind from Pavel's GPU fluid; WebGL→WASM readback was "the trickiest part". 60 fps at 300² on the author's machine. | Granular motion that is truly discrete. | Grid far too coarse for a full-screen pane; CPU-bound. | Low (idea only). |
| O | **OGL Flowmap**, Codrops 2019 [S14] | WebGL | 128² RG(B) velocity render target; mouse velocity stamped with `falloff` 0.3 and `dissipation` 0.98; image sampled at `uv += flow.xy * 0.05`. | The smallest useful velocity splat. | Distortion only, no mass. | Medium (velocity splat). |
| P | **Fluid X-ray reveal**, Codrops 2026 [S34] | Three.js WebGPU/TSL (+ WebGL branch) | Canvas mouse trail → ping-pong diffusion sim → mask between two scenes. | Current three.js idiom. | Diffuse, soft, fluid look. | Low–medium. |
| Q | **Mobile fog apps**: iFog, iSteam (iOS), Steamy Window Pro (Android), c. 2009 [S31] | Native | Blow into the microphone to fog, finger to wipe. | Shows how strong the "wipe the fog" impulse is (a T-Mobile ad featuring Steamy Window Pro doubled iFog's sales). | Tech undocumented. | Low. |
| R | **Journey sand**, John Edwards, GDC 2013 [S20]; Zucconi's reimplementation [S21] | Console | Sharpened mips, anisotropic masking, and **glitter**: a random (Gaussian) normal texture, `R = reflect(L, G)`, a threshold for rare grains, HDR > 1 for bloom. | The recipe for granular sparkle. | Sand, not dust; the slides sit behind the GDC Vault login. | High for glints. |

### 1.2 Notes

- **The genre's default "look" is the problem.** Every web wipe we found (C, D, E, F, P) renders the obscuring layer as *blur + lift + tint*. Dust differs in three ways. (i) It is mostly **sharp**: the background is barely blurred, only veiled. (ii) It is **speckled**: discrete grains, fibres and clumps at several scales. (iii) Its brightness **depends on the light** (glow when backlit, grey when flat-lit, reversal against sky or ground) [S16][S37]. A blur pipeline should therefore be used only for the *small-angle forward-scatter halo* (§2.1), never as the base look.
- **No-dotted-stroke precedent.** fog-window draws one *capsule quad per segment* (`aSeg = x0,y0,x1,y1`) and evaluates distance to the segment in the fragment shader, with parameters (radius, wipe, film) interpolated along the segment [S3]. That beats stamping dabs at a fixed spacing. Codrops' RainEffect and misty-window stamp discs [S2][S5].
- **The refill pattern is a solved problem.** Batman subtracts a constant from the height map each update [S9]. misty-window adds a constant [S5]. fog-window makes refill rate depend on neighbourhood density so cleared patches fill **from their edges** (`creep = 0.06 + 0.94·smoothstep(0.05, 0.6, max(neighbourAvg, f))`) and leaves "faint ghosts of earlier strokes" [S3]. That ghosting is the "softening yesterday's scribbles into memory" in our brief.
- **Studio work (Active Theory, Lusion, Bruno Simon):** a targeted search found no public case study of a wipe, dust or condensation mechanic **[searched, nothing found]**. Their reveal effects generally follow the flowmap/fluid pattern (O, M, P).

---

## 2. Rendering realistic dust on glass

### 2.1 Physical model: thin single-scattering layer (Dirty Glass)

Gu et al. [S16] model contamination as a thin scattering medium over smooth glass. They assume **single scattering** because "most of the contaminant layer is optically very thin, either because it is physically thin … or because its density is low (such as dust)". In their notation (μ = cos of the refracted zenith angle, T/F = Fresnel transmission/reflection, ω₀ = single-scatter albedo, p = Henyey–Greenstein phase function), the terms we need are below. The formulas were rebuilt from a text extraction that dropped some symbols. They match the standard Hanrahan–Krueger single-scattering forms the paper builds on, but check them against the PDF before implementing.

| Term | Meaning | Formula (from the paper) | What it does on screen |
|---|---|---|---|
| L_t(1) | Background light passing **straight through** | `e^(−τ/μᵢ) · T₁₂T₂₃ · L_bg` | Dims the scene. Sharp, *not* blurred. |
| L_t(2) | Light **scattered forward** through the layer | `T₁₂T₂₃ · μᵢ/(μᵢ − μₜ) · (e^(−τ/μᵢ) − e^(−τ/μₜ)) · ω₀ p(θ) · L_i` | **The backlit glow.** Brightest when the view looks near the sun (small scattering angle, strong HG lobe). |
| L_r(3) | Light **scattered back** toward the viewer (front-lit) | `T₁₂T₂₁ · μᵢ/(μᵢ + μᵣ) · (1 − e^(−τ(1/μᵢ + 1/μᵣ))) · ω₀ p(θ) · L_i` | **Bright, opaque-looking dust when sun hits the front.** A cleared stroke reads dark against it, as in the bus-stop photos. |
| L_r(4) | Scattering of light already mirror-reflected by the glass | see paper, Eq. 4 | Secondary; skip at first. |
| L_r(1,2) | Mirror reflection at the contaminant and glass surfaces | Fresnel | Sheen at grazing angles. |

Their parameters are **τ(x,y)** (a texture), **g** (HG), **ω₀** and **n₂**. They measured τ for about 30 real samples (household dust, powder, soil, fingerprints, water stripes, detergent) by casting a projector shadow through the glass onto a Lambertian board. They synthesised new dust layers by **image quilting** [S16]. The paper calls out the canonical effects: **contrast reversal** (dirt "looks darker against the sky on the top, while it looks brighter against the ground on the bottom"), glare from out-of-view light, and **much stronger visibility at grazing angles** [S16]. Blinn's 1982 dusty-surface model [S38] is the single-scattering ancestor; Gu et al. say their model subsumes it.

**Why this matches the brief's two lighting cases:**
- *Sun behind the pane:* the eye sees L_t(1) + L_t(2). Where τ is high, the HG forward lobe (g ≈ 0.65–0.75 for mineral dust at visible wavelengths [S39]) turns the dust into a **luminous veil** that brightens toward the sun's direction. MeteoSwiss notes that "a dirty windowpane lit by direct sun… greatly increases the glare" through forward scattering [S37]. When the pane is *not* sunlit, the dust only reflects the same weak light as the scene and disappears [S37]. **A clean stroke here reads as a dark, sharp window into the scene.**
- *Sun on the front:* L_r(3) dominates. With g > 0, back-scatter is weaker per unit τ, but the sun is far brighter than the background, so the dust reads **flat, bright and grey** and the stroke again reads **dark**. The reference photos show exactly this.

**Phase function (HG).** `p(θ) = (1 − g²) / (4π (1 + g² − 2g cosθ)^{3/2})`. NVIDIA's approximate-Mie work blends HG with Draine's function to fit the Mie forward peak [S40]. For dust, a **two-lobe HG** is a cheap equivalent: `mix(HG(g₁ = 0.8), HG(g₂ = −0.2), 0.85)`. It gives a sharp forward glow plus a little back-scatter for the front-lit case. The values are tuning starting points **[estimate]**.

**Shader sketch (per pixel) [estimate; not from a single source]:**

```
τ      = kτ · mass_render(uv)           // grain-thresholded mass, §2.2
Tdir   = exp(-τ / μ)                    // μ ≈ 1 for a frontal camera
scatT  = (1 - exp(-2τ)) * ω0            // thin-layer approximation, both lobes
cosθb  = dot(viewDir, sunDir_behind)    // backlit scattering angle
cosθf  = dot(-viewDir, sunDir_front)    // front-lit scattering angle
glow   = scatT * HG2(cosθb) * E_sun * sunVisibility * leafShadow(uv)
front  = scatT * HG2(cosθf) * E_sunFront * leafShadow(uv) + scatT * ω0 * E_sky / (4π)
halo   = scatT * smallAngleBlur(bg, uv)  // forward scatter of the *background* (bokeh smear)
col    = Tdir * bg(uv) + halo + glow + front
```

- `smallAngleBlur` is one `textureLod` on a mip chain of the background (as in Heartfelt [S1]) or a dual-filter bloom chain (as in fog-window's DOWN/UP shaders [S3]). Weight it by `scatT` so bright bokeh discs **bleed a soft halo** through dense dust but stay crisp through clear strokes. This is L_t(2) applied to the background radiance instead of the sun.
- `leafShadow(uv)` is the dappled light *on the dust layer*. Because dust is a scattering screen, the shadow is sharp on it; leaves near the pane cast crisp shadows.

### 2.2 Granular speckle, not fog

The failure mode is `alpha = mass`, which looks like a frosted filter. Real outdoor dust is **bimodal**: a fine near-continuous film (sub-pixel particles) plus discrete coarse grains, fibres and clumps whose number falls steeply with size **[general knowledge; exponent unverified]**. The recipe:

1. **Separate simulated mass from the visual grain.** Simulate mass `m` at about 1–1.5 CSS px per texel (fog-window uses 0.7× CSS on desktop [S3]; Batman shows low-frequency fields are fine when detail comes from textures [S9]).
2. **Bake a multi-scale "grain atlas"** offline (R8/RG8, 2048², tileable):
   - Channel R, *rank*: each grain gets a threshold value. Assign ranks by **blue-noise / void-and-cluster ordering** [S27][S28] so that at any coverage level the visible grains are evenly spread, like halftone dithering. Peters' free blue-noise textures and demofox's thresholding article are the references.
   - Draw grains as small stamps at three scales, say 1–2 px specks (many), 3–6 px clumps (fewer) and rare 10–30 px fibres or pollen (few, elongated), with counts roughly following a power law **[artistic choice]**.
   - Channel G: per-grain random normal or ID for glints (§2.4).
   - Break tiling with Quilez's "texture repetition" technique 3 (2 fetches plus a cheap index field) [S29].
3. **Render coverage by thresholding**: `grain = smoothstep(rank - w, rank + w, m · kGrain)`, `τ = m · kFilm + grain · kGrainτ`. Low m gives a **sparse speckle over a faint film**; high m gives a dense, matte crust. This is what makes a thin wipe edge look like "fewer grains" rather than "fainter fog".
4. **Add low-frequency structure from the authored initial state** (not from noise at render time). Seed m with domain-warped fBm [S41] for patchiness. Add vertical **rain trails** (thin, slightly wavy, *lower* m with *higher*-m rims, i.e. coffee-ring deposits [S32]). Add **old sleeve and palm arcs** (curved bands of lower m with smeared grain orientation). Dirty Glass's synthesis tool did the same, compositing dust (quilted) with water stripes limited to the top of the image [S16].
5. **Voronoi/Worley for clumps:** Quilez's voronoise [S41] gives a cheap clumpy modulation of coverage, more "settled particles" than Perlin gives.

**Resolution note:** speckle must sit at *device* pixels to look sharp, so grain thresholding happens in the full-resolution composite, not in the simulation. Clamp DPR to about 1.5–2 (fogged-glass defaults to 1.5 [S4]). Supersample grain alpha with `fwidth`-based smoothing to avoid shimmer when the light moves.

### 2.3 Thickness, normals and ridges

- Treat `m` as height: `h = m · kH`. Normals: `n = normalize(vec3(−∂h/∂x, −∂h/∂y, 1))` from a 3×3 Sobel at render time, or Heartfelt-style finite differences [S1].
- **Rim highlight:** ridges catch the sun on the side facing it, so `rim = saturate(dot(n.xy, sunDir.xy)) · ridgeMask`, scaled by front lighting. When backlit, ridges are simply *thicker*, so they read brighter (more forward scatter) and more opaque. Both behaviours fall out of τ.
- **Dust-on-dust shadows:** march 2–4 taps of h toward the projected sun direction (a mini height-field shadow). Use it only on the front-lit term **[estimate]**.
- **Blend detail normals** onto stroke rims with Reoriented Normal Mapping, as Batman does for snow [S9].
- **Wet dust:** darken with Lagarde's `factor = lerp(1, 0.2, porosity)` and `diffuse_wet = diffuse · lerp(1, factor, wetLevel)` [S30]. The physics is total internal reflection in the water film raising absorption (Lekner & Dorf 1988 [S42]). Also **lower scattering**: water fills the voids between grains, which removes index contrast, so lower ω₀ and τ_scat when wet. Wet dust goes darker and more see-through, then turns bright and opaque again as it dries.

### 2.4 Light interaction details that sell "real"

- **Glints:** for grains whose rank is below a tiny threshold, use a random normal G from the atlas: `R = reflect(-sunDir, G)`, `glint = pow(saturate(dot(R, viewDir)), 200) · HDR` with values above 1, then bloom [S21]. Edwards' Journey notes: glitter should be **rare and very bright**, and it is added *on top* [S20][S21]. Because R depends on the light direction, glints drift smoothly as the sun or leaves move instead of flickering [S21].
- **Grazing-angle boost:** the camera is frontal, but tilting the pane a few degrees, or tracking device orientation, brings in Fresnel and the `1/μ` path-length growth that make dust "pop" [S16].
- **Halo around bokeh:** handled by the `halo` term; this is why backlit dusty glass looks *luminous* rather than grey.
- **Never blown out:** the brief wants a soft sun. Use ACES-style or AgX tone mapping and cap the HG peak through `E_sun`. Bloom only HDR glints and the sun disc **[design choice]**.

### 2.5 Reading the reference photos

- **Bus-stop dust in sun** (front-lit): bright matte grey-beige crust, finger strokes **dark and sharp**, fine grain visible at stroke edges, faint rims. This is L_r(3) dominant.
- **Car window, backlit:** dust **glows**, strongest toward the sun; strokes are dark windows; tiny bright specks (glints) and fibres. This is L_t(2) dominant plus the HG lobe.
- **Ribbed panel:** slatted light means the leaf-shadow and slat masks modulate E_sun on the dust. The ribs refract the background (a normal map on the glass), which is outside this report's scope.

---

## 3. Stroke simulation

### 3.1 Candidate approaches compared

Assumed sim grid: 1152×648 (0.6× a 1920×1080 CSS viewport), about 746k texels; RGBA16F = 6 MB per buffer **[estimate]**.

| | Approach | How it works | What it looks like | Per-frame cost [estimate] | Good for | Weak at |
|---|---|---|---|---|---|---|
| (a) | **Density texture + brush stamping** (erase core, deposit rim) | Instanced capsule per segment; MAX-blend wipe and additive deposit targets; one sim pass combines them (fog-window pattern [S3]). | Crisp clear path; rim from an analytic ring. Looks good for one pass; repeated passes over the same rim keep *adding* mass unless rims are tied to removal. | 1 event pass (only the stroke's bounding quads) + 1 full sim pass ≈ 0.1–0.4 ms desktop. | Finger strokes, MVP. | Mass not conserved; no smear; rims ignore how much dust was really there. |
| (b) | **Height/mass field with conservative transport** | Removed mass moves to the nearest non-brushed texels (Sumner [S11] / Persson [S12]), biased forward along the stroke direction (bulldozing), then 1–4 **angle-of-repose relaxation** iterations. | Physically motivated ridges: thick where the dust was thick, none on a clean pane; small piles at stroke ends. | Distance-to-stroke is analytic, so no Jump Flooding is needed: rims *gather* from the nearest centre-line point. Relax iterations ≈ 0.05–0.1 ms each on dirty tiles. | **Finger ridges, tactility.** | WebGL2 has no scatter writes; must use gather. Forward "load" carrying needs a reduction. |
| (c) | **Advection by a velocity field** (Stam [S43]; GPU Gems 38 [S18]) | Splat brush velocity into an RG16F field; semi-Lagrangian advect mass (MacCormack for sharpness [S19]). Optional vorticity for swirl [S17]. IMPaSTo velocity `½V_b − c∇p` avoids the pressure solve [S13]. | Smears, swirls, redistributes. With advected grain UVs [S33], grains streak along the smear. | V at 1/4 res (≈ 0.5 MB) + 1–2 mass advection passes ≈ 0.2–0.5 ms; skip entirely when no palm is active. | **Palm and sleeve swipes.** | Semi-Lagrangian is not mass-conserving and blurs; MacCormack can overshoot (clamp it). |
| (d) | **GPU particles** (grains as particles, splatted to density) | 0.5–2M grains in float textures (WebGL2 GPGPU) or storage buffers (WebGPU compute); the brush pushes them; splat to density each frame. Falling-sand CA as a variant (Sandspiel [S15]). | The most "real" for grains being pushed, but piling needs a density constraint (otherwise particles overlap and no ridge forms). | 1M particles: update ≈ 0.5–1 ms, splat ≈ 1–3 ms desktop; heavy on mobile. | Hero close-ups; kicked-up dust motes. | Ridges need extra physics; cost; mobile. |
| (e) | **Paint models** (IMPaSTo [S13]; Krita smear/dull [S44]) | Bidirectional brush↔surface transfer; brush "load" picked up and redeposited; smudge length decays with distance. | Sleeve and palm that **pick up dust and leave it further along**, the "dragged dirty cloth" look. | Small: one extra pass inside the brush footprint plus a per-pointer load. | Palm pickup/redeposit; finger leaving a dirty tail. | Viscous-paint heuristics need tuning for dry granular material. |

### 3.2 Brush footprints

**Finger (pen, mouse, single touch).** A capsule with radius R from contact size, or a fixed 6–10 CSS px for mouse **[design]**. Core removal per pass `k = 1 − exp(−rate · p_eff · Δt_dwell)`, so a quick light stroke leaves a faint film and a slow or pressed one clears to glass. Edge: `smoothstep(R, 1.1R, d)` with the radius **jittered by value noise (±8%)** so the edge is ragged at grain scale [S3]. Inside the core, write a faint **finger-ridge streak** (stripes parallel to the stroke, keyed on the across-stroke coordinate, as fog-window does) plus an "oil" channel that makes resettling dust stick in coarser grains there [S3].

**Rim (ridge).** A Gaussian ring at about 1.15–1.3R with width about 0.12R (fog-window: `exp(−((d − 1.18R)/(0.12R + 0.7))²)` [S3]). To **conserve mass** without scatter writes, each rim fragment samples the current mass at the nearest centre-line point `c(t)` and deposits `k · m(c) · (coreArea / ringArea) · conservedFraction`. Persson's "Poisson ratio" variant drops some material (compression) [S12]. Then **relax** steep slopes (Sumner/Persson rule: move `roughness · avg Δh / n` toward lower neighbours where the slope exceeds the angle of repose [S11][S12]) for 1–4 iterations on the stroke's dirty tiles (IMPaSTo tiles 64×64 [S13]). Add a **forward bias** so more material lands ahead of the motion and at the lift point. That gives the little pile where the finger stopped.

**Palm or sleeve (broad).** Ellipse about 40–90 CSS px across, long axis across the motion. Write `V = 0.5 · V_brush` into the velocity field inside a soft footprint, plus `−c∇p` (penetration gradient) so dust squishes out sideways [S13]. The palm **picks up** a fraction of the dust under it (load += 0.1·m, IMPaSTo XFER_FRACTION 0.1 [S13]) and **redeposits** it further along with decaying strength (Krita smudge length [S44]). The result is arcs that thin in the middle and thicken at the ends and edges, the old smear arcs from the brief. Velocity dissipates in about 0.2–0.5 s **[design]**. Optional low vorticity confinement for a little swirl (Pavel uses CURL = 30 [S17]; dust needs far less).

### 3.3 Pressure, dwell and input plumbing

- **Pointer Events everywhere.** Set `touch-action: none` on the canvas. In `pointermove`, iterate `e.getCoalescedEvents()` (Chrome; Safari from 18.2 [S26]; secure context only [S26-mdn]) to recover every hardware sample. Interpolate with Catmull-Rom between samples, emit one capsule per sub-segment, and carry start and end radius and pressure per segment so parameters vary smoothly along it [S3].
- **Pressure:** `e.pressure` is real for pens. For mice and devices without pressure it is **0.5 while a button is down, 0 otherwise** [S22]. For fingers on iOS there is no reliable pressure. Older iOS exposed `Touch.force` on 3D-Touch iPhones only, and the iPad has none without a Pencil **[current state unverified]** [S24].
- **Effective pressure** `p_eff = clamp(pen ? pressure : simulated)`, where *simulated* rises with **dwell** (time spent within a small radius) and **slowness** (low speed). perfect-freehand's `simulatePressure` derives pressure from point spacing and velocity [S25]. The brief's wish that "the longer, or harder… the more the photorealism shows" maps onto dwell → k.
- **Contact size:** `e.width/e.height` (CSS px) give contact geometry where hardware reports it, and **default to 1** otherwise [S23]. Treat `max(w, h) > ~35 px` as a palm **[threshold unverified; needs device testing]**. Fallbacks for palm mode: **three or more simultaneous touches**, a **two-finger drag**, or a **Shift / right-button** drag on desktop (mv_screen_fog uses Shift [S6]).
- **Prediction:** `getPredictedEvents()` (Chrome) can hide one frame of latency. Optional.

### 3.4 Resettling (impermanence)

- **Deposition:** each sim step adds `Δm = rate · dt · exposure(uv) · (1 + 0.5·noise(uv, t·slow))`, where *exposure* is lower under the canopy and higher at the top. A slowly drifting noise makes it arrive in gusts. Batman's equivalent is a constant subtraction per update [S9]. Keep the rate low and adjustable from a side panel (the user said "not that fast").
- **New dust is fresh:** store a **deposit age** channel. Fresh deposit uses *only the fine film and the smallest grain scale*, so old strokes soften to a ghost before coarse grains return. Over oily finger paths, nucleate coarser grains (fog-window's residue → coarse beads [S3]).
- **Edges first:** make deposition faster next to dense dust (fog-window's `creep` term [S3]). Add a very weak diffusion of `m` (never of grain rank) so ridges slump over minutes.

### 3.5 Rain wash

1. **Drops:** a CPU list (hundreds to a few thousand). Each drop stays **pinned until heavy enough** (contact-angle hysteresis), then slides stick-slip, merges, sweeps material and leaves residual beads. Port the behaviour of fog-window's `drops.js` [S3] or Codrops' `raindrops.js` [S2] in your own code (neither licence permits copying as-is).
2. **Drop height field:** splat drops each frame into an RG16F screen-resolution target with additive blending (fog-window `t.height` [S3]). Normals from it refract the background (Codrops's colour-encoded offsets [S2], Heartfelt's finite-difference normals [S1]).
3. **Interaction with dust:** a moving drop **removes** mass under its footprint into its own "load" and **deposits it at its edges and stops**. Its trail first goes *wet* (W channel → dark, transparent dust per Lagarde [S30]). On drying (sigmoid over about 30–90 s [S30]), the trail becomes **cleaner centre + dirty rims**, the coffee-ring effect [S32]. These become the authored "old rain trails" of the next cycle.
4. **The full wash:** ramp rain intensity. The film channel W rises everywhere, so dust darkens and turns transparent, and sheet flow advects m down the gravity direction with an upwind conservative flux (fog-window's thin-film drainage [S3]; IMPaSTo-style flux [S13]). Most mass drains off the bottom edge. As the pane dries, leftover mass forms **vertical streaks and drip-end rings**. Then deposition resumes.
5. **Cheap cleared-glass look during rain:** Heartfelt's trick of lowering the mip level along trails [S1] is the right *visual* for wet glass (slight blur from the water film), which is different from dust.

---

## 4. Recommended approach

**Hybrid of (a) + (b) + (c) + (e), with (d) only as later polish.**

### 4.1 Buffers (WebGL2 baseline)

| Name | Format | Resolution | Contents |
|---|---|---|---|
| `state0` ping-pong | RGBA16F | 0.6–0.7× CSS px desktop, 0.5× mobile; cap ~900k / ~300k texels (fog-window caps [S3]) | R = dust mass m · G = wetness W · B = oil/residue · A = deposit age |
| `state1` ping-pong | RGBA16F | same | RG = advected grain-UV offset (for smears, Neyret [S33]) · B = streak coordinate · A = rim/ridge marker for shading |
| `events` | 2× RGBA16F, MAX + ADD blend | same | Cleared each frame; instanced capsule and ellipse quads write wipe/k, rim deposit, velocity impulse, residue |
| `vel` ping-pong | RG16F | 1/4 of state | Palm velocity field; only ticked while a palm is active or V is non-zero |
| `drops` | RG16F | screen × DPR | Drop height field for refraction |
| `bgMips` | RGBA16F/8 | half screen + mips | Scene behind the glass, for the forward-scatter halo |
| `grainAtlas` | RGBA8 (static) | 2048² | R = blue-noise rank · G = grain ID/normal · B = scale class |

- Use 16F for every target that blends. iOS has lacked EXT_float_blend for 32F [S35]. EXT_color_buffer_float is available from iOS 15 [S35]. If linear filtering of half floats is missing, fall back to manual bilinear as Pavel does [S17].

### 4.2 Per-frame passes

1. **Input → segments (CPU):** coalesced events → spline → capsule instances with radius, k, rim and type (finger, palm, drop).
2. **Event pass:** draw only the segment quads (tiny). Target 0 uses MAX (wipe k, wetness). Target 1 uses ADD (rim deposit gathered from the nearest centre-line point, residue, velocity impulse) [S3].
3. **Velocity pass** (palm only): add impulse, dissipate, optional weak vorticity. **No pressure solve** (IMPaSTo-style velocity [S13]).
4. **Sim pass** (full or dirty tiles): `m ← m(1 − wipe) + rimDeposit`, then advect m and the grain-UV offset by V (semi-Lagrangian + clamped MacCormack [S19]); add resettling; dry W; drain film down gravity [S3].
5. **Relax pass** × 1–4 (dirty tiles only): angle-of-repose slumping of m [S11][S12].
6. **Readback** (optional, async, 1/4 res, every few frames): feeds the CPU drop sim and per-pointer load [S3].
7. **Composite (full res):** background (sharp) + grain-thresholded τ + Dirty-Glass terms (transmit, HG forward glow, front back-scatter, halo from `bgMips`) + leaf shadows + ridge normals and rim light + glints + drops' refraction + tone map + light bloom.

**Budget [estimate]:** events about 0.05 ms; sim about 0.2–0.4 ms; relax about 0.1–0.3 ms; velocity about 0.1 ms when active; composite about 1–2 ms at 1.5× DPR (it dominates). That sits within a mobile 16 ms budget alongside a foliage/bokeh background, but **must be measured** on an iPhone and a mid-range Android early.

### 4.3 Build order (to de-risk the look first)

1. **Static look study:** authored m (fBm + rain trails + smear arcs), grain atlas, Dirty-Glass composite, two-lobe HG, a placeholder photo background with a sun position. *Goal: someone says "that's dust" before any interaction exists.*
2. **Finger strokes:** approach (a) with the gather-rim from (b), dwell-based k, coalesced events.
3. **Relaxation and resettling.**
4. **Palm smear:** (c) + (e).
5. **Rain wash.**
6. **Polish:** glints, kicked-up dust motes as a few thousand GPU particles (d), WebGPU path.

---

## 5. Open risks

1. **The "fog" trap.** If grain thresholding, the HG glow and the sharp background are not all right, the result reads as a frosted-glass filter. Mitigate by doing the static look study first and comparing side by side against the user's reference photos.
2. **Finger pressure on iOS is effectively absent [unverified for iOS 26].** The "press harder" fantasy depends on dwell and speed heuristics. Test on real devices.
3. **Palm detection.** `width/height` reporting varies by device; iOS finger contact radius is uncertain [S23][S24]. A fallback gesture is required, and discoverability conflicts with "no instructions".
4. **Mass conservation without scatter writes.** The gather-rim is an approximation. Repeated scrubbing can grow rims unless deposits are tied to the mass actually removed. Forward "load" carrying needs a GPU reduction or async readback with a few frames of latency.
5. **Semi-Lagrangian blur.** Smears may wash grain detail into mush. This is why grain lives in a static atlas indexed by an advected offset, not in the advected mass. Neyret-style regeneration [S33] is needed when offsets distort too far.
6. **Speckle aliasing and shimmer** at DPR 1–3 and when leaf shadows move. Needs filtered thresholding (`fwidth`) and grain sizes of at least about 1 device px.
7. **Mobile GPU bandwidth.** Several full-screen RGBA16F passes plus a heavy composite and a live foliage background. Plan dirty-tile updates (IMPaSTo 64×64 tiles [S13], Persson's "active areas" [S12]) and a quality tier.
8. **Platform features.** EXT_color_buffer_float (iOS ≥ 15) and half-float linear filtering are required; 32F blending is unavailable on iOS [S35]. WebGPU only on Safari 26 / iOS 26+ [S36].
9. **Licensing.** Heartfelt defaults to CC BY-NC-SA (Shadertoy default) [S1-note]; the port found is GPL-3.0. Codrops RainEffect has a custom no-redistribution licence [S2]. fog-window and fogged-glass have **no licence**, so all rights are reserved. **Study the techniques; write our own code.**
10. **Physical parameters are only loosely grounded.** g ≈ 0.65–0.75 is from atmospheric mineral dust [S39], not settled dust on glass. Dirty Glass measured g per sample, but we could not extract their table (the PDF was only partly downloaded). Plan to tune by eye against the photos.
11. **PowerWash's real technique is unknown** [S8]. Do not cite it as a technical precedent.

---

## 6. Sources

Primary sources come first in each entry. "Verified" means the code or text was read; otherwise the entry describes what was available.

- **[S1]** BigWings (Martijn Steinrucken), *Heartfelt*, Shadertoy `ltffzl` (2017): https://www.shadertoy.com/view/ltffzl (403 to our fetcher). Code verified via the GPL-3.0 port in y4my4my4m/kde-shader-wallpaper, `package/contents/ui/Shaders/Heartfelt.frag` (`maxBlur = mix(3., 6., rainAmount)`, `minBlur = 2.`, `focus = mix(maxBlur − c.y, minBlur, S(.1,.2,c.x))`, `textureLod(iChannel0, UV+n, focus)`): https://github.com/y4my4my4m/kde-shader-wallpaper. Also docs.rs par-term rain.glsl: https://docs.rs/crate/par-term/0.30.2/source/shaders/rain.glsl. **[S1-note]** Shadertoy default licence CC BY-NC-SA 3.0, per the Godot port: https://godotshaders.com/shader/rainier-mood/
- **[S2]** Lucas Bebber, *Rain & Water Effect Experiments*, Codrops, 2015-11-04: https://tympanus.net/codrops/2015/11/04/rain-water-effect-experiments/ ; code read: https://github.com/codrops/RainEffect (`src/shaders/water.frag`, `src/raindrops.js`)
- **[S3]** Ralphbupt, *fog-window* (WebGL2), created 2026-11-28, no licence: https://github.com/Ralphbupt/fog-window. Read: `src/renderer.js` (target setup, 0.7/0.5 scale, 900k/300k caps, RGBA16F/RG16F), `src/shaders.js` (SEG_PROFILE, SIM_FS), `src/drops.js`
- **[S4]** JuPicker, *fogged-glass*, created 2026-10-12: https://github.com/JuPicker/fogged-glass (README only)
- **[S5]** Ole Friis, *misty-window*: https://github.com/olefriis/misty-window
- **[S6]** waffvil, *mv_screen_fog*: https://github.com/waffvil/mv_screen_fog
- **[S7]** Shadertoy Unofficial, *Special Shadertoy features*: https://shadertoyunofficial.wordpress.com/2016/07/20/special-shadertoy-features/
- **[S8]** PowerWash Simulator design and dirt layers: 80.lv, https://80.lv/articles/level-design-of-powerwash-simulator ; Xbox Wire on PWS2, https://news.xbox.com/en-us/2025/10/23/powerwash-simulator-2-how-futurlab-built-a-sparking-sequel/ ; third-party technique reconstructions (unverified as FuturLab's): https://www.therookies.co/projects/86531 , https://www.fab.com/listings/fbfc0b07-a110-4652-9021-b1cc32dbeb44
- **[S9]** Colin Barré-Brisebois, *Deformable Snow Rendering in Batman: Arkham Origins*, GDC 2014: slides https://www.slideshare.net/colinbb/gdc2014-deformable-snow-rendering-in-batman-arkham-origins ; vault https://www.gdcvault.com/play/1020177/Deformable-Snow-Rendering-in-Batman
- **[S10]** Paolo Surricchio interview on GoW Ragnarök snow (GDC 2023): https://80.lv/articles/santa-monica-s-senior-programmer-on-how-god-of-war-ragnar-k-s-snow-system-was-made ; McAuley GDC23 deck: https://sms.playstation.com/media/documents/GOWR_Stephen_Mcauley_RenderingGOWR_GDC23.pdf
- **[S11]** Sumner, O'Brien, Hodgins, *Animating Sand, Mud, and Snow*, Computer Graphics Forum 18(1), 1999: https://escholarship.org/uc/item/9c74f83h ; https://diglib.eg.org/xmlui/handle/10.2312/8530
- **[S12]** Jesper Persson, *Volume-Preserving Deformation of Terrain in Real-Time*, MSc thesis, Linköping 2019 (read in full): https://www.diva-portal.org/smash/get/diva2:1333403/FULLTEXT01.pdf
- **[S13]** Baxter, Wendt, Lin, *IMPaSTo: A Realistic, Interactive Model for Paint*, NPAR 2004: https://gamma.cs.unc.edu/IMPASTO/ ; HTML copy read: https://math.vu.nl/~eliens/demo/local/documents/impasto.htm
- **[S14]** Nathan Gitter, *Mouse Flowmap Deformation with OGL*, Codrops 2019: https://tympanus.net/codrops/2019/09/25/mouse-flowmap-deformation-with-ogl/
- **[S15]** Max Bittker, *Making Sandspiel*: https://maxbittker.com/making-sandspiel ; https://github.com/MaxBittker/sandspiel
- **[S16]** Gu, Ramamoorthi, Belhumeur, Nayar, *Dirty Glass: Rendering Contamination on Transparent Surfaces*, EGSR 2007 (equations and §3, §4 and §5 text extracted from a partial PDF download): https://www.cs.columbia.edu/CAVE/publications/pdfs/Gu_EGSR07.pdf ; project https://cave.cs.columbia.edu/projects/categories/project?cid=Physics-Based+Vision&pid=Dirty+Glass+Contamination+on+Transparent+Surfaces
- **[S17]** Pavel Dobryakov, *WebGL-Fluid-Simulation* (MIT), `script.js` read (config, formats, step()): https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
- **[S18]** Mark Harris, *Fast Fluid Dynamics Simulation on the GPU*, GPU Gems ch. 38: https://developer.nvidia.com/gpugems/gpugems/part-vi-beyond-triangles/chapter-38-fast-fluid-dynamics-simulation-gpu
- **[S19]** Selle, Fedkiw, Kim, Liu, Rossignac, *An Unconditionally Stable MacCormack Method*, J. Sci. Comput. 35, 2008: https://yingjie.math.gatech.edu/publications/SFKLR.pdf
- **[S20]** John Edwards, *Sand Rendering in Journey*, GDC 2013 (vault login; summaries used): https://gdcvault.com/play/1017742/Sand-Rendering-in ; Polycount summary https://polycount.com/discussion/125544/the-technical-art-behind-journey
- **[S21]** Alan Zucconi, *A Journey Into Journey's Sand Shader*, part 5 (glitter): https://www.alanzucconi.com/2019/10/08/journey-sand-shader-5/
- **[S22]** MDN, `PointerEvent.pressure`: https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/pressure
- **[S23]** MDN, `PointerEvent.width`: https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/width ; W3C Pointer Events 3: https://www.w3.org/TR/2026/CRD-pointerevents3-20260121
- **[S24]** iOS touch force and radius notes (older, partly anecdotal): https://developer.apple.com/forums/thread/31124 ; https://github.com/shuding/apple-pencil-safari-api-test ; WebKit bug https://bugs.webkit.org/show_bug.cgi?id=180195
- **[S25]** Steve Ruiz, *perfect-freehand*: https://github.com/steveruizok/perfect-freehand
- **[S26]** caniuse `getCoalescedEvents` (Safari 18.2+): https://caniuse.com/mdn-api_pointerevent_getcoalescedevents ; WebKit bug https://bugs.webkit.org/show_bug.cgi?id=276832 ; **[S26-mdn]** https://developer.mozilla.org/en-US/docs/Web/API/PointerEvent/getCoalescedEvents
- **[S27]** Christoph Peters, *Free blue noise textures*: https://momentsingraphics.de/BlueNoise.html
- **[S28]** Alan Wolfe (demofox), *Generating Blue Noise Textures With Void And Cluster* and *Thresholding Modern Blue Noise Textures*: https://blog.demofox.org/2019/06/25/generating-blue-noise-textures-with-void-and-cluster/ ; https://blog.demofox.org/2025/05/
- **[S29]** Inigo Quilez, *Texture repetition*: https://iquilezles.org/articles/texturerepetition/
- **[S30]** Sébastien Lagarde, *Water drop 3b – Physically based wet surfaces*: https://seblagarde.wordpress.com/2013/04/14/water-drop-3b-physically-based-wet-surfaces/
- **[S31]** Mobile fog apps: AppleInsider 2009, https://appleinsider.com/articles/09/10/23/t_mobile_u_s_ad_inadvertently_boosts_sales_of_iphone_app ; Cult of Mac on iSteam, https://www.cultofmac.com/news/steam-up-your-iphotos-with-isteam
- **[S32]** Deegan et al., *Capillary flow as the cause of ring stains from dried liquid drops*, Nature 389, 827 (1997): https://www.nature.com/articles/39827
- **[S33]** Fabrice Neyret, *Advected Textures*, SCA 2003: https://diglib.eg.org/items/c4bf80cc-23f0-4107-958d-e03c0b9c8ac4/full
- **[S34]** Codrops, *Building a Dual-Scene Fluid X-Ray Reveal Effect in Three.js* (2026): https://tympanus.net/codrops/2026/03/23/building-a-dual-scene-fluid-x-ray-reveal-effect-in-three-js/
- **[S35]** WebKit bug 247240 (missing EXT_float_blend / EXT_color_buffer_float on iOS): https://bugs.webkit.org/show_bug.cgi?id=247240 ; caniuse EXT_color_buffer_float: https://caniuse.com/wf-ext-color-buffer-float ; MDN EXT_float_blend: https://developer.mozilla.org/docs/Web/API/EXT_float_blend
- **[S36]** web.dev, *WebGPU is now supported in major browsers*: https://web.dev/blog/webgpu-supported-major-browsers ; WebKit bug 299237 (requires iOS 26 / macOS Tahoe): https://bugs.webkit.org/show_bug.cgi?id=299237
- **[S37]** MeteoSwiss, *It's all about scattering*: https://www.meteoswiss.admin.ch/weather/weather-and-climate-from-a-to-z/casting-shadows-in-the-atmosphere.html ; Otago Daily Times, sunstrike: https://www.pressreader.com/new-zealand/otago-daily-times/20190215/282364040942231
- **[S38]** James F. Blinn, *Light Reflection Functions for Simulation of Clouds and Dusty Surfaces*, SIGGRAPH 1982: https://www.microsoft.com/en-us/research/publication/light-reflection-function-for-simulation-of-clouds-and-dusty-surfaces/
- **[S39]** Mineral-dust asymmetry parameter ≈ 0.65–0.75 at 520–550 nm: NASA NTRS https://ntrs.nasa.gov/api/citations/20120010401/downloads/20120010401.pdf ; EGUsphere preprint https://egusphere.copernicus.org/preprints/2024/egusphere-2024-701/egusphere-2024-701.pdf (values from search abstracts; preprints)
- **[S40]** NVIDIA, *An Approximate Mie Scattering Function for Fog and Cloud Rendering* (HG + Draine blend): https://research.nvidia.com/labs/rtr/approximate-mie/publications/approximate-mie.pdf
- **[S41]** Inigo Quilez, *Domain warping*: https://iquilezles.org/articles/warp ; *Voronoise*: https://iquilezles.org/articles/voronoise/
- **[S42]** Lekner & Dorf, *Why some things are darker when wet*, Applied Optics 27(7), 1988: https://opg.optica.org/abstract.cfm?URI=ao-27-7-1278
- **[S43]** Jos Stam, *Stable Fluids*, SIGGRAPH 1999: https://pages.cs.wisc.edu/~chaol/data/cs777/stam-stable_fluids.pdf
- **[S44]** Krita manual, *Color Smudge brush engine*: https://docs.krita.org/en/reference_manual/brushes/brush_engines/color_smudge_engine.html
- Additional context (not cited above): Zirr & Kaplanyan, *Real-time Rendering of Procedural Multiscale Materials* (glints), I3D 2016, https://research.nvidia.com/publication/2016-02_real-time-rendering-procedural-multiscale-materials ; Hsu & Wong, *Simulating Dust Accumulation*, IEEE CG&A 1995, https://ttwong12.github.io/papers/dust/dust.pdf ; Zhu et al., *Shallow Sand Equations*, TVCG 2019, https://api.openalex.org/works/doi:10.1109%2FTVCG.2019.2944172 ; Unreal bloom dirt mask docs, https://dev.epicgames.com/documentation/en-us/unreal-engine/bloom-in-unreal-engine

### Could not verify

- FuturLab's actual PowerWash dirt implementation.
- God of War Ragnarök snow buffer formats (the GDC talk itself was not reachable).
- Journey slides (GDC Vault login); used Zucconi and Polycount summaries.
- Measured g / ω₀ table from Dirty Glass (the PDF was only partly downloaded; the model equations and the §5 setup were extracted).
- Current iOS finger pressure and contact radius behaviour.
- Studio (Active Theory / Lusion / Bruno Simon) dust or wipe work: none found.
