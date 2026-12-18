# 05a: Open-licence 3D plant models for Dusty Glass

Research spike, 2026-12-18. No asset files were downloaded. Only web pages and public JSON APIs were read (Poly Haven API, Sketchfab Data API v3, ambientCG API v2, GitHub API, npm registry).

Tags: **[V]** = checked on the source page or the source's own API. **[U]** = not verified (search snippet, blocked page, or my inference).

Fit score (1 to 5) is for our use: tropical foliage 0.4 to 4 m behind glass, mostly out of focus, often backlit, moving in wind, rendered in three.js r187 WebGPURenderer.

---

## Summary

### Top 5 picks

1. **PlantCatalog (e-on software) on Sketchfab, CC-BY 4.0.** [V] The best free source of realistic tropical palms and fine-leaflet canopies. Procedurally grown, botanically correct, modelled leaf geometry, LODs, vertex colours (R = material blend, A = AO). Species we want: **Butterfly palm** (*Dypsis lutescens*, the areca palm), **Royal palm**, **Christmas palm**, **Alexander palm**, **Bamboo palm** (*Rhapis*), **Royal poinciana** (*Delonix regia*, bipinnate, the closest free stand-in for rain tree), **Blue jacaranda** and **Chinaberry** (both bipinnate), **Frangipani**, **Green ivy**. Each species has dozens of variants (age, health, density). Downside: heavy (12k to 1.8M triangles). Credit is required. Fit **5**.
2. **Poly Haven, CC0.** [V] Photoreal, partly photoscanned plants with full PBR maps and glTF at 1k to 8k: **Pachira aquatica** (tropical shrub, palmate leaves), **Anthurium**, **Calathea orbifolia**, **Fern 02** (scanned), **Potted plant 02** (heart leaves), **Jacaranda tree** (bipinnate but about 215 MB). Only **Periwinkle** ships a translucency map. No palms, monstera, banana or bamboo. Fit **4**.
3. **ffishAsia-and-floraZia on Sketchfab, CC0.** [V] Hundreds of photogrammetry scans of real plants. Relevant: **Taro** (*Colocasia*, giant heart leaves, a good banana/elephant-ear proxy), **Fatsia** (big palmate leaves), **Kuma bamboo grass**, **Golden, Giant, Timber and Henon bamboo**, **Malayan banyan** (*Ficus microcarpa*), **Japanese ivy**, many ferns, **Hibiscus**. Very dense scans (0.2M to 2.8M triangles). Best used as reference or to bake leaf cards. Fit **4**.
4. **ambientCG leaf atlases, CC0.** [V] Photogrammetry leaf sets with colour, normal, roughness, opacity, displacement, and on several sets a **scattering (translucency) map**: LeafSet022, 023, 025, 026, 029 (ivy). Generic temperate species, not tropical shapes. Best as the texture source for our own leaf cards and for the backlit look. Fit **4**.
5. **@casmo/tree.js, MIT (released Nov to Dec 2026).** [V] Procedural trees, shrubs and climbers for three.js **r187+, WebGPURenderer, TSL**. GPU wind, growth and season uniforms, leaf translucency, instanced forests, glTF export with `KHR_materials_diffuse_transmission`. Has `compound` and `palmate` leaf cards and tropical broadleaf species (teak, mahogany). **No palms.** Fit **4** for a broadleaf canopy layer and as working TSL wind code.

Single-leaf assets worth keeping for monstera and banana (all CC-BY, Sketchfab) [V]: **Banana leaf** simulated in CIRAD AMAPstudio (26k tris), **big banana leaf** (24k), **PALM LEAF** single 3 m frond (76k), **Monstera Deliciosa Potted** (9.3k, game-ready), **Philodendron leaf 01** scan (239k), **Unhealthy Amazonian elephant ear leaf** scan (64k), **Silver splash Pothos** scan (951k).

### Gaps (no good free asset found)

- **Coconut palm, realistic.** Only low-poly or Tree It models (evolveduk, 7.4k tris, CC-BY) and unnamed "Realistic Palm Tree" packs (NextSpring, CC-BY). PlantCatalog has royal, date, Canary, windmill and Mexican fan palms, but no coconut. [V]
- **Fishtail palm** (*Caryota*). Only a 966-triangle Google Poly backup. [V]
- **Monstera, realistic or scanned.** No CC0 scan. Best is Poliigon's free Monstera (FBX, SSS map, licence limits below) or ChubbyPanda (CC-BY, hand-modelled). [V]
- **Banana plant, whole and realistic.** Only single leaves (above) or stylised plants. ffishAsia's three "Musa" items appear to be the fruit. [U]
- **Rain tree / tamarind** (*Samanea*, *Tamarindus*). None. Use royal poinciana, jacaranda or chinaberry as bipinnate stand-ins. [V]
- **Translucency maps** are rare everywhere. Only Poly Haven periwinkle, ambientCG scattering sets and Poliigon (translucency or SSS maps). Most assets will need translucency authored in the shader. [V]

