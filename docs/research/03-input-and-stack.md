# 03 — Input (Pointer Events in 2026) and Rendering Stack

Research spike for **Dusty Glass**. Scope: question 5 (input) and question 6 (stack). No app code.
Date of research: **2026-12-17**. Current browser versions at time of writing (from MDN browser-compat-data 8.1.14, published 2026-12-17): **Chrome 159**, **Firefox 162**, **Safari / iOS Safari 27.3** (27.4 in beta), **Samsung Internet 31**.

Confidence tags used below:

- **[V]**: verified against a primary source (spec, MDN BCD, vendor release notes, official docs, or the library's own package).
- **[S]**: read directly from browser engine source code (WebKit or Chromium `main`). This is strong evidence, but shipping builds can differ.
- **[U]**: unverified, anecdotal, or device-dependent. **Test on real hardware before relying on it.**

---

## Summary

**Input**

- Pointer Events Level 3 became a **W3C Recommendation on 30 June 2026** [V]. `altitudeAngle`/`azimuthAngle`, `getCoalescedEvents()` and `getPredictedEvents()` now work in all engines. Safari added coalesced and predicted events in **18.2** [V].
- **Real pressure exists only for pens**: Apple Pencil, S Pen, Surface Pen, and Wacom through Windows Ink or Chrome on macOS.
  - **iPhone and iPad fingers report pressure 0.** WebKit maps `UITouch.force`, which is 0 on devices without 3D Touch. This does not follow the spec's 0.5 default [S][U].
  - **Android fingers report a device-calibrated "approximate" pressure.** It is not trustworthy across devices [V][U].
  - **Mice and trackpads report 0.5 while pressed** in Chrome, Firefox and Safari [S]. The Mac Force Touch trackpad's force is exposed **only in Safari**, through the non-standard `webkitForce`/`webkitmouseforcechanged` [V][S].
- **Contact size is the most useful signal for fingers.**
  - iOS reports `width = height = 2 × UITouch.majorRadius` [S].
  - Chrome Android reports touch major/minor in CSS px [S].
  - Mice report 1 [V].
- **Recommended input model:** build one normalized `StrokeSample` from every pointer. Its fields are position (coalesced), time, a pressure estimate, a contact radius, and tilt.
  - Use real pressure when the device clearly has it (a pen, or a varying value).
  - Otherwise estimate pressure from **dwell time and slowness**.
  - Use contact size, plus multi-touch clustering, to choose between the **fingertip (carve)** and **palm/sleeve (smear)** regimes.
- **Lock down the page:** `touch-action: none`, a fixed full-viewport canvas, no scrollable body, `user-select: none` / `-webkit-touch-callout: none`, and pointer capture.
  - iOS edge-swipe navigation and the 3-finger undo gesture **cannot be fully disabled** from a web page [U].

**Stack**

- **WebGPU** is now on by default in Chrome/Edge desktop (113+), Chrome Android (121+, Android 12+, Qualcomm/ARM GPUs), Safari 26+ on macOS, iOS, iPadOS and visionOS, Firefox 141+ on Windows, and Firefox 145/147+ on Apple Silicon macOS [V].
  - It is **still missing on Firefox Android, Firefox Linux and most Linux Chrome**, and is TBD on Samsung Xclipse GPUs [V].
- **three.js r187** (released 2026-10-30) is the strongest fit [V].
  - `WebGPURenderer` with TSL **falls back to WebGL2 automatically** [V][S].
  - It ships TSL post nodes for bloom, depth of field, film grain, lens dirt, god rays, Gaussian blur and chromatic aberration, plus AgX and Neutral tone mapping [V].
  - Its own manual still calls `WebGPURenderer` "experimental". There are open reports of CPU overhead and iOS WebKit WebGPU bugs [V].
- **Mobile float targets:** use **RGBA16F (half float)** everywhere. Half float is renderable, linear-filterable and blendable on iPhone with both WebGL2 and WebGPU.
  - Do not rely on **32-bit float filtering or blending on iPhone**: OES_texture_float_linear is iPad-only, and EXT_float_blend was removed in iOS 16 [V].
- **Recommendation:** use three.js r187 (pinned) with `WebGPURenderer` and TSL, the automatic WebGL2 fallback, and fragment-shader ping-pong for every simulation field.
  - Treat compute as an optional enhancement, not a requirement.
  - Use Tweakpane v4 for the hidden panel, Vite 8 with TypeScript, and deploy as a static site.
  - Gate this on a **2–3 day device spike**: iPhone with Safari 27, a mid-range Android, and Firefox on Windows. If `WebGPURenderer` disappoints, the planned fallback is `WebGLRenderer` with GLSL `ShaderMaterial` and pmndrs/postprocessing.

---

## Input support matrix

### Table A — Pointer Events API surface (MDN BCD 8.1.14, versions where support was added) [V]

| Feature | Chrome / Edge desktop | Chrome Android | Samsung Internet | Firefox desktop | Firefox Android | Safari macOS | Safari iOS/iPadOS |
|---|---|---|---|---|---|---|---|
| `pressure`, `width`, `height`, `tiltX/Y` | 55 | 55 | 6.0 | 59 | 79 | 13 | 13 |
| `tangentialPressure`, `twist` | 57 | 57 | 7.0 | 59 | 79 | 13 | 13 |
| `altitudeAngle`, `azimuthAngle` | 86 | 86 | 14.0 | 131 | 131 | 18.2 | 18.2 |
| `getCoalescedEvents()` | 58 | 58 | 7.0 | 59 | 79 (**partial**) | 18.2 | 18.2 |
| `getPredictedEvents()` | 77 | 77 | 12.0 | 89 | 89 | 18.2 | 18.2 |
| `pointerrawupdate` event | 77 | 77 | 12.0 | 148 | 148 | **no** | **no** |
| `setPointerCapture` | 55 | 55 | 6.0 | 59 | 79 | 13 | 13 |
| `persistentDeviceId` | 128 | 128 | 28.0 | 141 | 141 | no | no |
| Touch Events `Touch.force` / `radiusX` | 38 | 38 | 3.0 | 52 (partial) | 6 | **no** | 10 |
| `Touch.altitudeAngle` / `touchType` (WebKit-only) | no | no | no | no | no | no | 10 |
| `MouseEvent.webkitForce` | no | no | no | no | no | 9 | 9 |
| `webkitmouseforcechanged` event | no | no | no | no | no | 9 | no |
| CSS `touch-action: none` | 36 | 36 | 3.0 | 52 | 52 | 13 | 13 |
| `touch-action: pan-up/down/left/right` | 55 | 55 | — | yes | yes | no | **no** |
| `overscroll-behavior` | 144 (full) | 144 | 31 | 150 (full) | 150 | 16 (partial) | 16 (partial) |
| `desynchronized` for **WebGL/WebGL2** | 81 | 75 | 11.0 | no | no | **no** (2D only, 15+) | **no** (2D only, 15+) |

### Table B — What each device actually reports in practice

| Platform / device | `pointerType` | `pressure` | `width`/`height` (contact) | Tilt / altitude / azimuth | `twist` | Hover | Notes |
|---|---|---|---|---|---|---|---|
| **iPhone, finger** (Safari; all iOS browsers are WebKit) | `touch` | **0** on all current iPhones (no 3D Touch). WebKit sets pressure = `force / maximumPossibleForce`, and 0 if the max is 0 [S][U]. This deviates from the spec's 0.5 default. | `2 × UITouch.majorRadius`, so width == height. Coarse and quantized (UIKit reports a tolerance) [S]. **This is the best finger signal on iOS.** | altitude fixed at π/2 for touch [S] | 0 | no | Touch Events `Touch.force` is also 0 on non-3D-Touch phones [U]. |
| **iPad, finger** | `touch` | 0 [S][U] | `2 × majorRadius` [S] | π/2 | 0 | no | Same as iPhone. |
| **iPad, Apple Pencil 1/2/USB-C** | `pen` | Real, normalized `force / maximumPossibleForce` [S] | `2 × majorRadius` (small) [S] | Real `altitudeAngle` / `azimuthAngle`; `tiltX/Y` derived from them [S] | 0 by default [S] | Pencil 2 on M2+ iPad Pro: hover is dispatched [V, WebKit staff in bug 296943]. Tilt and roll are not reported while hovering [U]. | Pencil input can reach 240 Hz. Use `getCoalescedEvents()` (18.2+) [V]. A 2025 report says Pencil Pro `pointermove` looked under-sampled compared with `touchmove` [U]. |
| **iPad, Apple Pencil Pro** | `pen` | Real [S] | as above | Real | **Barrel roll → `twist` sits behind an experimental WebKit setting.** It was still always 0 on iPadOS 26.4.1 as of Apr 2026 [V, WebKit bugs 296943 and 298276]. | yes | **Squeeze and haptics are not exposed to the web** [U]. |
| **Android phone, finger** (Chrome / Samsung Internet) | `touch` | `MotionEvent.getPressure()`, "approximate … normalized 0 (no pressure) to 1 (normal pressure)", calibration-dependent [V Android docs][S]. Many devices derive it from contact area or report near-constant values [U]. | Touch major/minor axis converted to CSS px [S]. Generally meaningful [U]. | `tiltX/Y` 0 for finger | 0 | no | Treat pressure as a hint only. Detect whether it varies before trusting it (see the model below). |
| **Android, S Pen / USI stylus** | `pen` | Real [U] | small | Real tilt on most pens [U] | device-dependent | Samsung S Pen hover → `pointermove` with `buttons=0` [U] | Chromium on Android converts tilt and orientation to `tiltX/Y` [S]. |
| **Desktop mouse** (all browsers) | `mouse` | **0.5 while a button is down, 0 otherwise** [V spec][S Chromium and WebKit] | 1 × 1 [V] | 0 | 0 | yes (always "hovering") | No contact size. Use synthetic pressure plus a size modifier. |
| **Mac Force Touch trackpad, Chrome / Firefox** | `mouse` | 0.5 [S Chromium: NSEvent pressure is read only for tablet subtypes] | 1 | — | — | yes | No force data in Chrome. Firefox not checked in source [U]. |
| **Mac Force Touch trackpad, Safari** | `mouse` | 0.5 on the PointerEvent [S] | 1 | — | — | yes | **`event.webkitForce` = NSEvent `stage + pressure`, roughly 0–3** [S]. `WEBKIT_FORCE_AT_MOUSE_DOWN`=1, `WEBKIT_FORCE_AT_FORCE_MOUSE_DOWN`=2 [V]. Fires `webkitmouseforcechanged` between `mousedown` and `mouseup` [V]. **Safari-only.** |
| **Windows Precision touchpad** | `mouse` (cursor) | 0.5 | 1 | — | — | yes | Firefox handles touchpad gestures via DirectManipulation, bypassing WM_POINTER [V Firefox docs]. `touch-action` does not affect laptop touchpads (Firefox bug 1849690) [V]. |
| **Windows touchscreen** (Chrome / Edge) | `touch` | Usually 0.5, or real if the digitizer reports it [U] | From WM_POINTER contact rect when the digitizer provides it [U] | — | — | no | Firefox: Mozilla's own notes report touch problems on some Surface and XPS hardware [V]. |
| **Surface Pen / Wacom on Windows** (Chrome, Edge, Firefox) | `pen` | Real | small | Real tilt | Real on pens with rotation [U] | yes | Wacom needs "Use Windows Ink" enabled in the driver [U]. `tangentialPressure` (airbrush wheel) reports 0 on Windows in Chrome and Firefox (Firefox bug 1823822) [V]. |
| **Wacom on macOS, Chrome** | `pen` | Real (`NSEvent pressure` for tablet-point events) [S] | small | Real tilt; twist from `rotation` [S] | yes [S] | yes | |
| **Wacom on macOS, Safari** | probably `mouse` | probably 0.5 [S/U]: WebKit's macOS event factory has no tablet-point handling, only Force Touch stages | 1 | — | — | yes | Test before claiming pen support on Safari macOS. |
| **Wacom on macOS, Firefox** | `pen` [U] | Real [U] | — | [U] | [U] | yes | Not checked in source. |

### Event timing and latency facts

- **Chrome aligns `pointermove` to rAF.** Since Chrome 60, continuous events are dispatched just before the `requestAnimationFrame` callback. `getCoalescedEvents()` recovers the full-rate path [V].
- **`pointerrawupdate`** (Chrome 77+, Firefox 148+, not Safari) fires as soon as possible. MDN notes that it is not more precise than coalesced `pointermove` [V]. It is useful only if work is done outside rAF, which is not our case.
- **`getPredictedEvents()`** is meant "to reduce perceived latency" [V]. Use it only for a *visual leading edge*. Never commit predicted samples into the dust simulation.
- **`desynchronized: true`** on a WebGL context is Chromium-only. For WebGL, the Chrome article recommends `preserveDrawingBuffer: true` to avoid flicker [V]. It is **not available for WebGPU canvases**, and Safari supports it only for 2D canvases [V]. **Not worth it for a multi-pass, full-screen renderer.** Low latency comes from rAF-aligned coalesced input and a fast frame instead.
- **iOS frame rate:**
  - Safari is **capped near 60 fps by default** on ProMotion devices, behind the "Prefer Page Rendering Updates near 60fps" feature flag [U, multiple reports].
  - **Low Power Mode throttles rAF to about 30 fps**, which an Apple engineer described as intentional in WebKit bug 215745 [V].
  - The sim and animation must be **delta-time based**, not frame-count based.

### iOS / mobile gesture quirks

| Quirk | Mitigation | Status |
|---|---|---|
| Scroll, pinch, double-tap zoom on the canvas | `touch-action: none` on the canvas and its full-viewport container. WebKit fixed double-tap zoom with `touch-action:none` in 2019 (r247212) [V]. An older WebKit bug reports absolutely-positioned elements still zooming (bug 218015) [U]. | Mostly solved. Also set `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`. |
| Pull-to-refresh (Chrome Android; Safari iOS 15+) | No scrollable document: `html, body { height:100%; overflow:hidden; overscroll-behavior:none }` plus `touch-action:none` on the canvas. Chrome 144+ fully supports `overscroll-behavior` [V]. Safari's support is partial and has no effect on non-scrollable containers [V]. | Solved when nothing scrolls. |
| Long-press text selection, loupe, callout | `user-select:none` (Safari 27.3 unprefixed; keep `-webkit-user-select` for older) [V], `-webkit-touch-callout:none` [V]. `preventDefault()` on `contextmenu` and `selectstart`. | Solved. |
| `preventDefault()` in `pointerdown` | Safari 27 beta fixed it so it now correctly suppresses `mousedown`/`mouseup` on iOS [V WWDC26 post]. | Fixed in 27. |
| Edge swipe back/forward (Safari browser UI) | Cannot be disabled reliably. `preventDefault()` on the `touchstart` that begins the gesture is a community workaround [U]. Keep critical interaction away from the left and right 16–20 px edges. | **Open risk.** |
| 3-finger undo / copy / paste HUD (iOS 13+) | Not suppressible: WebKit bug 250792 reports it fires even after `preventDefault()` on touch events [V]. **Avoid designing 3+ finger interactions on iOS.** | **Open risk.** |
| iPhone fullscreen | `requestFullscreen` is iPad-only on iOS. It shows an overlay button and swipe-down exits [V]. On iPhone, rely on `position:fixed; inset:0` and `100dvh`. | Accept. |
| VoiceOver double `pointerdown` | Fixed in Safari 27.3 [V]. | Fixed. |
| Screen dimming during a long session | `navigator.wakeLock` iOS 18.4+ (not in Home Screen web apps), Chrome 84+ [V]. | Optional. |

---

## Recommended input model

**Goal:** every input device drives the same two physical regimes.

- **Carve (fingertip):** a crisp path with pushed-up ridges.
- **Smear (palm or sleeve):** redistributes the dust.

A third axis, **"working the glass"**, also applies. It comes from pressure and dwell: pressing harder or lingering longer reveals more clarity and photorealism, as the user asked.

### 1. Event plumbing

```
canvas (position:fixed; inset:0; touch-action:none; user-select:none; -webkit-touch-callout:none)
  pointerdown  → setPointerCapture(e.pointerId); create PointerTrack
  pointermove  → for each ce of (e.getCoalescedEvents?.() ?? [e]) push RawSample
                 predicted = e.getPredictedEvents?.() ?? []  → store for leading-edge preview only
  pointerup / pointercancel / lostpointercapture → finalize track
  contextmenu, selectstart, gesturestart (WebKit) → preventDefault()
```

- Keep **raw samples in a per-pointer ring buffer** with `timeStamp`, x/y (CSS px → normalized glass UV), `pressure`, `width`/`height`, `altitudeAngle`/`azimuthAngle`, `twist`, `pointerType` and `buttons`.
- **Consume samples once per rAF.** Convert them into GPU "stamps" (capsule segments) and upload them as a small instanced-quad buffer or uniform array to the dust pass. Never touch GPU state inside event handlers.
- Cap stamp spacing at about 0.25 × radius, and interpolate with Catmull-Rom between coalesced samples. On Safari before 18.2 there are no coalesced events, so interpolation matters more.

### 2. Classify the pressure source per pointer (decide once, refine over about 150 ms)

| Condition | `pressureSource` |
|---|---|
| `pointerType === 'pen'` and pressure ∉ {0, 0.5} at any sample | `real` |
| `pointerType === 'touch'` and pressure varies (stddev > 0.02 over first ~10 samples, values not stuck at 0/0.5/1) | `real-ish`: blend 50/50 with the synthetic estimate, because Android calibration varies |
| Safari `mouse` with `webkitForce` > 0 on a Force Touch trackpad | `force-touch`: map (webkitForce − 1) / 2 → 0..1 |
| everything else (iOS fingers = 0, mice = 0.5, Precision touchpads) | `synthetic` |

### 3. Synthetic pressure: dwell plus slowness

Keep a per-pointer "work" accumulator. Effective pressure:

- `speed` is the smoothed speed in glass-widths per second.
- `dwell` accumulates while the pointer stays within about 0.6 × radius of an anchor. Reset the anchor when the pointer leaves that radius.
- `pDwell = 1 − exp(−dwell / τ)`, with τ ≈ 0.6–1.2 s (tunable).
- `pSlow = clamp(1 − speed / vRef, 0, 1)^γ`. Slow, deliberate strokes press harder.
- `pSynthetic = mix(pBase, 1, max(pDwell, 0.6·pSlow))`, with pBase ≈ 0.35.
- `p = pressureSource === 'real' ? mix(real, pSynthetic, 0.15) : pSynthetic`.
- Smooth `p` with a **One-Euro filter** to remove jitter without lag.

**Mapping to visuals:**

- `p` sets **removal per pass**. Light strokes thin the dust; hard or lingering strokes clear it fully.
- `p` also sets **ridge height**: displaced dust is deposited on the stroke borders in proportion to the removed amount.
- `dwell` additionally feeds a slow **"clarity" accumulator** in the dust field, which handles the user's "the longer, the more photoreal" request. Fully cleared, long-worked glass reveals the sharpest background and the strongest light.

### 4. Contact size: finger or palm

| Source | Radius estimate |
|---|---|
| `touch` with `width > 1` | `r = 0.5 × max(width, height)` CSS px, smoothed. iOS quantizes it, so low-pass it. |
| `pen` | `r = rPen × (0.6 + 0.8p)`. Tilt (low altitude) widens and elongates the stamp along the azimuth, like a side-of-finger wipe. |
| `mouse` / trackpad | `r = rDefault`. Modifiers: **Shift or right-button = palm/sleeve**, wheel adjusts size, and speed above vFast widens slightly. |

- **Regime choice:**
  - `r < rCarveMax` (≈ 22–28 CSS px; tune) → **carve**: hard-edged removal plus ridge deposit.
  - `r > rSmearMin` (≈ 40 CSS px) → **smear**: advect dust along the stroke velocity, writing into the velocity field.
  - In between → blend.
- **Multi-touch palm:** if 2 or more touch pointers are simultaneously within about 80 px of each other, merge them into one smear contact with their bounding radius. On iOS, **avoid requiring 3 or more fingers**, because of the system undo HUD.

### 5. Robustness rules

- Treat `pointercancel` as a soft lift. iOS sends it when system gestures take over.
- Ignore `isPrimary === false` mouse emulation. Multiple touches are fine; each `pointerId` is its own track.
- Normalize by **CSS px relative to glass size**, not device px, so stroke feel is DPR-independent.
- Every parameter (τ, vRef, γ, rCarveMax, rSmearMin, pBase, One-Euro params) goes on the tuning panel.
- Build a debug overlay that shows `pointerType`, raw pressure, width/height, the estimated p, r and regime. It is essential during device testing because many matrix cells above are marked [U].

---

## Stack comparison table

Bundle sizes were **measured for this spike**: esbuild 0.25 minify, ESM, gzip -9, with a minimal entry that creates a renderer, a full-screen quad or shader, and a half-float render target. Real apps grow from there.

| Option | Version (npm, Dec 2026) | WebGPU | WebGL2 | Auto fallback | Compute | Post-processing ecosystem | Tone mapping | Measured min+gz | Maintenance | Fit for Dusty Glass |
|---|---|---|---|---|---|---|---|---|---|---|
| **Raw WebGL2** | — | ✗ | ✓ | n/a | ✗ (fragment ping-pong; transform feedback) | write your own | write your own | ~0 KB | you | Max control, runs everywhere. You build everything: RT management, DoF, bloom, loaders. |
| **twgl.js** | 7.0.5 | ✗ | ✓ helpers | n/a | ✗ | none | none | **17 KB** | active (pushed 2026-12-01) | Thin helper over raw WebGL2. Good for a tiny sim core. |
| **OGL** | 1.0.11 (Jan 2025) | ✗ | ✓ (falls back to WebGL1) | n/a | ✗ | a few examples (GPGPU, post) | DIY | 14 KB | slow (last push Apr 2025) | Lean and pleasant, but stale. Not recommended as the base. |
| **regl** | 2.1.1 (Nov 2024) | ✗ | **✗ (WebGL1 only)**; WebGL2 issue closed | n/a | ✗ | — | — | 40 KB | dormant | **Rule out.** |
| **three.js `WebGLRenderer`** | **r187** (0.187.0, 2026-10-30) | ✗ | ✓ | n/a | ✗ (GPGPU via RTs) | **pmndrs/postprocessing 6.39.6** (requires three <0.188) and addons | ACES, **AgX**, **Neutral** [V constants] | **129 KB** (+ ~16 KB pmndrs on top) | maintained, but "no plans to add larger new features" [V manual] | Most proven path today. GLSL `ShaderMaterial`, mature post, works on every device. |
| **three.js `WebGPURenderer` + TSL** | r187 | ✓ | ✓ backend | **✓ automatic** (`getFallback` → `WebGLBackend`; `forceWebGL` option) [V][S] | ✓ on WebGPU; WebGL backend emulates simple compute via transform feedback [S] | **TSL display nodes in r187:** Bloom, DepthOfField, Film (grain), lensDirt, Godrays, GaussianBlur, boxBlur, hashBlur, ChromaticAberration, Sharpen, Lut3D, FXAA/SMAA/TRAA, TAAU, FSR1, MotionBlur, etc. [V package listing]. `RenderPipeline` (renamed from `PostProcessing` in r183) with built-in MRT and automatic pass merging [V]. | AgX, Neutral, ACES via `renderOutput()` [V] | **219 KB** (includes TSL, both backends, RenderPipeline) | very active (release about every 4–8 weeks) | **Best fit:** one shader codebase (TSL → WGSL/GLSL), modern post, compute available. The manual says "still in an experimental state" [V]. |
| **Babylon.js** | 9.40.0 (9.0 released 2026-03-26) | ✓ | ✓ | ✓ (separate engine classes) | ✓ (ComputeShader on WebGPU) | built-in pipeline (DoF, bloom, grain, tone mapping), Frame Graph | ACES, Khronos PBR Neutral | **197 KB** (Engine + Scene + EffectRenderer) | very active (Microsoft) | Capable and stable on both backends. Heavier, more opinionated, and a smaller creative-coding community for this kind of piece. A solid plan B. |
| **PixiJS v8** filters | 8.23.0 | ✓ (opt-in `preference:'webgpu'`; WebGL is the default) [V] | ✓ | ✓ | limited | filters (needs GLSL **and** WGSL per filter for dual backends) [V] | DIY | 154 KB | very active | 2D-first. No depth or 3D foliage, and you write filters twice. **Not a fit.** |
| **Raw WebGPU** | — | ✓ | ✗ | ✗ (you'd maintain a WebGL2 path too) | ✓ full | DIY | DIY | ~0 KB | you | Best ceiling, but you would maintain two renderers. Not justified for a fill-rate-bound, few-draw-call piece. |
| *(React)* **@react-three/fiber** | 9.8.2 | via three | via three | via three | via three | drei, react-postprocessing | — | +React | active | Only if the project wants React. Leva becomes natural then. Unnecessary for a single canvas page. |

### Why three.js `WebGPURenderer` performance complaints mostly don't apply here

- The reported gaps are **CPU per-draw overhead** with thousands of meshes and slow first-frame compiles. Examples: 4,000 meshes at 9.7 ms vs 4.5 ms CPU on r183 (forum, May 2026); a 20k-cube scene 4× slower (issue #30560) [V].
- Dusty Glass is **fill-rate bound with tens of draw calls**: a few full-screen passes plus some instanced leaf cards. Pre-compile with `renderer.compileAsync()` (parallel pipeline compile added in r187 [V]) behind a fade-in to hide first-frame cost.

---

## WebGPU status (December 2026)

| Browser / platform | Status | Source |
|---|---|---|
| Chrome / Edge — Windows, macOS, ChromeOS | Shipped since 113 | gpuweb wiki (edited 2026-10-02) [V] |
| Chrome — Android | 121+ on Android 12+ with Qualcomm/ARM/Intel GPUs. Imagination GPUs on Android 16+ from 139. **Samsung Xclipse: TBD** | gpuweb wiki [V] |
| Chrome — Android, older GLES 3.1 devices | **Compatibility mode** (opt-in `requestAdapter({featureLevel:'compatibility'})`) shipped around Chrome 146 | Chrome "New in WebGPU 146" (2026-02-25) [V] |
| Chrome — Linux | Intel Gen12+ from 144; NVIDIA on Wayland from 147; others behind a flag | gpuweb wiki [V] |
| Chrome — Windows ARM64 | Behind a flag | gpuweb wiki [V] |
| Safari — macOS 26+, iOS 26+, iPadOS 26+, visionOS 26+ | **On by default since Safari 26.0** (Sept 2025). `navigator.gpu` requires OS 26+, so Safari on Sequoia has none. | WebKit Safari 26.0 post; WebKit bug 299237 [V] |
| Safari 27.x (current 27.3) | 27: WGSL `clip_distances`, `onuncapturederror` fix. 27.2: `executeBundles` frame-drop fix. **27.3: subgroups**, async pipeline stall fix, Web Inspector shader editing. | WebKit blog posts for 27 / 27.2 / 27.3 [V] |
| Firefox — Windows | Shipped 141 | gpuweb wiki; MDN BCD [V] |
| Firefox — macOS | Apple Silicon: 145 (macOS 26+), 147 (all macOS). Intel Macs: Nightly only. | gpuweb wiki [V] |
| Firefox — Linux | Nightly only ("expect to ship in 2026"; not shipped per the Oct 2026 wiki) | [V] |
| Firefox — Android | **Not enabled.** BCD `firefox_android: false` | MDN BCD 8.1.14 [V] |
| Samsung Internet | 25+ per BCD (subject to Chrome's Android GPU allowlist) | MDN BCD [V] |
| Real-world adapter availability | web3dsurvey: 82% overall; iOS 86%, Android 75%, macOS 91%, Windows 87%, Linux 15% (undated) | web3dsurvey.com [U: crowd data] |

**Known WebGPU-on-iOS caveats:**

- WebKit bug 311598 (Apr 2026): heavy compute submission stalls on iOS. An Apple engineer recommends **few command buffers per frame, each carrying several milliseconds of work**, because WebKit does not coalesce command buffers or passes. Timestamp queries are heavyweight on WebKit because they use MTLSharedEvent [V].
- Reports exist of iOS-only WebGPU crashes and black screens in 26.x builds (WebKit bugs 301627, 315186; status unknown) [U].
- **Optional features are not guaranteed:**
  - `float32-filterable`: about 58% on iOS; Apple A14-class GPUs report 0% [U web3dsurvey].
  - `GPUCanvasContext` HDR `toneMapping`: Chrome 144+ only, not Safari or Firefox [V BCD].
  - Core `rgba16float` is renderable, blendable and filterable everywhere. **Design around it.**

**Is WebGPU-first with a WebGL2 fallback realistic? Yes, with three.js.**

- `WebGPURenderer` tries WebGPU and automatically constructs a `WebGLBackend` if it is unavailable [S, `WebGPURenderer.js`].
- TSL compiles the same node graph to WGSL or GLSL [V manual].
- The fallback is real but not identical:
  - Storage buffers and full compute are WebGPU-only. The WebGL backend emulates simple compute via transform feedback [S].
  - Some nodes may differ in behavior or performance.
- **Design rule:** every effect needed for the core experience must be a **fragment pass on half-float render targets**, so both backends render the same image. Compute (grain particles, larger-scale fluid) is an *enhancement tier*, enabled only when `renderer.backend.isWebGPUBackend`.

---

## Mobile performance notes

### Render-target formats (the most important mobile constraint)

| Need | WebGL2 on iPhone | WebGL2 on Android | WebGPU (core) | Recommendation |
|---|---|---|---|---|
| Render to RGBA16F | ✓ `EXT_color_buffer_float` (100% iOS per web3dsurvey; Safari 15+) [V] | ✓ (99.9%) [V] | ✓ `rgba16float` | **Default for all sim fields and HDR scene color.** |
| Linear-filter RGBA16F | ✓ `OES_texture_half_float_linear` [V] | ✓ | ✓ | Use it. |
| Blend into RGBA16F | ✓ ("Float16-blending is always supported" — MDN) [V] | ✓ | ✓ | Use additive stamps freely. |
| Render to RGBA32F | ✓ | ✓ | ✓ | Avoid unless precision demands it. |
| **Linear-filter RGBA32F** | **✗ on iPhone** (BCD: "Only supported on iPadOS"; web3dsurvey iOS 56%) [V] | mostly ✓ (77%) | optional `float32-filterable` (iOS ~58%) | **Do not depend on it.** |
| **Blend into RGBA32F** | **✗** (`EXT_float_blend` removed in iOS 16) [V] | ✓ | optional `float32-blendable` | **Do not depend on it.** |
| Sampler precision | iOS requires `highp sampler2D` for float textures, or samples degrade to lowp [V MDN] | — | n/a (WGSL) | Set `precision highp sampler2D` in GLSL paths. |

**Suggested field packing** (half float, all at reduced resolution):

- `dustA` RGBA16F: R = density, G = displaced-ridge mass, B = clarity or "worked" accumulator, A = age since last disturbance (for resettling).
- `velocity` RG16F at ½–¼ resolution, for smears.
- `wetness` R16F or RG16F, for rain trails.

### Fill-rate budget (estimates, to validate in the spike)

- An iPhone 16/17 Pro screen is about 1206 × 2622 px at DPR 3, roughly **3.2 MP**. Full-DPR multi-pass is out of budget.
- **Composite pass:** DPR capped at `min(devicePixelRatio, 2)`, times an adaptive scale of 0.6–1.0. About 0.9–1.4 MP on phones.
- **Dust simulation:** ½ of composite resolution, or a fixed 1024 px on the long edge. Fine grain detail comes from a **static high-res noise/grain texture** sampled at full res in the composite, not from simulating at full res.
- **Background (foliage, bokeh, DoF):** ½ resolution, upsampled. Bokeh is inherently low-frequency, so this is free quality-wise.
- **Bloom / halation:** a mip chain starting at ½ or ¼ resolution.
- **Target GPU time:** about 8–10 ms per frame on a recent iPhone at 60 fps, leaving thermal headroom. iOS is effectively capped at 60 fps by default and drops to about 30 fps in Low Power Mode [V/U].

### Adaptive quality and thermal throttling

- Measure the **frame-time EMA**. If it stays above the target for more than about 1 s, step down. If it stays well below for more than about 5 s, step up, with hysteresis and a lock period to avoid oscillation [U community practice].
- **Tiers:**
  1. Composite scale 1.0 → 0.85 → 0.7 → 0.6.
  2. Background resolution ½ → ⅓.
  3. Fewer bloom mips.
  4. Fewer DoF samples.
  5. Sim resolution ½ → ⅓.
- **Thermal:** sustained full-screen shading heats iPhones within minutes. A slow upward drift in frame time with an unchanged scene is the signal [U]. Prefer a quality step-down over dropping frames.
- **Pause** on `visibilitychange` and when idle (no input and nothing animating except the wind). Consider rendering the sim only while it is active or resettling; the background wind runs continuously, but at reduced cost.
- **General WebGL rules** [V MDN best practices]:
  - Render into a smaller backbuffer and upscale.
  - Size the canvas via `ResizeObserver` `device-pixel-content-box`.
  - `invalidateFramebuffer` on attachments you won't read (tile GPUs).
  - Skip depth and stencil on pure 2D passes.
  - No sync `readPixels` or `getError` in the loop.
  - Use `KHR_parallel_shader_compile`; three handles this with `compileAsync`.
- **WebGPU on iOS:** batch all passes into **one command encoder and one submit per frame** [V bug 311598 guidance]. three.js already does roughly this per render call, but avoid many separate `renderer.render()` calls per frame where a single RenderPipeline graph can do it.

---

## Tooling

| Concern | Choice | Notes |
|---|---|---|
| Build | **Vite 8.4** (Rolldown-based; `rolldown 1.0.0-rc` in deps) [V npm] | Static output in `dist/`. |
| Language | **TypeScript** (npm latest is 7.0.2, the native compiler line) [V npm] | three ships its own types; check `@types/three` alignment with r187 if needed. |
| GLSL/WGSL files | **vite-plugin-glsl 1.6.4** (Nov 2026): `#include` chunks, minify, `watch` hot reload; supports `.glsl` and `.wgsl` [V README] | Needed only for raw GLSL/WGSL (`WebGLRenderer` path, or `wgslFn`/`glslFn` in TSL). TSL is plain TS, so Vite HMR applies; add an `import.meta.hot` handler that rebuilds node materials or pipelines instead of a full reload. |
| Tuning panel | **Tweakpane 4.0.5**: 30 KB gz measured; framework-free; folders, tabs, graphs and FPS monitor via `@tweakpane/plugin-essentials` 0.2.1; JSON preset import/export. Last release Nov 2024 but stable; repo pushed Mar 2026. | Recommended. Hide behind a key such as `` ` ``, a 3-finger long-press (not on iOS), or the `?tune` URL param. |
| | lil-gui 0.21: 8 KB gz measured, simpler, fewer widgets | Fine alternative if we want minimal weight. |
| | Leva 0.10.1: React-only | Only if we adopt R3F. |
| Profiling | Chrome: WebGPU timestamp queries, `chrome://gpu`. Safari: Web Inspector Graphics tab (27.3 adds WebGPU shader editing and pipeline highlighting [V]). Spector.js for WebGL. | Avoid timestamp queries in production on WebKit (heavy) [V]. |
| Device testing | Real iPhone (Safari 27.x), iPad with Pencil, a mid-range Android (Chrome, plus Samsung Internet if Samsung), Windows touch laptop, Mac with Force Touch | Most input cells are [U] until tested. |

---

## Asset delivery and deployment

- **Textures:** **KTX2 / Basis Universal**.
  - Use UASTC for data maps (dust height, normal, glass ripple/rib normal, grain), with Zstd supercompression.
  - Use ETC1S for large colour plates.
  - three's `KTX2Loader.detectSupport(renderer)` handles `WebGPURenderer` (via `renderer.hasFeature('texture-compression-astc' | 'etc2' | 'bc')`) after `await renderer.init()` [S].
  - Tooling: KTX-Software (`ktx create`) or `gltf-transform` [U: check current CLI flags].
- **Foliage:** two options, likely combined:
  - (a) alpha-tested leaf and branch cards (KTX2 atlases) animated with a vertex wind shader;
  - (b) pre-rendered **video plates** for the deep bokeh layer. That needs HEVC-with-alpha for Safari and VP9/AV1-alpha for Chromium. `requestVideoFrameCallback` is supported everywhere [V BCD], and WebGPU can import video as an external texture.
  - Video is cheaper on GPU but heavier on network and less interactive. The rendering research doc should decide.
- **Hosting:** fully static.
  - **Cloudflare:** Cloudflare now recommends **Workers Static Assets over Pages for new projects**. Pages still works. Per-file limit is 25 MiB; 20k files on Free and 100k on Paid; `_headers` is supported [V Cloudflare docs].
  - **Vercel:** static Vite output works out of the box.
  - Either way, set `Cache-Control: public, max-age=31536000, immutable` on hashed assets, and serve `.ktx2` as `image/ktx2`. `.wasm` (Basis transcoder) needs `application/wasm`.
  - COOP/COEP headers are needed only if we later use `SharedArrayBuffer` or threads.
- **Loading:** show the glass and dust layer first; it is cheap. Stream in the foliage and bokeh behind it, and fade up the sunlight. This turns loading into atmosphere.

---

## Recommended stack, with reasons

**Primary: three.js r187 (pinned), `WebGPURenderer` + TSL, automatic WebGL2 fallback, Vite 8 + TypeScript, Tweakpane 4, static deploy.**

1. **One shader codebase for both backends.**
   - TSL compiles to WGSL on WebGPU (Safari 26+/iOS 26+, Chrome, Firefox Windows/macOS) and to GLSL on WebGL2 (Firefox Android and Linux, older iOS, unsupported Android GPUs).
   - Nothing to maintain twice, unlike Pixi filters or raw WebGPU.
2. **The post stack matches the brief almost line by line.**
   - Bloom becomes halation.
   - DepthOfFieldNode, described as "better DoF exclusively for the new renderer" [V], gives the bokeh.
   - FilmNode gives grain, `lensDirt` gives glass grime, GodraysNode gives sun shafts.
   - AgX/Neutral tone mapping via `renderOutput()`.
   - MRT and automatic pass merging reduce the pass count on mobile.
3. **Compute is available when it pays off.** Examples: airborne dust motes, grain particles, a higher-resolution smear solver. It stays optional, so the WebGL2 fallback renders the same core image.
4. **Risk is bounded.**
   - The workload is low-draw-call and fill-rate-bound, which avoids the known `WebGPURenderer` CPU overhead.
   - `forceWebGL` is a one-line switch we can expose on the tuning panel, and can default per platform if iOS WebGPU misbehaves.
5. **Ecosystem and longevity.** three.js is very active, with 121k stars and releases every few weeks, and its focus is explicitly on `WebGPURenderer` [V].

**Fallback plan B (if the spike shows TSL or `WebGPURenderer` problems on target devices):** three.js r187 `WebGLRenderer` with GLSL `ShaderMaterial`/`RawShaderMaterial` ping-pong (via vite-plugin-glsl) and pmndrs/postprocessing 6.39 (bloom, tone mapping AgX/Neutral, noise, DoF). This is the most battle-tested path and runs everywhere WebGL2 does. The cost is no compute and a future migration. Babylon.js 9 is the plan-C engine.

**Not recommended:**

- regl: WebGL1 only, dormant.
- OGL: stale since early 2025.
- PixiJS: 2D-first, filters must be written twice.
- Raw WebGPU: a second renderer to maintain for no visual gain.
- R3F: unless React is wanted for other reasons.

**Spike to run before committing (2–3 days):**

1. Build a minimal TSL ping-pong (RGBA16F dust field plus stamp injection), a half-res blurred background, and a composite with bloom, grain and AgX.
2. Measure GPU frame time and thermals over 10 minutes on an iPhone with Safari 27.3 in both WebGPU and `forceWebGL` modes, on a mid-range Android, and on Firefox Windows (WebGPU) and Firefox Android (WebGL2).
3. Validate every [U] cell of the input matrix with a debug overlay.
4. Decide the default backend per platform from the results.

---

## Open risks

1. **`WebGPURenderer` is self-described as experimental.** API churn is likely: `PostProcessing` was renamed `RenderPipeline` in r183. Pin the three version, and upgrade deliberately.
2. **iOS WebGPU stability:** iOS-only crash and stall reports in 26.x (WebKit bugs 311598, 301627, 315186) [V/U]. Mitigation: per-platform `forceWebGL` switch, few submits per frame.
3. **iPhone finger pressure is 0.** The "press harder" feeling on iPhone must come entirely from dwell, slowness and contact size. Contact size on iOS is coarse and quantized [S].
4. **Android finger pressure and size are inconsistent across OEMs** [U]. Needs variance detection and conservative blending.
5. **iOS system gestures** (edge swipe, 3-finger undo) cannot be fully suppressed in Safari [V/U].
6. **No 32-bit float filtering or blending on iPhone** [V]. All fields must be half float, which may limit the precision of very slow resettling. Use dithering or noise-based accumulation, or store the age as a timestamp delta rather than tiny increments.
7. **iOS frame rate caps:** about 60 fps by default and about 30 fps in Low Power Mode. All motion must be dt-based [V/U].
8. **Thermal throttling** on sustained full-screen shading. Adaptive resolution is mandatory, not optional.
9. **Safari macOS has no pen pointerType for Wacom** (likely) [S/U]. Minor: few users.
10. **pmndrs/postprocessing is pinned to three <0.188**, and will move to WebGPU only when `WebGPURenderer` replaces `WebGLRenderer` [V maintainer]. This matters only for plan B.
11. **Several matrix cells are [U].** The input debug overlay is a first-milestone deliverable.

---

## Sources

**Specs and compatibility data**

- W3C Pointer Events Level 3, Recommendation 30 June 2026: https://www.w3.org/TR/pointerevents3/
- W3C news, proposed advancement to Recommendation (27 May 2026): https://www.w3.org/news/2026/proposed-advancement-of-pointer-events-level-3-to-w3c-recommendation/
- Pointer Events Level 4 WD (26 Aug 2026): https://www.w3.org/TR/2026/WD-pointerevents4-20260826/
- MDN browser-compat-data 8.1.14 (npm `@mdn/browser-compat-data`, queried locally on 2026-12-17): https://github.com/mdn/browser-compat-data
- MDN WebGL best practices: https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices
- MDN `pointerrawupdate`: https://developer.mozilla.org/en-US/docs/Web/API/Element/pointerrawupdate_event
- MDN Force Touch events / `webkitForce`: https://developer.mozilla.org/en-US/docs/Web/API/Force_Touch_events, https://developer.mozilla.org/en-US/docs/Web/API/MouseEvent/webkitForce
- MDN `touch-action`: https://developer.mozilla.org/Web/CSS/touch-action
- Android `MotionEvent` (AXIS_PRESSURE, AXIS_TOUCH_MAJOR): https://developer.android.com/reference/android/view/MotionEvent
- web3dsurvey (crowd data, undated): https://web3dsurvey.com/webgl2/extensions/OES_texture_float_linear, https://web3dsurvey.com/webgl2/extensions/EXT_color_buffer_float, https://web3dsurvey.com/webgpu/features/float32-filterable/platform/iOS, https://web3dsurvey.com/webgpu

**Engine source (read on `main`, 2026-12-17)**

- WebKit iOS PointerEvent construction (width = 2×radius, pressure = force, altitude for pen): https://github.com/WebKit/WebKit/blob/main/Source/WebCore/dom/ios/PointerEventIOS.cpp
- WebKit iOS touch extraction (force normalization, majorRadius, roll angle gated): https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/ios/WKTouchEventsGestureRecognizer.mm
- WebKit NativeWebTouchEventIOS (radius; fixed radius only on visionOS): https://github.com/WebKit/WebKit/blob/main/Source/WebKit/Shared/ios/NativeWebTouchEventIOS.mm
- WebKit PointerEvent (0.5 default for pressure-insensitive devices): https://github.com/WebKit/WebKit/blob/main/Source/WebCore/dom/PointerEvent.h
- WebKit macOS WebEventFactory (Force Touch force = stage + pressure): https://github.com/WebKit/WebKit/blob/main/Source/WebKit/Shared/mac/WebEventFactory.mm
- Chromium pointer pressure (NaN → 0.5 when pressed): https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/core/events/pointer_event_factory.cc
- Chromium Mac input builder (pressure only for tablet events): https://chromium.googlesource.com/chromium/src/+/main/components/input/web_input_event_builders_mac.mm
- Chromium Android MotionEvent mapping: https://chromium.googlesource.com/chromium/src/+/main/ui/events/android/motion_event_android.cc and https://chromium.googlesource.com/chromium/src/+/main/ui/events/blink/blink_event_util.cc

**Browser vendor notes and bugs**

- WebKit, WebKit Features in Safari 26.0: https://webkit.org/blog/17333/webkit-features-in-safari-26-0/
- WebKit, News from WWDC26 (Safari 27 beta): https://webkit.org/blog/17967/news-from-wwdc26-webkit-in-saf
- WebKit Features for Safari 27.1 / 27.2 / 27.3: https://webkit.org/blog/18486/webkit-features-for-safari-27-1/, https://webkit.org/blog/18515/webkit-features-for-safari-27-2/, https://webkit.org/blog/18661/webkit-features-for-safari-27-3/
- WebKit bug 299237 (WebGPU requires OS 26): https://bugs.webkit.org/show_bug.cgi?id=299237
- WebKit bug 296943 (Pencil Pro barrel roll / hover): https://bugs.webkit.org/show_bug.cgi?id=296943
- WebKit bug 311598 (iOS WebGPU command buffer limits): https://bugs.webkit.org/show_bug.cgi?id=311598
- WebKit bug 252359 (iOS OES_texture_float_linear): https://bugs.webkit.org/show_bug.cgi?id=252359
- WebKit bug 250792 (3-finger undo despite preventDefault): https://bugs.webkit.org/show_bug.cgi?id=250792
- WebKit bug 218015 (touch-action:none and double-tap on absolute elements): https://bugs.webkit.org/show_bug.cgi?id=218015
- WebKit changeset r247212 (touch-action:none prevents double-tap zoom): https://trac.webkit.org/r247212
- WebKit bug 215745 (Low Power Mode rAF 30 fps): https://bugs.webkit.org/show_bug.cgi?id=215745
- WebKit bug 272165 (120 Hz / 60 fps preference): https://bugs.webkit.org/show_bug.cgi?id=272165
- Apple Developer Forums: Pencil Pro pointer events (thread 776468): https://developer.apple.com/forums/thread/776468
- Apple Developer Forums: Pencil Pro events in Mobile Safari (thread 760238): https://developer.apple.com/forums/thread/760238
- Apple Developer Forums: disable 3-finger menu (thread 716058): https://developer.apple.com/forums/thread/716058
- Chrome, Aligned input events: https://developer.chrome.com/blog/aligning-input-events
- Chrome, Low-latency rendering with the desynchronized hint: https://developer.chrome.com/blog/desynchronized
- Chrome, New in WebGPU 146 (compatibility mode): https://developer.chrome.com/blog/new-in-webgpu-146
- Chrome, New in WebGPU 144 (Linux): https://developer.chrome.com/blog/new-in-webgpu-144
- gpuweb Implementation Status wiki (edited 2026-10-02): https://github.com/gpuweb/gpuweb/wiki/Implementation-Status
- web.dev, WebGPU supported in major browsers: https://web.dev/blog/webgpu-supported-major-browsers
- Mozilla dev-platform, Intent to ship WebGPU on macOS Tahoe ARM64: https://groups.google.com/a/mozilla.org/g/dev-platform/c/4m_SnGAGkEU
- Firefox source docs, Windows pointing device support: https://source.firefox.dev/docs/widget/windows/windows-pointing-device/index.html
- Mozilla bug 1823822 (tangentialPressure 0 on Windows): https://bugzilla.mozilla.org/show_bug.cgi?id=1823822
- Mozilla bug 1849690 (touch-action vs laptop touchpads): https://bugzilla.mozilla.org/show_bug.cgi?id=1849690

**Libraries**

- three.js releases (r185–r187): https://github.com/mrdoob/three.js/releases
- three.js manual, WebGPURenderer (source): https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpurenderer.html
- three.js manual, Post-processing with WebGPURenderer (source): https://github.com/mrdoob/three.js/blob/dev/manual/pages/webgpu-postprocessing.html
- three.js forum, WebGPURenderer CPU/first-frame cost on r183 (May 2026): https://discourse.threejs.org/t/webgpurenderer-2x-slower-cpu-and-5-10x-slower-first-frame-than-webglrenderer-on-many-mesh-scenes-r183-same-on-both-backends/91904
- three.js forum, WebGPU r182 vs WebGL r170 regression: https://discourse.threejs.org/t/webgpu-significant-performance-drop-and-shadow-quality-regression-in-r182-vs-webgl-r170/89322
- pmndrs/postprocessing releases (v6.39.6 requires three <0.188): https://github.com/pmndrs/postprocessing/releases
- pmndrs/postprocessing maintainer on WebGPU plans: https://github.com/pmndrs/postprocessing/issues/643#issuecomment-2251483124
- Babylon.js 9.0 announcement (2026-03-26): https://blogs.windows.com/windowsdeveloper/2026/03/26/announcing-babylon-js-9-0
- PixiJS v8 filters guide: https://pixijs.com/8.x/guides/components/filters.md
- PixiJS v8.1.0 release (WebGL default; `preference:'webgpu'`): https://github.com/pixijs/pixijs/releases/tag/v8.1.0
- regl WebGL2 issue (closed): https://github.com/regl-project/regl/issues/561
- OGL: https://github.com/oframe/ogl
- twgl.js: https://github.com/greggman/twgl.js
- vite-plugin-glsl: https://github.com/UstymUkhman/vite-plugin-glsl
- Tweakpane: https://github.com/cocopon/tweakpane
- lil-gui: https://github.com/georgealways/lil-gui
- Leva: https://github.com/pmndrs/leva
- npm registry version and date lookups (2026-12-17): `npm view <pkg> version time.modified` for three, ogl, regl, twgl.js, @babylonjs/core, pixi.js, postprocessing, tweakpane, lil-gui, leva, vite-plugin-glsl, vite, typescript, @react-three/fiber
- Bundle sizes: measured locally with esbuild (minify, ESM) and gzip -9 on minimal entries for each library (2026-12-17)

**Deployment**

- Cloudflare Workers best practices (use Static Assets for new projects): https://developers.cloudflare.com/workers/best-practices/workers-best-practices/
- Cloudflare Workers limits (25 MiB per asset; 20k/100k files): https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Pages limits: https://developers.cloudflare.com/pages/platform/limits/
- Cloudflare, migrate from Pages to Workers (`_headers` support): https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/

**Community or secondary (lower confidence)**

- three.js DPR capping and adaptive resolution discussions: https://discourse.threejs.org/t/changing-pixelratio-based-on-fps-good-or-bad-idea/34563
- Mobile WebGL throttling guide: https://abratabia.com/mobile-browser-performance/webgl-mobile-performance.php
- Safari 120 Hz flag coverage (MacRumors): https://macrumors.com/how-to/enable-smoother-120hz-browsing-in-safari/
- Popmotion, when iOS throttles rAF: https://popmotion.io/blog/20180104-when-ios-throttles-requestanimationframe
