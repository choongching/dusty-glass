# 00: Synthesis. Is Dusty Glass feasible, and how?

This combines three research spikes. Each claim is sourced in the detailed notes:
- [01: prior art, dust rendering, stroke simulation](01-prior-art-dust-rendering-strokes.md) (44 sources)
- [02: background, light, finishing](02-background-light-finishing.md) (74 sources)
- [03: input and stack](03-input-and-stack.md)

## Verdict

**It's feasible, and nobody has done it.** Every published wipe-the-glass piece on the web, in apps or on Shadertoy is *fog or condensation*, drawn as blur plus a milky tint. That's exactly the "smooth fog" look the brief rejects. **Dry, granular, light-reactive dust with physical strokes is open territory.** The building blocks all exist, but they are scattered across graphics papers, game talks and fog demos:

| Need | Proven source we borrow from |
|---|---|
| A persistent "dust map" that strokes write into | Every wipe demo, plus Batman: Arkham Origins snow (GDC 2014), and `fog-window` (2026), the closest architecture |
| Optics of dust on glass (glow when backlit, bright when front-lit, dark strokes) | "Dirty Glass", Gu, Ramamoorthi, Belhumeur, Nayar, EGSR 2007: a thin single-scattering layer, cheap per pixel |
| Granular speckle, not haze | Mass field thresholds a pre-ranked blue-noise grain texture (halftoning), plus Journey's sand glitter for glints |
| Pushed-up ridges | Sand and snow deformation (Sumner et al. 1999; Persson 2019): removed mass moves to the edges, then slumps |
| Palm or sleeve smears and swirls | IMPaSTo paint model (Baxter et al. 2004): brush-driven velocity plus advection, with pick-up and redeposit |
| Slow resettling, edges first, ghosts of old strokes | Batman's constant refill, plus fog-window's creep-from-edges |
| Rain wash | Heartfelt (BigWings), Codrops RainEffect, Lagarde's wet darkening, the coffee-ring effect for dirty drying streaks |
| A near-real world behind the glass | A hybrid of a far photo plate, 3D tropical leaf cards, one shared wind field, real depth of field, and dapples from the same leaves |

## Why a generated background can read as real

The camera focuses on dust a few centimetres away, so the world behind is *meant* to be out of focus. A defocused world sells itself through **(1) motion that never repeats, (2) lens-correct bokeh, and (3) a camera-like finish**, not through fine detail. A real-time renderer controls all three. Stock or AI video looks real frame by frame but loops, freezes the sun, wind and focus, and can't cast matching shadows on the dust. AI video also has vendor churn (Sora discontinued, Veo previews shut down) and outputs that can't be copyrighted.

## Recommended architecture

```
 input (pointer events)        world behind glass            dust on glass                   finish
 ──────────────────────        ──────────────────            ─────────────                   ──────
 coalesced samples      ┐      far plate (blurred, drifts)   state RGBA16F ping-pong:        exposure
 pressure | dwell+slow  ├─►    + bokeh sprites (twinkle)     mass · wetness · oil · age      bloom → halation
 contact size → finger  │      + 3D leaf cards (mid/near)    grain-UV offset · ridge mark    subtle chromatic aberration
   or palm              │      + one wind field ─────────┐   velocity RG16F (palm only)      AgX tone map
 capsule segments ──────┘      + depth of field          │   events: carve / rim / impulse   warm grade, vignette
                               sun-view leaf map ◄────────┘   relax (angle of repose)         animated grain, dither
                               → dapples on dust             composite: Dirty-Glass optics
                                                             + grain threshold + glints
```

- **Simulation** runs at about 0.6× screen on desktop and 0.5× on mobile, in 16-bit float. **Grain detail lives in a static texture, not in the simulation**, so the dust stays crisp at any simulation resolution, and smears streak grains rather than blurring them.
- **Estimated frame budget:** dust simulation about 0.5 ms, composite 1–2 ms; the background and depth of field are the main costs. All of this must be measured on real phones.

## Stack (provisional, pending a device test)

- **three.js r187 (pinned), `WebGPURenderer` with TSL shaders, automatic WebGL2 fallback.** One shader codebase covers both backends. It ships depth of field, bloom, grain, lens dirt and AgX tone mapping.
- **Vite + TypeScript, Tweakpane 4** for the hidden tuning panel, deployed as a static site.
- **Plan B:** three.js `WebGLRenderer` with GLSL plus pmndrs/postprocessing, used if WebGPU misbehaves on iPhone. Its own manual still calls it experimental, and there are WebKit bug reports.
- **Not recommended:** regl (WebGL1 only, dormant), OGL (stale since early 2025), PixiJS (2D-first), raw WebGPU (a second renderer for no visual gain), React Three Fiber (no need for React).

## Input reality

| Device | "Press harder" comes from |
|---|---|
| Pen (Apple Pencil, S Pen, Wacom, Surface) | Real pressure |
| iPhone or iPad finger | **Nothing.** Reports pressure 0, so use dwell time plus slowness |
| Android finger | Unreliable approximate pressure, so use dwell plus slowness, blended conservatively |
| Mouse or trackpad | Fixed 0.5, so use dwell plus slowness (Force Touch only in Safari) |

Finger versus palm uses **contact size** (iOS and Android report it), plus several close touches. Mouse needs a fallback such as Shift-drag, right-drag or a very fast broad swipe. iOS edge swipes and three-finger undo can't be blocked, so avoid three-finger gestures.

## Build order (de-risk the look first)

0. **Device spike (2–3 days):** TSL ping-pong dust field, a blurred plate and the finishing passes on iPhone, a mid-range Android and Firefox. Measure frame time and heat over 10 minutes, and show a debug overlay of what each device's input really reports.
1. **Static look study, no interaction:** authored dust (patches, rain trails, old smear arcs), grain, Dirty-Glass optics, soft sun, dapples, a placeholder background. *Gate: it reads as dust next to the reference photos.*
2. **Background v1:** far plate, bokeh sprites, one or two leaf layers in wind, depth of field.
3. **Finger strokes:** carve, dwell clears more, ridges, relaxation.
4. **Resettling.**
5. **Palm smear.**
6. **Rain wash.**
7. **Polish:** glints, floating dust motes, quality tiers.

## Top risks

1. **Falling into the fog trap.** The look study (step 1) is the gate.
2. **Tropical leaf assets.** No free palm, monstera or banana leaf textures exist; they must be **self-photographed**. Free Poly Haven plants can stand in meanwhile. Megascans' browser licence is unclear, so avoid it.
3. **Motion uncanny valley.** Wind that's too regular, or lacks a gust's swing-back, reads as CG faster than any texture flaw.
4. **Mobile GPU and heat.** Several full-screen passes plus depth of field: needs adaptive resolution and quality tiers from day one.
5. **Pressure on phones is simulated.** It relies on dwell, slowness and contact size.
6. **Licences:** Heartfelt, Codrops, fog-window and fogged-glass may not be copied. Study the techniques and write our own code.
7. **Over-finishing:** too much grain or chromatic aberration reads as an Instagram filter. Default everything near zero and tune against the photos.
