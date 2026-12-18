# 04: Diffuser blur, real-time frosted glass, and leaf silhouettes

Research spike for **Dusty Glass**, Stage 1 (plant silhouettes behind a dusty pane in soft daylight). Dates: 2026-12-17 to 18. No app code was written.

Tags: **[V]** means verified against the source named. **[I]** means my own derivation or inference, with the working shown. **[U]** means unverified (a secondary source, anecdotal, or the page could not be fetched). Numbers in square brackets such as [S3] refer to **Sources** at the end.

---

## Summary

1. **The blur in the reference photos is a diffuser blur, not depth of field, and it has a simple model.** A scattering layer at the glass spreads each ray over a cone of angles. An object point a distance `d` behind the layer is therefore smeared over a disc of radius about `d·tan θ`. In other words, the PSF is the layer's angular scattering profile projected onto the object plane [S1][S2]. Zhou, Cossairt and Nayar ("Depth from Diffusion", CVPR 2010) state that diffusion blur grows with the object-to-diffuser distance and that it behaves like defocus, with the **scatter angle acting as the effective aperture** [S2] [V for the claim; the exact equation is U because the PDF would not download]. A leaf touching the pane is sharp, apart from the pane-thickness offset. A leaf 20 cm back turns into a glow.
2. **A Henyey–Greenstein (HG) lobe projects to a heavy-tailed "Poisson/Cauchy" kernel, not a Gaussian [I].** For small angles, `p(θ) ∝ ((1−g)² + gθ²)^(−3/2)`. On a plane at distance d this becomes the 2D Poisson kernel with scale `r₀ = d·(1−g)/√g`. That long tail is the "soft glow" that frosted-glass photos show around bright gaps. It can be approximated cheaply with **two Gaussian blurs: a core plus a wide tail.**
3. **Ballistic mix.** Dirty Glass (Gu et al., EGSR 2007) splits transmission into an attenuated, unscattered term `e^(−τ/μ)·…·L` and a scattered term `(1−e^(−τ…))·ω₀·p_HG·…` [S1] [V]. For our image: `I = e^(−τ)·Sharp + (1−e^(−τ))·ω₀·Blur_d(τ) + veil`. Thin dust (τ ≈ 0.1–0.5) gives sharp plus haze. Thick dust (τ ≥ 2–3, with e^(−τ) ≤ 0.14) gives blur only, which is the frosted look. Gu et al. measured **g = 0.99 (clean), 0.94 (fingerprints), 0.86 (soap), 0.83 (detergent dust), 0.78 (sand)** [S1] [V]. Those values imply blur half-widths of about 0.4° to 11°.
4. **The real-time recipe is well established.** DOOM (2016) blurs a downscaled chain of the scene (down to about 40 px), then each glass pixel picks the **two chain levels nearest its "blurriness" and lerps them**, with blurriness painted by decals [S5] [V, secondary: Courrèges's frame study]. Heartfelt does the same with `textureLod`. three.js r187 ships every piece we need: `texture().level()`, `.blur()`, `textureBicubicLevel`, `viewportMipTexture`, `gaussianBlur` (with a `premultipliedAlpha` option), `boxBlur`, `hashBlur` and `depthAwareBlur` [S9–S12] [V, read from the r187 tag]. The `webgpu_backdrop_area` example even uses `hashBlur` with an amount driven by **depth distance behind the surface**, which is our exact idea in miniature [S13] [V].
5. **Recommendation for 3–5 leaf layers with per-pixel dust:** pack each layer's **coverage (alpha) into one channel of an RGBA16F target** (four layers per texture). Build one **Gaussian-like pyramid** from it (dual-filter or 13-tap downsample, about 7 levels). In the composite, compute σ in pixels from `d_i·tan θ(τ(x))` for each layer and sample that layer's channel at `lod = log2(σ/σ₀)` with bicubic level filtering. Composite back to front over a pre-blurred sky plate, then mix with the sharp (LOD 0) composite by `e^(−τ)`. Because the leaves are **real separate layers**, there is no disocclusion problem. Halos are avoided by blurring **premultiplied** coverage and colour [S14]. The cost is roughly one pyramid build plus 2 × (layers) taps per pixel.
6. **Leaves.** No CC0 monstera, palm or banana atlases exist on Poly Haven or ambientCG [V]. Poly Haven does have CC0 3D plants that render to excellent silhouettes: **jacaranda_tree** (bipinnate, so it reads as rain tree or tamarind), **pachira_aquatica_01** (palmate, tropical), **fern_02** (pinnate fronds), **calathea_orbifolia_01**, **anthurium_botany_01** and **island_tree_01–03** [S20] [V]. **Fastest path:** procedural 2D SDF or vector silhouettes for monstera, palm and banana (blur forgives everything except the contact layer), plus orthographic alpha renders of the Poly Haven models for compound leaves. **Best later path:** shoot real leaves on a light table (as recommended in 02), and use CC0 photos found through Openverse (wordpress.org/photos and rawpixel CC0 monstera) for reference and tracing [S23].
7. **Wind in 2D layers** reuses 02's model (GPU Gems 3 ch. 6 and ch. 16): parent→child pivot rotations, a gust envelope with attack and release, a travelling-wave phase along shared stems, and, specific to this scene, **foreshortening (width squash) as the out-of-plane flutter cue** [S26][S27].
8. **Critique of the brief's "bokeh".** A diffuser has no aperture edge, so it makes **no bokeh discs**. Its blur is smooth and heavy-tailed. Disc bokeh appears only where the camera sees *through clear glass* with lens defocus [I]. Behind frost, the "bokeh of the branch silhouette" should be the diffuser glow.

---

## 1. Physics: the image through a thin scattering layer

### 1.1 Geometry of the PSF

Take the dust or frost as a thin layer on the pane at z = 0, with an object (a leaf) at distance d behind it. The camera focuses on the layer. Each point x on the layer sends toward the camera a mix of light that arrived from directions ω, weighted by the layer's phase function p(ω→camera). Light that arrived at angle θ from the view ray left the object plane at `x + d·tan θ`. So:

```
Blur_d(x) = ∫ L_obj(x + d·tanθ·φ̂) · p(θ) dω          (shift-invariant over small patches)
PSF_d(r)  = p(θ = atan(r/d)) · cos³θ / d²             (projecting solid angle onto the plane)
```

This is the same image formation as lens defocus, with the scatter cone in place of the lens aperture. That is Zhou et al.'s depth-from-diffusion result: "diffusion blur size scales with the object-to-diffuser distance", and the diffuser acts as a convolution like defocus, with the scatter angle setting the effective aperture [S2] [V for the claim via the abstract and search snippets; the exact equation is U]. Gu et al. saw the same thing in their measurement rig: the shadow map "usually is blurry, especially when the board is far from the glass" [S1] [V].

Consequences:
- **Contact leaves are sharp.** d is not quite zero, because the glass sits between the dust and a leaf pressed on the far side. If dust is on the camera side, `d_eff = d + t_glass/n`, which is about 4 mm for 6 mm glass at n = 1.52. A "touching" leaf still gets an HWHM of about 0.5 mm at g = 0.83, roughly 2 px at 4 px/mm [I]. That slight softness is realistic. Expose `paneThickness_mm` as a control.
- **No bokeh discs.** The PSF has the smooth shape of p(θ), not a hard-edged disc [I].
- **Contrast loss shows before detail loss.** In a dark leaf region smaller than the blur, the dark pixels fill with scattered light from the bright surroundings. Through clear patches (τ → 0) the same leaf is **darker and sharp**, which matches the brief's observation [I, consistent with Dirty Glass's contrast discussion in S1].