### Licence warnings

- **CC-BY** (PlantCatalog, most Sketchfab picks): free for commercial web use, but the page must credit author, title, source link and licence. [V]
- **Fab / Megascans:** the full Megascans library was made free on Fab from 5 to 12 Nov 2026 under the Fab Standard License [V]. The licence summary allows use in any engine and in distributed projects, and forbids standalone redistribution [V]. The full EULA reportedly also requires you to "restrict end users from extracting" content [U, search snippet of fab.com/eula; full text did not render]. A three.js page serves plain glTF and textures that anyone can save. **Treat Megascans as unsafe for this project** unless Epic confirms in writing. Megascans also has almost no tropical plants. [U]
- **Poliigon free assets:** allowed in web apps only "if the assets are packed into the app so users can't open, import or export them as ordinary files", for example as KTX2 or inside an engine build. [V] Plain `.glb` plus JPGs would not meet that.
- **BlenderKit (now "Blendkit"):** Royalty Free licence bars resale of the asset "in the same form". Games are fine "if these can't be extracted by the users in an easy way". Web delivery is not mentioned. Assets that the creator marked CC0 have no limits. [V]
- **SpeedTree:** paid subscription; created and library assets only "as an embedded component" with credit wording; no glTF export listed. [V terms; U formats]

---

## 1. Poly Haven (CC0)

Licence: "Our assets are all licensed as CC0." No attribution needed. [V] Models come as `.blend`, glTF, FBX and USD at 1k, 2k, 4k and 8k. [V API]

Map note: the glTF packages include `diff` (JPG), `nor_gl`, `arm` (AO, roughness, metal) and the `.bin`. The alpha map is a separate file (`Alpha` or `leaves_alpha`, JPG, PNG or EXR) and is **not** listed in the glTF include set. [V API] Whether the glTF material uses alpha cut-out is not confirmed. Check `alphaMode` after loading. [U]

| Asset (id) | Species / type | Tris (API "polycount") | Maps | glTF 1k / 2k size | Realism | Fit | Why |
|---|---|---|---|---|---|---|---|
| `pachira_aquatica_01` | *Pachira aquatica* (money tree), tropical shrub, palmate leaves, braided trunks | 76,914 | leaves: diff, nor, rough, AO, arm, disp, **alpha**; bark set | 5.1 / 12.4 MB | Scan-based, hand-assembled | **5** | Real tropical species; palmate leaflets read well out of focus. |
| `anthurium_botany_01` | *Anthurium*, glossy broad leaves | 4,134 | diff, nor, rough, AO, arm, disp, **alpha** | 3.2 / 7.1 MB | Scanned leaves (Tuytel/Cilliers) | **4** | Light, glossy heart-shaped tropical leaves. |
| `calathea_orbifolia_01` | *Calathea orbifolia*, broad ribbed leaves | 16,688 | as above | 1.9 / 5.7 MB | Scanned leaves | **4** | Big round leaves, strong veins, cheap. |
| `fern_02` | Fern clumps (4) | 6,232 ("6K tris" on page) | diff, nor, rough, AO, arm, disp, **alpha** | 1.1 / 3.4 MB | Scanned by Rob Tuytel [V page] | **4** | Fine fronds; very light. |
| `potted_plant_02` | Variegated heart-shaped leaves in pot | 69,806 | leaves: diff, nor, rough, AO, arm, disp, **alpha**; pot set | 2.6 / 4.9 MB | Photoreal, modelled | **3** | Pothos-like leaves; drop the pot. |
| `potted_plant_01` | Scalloped leaves, small tree | 96,030 | as above | 6.3 / 9.0 MB | Photoreal, modelled | **2** | Not a tropical silhouette. |
| `periwinkle_plant` | *Vinca*, small leaves, pink flowers | 67,388 | diff, nor, rough, AO, arm, disp, opacity, **translucency** | 2.9 / 5.1 MB | Photoreal | **2** | Only Poly Haven plant with a translucency map; useful as a reference for that map. |
| `jacaranda_tree` | *Jacaranda*, bipinnate canopy, multi-trunk | 312,356 (geometry-node source) | leaves, branches, trunk sets incl. **alpha** | **214.6 / 229.6 MB** | Photoreal | **3** | Right leaflet type for a rain-tree look, but far too heavy for the web as is. |
| `island_tree_01/02/03` | Windswept coastal tree, small leaves | 1.8M to 4.8M | leaves, branches, trunk sets incl. alpha | 66 to 100+ MB | Photoreal | **2** | Too heavy; temperate look. |
| `tree_small_02` | Small tree, airy clustered canopy | 4,652,585 | as above | 101 MB at 1k | Photoreal | **2** | Too heavy. |
| `shrub_01..04`, `nettle_plant`, `weed_plant_02`, `shrub_sorrel_01` | Temperate shrubs and weeds | 3k to 282k | diff, nor, rough, AO, alpha (some `Mask`) | 1.9 to 4.4 MB (shrub_04) | Photoreal | **1 to 2** | Not tropical. |

