# 05: Rebuilding the foliage foundation in 3D

Synthesis, 18 December 2026, branch `research/leaves-foundation`. No app code was changed.

This combines three research spikes, each with its own sources:
- [05a: open-licence 3D plant models](05a-open-plant-models.md)
- [05b: leaf textures, scans and measured leaf optics](05b-leaf-textures-and-scans.md)
- [05c: web 3D foliage techniques (geometry, shading, wind, pipeline)](05c-web-3d-foliage-techniques.md)

## The problem

The user's verdict on the Stage 1 plants: **"too stiff, too stale, all alike, not natural."** The sharp, pre-blur view confirms it. Palm leaflets come out as straight, even-width sticks crossing the frame.

Causes, traced in the code:

| What you see | Cause in the code |
|---|---|
| Every leaf looks cloned | 12 hand-drawn canvas shapes in `atlas.ts`. A palm is about 60 resized copies of one leaflet |
| Palm leaflets are sticks | `lanceolate()` makes a symmetric strip with width ratio 0.075, and no droop, fold or curl |
| Stems kink instead of arching | Each bone is drawn as a straight rounded rectangle (`Cell.Stem`) |
| Motion feels like paper cut-outs | Bones and leaves rotate only in the image plane. "Twist" is a fake squash of the sprite's width |
| No weight | There is no gravity. Fronds don't arch and leaflets don't hang |
| Flat, lifeless colour | One flat colour per leaf. There's no light gradient, no glowing veins, no darker overlaps and no paler underside |

These are limits of the approach itself. Tuning won't fix them.

## What makes real foliage read as real (artist's checklist)

Out of focus and behind dust, fine detail is lost. What survives is **shape, gesture, motion and light**:

1. **Gesture under gravity.** Fronds arch and then sag. Leaflets hang from the rachis at angles that change along its length. A big leaf droops from the petiole and bends along its midrib.
2. **Foreshortening.** Leaves sit at every angle to the camera. Some are full-face, some are thin edge-on slivers, and some are folded so that one half is bright and the other dark.
3. **No two alike.** Size, outline, age, tears, holes, curl and tint all vary from leaf to leaf.
4. **Backlit glow.** A thin leaf lets through yellow-green light, measured at a linear tint of about (0.4, 1.0, 0.1) (05b). Veins and midribs show as darker lines. Two overlapping leaves look darker than one.
5. **Layered motion.** The trunk sways slowly, the frond swings, leaves tumble and flip to show paler undersides, and edges flutter at 1–5 Hz. Gusts reach one plant, then the next.

## Findings in one paragraph each

**Open plant models (05a).** No free realistic **coconut palm, monstera, whole banana plant or rain tree** exists. The best free realistic palms and bipinnate trees are PlantCatalog's CC-BY models on Sketchfab: areca, royal and Christmas palms, plus royal poinciana and jacaranda. They are very heavy (up to 1.8M triangles) and require on-page credit. The CC0 options are Poly Haven (pachira, anthurium, calathea, fern) and ffishAsia's scans (taro, bamboo, banyan, ferns). They have the wrong species or are too dense, but they're good as references. Megascans, Poliigon and Blendkit licences don't fit a public web page, because visitors can save served files.

**Leaf textures and optics (05b).** No CC0 tropical leaf scan has a translucency map. ambientCG's ivy sets show what one should look like. Measured tropical leaf transmittance (Ritchie & Runcie 2014) gives a strong yellow-green backlit tint, and it varies about 6× between species (banana transmits 3.8% of green, young oil palm 21%). Varying this per leaf is a cheap source of realism.

**Techniques (05c).** The production approach, from SpeedTree and Crysis to the closest web example ("Indoor Garden", three.js r187 + TSL, Dec 2026), is **curved leaf meshes with seeded variation, hierarchical wind, and two-sided translucent shading**. three.js already ships the translucency formula (`MeshSSSNodeMaterial`). The open-source VPalm botanical model gives measured palm-frond values: leaflet length profile, insertion angles and a 140° V-fold.

## Recommendation

**Build our own procedural 3D plants, and use the scans and models as references, not as runtime assets.** This is the only route that covers every species we want, needs no credit line (zero UI), varies endlessly from a seed, and exposes every shape control in the tuning panel.

The new foundation, replacing `atlas.ts` sprites and the 2D skeleton:

1. **Species generators (CPU, once per seed).** Each plant becomes one merged mesh of unique curved leaves.
   - **Leaf shape:** a small grid bent by five controls: arch and droop, V-fold, cup and curl, twist, and edge waves. The outline comes from the geometry, so it doesn't shimmer.
   - **Palm frond:** VPalm rules for leaflet length, angle, droop and fold.
   - **Monstera:** splits and holes.
   - **Banana:** tears along veins.
   - **Small leaflets** (rain tree, bamboo): bent cards.
   - **Stems:** tapered tubes along curves.
2. **3D spring skeleton + gust field (CPU).** Keep today's damped springs, which give the gust-release swing the user liked, but in 3D. Each plant samples wind at its own position, so gust fronts travel across the scene. Bone matrices are uploaded each frame.
3. **TSL vertex stage.** Skin each vertex to its bone, then add leaf tumble and flip, flutter and edge ripple, with a phase per leaf.
4. **Leaf material (TSL).**
   - **Light:** two-sided, with a backlit transmission lobe using the measured tint.
   - **Leaf surface:** procedural midrib and veins that mask the glow, a paler matte underside and a waxy sheen on top.
   - **Variation:** transmittance and hue vary per leaf.
   - **Shadows and edges:** one sun shadow map, so overlaps go darker. Alpha-to-coverage is used only for holes and tears.
5. **Perspective camera per depth layer** feeding the existing blur and dust passes. These stay untouched until the sharp view looks right.

## Build order (each step judged in the sharp, unblurred view)

1. One **palm frond**, still, in 3D, with a debug orbit view. This is the worst offender today. Gate: it reads as a real frond in silhouette and backlit.
2. **Leaf material**: backlit glow, veins, overlaps.
3. **Wind**: 3D springs, gust field, leaf flip and flutter. Gate: it never looks like paper cut-outs.
4. **Monstera**, then (only if the frame needs depth) one **small-leaf canopy** for the far layer.
5. Reconnect the **depth layers, blur and dust**, and retune.
6. Mobile check (budget estimate: 200k–600k vertices per frame).

## Scope limit (user, 18 Dec 2026)

Keep the plant set small; do not design every species. Proposed cast:
- **Palm frond**: the hero and main gesture, near and mid layers.
- **Monstera**: one big broad leaf for contrast, near the glass.
- **Optional far filler**: one small-leaflet canopy (rain-tree-like) for depth, only if the frame needs it.

Dropped: banana, bamboo, heart-leaf vine, the mixed "canopy" and generic pinnate species. Variety comes from seeded variation within these few species, not from more species.

## Decisions for the user

- **Procedural only, or also CC-BY models?** PlantCatalog palms are the best ready-made realism, but they need a visible credit and heavy decimation. Recommendation: procedural, with models as reference only.
- **First species to prove the approach:** palm frond (recommended) or monstera.
- **Keep the old 2D path** as a fallback toggle during the rebuild, or replace it outright?