### 1.2 Henyey–Greenstein and the shape of the kernel

HG phase function [S4] [V]: `p(θ) = (1 − g²) / (4π (1 + g² − 2g cosθ)^{3/2})`.

For small θ, `1 + g² − 2g cosθ ≈ (1−g)² + gθ²`, so [I]:

```
p(θ) ∝ ((1−g)² + g θ²)^(−3/2)          characteristic angle θc = (1−g)/√g
PSF_d(r) ∝ (r₀² + r²)^(−3/2),  r₀ = d·θc   ← the 2D Poisson (Cauchy-type) kernel
HWHM angle = θc·√(2^{2/3} − 1) ≈ 0.766·θc
Gaussian of the same HWHM: σθ ≈ 0.651·θc
```

The Poisson kernel's tail decays as r⁻³, much more slowly than a Gaussian. That is why a frosted pane shows a broad glow around sky gaps *as well as* a softened core. **Cheap approximation [I]:** `PSF ≈ (1−w)·G(σ) + w·G(k·σ)` with w ≈ 0.2–0.35 and k ≈ 3–4. That costs two pyramid taps.

Widths implied by the g values Gu et al. measured [S1, Fig. 11] (HWHM blur radius `r = d·tan(HWHM)`) [I]:

| Material (Gu et al.) | g | θc | HWHM | σθ (Gaussian equivalent) | r at d = 5 / 20 / 50 / 100 / 200 mm |
|---|---|---|---|---|---|
| Clean glass | 0.99 | 0.58° | 0.44° | 0.37° | 0.0 / 0.2 / 0.4 / 0.8 / 1.5 mm |
| Fingerprints (lipids) | 0.94 | 3.6° | 2.7° | 2.3° | 0.2 / 0.9 / 2.4 / 4.7 / 9.5 mm |
| (interpolated) | 0.90 | 6.0° | 4.6° | 3.9° | 0.4 / 1.6 / 4.0 / 8.1 / 16 mm |
| Soap deposit | 0.86 | 8.7° | 6.6° | 5.6° | 0.6 / 2.3 / 5.8 / 12 / 23 mm |
| Detergent (dust) | 0.83 | 10.7° | 8.2° | 7.0° | 0.7 / 2.9 / 7.2 / 14 / 29 mm |
| Sand (dirt) | 0.78 | 14.3° | 10.9° | 9.3° | 1.0 / 3.9 / 9.7 / 19 / 39 mm |

At g ≤ 0.85 the small-angle formula starts to understate the wide tail. It is still fine for tuning. The reference look ("leaves 20 cm back become soft glow") fits **g ≈ 0.75–0.85 for thick dust or frost**, so an effective HWHM of about 8–15° [I].

**Pixels:** `σ_px = d · tan(σθ) · pxPerMm`. With the square frame showing 250 mm of glass at 1024 px (4.1 px/mm), a leaf 200 mm back at g = 0.83 gets σ ≈ 100 px, which is pyramid level 6–7. A contact leaf gets about 1–2 px [I].