Not present on Poly Haven: palms, monstera, banana, bamboo, pothos vines. [V full model list, 522 assets]. Newest plant model is from 2025-08-06; nothing new in 2026. [V API]

## 2. Sketchfab: CC0

Sketchfab converts downloadable models to glTF and GLB (several texture sizes) "when possible", and keeps the original upload. [V help page via search; API v3 fields] Download needs a free account. [V]

### ffishAsia-and-floraZia (photogrammetry, CC0)

All entries below: licence "CC0 Public Domain", downloadable, description "License: **CC0**". [V API] Texture maps are not stated in the listing (scans usually ship one baked colour texture). [U]

| Name | Species | Tris | Fit | Why |
|---|---|---|---|---|
| [Taro Potato](https://sketchfab.com/3d-models/cc0-taro-potato-colocasia-esculenta-7d08155b052148a1a48fa1c0ea6878ef) | *Colocasia esculenta* | 1,697,831 | **4** | Huge peltate leaves; best free stand-in for banana / elephant-ear mass. Bake to cards. |
| [Japanese Aralia](https://sketchfab.com/3d-models/cc0-japanese-aralia-fatsia-japonica-7b6f11dc685349e4859cb4fb403f1c78) | *Fatsia japonica* | 455,403 | **4** | Big glossy palmate leaves, monstera-scale. |
| [Kuma Bamboo Grass](https://sketchfab.com/3d-models/cc0-kuma-bamboo-grass-sasa-veitchii-82813fd053e94e28886761a1a9024551) | *Sasa veitchii* | 274,732 | **4** | Real bamboo leaf shapes, variegated edges. |
| [Golden Bamboo](https://sketchfab.com/3d-models/cc0-golden-bamboo-phyllostachys-aurea-42f5747a9e1a474ba9922342ab86dc6f) | *Phyllostachys aurea* | 295,453 (other uploads 1.2M, 1.8M) | **3** | Culm and leaves; may be a cut section. [U] |
| [Giant Bamboo](https://sketchfab.com/3d-models/cc0-giant-bamboo-phyllostachys-edulis-c06b3c47990549199a478c7e1930e7c6) | *Phyllostachys edulis* | 1,086,717 | **2** | Description says bamboo **shoot**, not a leafy culm. |
| Timber Bamboo, Henon Bamboo | *P. reticulata*, *P. nigra* var. *henonis* | 0.2M to 2.0M | **3** | More bamboo references. |
| [Malayan Banyan](https://sketchfab.com/3d-models/cc0-malayan-banyan-ficus-microcarpa-038bae6f4bfe4a4f804b63efa2155481) | *Ficus microcarpa* | 2,355,367 (others 0.6M to 1.6M) | **3** | Tropical broadleaf branch reference. |
| [Japanese Ivy](https://sketchfab.com/3d-models/cc0-japanese-ivy-hedera-rhombea-e63b4b9fcdc045518b96681d52629548) | *Hedera rhombea* | 796,058 | **3** | Vine with heart-ish leaves; pothos proxy. |
| [Holly Fern](https://sketchfab.com/3d-models/cc0-holly-fern-cyrtomium-sp-709a2e45225a405d96c3a3fa43601f79), [Bracken](https://sketchfab.com/3d-models/cc0-western-bracken-fern-b2b5ca12ed004ca18507d0de066208b5), Ribbon Fern, Tongue Fern, about 20 more ferns | Various | 0.07M to 2.4M | **3** | Real fern fronds. |
| Hibiscus (red), Hibiscus hamabo | *Hibiscus* | 487k, 747k | **2** | Tropical shrub reference. |
| Banana (3 items) | *Musa* | 0.4M to 1.7M | **1** | Appear to be fruit, not leaves. [U] |

No palm, monstera, pothos or philodendron in this account. [V search]

### Other CC0 on Sketchfab

The CC0 filter mostly returns museum scans. Plant hits are few: "Monstera in Geometric Concrete Pot" (noobozkurt, 29k tris, 0 likes, quality unknown) [V licence, U quality]. Fit **1 to 2**.

## 3. Sketchfab: CC-BY 4.0

Licence label "CC Attribution" for every row. [V API] Attribution needed: author, title, link, licence.

### PlantCatalog by e-on software (best realistic palms)

Each model says it was "exported at 40% of its maximum mesh resolution", LODs included, static mesh, vertex colours R = material blend and A = AO, "Better used for Hi Poly workflows". [V] Leaves are geometry (the spec gives a leaf count). Map list not stated. [U]

| Species (variants found) | Latin | Tri range of variants | Example | Fit | Why |
|---|---|---|---|---|---|
| Butterfly palm (≥4 of 62) | *Dypsis lutescens* (areca) | 58,795 to 855,027 | [6/62, 0.9 m infant](https://sketchfab.com/3d-models/realistic-hd-butterfly-palm-662-25ad87ca263c45e99739175acfb225ec) | **5** | Our areca palm, with real arching pinnate fronds. |
| Royal palm (24) | *Roystonea regia* | 210,860 to 287,418 | [6/25](https://sketchfab.com/3d-models/realistic-hd-royal-palm-625-25b2f3ae818a4f2383f628613fbf8069) | **5** | Feather-palm fronds; closest free look to coconut fronds. |
| Christmas palm (2+) | *Adonidia merrillii* | 99,868 to 492,356 | [5/35](https://sketchfab.com/3d-models/realistic-hd-christmas-palm-535-f011c52fae6740a388ac9f7f5db00dd1) | **5** | Common SE-Asian garden palm. |
| Alexander palm | *Archontophoenix alexandrae* | 33,269 | [28/30](https://sketchfab.com/3d-models/realistic-hd-alexander-palm-2830-0a1bb189032b40d8a1f2a9216029fcdd) | **5** | Light enough to use almost as is. |
| Bamboo palm (26 of 30) | *Rhapis excelsa* | 2,886 to 157,067 | [10/30](https://sketchfab.com/3d-models/realistic-hd-bamboo-palm-1030-3e4abcb771a04fca83074a47c2bb0346) | **4** | Fan-leaf palm; cheap variants. |
| Date / Canary / Windmill / Mexican fan palm | *Phoenix*, *Trachycarpus*, *Washingtonia* | 34k to 1.8M | — | **3** | Less tropical-garden, but useful frond shapes. |
| Royal poinciana (24 of 40) | *Delonix regia* | 81,087 to 639,502 | [31/40, 2.9 m](https://sketchfab.com/3d-models/realistic-hd-royal-poinciana-3140-e0613ebd0416427abf61995ccfe3348b) | **5** | Bipinnate, tiny leaflets: the rain-tree look. |
| Blue jacaranda (25 of 40) | *Jacaranda mimosifolia* | 12,203 to 553,009 | [1/40](https://sketchfab.com/3d-models/realistic-hd-blue-jacaranda-140-502e2c6bf3f74e9b902e5bc6cdf24b68) | **4** | Bipinnate; a 12k variant exists. |
| Chinaberry | *Melia azedarach* | 306,011 | [29/30](https://sketchfab.com/3d-models/realistic-hd-chinaberry-tree-2930-6e9ad5fa65784b189d9aaf0d2fb77e40) | **3** | Bipinnate canopy. |
| Frangipani (24 of 50) | *Plumeria* | 9,480 to 276,663 | — | **3** | Tropical broadleaf tree. |
| Green ivy bushy (10) | *Hedera* | 12,164 to 81,639 | [6/10](https://sketchfab.com/3d-models/realistic-hd-green-ivy-bushy-610-ddcdc9dde2c8449eba46bcbca01a2f7f) | **3** | Vine mass; heart-leaf proxy. |
| Common polypody / Male fern | *Polypodium*, *Dryopteris* | 1,248 to 159,710 | [43/55](https://sketchfab.com/3d-models/realistic-hd-common-polypody-fern-4355-891b474098c54e8db9d5fb07b372e2c9) | **3** | Ferns down to 1.2k tris. |

Not found in PlantCatalog's Sketchfab uploads: coconut, banana, monstera, philodendron, pothos, bamboo, tamarind, rain tree. [V searched by name]

### Other CC-BY models

| Name | Author | Species | Tris | Realism | Fit | Why |
|---|---|---|---|---|---|---|
| [PALM LEAF](https://sketchfab.com/3d-models/palm-leaf-7075afbfe4444606ab9f4984d08e76c4) | sinnervoncrawsz | Palm frond, 1.5 × 1.6 × 3 m | 76,480 | Hand-modelled, high-poly | **4** | Single coconut-style frond with real leaflet curl. Bake or decimate. |
| [PALM](https://sketchfab.com/3d-models/palm-dade6a6307ff411492b205a388a77719) | sinnervoncrawsz | Coconut-type palm | 1,162,649 | High-poly | **3** | "over 50mb". Source of the frond above. |
| [Banana leaf](https://sketchfab.com/3d-models/banana-leaf-9441c1bf514b4bc8b8254100beb403e7) | griffon.sebastien | *Musa* leaf | 26,224 | Simulated with CIRAD AMAPstudio | **4** | Botanically grown leaf shape with tears. |
| [big banana leaf](https://sketchfab.com/3d-models/big-banana-leaf-e11d64ec73da4ff9a7e14c9e6d007633) | sv1nks | *Musa* leaf | 23,564 | Hand-modelled | **3** | Second banana leaf shape. |
| [Banana Tree](https://sketchfab.com/3d-models/banana-tree-43b0a0c41f0543d09f9501ca1fb1a7b1) | duz_vr | Potted Cavendish | 31,426 | Semi-real, game | **2** | Whole plant, but potted and simple. |
| [Monstera Deliciosa Potted](https://sketchfab.com/3d-models/monstera-deliciosa-potted-mid-century-plant-1ab9bf841df04c07b1819be596327629) | ChubbyPanda | *Monstera deliciosa* | 9,310 | Hand-modelled, game-ready | **3** | Real fenestrated leaf outlines; reuse the leaves. |
| [Tropical Plants Pack M02P](https://sketchfab.com/3d-models/tropical-plants-pack-m02p-2f093afb792742438f0f7ba7eaab90f0) | mozzarellaARC | 15 plants (palm, banana, fern, monstera tags) | 46,575 | Hand-modelled | **2** | Author: "quality might be very rough". |
| [Philodendron leaf 01](https://sketchfab.com/3d-models/philodendron-leaf-01-74f33bcdd16743dd861cf86455c7b909) | adamsan | Philodendron leaf | 239,052 | Phone scan (Revoscan) | **3** | Real leaf for a heart-leaf card. |
| [heart leaf philodendron](https://sketchfab.com/3d-models/heart-leaf-philodendron-5ddf6c58d7e5419584384d24beb0cb1f) | agoswami | *P. hederaceum* | 50,000 | Phone scan (3dScannerApp) | **2** | Scan quality unknown. [U] |
| [Silver splash Pothos](https://sketchfab.com/3d-models/silver-splash-pothos-514c37b439914fa6985271c1c8b95811) | thesidekick | *Scindapsus pictus* | 951,452 | Scan (Metashape) | **3** | Real vine leaves. |
| [Pothos Potted Plant](https://sketchfab.com/3d-models/free-pothos-potted-plant-money-plant-e9832f38484f4f85b3f9081b51fa3799) | AllQuad | *Epipremnum* | 15,744 | Hand-modelled, 1K textures | **3** | Light heart-leaf vine. |
| [Livistona Chinensis Fan Palm](https://sketchfab.com/3d-models/free-livistona-chinensis-fan-palm-f59bab2a81244b869e1ca5aefd4ad94a) | AllQuad | *Livistona chinensis* | 61,856 | Hand-modelled, 1K textures | **3** | Fan palm. |
| [Unhealthy Amazonian elephant ear leaf](https://sketchfab.com/3d-models/unhealthy-amazonian-elephant-ear-leaf-180f79bc0df2416999167e573e2d99bb) | knmurphy | *Alocasia × amazonica* leaf | 64,459 | Phone scan (Polycam) | **2** | Yellowed leaf; good for colour variety. |
| [Alocasia Wentii](https://sketchfab.com/3d-models/alocasia-wentii-568898ca19c9496e904287c4ad704838) | metasculptures | *Alocasia wentii* | 1,519,305 | Scan (EinScan H) | **3** | High-res tropical leaf scan. |
| [Strelitzia nicolai](https://sketchfab.com/3d-models/strelitzia-nicolai-a6f5e2c3edc24c1bb25c1ddb3bc803df) | zit008 | White bird of paradise | 310,146 | Outdoor phone scan | **2** | Banana-like leaves; scan quality unknown. [U] |
| [Cupaniopsis Anacardioides Leaf](https://sketchfab.com/3d-models/cupaniopsis-anacardioides-leaf-75debbf3bfe14c259bd0db21581924de) | OpusPoly | "green-leaved tamarind" single leaflet | 9,999 | DSLR photogrammetry | **2** | One 10 cm leaflet. |
| [Leaves in the garden](https://sketchfab.com/3d-models/leaves-in-the-garden-d80ccca6a8304d898a5932c7d1b0e595) | 3dhdscan | 4 hero leaves + ground | 519,858 | Scan; 4k/2k diffuse, normal, AO | **2** | Generic leaves. |
| [Coconut Palm](https://sketchfab.com/3d-models/coconut-palm-26e787f2ff2e4c0fb004c3b0210805a3), [Banana Plant](https://sketchfab.com/3d-models/banana-plant-85695b82c7ba4b3497a663616cc3bf25), [Monstera](https://sketchfab.com/3d-models/tropical-plant-monstera-deliciosa-2fa12ba0af5442c9af8f9bead1a7d020), Date Palm, Curly Palm, bamboo | evolveduk | Various | 1.7k to 10k | Made in Tree It, card-based | **2** | Light, correct silhouettes, low detail. |
| [Realistic Palm Tree Free / 2 / 4](https://sketchfab.com/3d-models/realistic-palm-tree-2-free-d05c8ffb6ec64a7184c4b673e21f7224) | NextSpring | Unnamed palm | 8k to 61k | "realityscan" tag; game-ready | **2** | Species and maps not stated. [U] |
| [Free Bamboo Set](https://sketchfab.com/3d-models/free-bamboo-set-e9f9fa5397814f81bf85ad06acf5bf30) | JonhGillessen | Bamboo | 37,834 | Game-ready PBR | **2** | Only real-ish whole bamboo found. |
| [Fishtail palm tree (Poly backup)](https://sketchfab.com/3d-models/fishtail-palm-tree-from-poly-by-google-827589f03abe4e83affb6c27298461c5) | ie-niels | *Caryota* | 966 | Low-poly | **1** | Only fishtail palm found. |

Excluded for licence: xfrog samples (e.g. AS06 Banyan) are **CC BY-NC-ND**; "Palm Tree Leaf" (Somersby) is **CC BY-NC**. Not usable on a public site that may be commercial. [V]

## 4. ambientCG (CC0)

Licence: "All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License." Credit optional. [V] Made by "Surface Photogrammetry" (LeafSet023 page). [V] Species are not named. [V]

| Asset | Maps | Size (1K JPG zip) | Fit | Why |
|---|---|---|---|---|
| LeafSet022, **LeafSet023**, LeafSet025, LeafSet026 | colour, displacement, normal, roughness, opacity, **scattering** | 5.7 MB (023) | **4** | Real translucency maps for backlit leaf cards. |
| **LeafSet029** (ivy) | as above incl. **scattering** | 4.0 MB | **4** | Heart-ish ivy leaves with translucency. |
| LeafSet001 to 021, 024 | colour, displacement, normal, roughness, opacity | 4 to 6 MB | **3** | More leaf shapes, no translucency. |
| Leaf001 to 003 (single leaf "Material") | colour, disp, normal, roughness, opacity, AO | 5.1 MB | **2** | Single generic leaves. |
| Foliage007, Foliage008 | incl. scattering | — | **2** | Grass. |
| Bamboo001/002 | — | — | **1** | Bamboo wall material, not plants. |

[V all rows via API v2]

## 5. Stylised CC0 libraries (not photoreal)

| Source | Licence | What | Fit | Why |
|---|---|---|---|---|
| Quaternius Stylized Nature MegaKit | CC0 [V] | 40 trees, 35 plants; glTF, FBX, OBJ [V] | **1** | "Stylized", Ghibli-inspired. [V] |
| Kenney Nature Kit | CC0 [V] | 330 assets | **1** | Low-poly style (formats not stated on page). [V licence, U style] |
| Poly.pizza | Mixed CC0 / CC-BY per model [U, licence not shown on listing pages] | Palms by Quaternius, Poly by Google (coconut, royal, lady, date palms), Isa Lousberg monstera and pothos | **1** | Low-poly. Search heading reads "low poly Palm". [V] |
| Pixabay 3D | Pixabay Content License: no attribution; no standalone redistribution [V] | Mostly Quaternius mirrors; palm-oil seedlings (Gal-B); bamboo low-poly | **1** | Stylised. [V listing] |
| OpenGameArt | Per-asset, mixed | "Palm tree v2" by Yughues listed CC0; "palm plant" by Yughues is CC-BY 3.0/4.0; "Free Tropical Plant 02" CC-BY | **1 to 2** | Pages returned HTTP 403; all claims from search snippets. [U] |

## 6. Commercial libraries with free tiers

| Source | Free plants relevant to us | Licence for web | Fit |
|---|---|---|---|
| **Fab / Quixel Megascans** | Full library free since 5 to 12 Nov 2026 [V Digital Production]. Tropical content is thin: "Huge Banana Tree Leaf" surface scan (8192 px/m, 1 × 0.5 m) and "Dry Fan Palm Stems" seen. No monstera or Megascans palm found. [U] | Fab Standard License summary: commercial use, any engine, no standalone redistribution, no credit needed. [V] Full EULA reportedly requires restricting end-user extraction. [U] Megaplants are Unreal PVE "recipes", Experimental. [V] | **1** (licence risk) |
| **Poliigon** | Free: Monstera Deliciosa Potted (FBX, maps: diffuse, gloss, normal, roughness, **SSS**; polycount not stated). Areca palm (173,854 polys, **translucency** map) is Premium. [V] | Free licence allows commercial use. Web apps OK only if assets are "packed ... so users can't open, import or export them as ordinary files", e.g. KTX2. [V] | **2** |
| **Blendkit (ex BlenderKit)** | Not checked (gallery URL 404). | RF: no resale "in the same form"; games OK "if these can't be extracted by the users in an easy way"; web not covered. CC0-tagged assets unrestricted. [V] | **1** |
| **Smithsonian 3D** | Botany items are herbarium sheets and fossils (e.g. *Cyathea* tree-fern specimen, fossil leaves). Some items show CC0 metadata but also a non-commercial disclaimer. [U, site returned 403; search snippets] Open Access API returned no 3D plant items. [V API] | Per item. | **1** |

## 7. Generators (output free to use)

| Tool | Licence | Web / three.js | Tropical? | Fit | Notes |
|---|---|---|---|---|---|
| **@casmo/tree.js** 1.1.0 (npm 11 Dec 2026; repo created 17 Nov 2026) | MIT [V] | Requires three **r187+** and `WebGPURenderer`; TSL node materials; GPU Growth, Season, Wind uniforms; instanced Forests; impostor cards; glTF export [V] | 29 trees incl. teak, mahogany; 6 climbers incl. ivy; leaf cards `leaf`, `lobed`, `palmate`, `compound`. **No palms.** [V] | **4** | Has `materials.leaf.translucency {strength, edge, ambient}` and exports `KHR_materials_diffuse_transmission`. [V guide] Leaf PNGs ship in the MIT repo; their origin is not stated. [U] |
| **three.js TreeGenerator** (`examples/jsm/generators/TreeGenerator.js`) | MIT [V] | In r185, r186, r187 tags [V]; uses `MeshStandardNodeMaterial` + TSL [V] | "Produces *branches only*; add foliage as a separate layer." [V] | **2** | Good for trunks and branches of a canopy we leaf ourselves. |
| **EZ-Tree** (@dgreenheck/ez-tree) | MIT [V] | npm latest **1.1.0** (Jan 2026); GitHub **2.0.0** (16 Jul 2026, adds LODs, PBR) not on npm [V]. Wind is injected with `onBeforeCompile` on `MeshStandardMaterial` [V code]; WebGPURenderer does not run `onBeforeCompile`, so wind would need porting to TSL [U inference]. | Presets: ash, aspen, oak, pine, bushes, trellis. Leaf PNGs: ash, aspen, oak, pine. [V] | **2** | Export GLB from eztree.dev. Not tropical. |
| **Blender Sapling Tree Gen** | Add-on is GPL (standard for Blender add-ons) [U, extensions page 403] | Offline; export glTF from Blender | Has palm-like settings in older versions [U] | **2** | Output geometry is yours. |
| **The Grove 2.3** (Feb 2026) | Commercial. Reported: trees may not be sold or distributed as stock models; game use needs contact with the developer [U, forum] | 2.3 adds a split-seam export "intended to work better with ... three.js, WebGL" [U, Digital Production snippet] | Temperate focus [U] | **1** | Site refused connection. |
| **SpeedTree** (Unity) | Paid subscription (Indie < $100k revenue) [U]. Created and Library assets only "as an embedded component"; credit wording required. [V terms] | Exports OBJ, FBX, USD, ST, etc.; **no glTF listed** [U] | Has palms in its library [U] | **1** | Cost and terms do not fit. |
| **Tree It** (evolveduk's tool) | Free tool; output licence not checked [U] | OBJ/FBX export | Palms, banana, monstera presets seen in evolveduk uploads [V] | **2** | Source of the evolveduk CC-BY models. |

## 8. New in 2026

- **@casmo/tree.js 1.x** (Nov to Dec 2026): the first open three.js plant library built for WebGPURenderer and TSL with translucency and GPU wind. [V]
- **three.js TreeGenerator** landed between r183 and r185 and is in r187. [V]
- **Megascans free again** (Nov 2026), but licence for web delivery is unclear. [V news, U licence detail]
- **EZ-Tree 2.0** on GitHub (Jul 2026), PBR and LODs, not yet on npm. [V]
- **The Grove 2.3** (Feb 2026) adds real-time export aimed at three.js. [U]
- Poly Haven added no plant models in 2026. [V]

## How these fit our pipeline (short)

- For **palms**: take PlantCatalog areca, royal, Christmas and Alexander palms. Split fronds into separate meshes so each frond and leaflet can bend in wind. Decimate to about 2k to 10k tris per frond, or bake fronds into alpha cards at 1k to 2k.
- For **big leaves** (monstera, banana, taro, alocasia): use single-leaf meshes (AMAPstudio banana, ChubbyPanda monstera, ffishAsia taro and fatsia, Poly Haven anthurium and calathea) as templates. Build a few hundred-triangle leaf meshes from them so we can drive bend and flutter per vertex.
- For the **fine canopy**: PlantCatalog royal poinciana or jacaranda, or Casmo tree.js with `compound` leaves, rendered far back and heavily blurred.
- For **backlit translucency**: ambientCG scattering maps and Poly Haven periwinkle translucency as references; author a thickness or transmission term per leaf in TSL.

---

## Sources

1. Poly Haven API, model list: https://api.polyhaven.com/assets?t=models
2. Poly Haven API, info and files per asset (e.g.): https://api.polyhaven.com/info/pachira_aquatica_01, https://api.polyhaven.com/files/pachira_aquatica_01, https://api.polyhaven.com/files/fern_02, https://api.polyhaven.com/files/periwinkle_plant, https://api.polyhaven.com/files/jacaranda_tree
3. Poly Haven licence: https://polyhaven.com/license
4. Poly Haven, Fern 02 page: https://polyhaven.com/a/fern_02
5. Sketchfab Data API v3, licences: https://api.sketchfab.com/v3/licenses
6. Sketchfab Data API v3, search and model detail: https://api.sketchfab.com/v3/search , https://api.sketchfab.com/v3/models/{uid} (all model URLs listed in the tables above)
7. Sketchfab help, glTF / GLB / USDZ: https://help.sketchfab.com/en/articles/16152669-gltf-glb-and-usdz
8. Sketchfab Download API: https://sketchfab.com/developers/download-api/downloading-models
9. PlantCatalog by e-on software: https://info.e-onsoftware.com/plantcatalog/
10. ambientCG API v2: https://ambientcg.com/api/v2/full_json?type=Atlas&q=leaf
11. ambientCG licence: https://docs.ambientcg.com/license/
12. ambientCG LeafSet023: https://ambientcg.com/view?id=LeafSet023
13. Fab licence summary and EULA page: https://www.fab.com/eula?lang=en , https://www.fab.com/cla
14. Fab licences and pricing docs: https://dev.epicgames.com/documentation/en-us/fab/licenses-and-pricing-in-fab
15. Megascans free again (Digital Production, 13 Nov 2026): https://digitalproduction.com/2026/11/13/quixel-megascans-free-again/
16. Megascans free again (Indie Tooling): https://indietooling.com/posts/megascans-free-fab-again
17. Quixel Megaplants on Fab: https://www.fab.com/sellers/Quixel%20Megaplants/about
18. Blendkit licences: https://www.blendkit.com/docs/licenses/
19. Blendkit licensing FAQ: https://www.blendkit.com/docs/licenses/licensing-faq/
20. Poliigon asset-use licence: https://help.poliigon.com/en/articles/8749749-asset-use-license
21. Poliigon free Monstera: https://www.poliigon.com/model/monstera-deliciosa-plant-potted-plant-model/4452
22. Poliigon Areca palm (premium): https://www.poliigon.com/model/medium-areca-palm-potted-plant-model/7981
23. Pixabay licence summary: https://pixabay.com/service/license-summary/
24. Pixabay 3D plant search: https://pixabay.com/3d-models/search/plant/
25. Quaternius Stylized Nature MegaKit: https://quaternius.com/packs/stylizednaturemegakit.html
26. Kenney Nature Kit: https://kenney.nl/assets/nature-kit
27. Poly.pizza searches: https://poly.pizza/search/palm , https://poly.pizza/search/monstera
28. OpenGameArt palm tree v2 (403, snippet only): https://opengameart.org/content/palm-tree-v2
29. Smithsonian 3D CC0 (403, snippet only): https://3d.si.edu/cc0 ; Open Access API: https://api.si.edu/openaccess/api/v1.0/search
30. Casmo tree.js repo, README and guide: https://github.com/Casmo/tree.js , https://github.com/Casmo/tree.js/blob/HEAD/docs/guide.md ; npm: https://registry.npmjs.org/@casmo/tree.js
31. three.js TreeGenerator: https://github.com/mrdoob/three.js/blob/dev/examples/jsm/generators/TreeGenerator.js , https://threejs.org/docs/pages/TreeGenerator.html.md
32. EZ-Tree repo, changelog, texture licence: https://github.com/dgreenheck/ez-tree , https://github.com/dgreenheck/ez-tree/blob/HEAD/CHANGELOG.md , https://github.com/dgreenheck/ez-tree/blob/HEAD/src/app/public/textures/LICENSE.md ; npm: https://registry.npmjs.org/@dgreenheck/ez-tree
33. SpeedTree / Unity Professional Artistry Additional Terms: https://unity.com/en/legal/professional-artistry-additional-terms
34. The Grove 2.3 (CG Channel / Digital Production, snippets only): https://www.cgchannel.com/2026/02/f12-releases-the-grove-2-3-for-blender-and-houdini/ , https://digitalproduction.com/2026/03/02/the-grove-2-3/
35. Blender Sapling Tree Gen (403): https://extensions.blender.org/add-ons/sapling-tree-gen/
