# 02 — Background, light and finishing: can a generated world behind the glass read as real?

Research spike, 17 December 2026. No app code. Scope: question 4 (background strategy) plus depth of field, dappled light and the photographic finishing pass.

Notation: `[S12]` refers to the numbered list in **Sources**. **(unverified)** marks a claim I could not confirm from a primary source. **(inference)** marks my own reasoning rather than a cited fact.

---

## Summary

- **Yes, a generated background can get close to real here, and the reason is the framing.** The camera is focused on dust a few centimetres away, so almost everything behind the glass is *meant* to be out of focus. Out-of-focus foliage is a set of soft shapes, warm discs and moving silhouettes. Getting those right depends on the lens, the light and the motion, not on fine geometric detail. CG struggles with the opposite case: sharp, close, richly textured surfaces. **(inference)**
- **The three things that will sell "real"** are, in order: (1) motion that never visibly repeats (gusts, branch hierarchy, leaf flutter, all with random phase), (2) lens-correct bokeh (disc-shaped, energy-preserving highlights that turn cat's-eye toward the frame edges, with proper near and far layering), and (3) a camera finish (AgX or ACES tone mapping with a controlled sun, halation, grain, gentle chromatic aberration).
- **Pure video (C) is the most photoreal per frame but the least alive in this product.** It loops, it fixes the sun, wind and focus, it cannot drive a shadow on the dust that matches it, and full-screen 4K video on mobile costs bandwidth and decode. **AI video (D)** is now reasonably good, but it shares all of video's problems. Clips are short (3 to 15 seconds), native output is 720p with higher resolutions upscaled, outputs cannot be copyrighted, and vendors are churning: Sora has been discontinued and the Veo previews have been shut down.
- **Recommendation: hybrid E.** (a) A painted, photo or AI *still* plate for the far, fully defocused sky and canopy, pre-blurred into a pyramid. (b) Photo-scanned **tropical leaf cards** in 3D for the mid and near layers. (c) One **procedural wind field** (gust envelope plus hierarchical branch sway plus leaf flutter) that drives the cards. (d) The **same cards** rendered from the sun into a light-transmission map that is disc-blurred by distance and projected onto the dust. Silhouettes, bokeh sparkle and dapples therefore all move together. Every control the user asked for (wind strength, sun angle, focus depth) stays live.
- **Licensing risk is low** if leaf textures are CC0 (Poly Haven, ambientCG) or self-shot. Megascans on Fab is free again as of November 2026, but delivering it in a browser is a grey area under the Fab Standard License.
- **Biggest risks:** the supply of tropical leaf assets (no CC0 palm, monstera or banana atlases were found, so we must shoot our own), alpha-tested foliage shimmering under motion, and the mobile budget for DOF plus the shadow-map pass.

---

## Strategy comparison table

Scores are relative and judged for *this* scene: a static close-up camera, a background that is mostly defocused, and scrutiny that comes when the user wipes the glass. Effort is rough engineering and asset effort for one person.

| Strategy | Photoreal (1–5) | Motion life (1–5) | Mobile cost | Control (wind / sun / focus) | Licence risk | Effort |
|---|---|---|---|---|---|---|
| **A. Fully procedural 3D** (generated leaf geometry or SDF, wind shader, real DOF) | 2–3 (silhouettes fine; leaf surface and translucency read as CG unless heavily blurred) | 5 | Medium (vertex wind is cheap; DOF is the cost) | 5 / 5 / 5 | None | High (art direction of the shapes is the hard part) |
| **B. Photo-scanned leaf cards in 3D** (alpha atlases, hierarchical vertex wind, real DOF) | 4 | 4–5 | Medium (overdraw from alpha cards, plus DOF) | 5 / 5 / 5 | Low with CC0 or self-shot; medium with Fab | Medium–High |
| **C. Real stock or self-shot video** | 5 per frame; 4 once the loop and fixed lighting are noticed | 3–4 (real, but it loops and is fixed) | High (4K decode, GPU upload, 5–30 MB download) | 1 / 1 / 2 (only fake refocus from estimated depth) | Low (Pexels and Pixabay allow it; check for people and logos) | Low–Medium |
| **D. AI image or video plates** | Stills 4; video 3–4 (fine-leaf shimmer and morphing under scrutiny, unverified) | 3 (3–15 s clips; loop by matching first and last frames) | Same as C for video; low for stills | 2 / 2 / 2 (only by re-prompting) | Medium (terms vary by vendor; outputs not copyrightable in the US) | Low per clip; high iteration and vendor churn |
| **E. Hybrid** (far plate, plus 3D leaf cards for mid and near, plus one wind field driving silhouettes, bokeh and dust shadows) | **4–5** | **5** | Medium, and scalable (layer count, DOF quality, shadow-map size) | **5 / 4–5 / 5** | **Low** | High |

---

## Detail per strategy

### A. Fully procedural 3D

**What it is.** Leaves are generated as meshes (extruded outlines, or a parametric palm frond with rachis and leaflets) or as 2D SDFs on cards. Branches come from an L-system or a space-colonisation tree generator. A wind shader moves them and the DOF is real.

**Prior art in the browser.**
- **EZ-Tree** by Dan Greenheck is an MIT-licensed procedural tree generator for three.js that exports GLB, with a Codrops write-up [S67]. It is built around temperate trees, so tropical forms would need new leaf textures and branching rules.
- Jacky Zhao's "dappled light" site builds its whole canopy procedurally in a fragment shader. Leaves are thresholded multi-octave noise and branches come from a probabilistic L-system with da Vinci area conservation and golden-angle branching. Blur grows with depth to fake the penumbra [S54]. This is the closest web precedent to our *shadow-on-surface* idea, but it is deliberately stylised (pixelated and dithered).

**Photoreal ceiling.** Silhouettes are easy: a palm frond or a monstera outline is a 2D shape problem, and a good SDF or vector outline is indistinguishable from a photo once it is dark and slightly defocused. The failure point is the *backlit leaf surface*. Real tropical leaves glow yellow-green with visible veins, uneven thickness, tears and dust. Crytek's approach needed an artist-painted subsurface texture that encodes thickness and veins [S14]. Fully procedural vein and translucency maps are possible but take a lot of art direction. **(inference)**

**Motion.** Full control, same wind model as B (see below).

**Verdict.** Use procedural *techniques* (wind, branch hierarchy, outline generation for variety), but feed them photographed leaf textures. On its own, A loses on near-leaf realism.

### B. Photo-scanned leaf cards in 3D

**What it is.** Leaves and twigs are textured quads or low-poly cut-outs with alpha, colour, normal and translucency maps. Each card sits in 3D at a real distance behind the glass. Animation is in the vertex shader and the DOF is real. This is how games have done foliage for 20 years.

**Wind animation, the established recipes.**
- **GPU Gems 3, ch. 6 (Zioma, EA/DICE)** [S13]. The tree is a 2–3 level hierarchy of rigid branches. Each vertex stores its branch and ancestor indices. Branch angles come from superimposed noise bands. The trunk gets one noise along the wind and one perpendicular to it. Branches facing the wind press in, branches behind it flap, and branches across it twist. **Every branch gets a random phase**, so the motion does not read as a loop. The model needs no previous-frame state, so it is fully parallel on the GPU.
- **GPU Gems 3, ch. 16 (Sousa, Crytek, *Crysis*)** [S14]. *Main bending* bends the whole plant by height, then renormalises the length so it moves on a sphere. *Detail bending* uses four smoothed triangle waves (frequencies 1.975, 0.793, 0.375 and 0.193) for edge flutter along the normal and for branch up-and-down motion. Vertex colours encode edge stiffness (R), per-leaf phase (G), branch stiffness (B) and AO (A). Leaves are shaded with a wrapped backlight term plus a subsurface texture. This is the cheapest well-proven recipe and suits mobile.
- **SpeedTree** [S15] separates branch *bend plus oscillation*, leaf *ripple* (along the normal) and *tumble* (rotation about the stem), plus a *flutter* term that ignores wind direction. **Gusting** is a periodic rise and fall of wind strength. Its frond-ripple control runs from "flag" to "waving metal sheet", which maps well onto palm leaflets versus stiff monstera blades.
- **Unreal Pivot Painter 2.0** [S16] bakes each sub-object's pivot point and rotation axis into textures. The shader can then rotate leaves about their real attachment points, hierarchically. In WebGL the same trick is per-vertex attributes or a data texture.
- **Gusts.** *Ghost of Tsushima* reportedly drives wind with scrolled 2D noise plus "two layers of procedural gusts" (secondary sources only; the GDC talk itself is paywalled) [S17] **(unverified)**.

**Asset supply, the real bottleneck.**
- **Poly Haven** (CC0, commercial use allowed, attribution optional) [S1, S2]. Its API lists tropical-ish plants: `pachira_aquatica_01` (glossy tropical shrub), `anthurium_botany_01` (broad glossy leaves), `calathea_orbifolia_01` (broad ribbed leaves), `fern_02`, and the coastal `island_tree_01/02` [S3]. **There are no palm, monstera, banana or frangipani assets.**
- **ambientCG** (CC0 1.0) [S4] has `LeafSet001–030` atlases, but their tags are temperate (oak, maple, ivy, autumn) [S5]. Nothing tropical.
- **Quixel Megascans on Fab.** Epic made the whole library free again in November 2026 under the **Fab Standard License**. Commercial projects are allowed, but "standalone redistribution of the assets is prohibited" [S6, S7]. The Fab summary allows you to "commercially distribute your Projects with the Fab assets incorporated" [S7]. Neither source addresses **web delivery**, where the glTF and textures can be downloaded by anyone who opens dev tools. That question is open on Epic's own forum [S8] **(unverified; treat as a grey area and read the full EULA or ask Epic)**. Fab listings include banana-leaf and sago-palm scans, but I could not confirm whether they are Megascans or third-party sellers [S6].
- **Self-shooting (inference, strongly recommended).** Backlit silhouettes need exactly what a phone and a light table (or a bright window) capture: an alpha mask plus a transmission image. One afternoon with palm, monstera, banana, frangipani and fig leaves gives us owned, licence-free, on-brief atlases. Shoot each leaf twice, once front-lit for colour and veins and once back-lit for translucency.

**Known technical risk.** Alpha-tested cards alias and "disappear" at coarser mip levels. Hashed alpha testing (Wyman and McGuire, NVIDIA) and alpha-to-coverage are the standard fixes [S66]. Our near leaves are big and our far leaves are blurred, so this is manageable. **(inference)**

**Verdict.** B is the backbone of the recommended hybrid.

### C. Real stock or self-shot video

**Licences.**
- **Pexels**: free, no attribution, modification allowed. It forbids selling unaltered copies, redistributing on stock platforms, implying endorsement, showing identifiable people in a bad light, and use in trademarks [S9].
- **Pixabay**: free, no attribution, modification allowed. It forbids standalone sale or distribution ("no creative effort applied"), commercial use of recognisable trademarks, and misleading use [S10].
- Using footage as a background layer inside an interactive piece is fine under both. A clip that contains a logo or a recognisable person needs care.

**Supply.** Relevant free clips exist, for example a Pexels 1080p clip of coconut leaves covering the sun [S11] and Pixabay palm fronds in breeze [S12]. Few are 4K, slow-motion *and* tightly backlit with a locked-off camera. Expect to shoot our own if we go this way. **(inference)**

**Looping.** Natural foliage does not loop. You get a visible seam, or a cross-fade "breath" every N seconds. A ping-pong loop reverses gust direction, which reads as fake. **(inference)**

**Delivery and decode.**
- Full-screen video as a WebGL texture has a history of Safari regressions: uploads falling off the hardware path in iOS 14, and about 4 fps in Safari 15 without WebGL-on-Metal [S34]. Those bugs are old. Current cost should be measured on the target devices.
- WebGPU can import a video frame directly with `importExternalTexture`, which avoids a copy, but it is still "limited availability" [S35]. WebGPU now ships in Safari 26 on iOS, iPadOS and macOS [S36].
- For video *layers with alpha* (for example a near-silhouette layer over our own far plate), the robust cross-browser method is **stacked alpha**: colour on top, alpha below, recombined in a shader, encoded as AV1 with an HEVC fallback. Native VP9 or HEVC alpha is inconsistent and does not survive WebGL upload in Safari [S33].

**Faking depth separation.**
- Monocular depth: Depth Anything V2 (Small is Apache-2.0; Base, Large and Giant are CC-BY-NC-4.0) [S30]. Depth Anything 3 (Small, Base and metric/mono Large are Apache-2.0 per model cards; Giant and Nested are CC-BY-NC) [S31]. Video Depth Anything for temporally consistent per-video depth [S32].
- Foliage edges are the worst case for monocular depth. Halos at depth discontinuities need feathered masks [S70]. Refocusing a real clip by blurring with estimated depth cannot recover what is behind a sharp leaf.

**Verdict.** It looks great for 8 seconds and then becomes a screensaver. It also breaks the "shadows on dust move with the leaves" requirement unless we derive the shadow from the video's luminance (possible, see Dappled light). Good as a reference to match against, and as an optional far-layer texture.

### D. AI-generated imagery or video (state of play, December 2026)

**Video models.**
- **Google Gemini Omni Flash** (`gemini-omni-1.2-flash`; 1.1 is deprecated and routed to 1.2). 3–15 s clips at 24 fps. **360p and 720p are native; 1080p and 4K are upscaled.** Aspect ratios are 16:9 and 9:16. First-and-last-frame interpolation works for 3–10 s clips [S18]. Google's own launch post says two-keyframe generation is "ideal for … seamless looping clips" [S20]. So a loop is made by giving the same first and last frame. There is no dedicated loop flag.
- **Veo 3.1** offered 8 s clips at 720p, 1080p or 4K. Google's docs say the Veo 3.1 *preview* models in the Gemini API were shut down on 22 October 2026, with Omni Flash as the migration target [S19] (as reported in search results from the docs; the live page now redirects to AI Studio).
- **Luma Ray3 / Ray 3.2**: native 540p, 720p and 1080p; 4K only via "HiFi" upscale. 16-bit HDR with ACES2065-1 EXR export, but HDR is limited to 720p or 1080p and 5 s clips (EXR download to 540p or 720p per the FAQ). A **Loop** flag exists for 5 s clips but is "not available in Draft Mode", and legacy Loop "occasionally ha[s] abrupt transitions" [S23, S24]. HDR EXR is interesting because it would give a scene-referred plate we could tone-map ourselves.
- **Kling 3.0** added native 4K (3840×2160) in April 2026. Kling 4.0 is in preview with 30 s clips [S26] (secondary sources for 4.0).
- **Runway**: users keep ownership of what they generate, with no non-commercial restriction from Runway (help centre, via search; the page returned 403 to direct fetch) [S25].
- **OpenAI Sora**: the app was discontinued on 26 April 2026 and the API was scheduled to end on 24 September 2026 [S22]. **Not an option.**

**Image models (for still plates).**
- Midjourney: you own your outputs. Companies with more than US$1M a year in revenue must be on the Pro or Mega plan [S27].
- Adobe Firefly: offers contractual IP indemnity to eligible enterprise customers, excluding non-Adobe models and beta features [S28].
- Gemini API: Google "won't claim ownership" of generated content but may generate similar content for others [S21].

**Copyright.** The US Copyright Office's Part 2 report (January 2025) says prompts alone do not make an output copyrightable. Human selection, arrangement or modification can be protected [S29]. In practice, an AI plate in our page is usable but not *ownable*. Anyone could reuse it.

**Can it make seamless, high-res, backlit tropical foliage plates?**
- **Stills: yes.** This is the strongest use. A 4K+ still of a backlit canopy, which we then blur heavily, is indistinguishable from a photo once defocused. **(inference)**
- **Video: partly.** Clips are short, native resolution is 720p (1080p for Luma), and loops come from keyframe matching. Wind is whatever the model invents and cannot be steered live. The sun cannot be moved. Close inspection of fine fronds in generated video often shows shimmer or morphing **(unverified; no formal study found)**.
- **Image-to-depth for layers:** works (see C), with the same edge problems in foliage.

**Vendor churn is a real risk.** Two of the five models named in the brief (Sora and the Veo previews) went away during 2026. **(cited above)**

**Verdict.** Use AI *stills* as the far plate and as look references. Do not build the experience on AI video.

### E. Hybrids (recommended shape)

A layer cake behind the glass, all driven by one wind field and one sun.

| Layer | Distance behind glass (example) | Content | Rendering |
|---|---|---|---|
| L0 Sky and sun | ∞ | Warm gradient plus sun disc held below clipping; optional HDR (EXR) still | Procedural or photo plate |
| L1 Far canopy | 15–40 m | Defocused canopy *plate* (photo or AI still), slowly drifting; plus **instanced bokeh sprites** where sun peeks through gaps, twinkling with gust-driven occlusion | Pre-blurred pyramid; sprites with an aperture texture |
| L2 Mid foliage | 3–10 m | 3D leaf cards (palm fronds, banana) | Cards plus wind; DOF blur via the layer's CoC |
| L3 Near silhouettes | 0.3–2 m | 3D leaf cards (monstera, fig, frangipani, twig) | Cards plus wind; mostly dark with a translucent rim |
| Glass and dust | 0 | (other research doc) | Receives the L2/L3 sun shadows (see Dappled light) |

**Why this works.**
- Detail is spent only where it shows, on the near silhouettes and their translucency. The far field is defocused, so a still plate is enough.
- One wind field gives the far plate's drift, the card sway, the bokeh twinkle *and* the dapples on the dust a shared cause. When a gust comes, everything responds together, with a small delay by distance. That causal coherence reads as real. **(inference)**
- Every control stays live: wind strength (gust amplitude and frequency), sun angle (moves the dapple projection and the rim-light side), and focus depth (CoC per layer).

**Variant E′, a cheaper mobile tier.** Render L2/L3 cards once per frame into a low-resolution transmission texture. Blur per layer from a precomputed pyramid instead of a full-screen gather DOF. See "precomputed blur pyramids" below.

---

## Depth of field and bokeh techniques

### Core approaches

| Technique | How it works | Pros | Cons | Source |
|---|---|---|---|---|
| **Scatter (sprite bokeh)** | Each (half-res) pixel or bright pixel becomes a quad sized by its CoC, multiplied by an aperture texture and added | True aperture shapes and energy-preserving highlights | Overdraw. The Witcher 2 spent up to about 10 ms on bokeh alone; no depth awareness, so near and far bleed | Wronski 2014 [S43] |
| **Highlight-only scatter + gather** | Extract pixels brighter than their 5×5 neighbourhood with a large CoC, splat them as sprites, blur the rest | Pretty bokeh at low cost | Bokeh and blur sizes must match | Pettineo 2011 [S44] |
| **Scatter-as-gather** | Each pixel gathers from neighbours whose CoC could reach it, with a tile max-CoC, separate foreground and background layers, and an alpha mask so silhouettes grow and shrink correctly | High quality at 60 fps; the industry standard since about 2014 | Complex; needs tile passes | Jimenez, *CoD: AW*, SIGGRAPH 2014 [S37]; Abadie "A Life of a Bokeh", UE4 Diaphragm DOF, 2018 [S39, S40] |
| **Single-pass spiral gather** | Golden-angle spiral; equal weights; background samples clamped to 2× the centre CoC | About 30 lines of code; good results | Unphysical; the author admits the weighting is empirical | Gustafsson (Voxagon) 2018 [S38] |
| **Separable circular (complex phasors)** | A disc kernel approximated by a sum of complex Gaussians, run as separable passes | Much faster than brute force for large radii | Ringing with few components; shipped in Frostbite titles | Garcia (EA) 2017 [S41]; Wronski 2017 [S42] |
| **Separable polygonal (hexagon/octagon)** | Skewed box blurs | Cheap hexagonal bokeh | Hexagons look lo-fi; photographers prefer round | McIntosh et al. 2012 [S45]; Wronski [S43] |
| **Pyramidal layered DOF** | Split the image into depth sub-images, blur each with GPU pyramids, composite back to front | Reduces colour bleeding and dark halos | Needs layer separation | Kraus and Strengert 2007 [S46] |

### What three.js gives us today (r187, released 30 October 2026)

- **WebGPU/TSL `DepthOfFieldNode`** [S48]. It renders separate *near* and *far* CoC fields at half resolution, blurs the near CoC so foreground edges spill, and runs a **64-tap bokeh kernel** followed by a **16-tap** fill pass for each field. It cites the Doom 2016 graphics study and the "pixelmischief" bokeh post. Its parameters are focus distance, focal length and bokeh scale. This is a solid starting point.
- **`webgl_postprocessing_dof2`**, a port of Martins Upitis's ring-sampled bokeh shader with pentagon option, threshold, gain and fringe (CA) controls [S49].
- **pmndrs `postprocessing` `DepthOfFieldEffect`**, based on Courrèges' Doom study [S50].

### Bokeh details that sell it

- **Disc shape and blade count.** Unreal's Cinematic DOF exposes blade count and curvature, and polygons show more at smaller apertures [S39]. Recommendation: round discs with a faint polygonal edge (7–9 rounded blades). Wronski argues hexagons look lo-fi [S43].
- **Cat's-eye bokeh.** Toward the frame edges, discs are clipped into ovals because the lens barrel vignettes off-axis light. The effect is strongest wide open on fast lenses and goes away when stopped down [S51]. It is cheap to fake: intersect the aperture disc with a second disc offset radially by `k·screenPos`. **(inference)** It is a strong "real lens" cue.
- **Bright bokeh rims and onion rings.** Real discs often have a brighter rim (from spherical aberration) and slight colour fringing. Wronski bakes CA into the bokeh texture and notes that per-channel *scaling* is more correct than shifting [S43].
- **Highlight energy.** Bokeh must be computed in **linear HDR, before tone mapping and bloom**, or the sun-through-leaves discs come out grey and dull. Pettineo boosts opacity on larger sprites so they read as solid colour [S44].
- **Partial occlusion.** A sharp near leaf should "eat into" the bokeh behind it, and a blurred near leaf should become translucent at its edges. This is exactly the near/far layering problem that Jimenez, Abadie and Wronski spend most of their time on [S37, S40, S43]. Our layered scene gets it nearly for free: blur each layer separately and composite back to front.

### Cheap mobile approaches

- **Per-layer blur instead of per-pixel CoC** (inference, following [S46]). Our layers sit at known depths, so each layer gets a uniform CoC (or a small range). Blur each layer's render target once with a fast blur and composite. No scatter, no tile passes.
- **Precomputed blur pyramids for static or slow layers.** Pre-blur the far plate (L1) into 4–6 levels offline, or once at load, then sample with trilinear interpolation between levels as focus changes. For the leaf atlases, store pre-blurred mip-like versions so a far card samples a blurred texture directly (inference).
- **Dual-Kawase ("dual filter") blur** from ARM for bandwidth-cheap mobile blur and bloom: 4 downsample and 4 upsample passes with different kernels [S47].
- **Bokeh sparkle as instanced sprites** only for the few hundred brightest gaps, not a full-screen scatter [S44].

---

## Dappled light (komorebi)

### Physics in three lines

1. Each small gap between leaves acts as a **pinhole camera** and projects an *image of the sun*. That is why dapples are round (and crescent-shaped during an eclipse) whatever the gap's shape, provided the gap is small relative to its distance from the surface [S52, S53].
2. The sun subtends about **0.53°** (about 0.0093 rad). The size of the projected disc, and equally the **penumbra width** of any leaf edge, is roughly **distance × 0.0093** (about 1/108). This is geometry from the sun's angular size [S53]; the exact constant is my calculation **(inference)**.
   - A leaf 5 cm from the glass: about 0.5 mm penumbra (razor sharp).
   - 1 m away: about 9 mm.
   - 5 m away: about 4.7 cm discs.
   - 20 m away: about 19 cm discs (big, soft, overlapping).
3. So the dapple pattern on the glass is **the leaves' transmission mask convolved with a sun-disc kernel whose radius grows with each leaf's distance**. It is the same mathematics as DOF. Use a **disc kernel, not a Gaussian**: a Gaussian gives mushy blobs, while a disc gives the crisp-edged soft circles of real komorebi. **(inference, from 1 and 2)**

### Rendering approach for our glass

- **Shadow or transmission map from the sun.** Render L2/L3 leaf cards (and optionally L1 as a noise proxy) from the sun's direction into a low-resolution texture that stores **transmission** (leaf translucency tints it green-gold) and **occluder distance to the glass**.
- **Penumbra by distance.** For each glass texel, blur the map with a disc whose radius = `distanceToGlass × 0.0093 × softnessScale`. This is the PCSS idea of a blocker search followed by a variable kernel (see three.js `webgl_shadowmap_pcss` [S74]). Because our occluders come in a few layers, the cheap version blurs each layer's map once with its own fixed disc and multiplies the results (inference, mirroring the per-layer DOF trick).
- **Project onto the dust, not the clear glass.** With the sun behind the pane, what the viewer sees as "light on the glass" is sunlight **forward-scattered by the dust**. Shadowed dust goes dim; dust under a dapple glows. **A wiped clean patch has no scattering medium, so the dapple vanishes there and the world shows through instead.** This interaction is physically right and becomes part of the reward. **(inference)**
- **Warm fringe.** Real dapples have a warm, saturated band where the sun blooms at the shadow edge. Zhao found he needed a third colour band only at sharp light-to-dark transitions [S54]. In a physical pipeline this emerges from bloom plus halation on the bright dapples; a slight hue shift in the penumbra can push it further.
- **Precedent:** Sundial (MIT, October 2026) shows paged virtual shadow maps in three.js WebGPU where "every dapple on the ground is a leaf card's shadow", with alpha-tested foliage supported. On an Intel Xe iGPU it is comparable in cost to CSM (about 6 ms against about 7–10 ms per frame) [S55]. That is far more than we need. Our receiver is one plane, so a single small sun-space map is enough.
- **The video-only variant.** If strategy C were chosen, a thresholded and blurred luminance of the video frame could stand in for the transmission map. It is coherent with the video but cannot move with the sun. **(inference)**

---

## Finishing pipeline (what makes CG read as a photo)

### Why the finish matters

- Holmes, Banks and Farid (2016) showed observers 60 high-quality CG and photo portraits. They classified photos correctly 92% of the time but CG only 60% of the time, and a little training raised CG detection to about 76% [S65]. People are not good at spotting high-quality CG. When they do, the giveaways tend to be *too-clean* images.
- Compositing texts treat grain matching as mandatory: "all film and video footage contains some form of noise or grain", so CG must be given matching grain for a coherent composite [S64].
- Practitioners repeatedly name the same list: lens softness, distortion, chromatic aberration, halation, grain that varies by channel, and frame-to-frame flicker [S64, S63].

### Recommended pass order (linear HDR → display)

1. **Scene render in linear HDR** (half-float), with sensible physical ratios. The sun disc stays far brighter than the sky, and backlit leaf translucency about 1–3 stops under the sky. Exposure follows a physical-camera model (EV100 from aperture, shutter and ISO, as in Frostbite's PBR notes [S61]). The user-facing control is a single "exposure / sun softness" slider. **"Never blown out" is mostly an exposure plus tone-mapper choice.**
2. **DOF and bokeh** in linear HDR [S37, S48].
3. **Bloom** with a dual-filter pyramid [S47]. Keep it subtle and wide, threshold near the sun and dapples only. Unreal's convolution bloom and its **dirt mask** are the reference for "light scattered by dirt on the lens" [S62]. **Use the lens-dirt texture sparingly or not at all**, because our dust layer already *is* the dirt and doubling it reads as a filter. **(inference)**
4. **Halation.** Film's red-orange glow around strong highlights comes from light passing through the emulsion, reflecting off the base or pressure plate, and re-exposing the red-sensitive layer nearest the back [S63]. Implement it as a second, smaller, red-biased bloom from only the brightest pixels. It works well at the rims of backlit leaves.
5. **Chromatic aberration.** Lateral CA increases toward the frame edge, as per-channel radial *scale* rather than a uniform shift [S43]. Keep it to sub-pixel amounts at the centre.
6. **Tone mapping** (see below).
7. **Colour grade.** A 3D LUT exported from a grading tool (three.js has `webgl_postprocessing_3dlut` and a WebGPU version) or a few lift, gamma and gain controls, warm in the highlights and slightly cool-green in the shadows for golden hour. **(inference)**
8. **Vignette.** Natural optical falloff, multiplicative, gentle.
9. **Film grain.** Applied **after tone mapping, in display space, zero-mean, weighted by luminance**: weakest in deep blacks and clipped whites, strongest in midtones. It must animate per frame [S73] and refresh at the display rate. Real grain varies per colour channel [S64].
10. **Dither** before 8-bit output to avoid banding in the smooth sky and bokeh gradients. **(inference; standard practice)**

### Tone mapping: ACES vs AgX vs Khronos PBR Neutral (all built into three.js)

three.js exposes `ACESFilmicToneMapping`, `AgXToneMapping` and `NeutralToneMapping`, the last being Khronos PBR Neutral [S56].

| Operator | Character | For this scene |
|---|---|---|
| **ACES Filmic** | Film-industry look, contrasty. Pushes bright colours toward white and loses saturation, so paper-white does not reach 255 [S58]. Informal reports say very bright saturated colours skew in hue as they clip (unverified beyond practitioner posts [S59]). | Rich and filmic, but the warm sun core can turn yellow or salmon. Good as an alternative "look". |
| **AgX** | Derived from Troy Sobotka's Blender transform. Adjusts primaries *before* the curve so colours desaturate gracefully toward white [S60]. Less saturated than ACES by design; three.js's version is very close to Blender's [S59]. | **Recommended default.** The backlit sun and dapples roll to white without hue skew, which suits "warm, soft, never blown out". Restore saturation in the grade. |
| **Khronos PBR Neutral** | No hue shifts. Base colours map 1:1 up to about 0.8, and the rest is compressed into the top of the range. Designed for e-commerce colour accuracy [S57, S58]. | Wrong tool here. Highlights compress abruptly, and it is "in no way a competitor to AgX or other filmic tone mappers" (Blender proposal, via [S58]). |

Expose all three in the side-panel controller. Final choice should be by eye against reference photographs.

---

## Web examples

| Example | What it shows | Technique notes | Source |
|---|---|---|---|
| three.js `webgpu_postprocessing_dof` | Modern bokeh DOF in TSL | Near/far CoC MRT, half-res, 64-tap plus 16-tap kernels | [S48] |
| three.js `webgl_postprocessing_dof2` | Ring-sampled bokeh with highlight gain, pentagon option, fringe | Port of Martins Upitis's Blender GLSL DOF | [S49] |
| pmndrs `DepthOfFieldEffect` | Production-grade DOF for three.js | Based on the Doom 2016 study | [S50] |
| **Sundial** (Oct 2026, MIT) | Leaf-card dapples on the ground in WebGPU | Paged virtual shadow map; alpha-tested casters; about 6 ms on an iGPU | [S55] |
| **Forest environment**, three.js WebGPU (Oct–Nov 2026) | Credible forest in the browser at 40–50 fps on an iPhone 16 Pro | EZ-Tree instances, fake god rays, **grading + bloom + grain + vignette + slight fisheye** | [S68] |
| **EZ-Tree** | Procedural trees in three.js, MIT | Branch generation, leaf cards, GLB export | [S67] |
| **jzhao.xyz dappled light** | Komorebi as a page background | Procedural noise canopy, L-system branches, depth-scaled blur as penumbra, **warm fringe band**, cursor-driven wind | [S54] |
| Codrops, "Relighting images with depth maps" (Aug 2026) | Depth Anything 3 depth → normals → moving-light shading and soft shadows on a photo | Float-converted and blurred depth to kill banding; ray-marched shadows | [S69] |
| `img-auto-parallax` | Depth Anything V2 Small in the browser for photo parallax | WebGPU with WebGL fallback | [S71] |
| Depth Anything V2 cinematic DOF (dev.to) | In-browser depth → layered blur | Multiple pre-blurred copies composited by depth masks; halos at discontinuities | [S70] |
| Codrops, "Crafting Nature…" (Dec 2025) | Stylised tree scene | Depth through transparency plus dark fog; bloom with a high threshold | [S72] |
| Wronski separable bokeh (Shadertoy `lsBBWy`) | Disc-like separable blur | Complex-phasor kernel | [S42] |
| Voxagon single-pass bokeh | Compact gather bokeh | Golden-angle spiral; background clamp | [S38] |
| `stacked-alpha-video` | Video layers with alpha in WebGL | AV1/HEVC colour-over-alpha | [S33] |

No Awwwards or Codrops piece was found that already does *photoreal backlit tropical foliage with lens-correct bokeh*. The closest are game-engine techniques and the forest demo above. That is an opportunity, and it also means there is no off-the-shelf reference to copy. **(observation)**

---

## Recommendation

**Can a generated background get close to real?** Yes, for this composition, provided we generate it in 3D and *photograph the parts that need to be real*. The framing is on our side. The eye is on the dust and the world behind is defocused, so realism comes from lens behaviour, light energy and motion rather than micro-detail. Those are exactly the things a real-time renderer can model and a video cannot adjust. Pure procedural (A) falls short on near-leaf translucency. Video and AI (C and D) look real per frame but are frozen in wind, sun and focus, they loop, and they cannot cast matching shadows on the dust.

**Pick hybrid E:**

1. **Far (L0–L1):** a 4K+ backlit canopy still. Use a photo we shoot, a CC0 photo or an AI still (Midjourney Pro or Firefly if indemnity matters). Pre-blur it into a pyramid and drift it gently with the wind field. Add **instanced bokeh sprites** for sun gaps, twinkling from wind-driven occlusion.
2. **Mid and near (L2–L3):** **3D leaf cards** from **self-shot tropical leaf atlases** (palm, monstera, banana, frangipani, fig) with colour, alpha and translucency maps. Bootstrap with Poly Haven CC0 plants (pachira, anthurium, calathea) until our own atlases exist.
3. **Wind:** one shared field. Use a gust envelope (layered noise, SpeedTree-style rise and fall), then hierarchical branch sway with random phase (GPU Gems 3 ch. 6), then Crytek detail bending and flutter keyed by vertex colours (ch. 16). Delay gusts slightly by depth.
4. **Dapples:** the same cards rendered from the sun into a small transmission map, **disc-blurred by distance × 0.0093**, modulating the dust's forward-scatter glow. They vanish where the glass is wiped.
5. **DOF:** three.js `DepthOfFieldNode` on WebGPU desktop; **per-layer blur with precomputed pyramids** on mobile; cat's-eye and rim on the bokeh sprites.
6. **Finish:** physical exposure → bloom (dual filter) → halation → subtle CA → **AgX** → warm LUT → vignette → animated luminance-weighted grain → dither. ACES and Neutral available as toggles.

**Next step (spike-sized):** one evening's leaf photo shoot plus a single-layer test, with one monstera card in wind, one far plate and one dapple map on a flat dust texture. Put it side by side against a reference photo before committing to the full stack.

---

## Open risks

1. **Tropical leaf assets.** No CC0 palm, monstera or banana atlases exist on Poly Haven or ambientCG [S3, S5]. Self-shooting is required (cheap, but someone must do it well: even lighting, clean alpha, a backlit pass).
2. **Fab/Megascans browser delivery** is unclear under the Standard License [S7, S8]. Avoid it unless Epic confirms in writing.
3. **Alpha-card shimmer** under wind and DOF on mobile. Needs hashed alpha or alpha-to-coverage plus temporal AA [S66].
4. **Mobile budget.** DOF, bloom, sun-space map and the dust simulation from the other research doc all compete. Plan quality tiers from day one, as the forest demo did [S68].
5. **WebGPU coverage.** Safari 26 ships it [S36], but older iOS and Android devices will need the WebGL2 fallback. The TSL nodes in three.js compile to both, though some effects differ (verify per effect).
6. **AI vendor churn and copyright.** Models disappear (Sora [S22], Veo previews [S19]). Outputs are not copyrightable without human authorship [S29]. Keep AI to replaceable still plates.
7. **The motion uncanny valley.** Wind that is too regular, too uniform across depth, or missing gust *release* (the swing-back) will read as CG faster than any texture flaw [S13]. Budget tuning time with video references of real palms in gusts.
8. **Over-finishing.** Too much grain, CA or lens dirt reads as an Instagram filter. Every finishing effect should default near zero and be tuned against real backlit photos. **(inference)**
9. **Unverified items in this doc:** Ghost of Tsushima gust details [S17], Kling 4.0 specs [S26], AI-video foliage shimmer, ACES hue-skew magnitude [S59], current Safari video-to-texture upload cost [S34].

---

## Sources

1. [S1] Poly Haven — Asset licence (CC0). https://polyhaven.com/license
2. [S2] Poly Haven — FAQ (commercial use, attribution). https://docs.polyhaven.com/en/faq
3. [S3] Poly Haven API — model list and info (`pachira_aquatica_01`, `anthurium_botany_01`, `calathea_orbifolia_01`, `island_tree_01`). https://api.polyhaven.com/assets?t=models , https://api.polyhaven.com/info/pachira_aquatica_01
4. [S4] ambientCG — Licence (CC0 1.0). https://docs.ambientcg.com/license/
5. [S5] ambientCG API — LeafSet atlases and tags. https://ambientcg.com/api/v2/full_json?q=leaf
6. [S6] Digital Production — "Quixel Megascans free again" (13 Nov 2026). https://digitalproduction.com/2026/11/13/quixel-megascans-free-again
7. [S7] Fab — EULA / Standard License summary. https://www.fab.com/eula
8. [S8] Unreal forums — "Can I use 3D assets from Fab's Standard License in a revenue generating web app?" https://forums.unrealengine.com/t/can-i-use-3d-assets-from-fab-s-standard-license-in-a-revenue-generating-web-app/2453541
9. [S9] Pexels — License. https://www.pexels.com/license/
10. [S10] Pixabay — Content License summary. https://pixabay.com/service/license-summary/
11. [S11] Pexels clips: https://www.pexels.com/video/close-up-view-of-the-coconut-leaves-covering-the-sun-6289188/ , https://www.pexels.com/video/palm-leaves-swaying-by-the-wind-blows-3530392/
12. [S12] Pixabay clip: https://pixabay.com/videos/palm-tree-palm-frond-wind-breeze-363/
13. [S13] Zioma, "GPU-Generated Procedural Wind Animations for Trees", GPU Gems 3 ch. 6. https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees
14. [S14] Sousa, "Vegetation Procedural Animation and Shading in Crysis", GPU Gems 3 ch. 16. https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis
15. [S15] SpeedTree Modeler docs — Wind (Games / Legacy). https://docs.unity.com/en-us/speedtree-modeler/10/wind-games , https://docs.unity.com/en-us/speedtree-modeler/10/wind-legacy
16. [S16] Epic — Pivot Painter Tool 2.0. https://dev.epicgames.com/documentation/unreal-engine/pivot-painter-tool-2.0-in-unreal-engine
17. [S17] Wohllaib, "Procedural Grass in Ghost of Tsushima", GDC 2021 (paywalled; details via secondary summaries). https://gdcvault.com/play/1027214
18. [S18] Google — Gemini Omni Flash video docs. https://aistudio.google.com/docs/omni (was ai.google.dev/gemini-api/docs/omni)
19. [S19] Google — Veo 3.1 docs (shutdown notice for preview models, 22 Oct 2026). https://ai.google.dev/gemini-api/docs/veo.md.txt
20. [S20] Google blog — "Gemini Omni 1.1 Flash lets you build with more control". https://blog.google/innovation-and-ai/technology/developers-tools/build-with-gemini-omni-1-1-flash/
21. [S21] Gemini API Additional Terms (archive, 7 Oct 2025). https://ai.google.dev/gemini-api/terms-archive/terms_10_07_25
22. [S22] OpenAI Help — "What to know about the Sora discontinuation". https://help.openai.com/en/articles/20001152
23. [S23] Luma — Ray3 FAQs. https://lumalabs.ai/learning-hub/ray3-faqs
24. [S24] Replicate — Luma Ray 3.2 readme (loop flag, HDR limits). https://replicate.com/luma/ray-3.2/readme
25. [S25] Runway Help — commercial use of generated content. https://help.runwayml.com/hc/en-us/articles/21668707517587
26. [S26] Kling AI — native 4K video model; Kling 4.0 preview press release. https://kling.ai/blog/kling-ai-introduces-native-4k-video-model , https://www.financialcontent.com/article/247pressrelease-2026-9-29-kling-40-preview-brings-30-second-native-4k-video-and-synced-multilingual-audio
27. [S27] Midjourney — Terms of Service. https://docs.midjourney.com/docs/terms-of-service
28. [S28] Adobe — Firefly product description (IP indemnity scope). https://helpx.adobe.com/legal/product-descriptions/adobe-firefly.html
29. [S29] US Copyright Office — Part 2 report, Copyrightability (Jan 2025). https://www.copyright.gov/newsnet/2025/1060.html
30. [S30] Depth Anything V2 (licences per model size). https://github.com/DepthAnything/Depth-Anything-V2
31. [S31] Depth Anything 3 — repo and model cards. https://github.com/ByteDance-Seed/Depth-Anything-3 , https://huggingface.co/depth-anything/da3-giant
32. [S32] Chen et al., "Video Depth Anything" (2025). https://arxiv.org/abs/2501.12375
33. [S33] Jake Archibald — "Video with alpha transparency on the web" (2024). https://jakearchibald.com/2024/video-with-transparency/
34. [S34] WebKit bugs on video→WebGL texture upload. https://bugs.webkit.org/show_bug.cgi?id=216250 , https://bugs.webkit.org/show_bug.cgi?id=231031
35. [S35] MDN — `GPUDevice.importExternalTexture()`. https://developer.mozilla.org/en-US/docs/Web/API/GPUDevice/importExternalTexture
36. [S36] web.dev — "WebGPU is now supported in major browsers". https://web.dev/blog/webgpu-supported-major-browsers
37. [S37] Jimenez, "Next Generation Post Processing in Call of Duty: Advanced Warfare", SIGGRAPH 2014. https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/ , https://advances.realtimerendering.com/s2014/index.html
38. [S38] Gustafsson, "Bokeh depth of field in a single pass" (2018). https://blog.voxagon.se/2018/05/04/bokeh-depth-of-field-in-single-pass.html
39. [S39] Epic — Cinematic Depth of Field. https://dev.epicgames.com/documentation/en-us/unreal-engine/cinematic-depth-of-field-in-unreal-engine
40. [S40] Abadie, "A Life of a Bokeh", SIGGRAPH 2018 Advances (described in "A Hybrid System for Real-time Rendering of Depth of Field Effect in Games", 2022). https://arxiv.org/pdf/2210.06158
41. [S41] Garcia (EA), "Circular Separable Convolution Depth of Field" (2017). https://www.ea.com/frostbite/news/circular-separable-convolution-depth-of-field
42. [S42] Wronski, "Separable disk-like depth of field" (2017). https://bartwronski.com/2017/08/06/separable-bokeh/
43. [S43] Wronski, "Bokeh depth of field – going insane! part 1" (2014). https://bartwronski.com/2014/04/07/bokeh-depth-of-field-going-insane-part-1/
44. [S44] Pettineo, "How To Fake Bokeh (And Make It Look Pretty Good)" (2011). https://therealmjp.github.io/posts/bokeh
45. [S45] McIntosh, Riecke, DiPaola, "Efficiently Simulating the Bokeh of Polygonal Apertures in a Post-Process Depth of Field Shader", CGF 2012. https://diglib.eg.org/handle/10.1111/v31i6pp1810-1822
46. [S46] Kraus and Strengert, "Depth-of-Field Rendering by Pyramidal Image Processing", Eurographics 2007. https://www.cs.cit.tum.de/cg/research/publications/2007/depth-of-field-rendering-by-pyramidal-image-processing/
47. [S47] Bjørge (ARM), "Bandwidth-Efficient Rendering", SIGGRAPH 2015 (dual filter blur). https://community.arm.com/cfs-file/__key/communityserver-blogs-components-weblogfiles/00-00-00-20-66/siggraph2015_2D00_mmg_2D00_marius_2D00_slides.pdf
48. [S48] three.js — `DepthOfFieldNode.js` source and WebGPU DOF example. https://github.com/mrdoob/three.js/blob/dev/examples/jsm/tsl/display/DepthOfFieldNode.js , https://threejs.org/examples/webgpu_postprocessing_dof.html
49. [S49] three.js — `webgl_postprocessing_dof2` / `BokehShader2.js`. https://threejs.org/examples/webgl_postprocessing_dof2
50. [S50] pmndrs postprocessing — `DepthOfFieldEffect`. https://pmndrs.github.io/postprocessing/public/docs/class/src/effects/DepthOfFieldEffect.js~DepthOfFieldEffect.html
51. [S51] Kasson, "Bokeh: can you see cat's eyes"; Pentax Forums cat's-eye review. https://blog.kasson.com/the-last-word/bokeh-can-you-see-cats-eyes , https://www.pentaxforums.com/reviews/hd-pentax-d-fa-50mm-f1-4-sdm-aw/cats-eyes.html
52. [S52] NSTA, "Unnoticed sunballs all around us" (2022). https://www.nsta.org/science-teacher/science-teacher-mayjune-2022/unnoticed-sunballs-all-around-us
53. [S53] Bunn (Univ. of Richmond), "Pinholes and eclipses". https://blog.richmond.edu/physicsbunn/?p=1141
54. [S54] Zhao, "dappled light". https://jzhao.xyz/posts/dappled-light
55. [S55] Sundial — paged sun shadows for three.js WebGPURenderer (Oct 2026). https://discourse.threejs.org/t/sundial-paged-virtual-sun-shadows-for-three-js-webgpurenderer-mit-on-npm/94912
56. [S56] three.js — `src/constants.js` (tone mapping constants), r187 release. https://github.com/mrdoob/three.js/blob/dev/src/constants.js , https://github.com/mrdoob/three.js/releases
57. [S57] Khronos — PBR Neutral tone mapper. https://github.com/KhronosGroup/ToneMapping/blob/main/PBR_Neutral/README.md
58. [S58] model-viewer — Tone mapping explainer (ACES vs AgX vs Neutral). https://modelviewer.dev/examples/tone-mapping
59. [S59] three.js forum — "Is AgX tonemapping implemented correctly?"; "Tone Mapping Overview". https://discourse.threejs.org/t/is-agx-tonemapping-implemented-correctly/60609 , https://discourse.threejs.org/t/tone-mapping-overview/75204
60. [S60] darktable manual — AgX module. https://docs.darktable.org/usermanual/5.8/en/module-reference/processing-modules/agx/
61. [S61] Lagarde and de Rousiers, "Moving Frostbite to Physically Based Rendering", SIGGRAPH 2014 (physical camera). https://blog.selfshadow.com/publications/s2014-shading-course/frostbite/s2014_pbs_frostbite_slides.pdf
62. [S62] Epic — Bloom (convolution, dirt mask). https://dev.epicgames.com/documentation/en-us/unreal-engine/bloom-in-unreal-engine
63. [S63] Anti-halation backing (Wikipedia); Dehancer, "Halation". https://en.wikipedia.org/wiki/Anti-halation_backing , https://blog.dehancer.com/articles/halation/
64. [S64] Lanier, *Professional Digital Compositing* (Sybex/Wiley), ch. 8 "DI, Color Grading, Noise, and Grain". https://www.oreilly.com/library/view/professional-digital-compositing/9780470452615/ch08.html
65. [S65] Holmes, Banks, Farid, "Assessing and improving the identification of computer-generated portraits" (2016); Mader, Banks, Farid (2017). https://hfarid.org/downloads/publications/tap16.pdf , https://hfarid.org/downloads/publications/perception17.pdf
66. [S66] Wyman and McGuire, "Hashed Alpha Testing" (NVIDIA, 2017). https://research.nvidia.com/publication/2017-02_hashed-alpha-testing
67. [S67] EZ-Tree (MIT) and Codrops "Fractals to Forests". https://github.com/dgreenheck/ez-tree , https://tympanus.net/codrops/2025/01/27/fractals-to-forests-creating-realistic-3d-trees-with-three-js/
68. [S68] "Forest Environment Built with Three.js and WebGPU" (Oct–Nov 2026). https://discourse.threejs.org/t/forest-environment-built-with-three-js-and-webgpu/96126
69. [S69] Codrops, "Relighting Images with Depth Maps and Three.js" (Aug 2026). https://tympanus.net/codrops/2026/08/19/relighting-images-with-depth-maps-and-three-js/
70. [S70] dev.to, "Building cinematic depth in the browser with Depth Anything V2 Small and WebGPU". https://dev.to/martindelophy/building-cinematic-depth-in-the-browser-with-depth-anything-v2-small-and-webgpu-1k07
71. [S71] Codrops Discover — `img-auto-parallax`. https://tympanus.net/codrops/discover/img-auto-parallax/
72. [S72] Codrops, "Crafting Nature Beyond Technology" (Dec 2025). https://tympanus.net/codrops/2025/12/04/crafting-nature-beyond-technology-a-project-from-roots-to-leaves/
73. [S73] Unity (legacy) — Grain post-processing (luminance contribution). https://docs.unity3d.com/560/Documentation/Manual/PostProcessing-Grain.html
74. [S74] three.js — `webgl_shadowmap_pcss` example. https://threejs.org/examples/webgl_shadowmap_pcss.html