### 1.3 Ballistic fraction and dust thickness

Dirty Glass [S1] [V], using their notation (τ is the optical thickness, μ the cosine of the angle in the layer, T the Fresnel transmission terms):

```
L_t(1) = e^(−τ/μ'_i) · T12 · T23 · δ(ω'_i, ω'_t) · L_i(ω_i)                         (attenuated, unscattered: "ballistic")
L_t(2) = T12 T23 · μ'_i/(μ'_i − μ'_t) · (e^(−τ/μ'_i) − e^(−τ/μ'_t)) · ω₀ · p(ω'_i, ω'_t) · L_i(ω_i)   (single-scattered)
```

The model treats the contaminant as "an optically thin layer" with single scattering. Gu et al. note that because scattering is "mostly forward", the ballistic term dominates their shadow-map measurement, and they recover τ(x,y) = −ln(I/I_clean) [S1] [V]. Their method can also **modify 2D photographs** [S1] [V]. Our case is the same thing with a synthetic "photo" (the leaf layers).

Our per-pixel image model (camera looking straight on, μ ≈ 1) [I]:

```
Tb(x)   = e^(−τ(x))                                          ballistic weight
θ(x)    = θ1 · max(1, τ(x))^β                               scatter width; β ≈ 0.5 approximates
                                                             multiple-scatter broadening for τ > 1 [I, random-walk argument; unverified]
Blur(x) = Σ layers composited after blurring each with σ_i = d_i·tan θ(x)
I(x)    = T_glass·[ Tb·Sharp(x) + (1 − Tb)·ω₀·Blur(x) ] + Veil(x)
Veil(x) = (1 − Tb)·ρ_front·E_room                            front-lit dust (Dirty Glass's reflection and scattering terms; doc 01)
```

- τ = 0.1 gives Tb 0.90 (nearly clean). τ 0.5 → 0.61 (sharp plus haze). τ 1 → 0.37. τ 2 → 0.14. τ 3 → 0.05 (frosted: blur only). τ 4 → 0.02.
- Forward-scattered energy does not vanish. It moves into the blur, so frost lowers contrast and *brightens* dark silhouettes. Only `(1−ω₀)` and the back-scattered part are lost. ω₀ ≈ 0.6–0.9 is a starting range [U: Gu's fitted ω₀ values were not extracted].

### 1.4 Rough-surface (etched) frost, for reference

Acid-etched or sandblasted glass is a *rough interface*, not a particle layer. The standard model is the microfacet BTDF of Walter, Marschner, Li and Torrance (EGSR 2007). They measured ground glass and found that the transmitted lobe broadens and shifts with incidence angle [S3] [V]. For a camera looking head-on, a GGX or Beckmann roughness α gives a transmitted lobe whose width rises monotonically with α. The same "PSF = d·tan(lobe)" logic applies [I]. We do not need the BTDF itself; `θ1` (or g) is the one control for both dust and etched frost.

---

## 2. Real-time techniques

### 2.1 What shipped elsewhere

| Technique | How it blurs | Varies per pixel? | Depth-aware? | Notes and source |
|---|---|---|---|---|
| **DOOM (2016) glass** | Downscaled chain of the lit scene, smallest about 40 px; small levels blurred with separable passes "in preparation for glass refraction"; each glass pixel "selects from the blur chain the 2 maps closest to this blurriness factor" and lerps | Yes: decals paint blurriness | No | [S5] Courrèges frame study [V secondary]; slides [S6] (text not extractable) |
| **Heartfelt** (Shadertoy) | `textureLod(bg, uv, focus)`, with focus lowered along drop trails | Yes | No | doc 01 |
| **three.js `MeshPhysicalMaterial` transmission** | `viewportMipTexture`, `lod = log2(viewportWidth) · applyIorToRoughness(roughness, ior)`, sampled with `textureBicubicLevel` | Yes (roughness) | No | [S9] r187 `PhysicalLightingModel.js` [V] |
| **three.js `webgpu_backdrop_area`** | `hashBlur(viewportSharedTexture(), viewportLinearDepth.distance(linearDepth()).smoothstep(0,.6).mul(40).clamp().mul(.1))` | Yes | **Yes**: blur from the depth gap behind the surface | [S13] [V] |
| **Frosted-glass patent US 6,744,430** | Lowers texture LOD of objects behind a semi-transparent polygon according to their depth difference, so near objects stay sharp | Yes | **Yes** | [S15] [V from search snippet; assignee U] |
| **Unreal Engine** | Roughness does *not* blur translucency by default; workarounds take several offset SceneTexture samples or a "Spiral Blur"; Substrate rough refraction is reportedly better | — | Possible via depth | [S16] forum threads [U, anecdotal] |
| **CoD: Advanced Warfare** (Jimenez 2014) | Bloom uses a "pyramidal filter hierarchy that improves temporal stability" with a tent upsample and "custom per-mip radius"; DOF is "scatter-as-you-gather" that "explicitly consider[s] transparency" | — | DOF only | [S17] [V for the blog text; slide details U] |
| **Dual filter** (Bjørge, Arm, SIGGRAPH 2015) | 5-tap downsample (centre ×4 plus 4 half-pixel corners, ÷8) and 8-tap upsample (÷12); 4 down plus 4 up; fastest on a Mali-T760; "7% of the total bandwidth" of naive linear sampling and "less than half" of Kawase | No (one radius) | No | [S7] [V] |
| **Kraus & Strengert 2007**, pyramidal DOF | Splits the image into depth sub-images; culls foreground, **disoccludes** the culled pixels by pyramidal interpolation, mattes with a piecewise-linear ω(z) *before* blurring, blurs RGBA with `|i|` pyramid reduce and expand steps, blends back to front with opacity-weighted colours | Per layer | Yes | [S14] [V]. 70 ms on a GeForce 7900 for large CoC, 35 ms for smaller (2007) |
| **CSS `backdrop-filter: blur()`** | Uniform blur of everything painted behind, up to the "backdrop root"; blur uses `edgeMode="mirror"` | No (per element) | No | [S18] [V]. Useful only for a quick mock |
| **Apple materials** | ultraThin → thin → regular → thick; "thicker materials, which are more opaque… thinner materials, which are more translucent"; the Liquid Glass "regular" variant "blurs and adjusts the luminosity of background content" | Per element | No | [S19] [V]. A good mental model for our τ slider |

**Takeaway:** everybody does "pick a blur level per pixel from a prefiltered chain". Nobody we found drives it with the *physical* `d·tan θ` per depth layer and dust thickness, apart from the generic depth-difference patent and the three.js backdrop demo.

### 2.2 Ways to get blur that varies with depth

- **A. Fixed blur per layer (simplest).** Render each depth layer, then `gaussianBlur(layer, …, sigma_i, {premultipliedAlpha:true, resolutionScale:0.25–0.5})` and composite. This is correct only when dust is uniform. **Use it for Proto 0** to validate the look in a day.
- **B. Pyramid with an LOD chosen per pixel (recommended).** Build a Gaussian-like pyramid once per frame for the layers, then sample each layer at `lod_i(x)` from `d_i` and `τ(x)`. This handles variable dust for free, and `textureBicubicLevel` hides the blockiness of box mips [S10].
- **C. Single-pass stochastic gather** (`hashBlur`, golden-angle spiral). Radius varies per pixel trivially, but needs about 30–60 taps for a 100 px radius and stays noisy without TAA. Keep it for small residual blur only.
- **D. One pyramid of the composited image plus a depth buffer.** This is the DOOM or Kraus single-image path. It suffers occlusion bleeding at depth edges, and it is unnecessary because we *own* the layers.

**Halos at layer edges.** (1) Blur **premultiplied** colour and alpha. Straight-alpha interpolation leaks RGB out of transparent pixels [S14][S24]. (2) Render each layer *in full*, without culling it behind nearer layers. Then the far layer behind a near leaf really exists, and Kraus's disocclusion step is not needed. (3) Composite **back to front after blurring**. The remaining error is the usual layered-DOF approximation: near-layer occlusion happens after the blur instead of within each scatter cone. Visually, a slightly too-dark rim appears where a blurred near leaf overlaps a bright far gap. That is acceptable at our blur sizes [I]. (4) For a leaf that crosses depths (tilted, touching at the tip), give it a per-pixel distance and use the `α·d / α` trick in §2.3, rather than splitting it across layers.

### 2.3 Recommended pipeline (three.js r187, TSL)

```
Per frame
 1. Leaf layers → MRT or RGBA16F "coverage" target(s), at 0.5–1× the frame size
      R = contact layer α (0–10 mm, tilted cards)    G = near α (20–50 mm)
      B = mid α (60–150 mm)                          A = far α (150–400 mm)
      (optional 2nd RG16F: contact α·d and near α·d, for per-pixel distance)
    Leaves are mostly silhouettes against bright sky, so colour per layer is a uniform tint
    (plus translucency from a small "transmission" term), and 4 layers fit in one texture.
 2. Sky/backdrop plate: static, pre-blurred offline into its own mip chain.
 3. Pyramid: 6–7 levels of the coverage target. Use dual-filter downsample [S7] or
    CoD-style 13-tap downsample, with level k ≈ Gaussian σ_k ≈ σ₀·2^k.
    (Alternative: RenderTarget{generateMipmaps:true, minFilter:LinearMipmapLinearFilter}.
     r187 regenerates mips when the texture is next bound [S12], but these are box mips:
     sample them with textureBicubicLevel.)
 4. Composite (one full-screen TSL pass):
      τ   = dustMap(x)                                   // later from the dust simulation
      Tb  = exp(−τ)
      θ   = θ1 · pow(max(1, τ), β)
      for each layer i:  σ_i = (d_i + t/n) · tan(θ) · pxPerMm
                         lod_i = clamp(log2(σ_i/σ₀) + lodBias, 0, maxLod)
                         a_i  = mix( cov.level(lod_i)[i], cov.level(lod_i + log2(k))[i], w )   // core + tail
                         a0_i = cov.level(0)[i]                                                    // sharp
      Blur  = over(sky.level(lodSky), tint_i, a_i)  back→front
      Sharp = over(sky.level(0),       tint_i, a0_i)
      Out   = Tg·( Tb·Sharp + (1−Tb)·ω₀·Blur ) + (1−Tb)·veil
```

- **Cost [I]:** pyramid ≈ 1.33 × one full-screen pass at layer resolution, composite ≈ 2 taps × 4 layers + 2 sky taps (bicubic level means 4 bilinear fetches each, so about 40 fetches). That is comfortably under 1 ms at 1024² on desktop and about 1–2 ms on a recent phone [U until measured].
- **Contact layer with per-pixel depth:** sample `α` and `α·d` at a coarse LOD, compute `d̄ = (α·d)/α`, recompute the LOD from d̄, then sample α again. That is one extra tap.
- **TSL calls available in r187** [V]:
  - `texture(t).level(lod)`, `.bias()`, `.blur(amount)` (bias = amount × maxMip; warns if mips are missing) [S11]
  - `textureBicubicLevel(tex, lod)` [S10]
  - `viewportMipTexture()` / `viewportOpaqueMipTexture()` [S12]
  - `gaussianBlur(node, dir, sigma, {premultipliedAlpha, resolutionScale})` [S9]
  - `boxBlur(tex, {size, separation, premultipliedAlpha})` (single pass, size 1–3) [S9]
  - `hashBlur(tex, amount, {repeats, premultipliedAlpha})` [S9]
  - `depthAwareBlur` (5-tap bilateral) [S9]
  - `BloomNode` (5-mip separable chain, a usable code template) [S9]
  - `PassNode` has no mip option, so use a manual `RenderTarget` for the layer targets [V by reading the r187 source].

### 2.4 Controls to expose (Tweakpane, neutral defaults)

| Control | Range | Default | Meaning |
|---|---|---|---|
| `frameWidth_mm` | 150–400 | 250 | Glass width visible in the square frame, which sets px/mm |
| `paneThickness_mm` | 3–12 | 6 | Adds `t/n` to every d, so contact leaves are never perfectly sharp |
| `d_contact / near / mid / far` (mm) | 0–10 / 20–50 / 60–150 / 150–400 | 3 / 35 / 100 / 250 | Layer distances behind the pane |
| `scatterHWHM_deg` (or `g`) | 0.5–15° (g 0.70–0.99) | 8° (g ≈ 0.83) | Single-scatter lobe width |
| `tailWeight w` | 0–0.5 | 0.25 | HG long-tail glow |
| `tailScale k` | 2–5 | 3 | Tail width relative to the core |
| `tauGlobal` / `tauMap gain` | 0–4 | 2.0 | Dust optical thickness (0 clean, 3+ frosted) |
| `beta` (multi-scatter broadening) | 0–0.75 | 0.5 | How fast blur widens with τ > 1 |
| `omega0` | 0.4–0.95 | 0.8 | Share of scattered light that survives forward |
| `veil` | 0–0.2 | 0.05 | Room-side light scattered by dust (front-lit haze) |
| `lodBias` / `sigma0_px` | −1…+1 / 0.5–1.5 | 0 / 1.0 | Pyramid calibration against `gaussianBlur` ground truth |
| `leafTint_i`, `leafTransmission_i` | colour, 0–0.4 | dark olive, 0.15 | Silhouette colour and backlit glow |
| `skyLuminance` | 0.5–2 | 1 | Soft neutral daylight behind |

**Calibration test [I]:** render one straight-edged card at a known d and compare the edge-spread profile from the pyramid against `gaussianBlur` with the target σ. Fit `σ₀` and `lodBias` once.

---

## 3. Leaf silhouettes without a photo shoot

### 3.1 Licence-safe sources checked

| Source | What is there | Licence | Verdict |
|---|---|---|---|
| **Poly Haven** models [S20] | `jacaranda_tree` (bipinnate fern-like leaves, so it reads as rain tree or tamarind; has `leaves_alpha`), `pachira_aquatica_01` (palmate, tropical, `leaves_alpha`), `fern_02` (pinnate fronds, `Alpha`), `calathea_orbifolia_01` and `anthurium_botany_01` (broad tropical leaves, `Alpha`), `island_tree_01–03`, `palm_bark` textures. **No monstera, palm frond or banana leaf.** | CC0 [S20] | **Best ready source.** Render orthographic alpha silhouettes in Blender at several yaw angles |
| **ambientCG** [S21] | `LeafSet004–030` atlases (temperate, ivy, oak), `Foliage001–008` (grass). No search hits for palm, monstera or banana | CC0 | Useful only for small filler leaves |
| **Wikimedia Commons** | `Monstera-leaf - Delapouite - game-icons.svg` (an icon, too stylised); many tamarind leaf photos; the "Penny Magazine 1834 Tamarind" illustration. The API rate-limited further queries | Mixed; game-icons is CC BY 3.0 [U] | Per-file checks needed; weak for silhouettes |
| **Openverse** (CC0/PDM filter) [S23] | 29 CC0 monstera results, including wordpress.org/photos CC0 photos of split monstera leaves, rawpixel CC0 monstera illustrations, Flickr CC0; palm fronds (240); banana leaves (240, many USDA plant-disease close-ups) | CC0 / PDM per item | Good for **tracing reference** and a few cut-outs. Each needs segmentation, and rawpixel's "CC0" needs a per-item check [U] |
| **Smithsonian Open Access** (NMNH Botany) [S22] | Herbarium records: *Monstera deliciosa* 31, *Musa* 414, *Tamarindus indica* 320, *Samanea saman* 218 (API with `DEMO_KEY`). Many records are **metadata-only CC0 with no image**; some have CC0 images (for example *Musa troglodytarum*) | CC0 | Good for **tamarind and rain-tree leaflet shapes** (pressed sheets). Monstera, palm and banana are too big, so sheets hold fragments |
| **BHL** (Flickr) [S25] | Over 98k illustrations; licences mix PD and CC BY | Check each item | Botanical plates are foreshortened line art. Inspiration, not masks |

### 3.2 Procedural outlines (what to parameterise)

There are no ready procedural monstera tools for the web. Blender add-ons exist (Leaf Gen, LeafForm, DripsLeaves) but are paid or mesh-oriented [S28] [V]. Building our own 2D SDFs is cheap. Inigo Quilez's 2D SDF catalogue includes Vesica, Oriented Vesica, Egg, Ellipse, Quadratic Bezier, Uneven Capsule and Parabola Segment [S29] [V]. These are enough to build a blade as a union of a few primitives, then subtract cuts. Bake to a texture once (SDF to alpha at about 1024²) instead of evaluating per frame.

- **Monstera [I, morphology from S30]:** cordate-ovate blade (Egg or two Bezier halves) with a midrib. There are 7–12 primary lateral veins per side at 45–70°. **Splits** run from the margin inward *between* veins to 40–85% of the way to the midrib. They are thin wedges with rounded ends. **Fenestrations** are 1–2 rows of ellipses near the midrib between veins, about 3–8% of the leaf length. Holes form by programmed cell death in the developing leaf [S30] [V]. Sun and shade change fenestration [S31] [V].
- **Palm frond (pinnate, coconut-like):** the rachis is a quadratic Bezier with droop. Leaflets attach along the rachis, "fully separated", and are V-folded in cross-section (induplicate or reduplicate) [S32] [V]. Botanical frond parameters [S33] [V]: rachis curvature, tip declination, tip twist, inter-leaflet distance, leaflet length and width, and insertion angles. Leaflet length follows a parabola that peaks mid-rachis, and alternate leaflets droop differently. In silhouette the V-fold shows as narrow leaflets with **foreshortening**.
- **Banana:** an oblong blade with a heavy midrib. Parallel lateral veins run nearly perpendicular to the midrib. Wind tears the blade into strips along the veins, so tears are margin-to-midrib slits at random vein positions [I, common observation; U].
- **Pinnate and bipinnate compound (tamarind, rain tree):** repeat small elliptical leaflets (Vesica) in opposite pairs along a rachis, with a size taper. Bipinnate means a second level of the same rule. Tamarind has roughly 10–20 leaflet pairs [U]. In the developmental L-system view, leaflets are a recursion of the whole leaf (ABOP self-similarity of compound leaves) [S34][S35] [V].
- **Papers:**
  - Runions et al. 2005, venation by auxin-source and vein interaction (ACM TOG 24(3)) [S36] [V]
  - Runions, Tsiantis and Prusinkiewicz 2017, "A common developmental program can produce diverse leaf shapes" (New Phytologist 216:401–418). Margin patterning plus veins as growth directors give simple, lobed and compound leaves [S37] [V]. This is the closest to a parametric monstera, palm or tamarind model, but heavier than we need.

### 3.3 Recommendation

- **Fastest path (prototype, about 1–2 days):** (1) Write procedural SDF bakes for monstera, palm frond and banana, about 6 parameters each, with seeded variation. (2) Make orthographic alpha renders of Poly Haven `jacaranda_tree` branches (rain tree or tamarind feel), `pachira_aquatica_01` and `fern_02` in Blender, with a 2D bone or pivot per branch tip exported as JSON. Only the contact layer is seen sharp, so use the best-looking shapes there.
- **Best path (later quality):** a light-table shoot of real leaves (alpha plus backlit transmission, as in doc 02). Optionally, photograph real leaves pressed against frosted glass at measured distances. That gives ground truth for calibrating θ1, w and k.

---

## 4. Wind for 2D silhouette layers (short)

This reuses doc 02. Note that GPU Gems 3 ch. 6 is by **Renaldas Zioma** (EA/DICE), not Whatley [S26] [V]. Ch. 16 is Sousa's Crysis vegetation chapter [S27].

- **Hierarchy:** layer sway, then branch rotation about its base pivot, then leaf rotation about the petiole, then flutter. Compose parent→child transforms so leaves on a shared stem move as one, which is ch. 6's rigid hierarchy with a random phase per branch [S26].
- **Gusts:** `W(t) = base + gust(t)`, where gust is a smoothed noise or a sum of 2–3 sines with **fast attack and slower release**. Propagate across the frame as `W(t − x/v)` with v ≈ 1–3 m/s. Delay slightly by layer depth.
- **Shared stems:** leaflets on one rachis use phase `φ_j = φ_0 + j·Δφ` (a travelling wave toward the tip) and amplitude rising toward the tip. Ch. 16's detail bending uses smoothed triangle waves keyed by per-leaf phase in vertex colour [S27] (see doc 02).
- **2D-specific cue:** out-of-plane flutter shows in silhouette as **width foreshortening** (scale the leaf across its midrib by `cos(φ)` for φ ∈ ±25°) plus a small rotation. That reads much more real than in-plane wobble [I].
- **Web examples:** godotshaders' 2D foliage wind shaders rotate around a fixed pivot with noise-modulated strength [S38]. No Shadertoy palm-wind shader was found [U].
- **Speed:** the user wants slow motion, so start with sway periods of 3–8 s, flutter at 1–3 Hz and low amplitude.

---

## 5. Suggested Stage 1 build order (look first)

1. **Proto 0:** 4 static layers (SDF bakes plus Poly Haven renders), uniform τ, `gaussianBlur` for each layer with σ from the `d·tan θ` formula, and Tweakpane. Compare side by side with the reference photos.
2. **Proto 1:** packed coverage pyramid, per-pixel τ from a painted test map (clear stripes as "drip trails"), the ballistic mix and the HG tail.
3. **Proto 2:** wind (hierarchy, gusts, foreshortening) and the contact layer's per-pixel depth.
4. Then the dust simulation (doc 01) replaces the test τ map.

---

## 6. Open questions and risks

- The exact Zhou et al. equation and diffuser angles could not be read (the PDF servers timed out). Here the PSF scaling is derived from geometry [U → I].
- Gu et al.'s measured τ and ω₀ ranges were not extracted. Only the g values are [U].
- Multiple-scatter broadening (`β`) is a heuristic. Validate against a photo of a leaf behind frosted film at known distances.
- Layered "blur then over" under-darkens or over-darkens at overlaps of near and far layers. Judge by eye.
- Box mip pyramids show blocky, shimmering artefacts under moving leaves at high LOD. Use bicubic level sampling or a Gaussian-like downsample.
- Licences: check each Openverse or rawpixel item. Commons game-icons is CC BY, not CC0 [U].

---

## Sources

1. [S1] Gu, Ramamoorthi, Belhumeur, Nayar, "Dirty Glass: Rendering Contamination on Transparent Surfaces", EGSR 2007. https://www.cs.columbia.edu/CAVE/publications/pdfs/Gu_EGSR07.pdf · https://cseweb.ucsd.edu/~ravir/dirtyglass.pdf · https://diglib.eg.org/handle/10.2312/EGWR.EGSR07.159-170 (text read from a local copy; equations 5, 6 and 7 and Fig. 11 g values quoted above)
2. [S2] Zhou, Cossairt, Nayar, "Depth from Diffusion", CVPR 2010, pp. 1110–1117, DOI 10.1109/CVPR.2010.5540090. https://www.cs.columbia.edu/CAVE/publications/pdfs/Zhou_CVPR10.pdf · https://compphotolab.northwestern.edu/wordpress/wp-content/uploads/2015/04/Zhou_CVPR10.pdf · https://mlanthology.org/cvpr/2010/zhou2010cvpr-depth (abstract and introduction read; analysis section not retrieved)
3. [S3] Walter, Marschner, Li, Torrance, "Microfacet Models for Refraction through Rough Surfaces", EGSR 2007. https://www.cs.cornell.edu/~srm/publications/EGSR07-btdf.html
4. [S4] Pharr, Jakob, Humphreys, PBRT 3e §11.2 Phase Functions (HG). https://pbr-book.org/3ed-2018/Volume_Scattering/Phase_Functions
5. [S5] Courrèges, "DOOM (2016) – Graphics Study". https://www.adriancourreges.com/blog/2016/09/09/doom-2016-graphics-study/
6. [S6] Sousa & Geffroy, "The Devil is in the Details: idTech 666", SIGGRAPH 2016 Advances. https://www.advances.realtimerendering.com/s2016/Siggraph2016_idTech6.pdf
7. [S7] Bjørge, "Bandwidth-Efficient Rendering", SIGGRAPH 2015 (notes). https://community.arm.com/cfs-file/__key/communityserver-blogs-components-weblogfiles/00-00-00-20-66/siggraph2015_2D00_mmg_2D00_marius_2D00_notes.pdf
8. [S8] (doc 01) Heartfelt, BigWings, Shadertoy `ltffzl`. https://www.shadertoy.com/view/ltffzl
9. [S9] three.js r187 `examples/jsm/tsl/display/` (GaussianBlurNode.js, boxBlur.js, hashBlur.js, depthAwareBlur.js, depthAwareBlend.js, BloomNode.js) and `src/nodes/functions/PhysicalLightingModel.js`. https://github.com/mrdoob/three.js/tree/r187/examples/jsm/tsl/display · https://github.com/mrdoob/three.js/blob/r187/src/nodes/functions/PhysicalLightingModel.js
10. [S10] three.js r187 `src/nodes/accessors/TextureBicubic.js` (`textureBicubicLevel`). https://github.com/mrdoob/three.js/blob/r187/src/nodes/accessors/TextureBicubic.js
11. [S11] three.js r187 `src/nodes/accessors/TextureNode.js` (`level`, `bias`, `blur`, `grad`). https://github.com/mrdoob/three.js/blob/r187/src/nodes/accessors/TextureNode.js
12. [S12] three.js r187 `src/nodes/display/ViewportTextureNode.js` (`viewportMipTexture`) and `src/renderers/common/Bindings.js` / `Textures.js` (render-target mip regeneration). https://github.com/mrdoob/three.js/blob/r187/src/nodes/display/ViewportTextureNode.js · https://github.com/mrdoob/three.js/blob/r187/src/renderers/common/Bindings.js
13. [S13] three.js example `webgpu_backdrop_area.html` (r187). https://github.com/mrdoob/three.js/blob/r187/examples/webgpu_backdrop_area.html · https://threejs.org/examples/webgpu_backdrop_area.html
14. [S14] Kraus & Strengert, "Depth-of-Field Rendering by Pyramidal Image Processing", Computer Graphics Forum 26(3), Eurographics 2007. https://www.cs.cit.tum.de/fileadmin/w00cfj/cg/Research/Publications/2007/Depth-of-Field_Rendering/eg07.pdf
15. [S15] US Patent 6,744,430, "Image processing method and its apparatus" (frosted-glass LOD by depth difference). https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/6744430 [page did not load; claim from search snippet]
16. [S16] Unreal forums: https://forums.unrealengine.com/t/so-blurred-glass-material-is-impossible-in-unreal-engine-4/30220 · https://forums.unrealengine.com/t/frosted-glass/8700 · Epic refraction docs https://dev.epicgames.com/documentation/unreal-engine/using-refraction-in-unreal-engine
17. [S17] Jimenez, "Next Generation Post Processing in Call of Duty: Advanced Warfare", SIGGRAPH 2014. https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/
18. [S18] CSS Filter Effects Level 2 (backdrop-filter, Backdrop Root). https://drafts.csswg.org/filter-effects-2/ · https://developer.mozilla.org/docs/Web/CSS/backdrop-filter
19. [S19] Apple HIG, Materials. https://developer.apple.com/design/human-interface-guidelines/materials
20. [S20] Poly Haven API and assets (CC0). https://api.polyhaven.com/assets?t=models · https://polyhaven.com/a/jacaranda_tree · https://polyhaven.com/a/pachira_aquatica_01 · https://polyhaven.com/a/fern_02 · https://polyhaven.com/a/calathea_orbifolia_01 · https://polyhaven.com/a/anthurium_botany_01 · https://polyhaven.com/license
21. [S21] ambientCG API search. https://ambientcg.com/api/v2/full_json?q=leaf · https://ambientcg.com/list?q=LeafSet
22. [S22] Smithsonian Open Access API and FAQ. https://www.si.edu/openaccess/devtools · https://dashboard.si.edu/openaccess/faq · example CC0 record http://n2t.net/ark:/65665/343dcc9c7-37d1-4026-8d48-dd35c8352456
23. [S23] Openverse API (CC0/PDM filter). https://api.openverse.org/v1/images/?q=monstera%20leaf&license=cc0,pdm · e.g. https://wordpress.org/photos/photo/2726ad8f11/ · https://www.rawpixel.com/image/5915701/photo-image-public-domain-leaf-plant
24. [S24] Alpha compositing (premultiplied alpha and colour leakage). https://en.wikipedia.org/wiki/Alpha_compositing
25. [S25] BHL Flickr licensing notes. https://blog.biodiversitylibrary.org/tag/scientific-illustration · https://www.flickr.com/photos/biodivlibrary/
26. [S26] Zioma, "GPU-Generated Procedural Wind Animations for Trees", GPU Gems 3 ch. 6. https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees
27. [S27] Sousa, "Vegetation Procedural Animation and Shading in Crysis", GPU Gems 3 ch. 16. https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis
28. [S28] Blender leaf tools: https://extensions.blender.org/add-ons/leaf-gen/ · https://superhivemarket.com/products/leafform · https://superhivemarket.com/products/dripsleaves-plant-generator
29. [S29] Quilez, 2D distance functions. https://iquilezles.org/articles/distfunctions2d/
30. [S30] UC Berkeley Botanical Garden, "The Swiss Cheese Plant". https://botanicalgarden.berkeley.edu/learn/garden-stories/the-swiss-cheese-plant/
31. [S31] *Revista de Biología Tropical* (2025), *M. deliciosa* sun and shade leaf traits. https://revistas.ucr.ac.cr/index.php/rrbt/article/view/410/528
32. [S32] UF/IFAS EP473, Palm leaf structure. https://ask.ifas.ufl.edu/publication/EP473 · https://gardeningsolutions.ifas.ufl.edu/plants/trees-and-shrubs/palms-and-cycads/palm-leaf-structure/
33. [S33] Palm frond architecture parameters (PMC5906926, Table 1). https://pmc.ncbi.nlm.nih.gov/articles/PMC5906926/table/T1
34. [S34] Prusinkiewicz & Lindenmayer, *The Algorithmic Beauty of Plants*. https://algorithmicbotany.org/papers/abop/abop.pdf
35. [S35] Prusinkiewicz, "Simulation modeling of plants and plant ecosystems", CACM 2000. https://www.algorithmicbotany.org/papers/simmodel.cacm2000.pdf
36. [S36] Runions et al., "Modeling and visualization of leaf venation patterns", ACM TOG 24(3), 2005. https://www.algorithmicbotany.org/papers/venation.sig2005.html
37. [S37] Runions, Tsiantis, Prusinkiewicz, "A common developmental program can produce diverse leaf shapes", New Phytologist 216 (2017). https://pmc.ncbi.nlm.nih.gov/articles/PMC5638099 · https://www.algorithmicbotany.org/papers/leaves2017.html
38. [S38] godotshaders 2D foliage wind examples. https://godotshaders.com/shader/2d-foliage-wind-effect/ · https://godotshaders.com/shader/2d-pixel-perfect-wind-sway-effect/
