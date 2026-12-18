# 05b: Open leaf textures, scans and measured leaf optics

Research spike for **Dusty Glass**, the leaf rework. Date: 2026-12-18. No files were downloaded and no app code was written. Pages and APIs were read only. (The leaf-optics PDFs were read as text from fetched pages.)

Tags: **[V]** means verified on the source page or API named. **[I]** means my own inference or arithmetic, with the working shown. **[U]** means unverified (a secondary source, a search snippet, or a page that would not load).

Sibling notes: 05a covers open 3D plant models. 05c covers web foliage techniques. This note is about 2D leaf imagery and optical numbers.

---

## Summary

**Short answer.** There is no CC0 photoreal atlas of tropical leaves that also has a measured translucency map [V, from the ambientCG and Poly Haven APIs]. The best route is a mix of three things:
1. Leaf textures from Poly Haven's CC0 tropical plants. These are scanned and come with alpha, normal and roughness maps up to 8K.
2. ambientCG's CC0 leaf atlases. Their "scattering" maps show how a real translucency map is built.
3. CC0 photos from Wikimedia Commons and wordpress.org/photos for monstera, banana and palm shapes and for backlit venation.

Use measured R/T numbers (section 6) to derive our own transmission tint.

### Best picks per species

| Species we need | Best open pick | Licence | Why | Gap |
|---|---|---|---|---|
| Broad glossy tropical (anthurium, calathea type) | Poly Haven `anthurium_botany_01`, `calathea_orbifolia_01` | CC0 [V] | Scanned leaves (credits: "Scanning: Rob Tuytel"). Diffuse, alpha, normal GL/DX, rough, AO and displacement at 1K–8K [V] | No translucency map [V] |
| Palmate tropical | Poly Haven `pachira_aquatica_01` | CC0 [V] | Same map set as above (`leaves_diff/alpha/nor/rough/...`) [V] | No translucency [V] |
| Pothos / philodendron | Poly Haven `potted_plant_02` ("variegated, heart-shaped leaves with pronounced veins") [V]. Commons: 9 CC0/PD *Epipremnum aureum* files [V]. A CC0 *Philodendron* series with real leaf blight damage [V] | CC0 / PD | Real heart shapes. Real damage for decals | Species of `potted_plant_02` not named [U] |
| Fern | Poly Haven `fern_02` | CC0 [V] | Serrated pinnate fronds, alpha + normal, up to 8K [V] | No translucency |
| Monstera | Commons `Monstera deliciosa WPC.jpg` (PD, 1900×2850) and `Feuille Plante.png` (CC0, 1386×1040) [V]. wordpress.org photo 1106b01d93 (CC0, 2296×4080, "light dust and prominent veins") [V] | PD / CC0 | Real fenestrated silhouettes to trace or mask | No PBR scan. Only 3 of 99 files in the Commons category are CC0/PD [V] |
| Banana | Fab/Megascans "Huge Banana Tree Leaf" (free, 8192 px/m, 1×0.5 m scan) [V]. Commons `Sunlit Musa (banana) leaf blade venation detail.jpg` (CC0, 4096×3072) [V] | Fab Standard License (web use unclear) / CC0 | The Megascans leaf is a true PBR scan. The Commons photo is real backlit venation | Megascans lists no translucency map [V]. Its web licence is unclear [U] |
| Areca / coconut palm | Commons *Dypsis lutescens*: 31 of 200 files CC0/PD [V]. `Coconut leaf.JPG` (CC0, 4000×3000) [V] | CC0 | Real leaflet shapes and colour | In-situ photos only. No cut-outs, no PBR |
| Rain tree / tamarind (bipinnate) | Poly Haven `jacaranda_tree` (see 05a and 04). Commons *Samanea saman*: 20 of 200 files CC0/PD [V] | CC0 / PD | Bipinnate leaflets | Commons files are mostly whole-tree shots |
| Bamboo | Measured R/T data only (section 6) | CC BY (paper) | Optical numbers | No CC0 leaf imagery found |
| Any leaf with a real translucency map | ambientCG LeafSet022, 023, 025–030 and Foliage007/008 (`scattering` map) [V] | CC0 [V] | The only CC0 atlases with a measured backlight map | Temperate species only (ivy, maple, garden leaves) [V] |

### Licence caveats in one place
- **CC0, ship freely:** ambientCG [V], Poly Haven assets [V], 3DTextures.me [V], Wikimedia files tagged CC0/PD [V], wordpress.org/photos [V].
- **CGBookcase:** the home page says "free for any purpose, no restrictions" [V]. The CC0 label comes from alt text and third-party sources [U]. It has no license page (404) [V].
- **ShareTextures is "Custom CC0" with restrictions:** "No asset redistribution on other websites, in plugins, or as part of collections without our written permission" [V]. Committing its files to a public repo, or serving them raw, is a grey area. Ask first.
- **Poliigon (free or paid):** in a game or app, "including one that runs in a web browser", assets "must be packed into its build so users cannot open, import or export them as ordinary files" [V]. three.js serves plain image files. **Avoid it.**
- **Textures.com:** "redistribution of the materials is not allowed". It is also "not allowed to release our images under Open Source licenses" [V]. Games are allowed [V], but web apps are not named. **Avoid it if the repo is public.**
- **Fab / Megascans:** free again since Nov 2026, under the Fab Standard License [U, from trade press]. Standalone redistribution is banned [V, from the Fab EULA summary]. Browser/WebGL use is not addressed anywhere I could read [V, absent from the summary]. A forum question on exactly this point got no answer [V]. **Use it for look-dev only until Epic confirms.**
- **Unsplash / Pexels:** web use is fine. Unsplash bans compiling images "to replicate a similar or competing service" [V]. Pexels bans redistribution "on other stock photo or wallpaper platforms" [V]. Neither addresses cut-outs. Shipping a cut-out inside a scene looks fine [I]. Do not publish a cut-out pack.
- **rawpixel:** it has CC0 monstera images in Openverse [V]. Its own licence page returned 403, so its terms are unverified [U]. Some sources say commercial use needs a paid plan [U].

### Biggest gaps
1. No CC0 tropical leaf scan with a **translucency/transmission map**. We must derive one (section 6.4).
2. No CC0 **backlit, isolated** monstera or palm leaf scans. The Commons category "Leaves on white background" has 200 files and **0** are CC0/PD [V].
3. The Openverse API rate-limited us after one query [V], so the CC0 photo survey is partial.

---

## 1. PBR leaf atlases and leaf cards

| Name | URL | Licence (exact) | Species | Maps / resolution | Backlit / transmission? | Fit 1–5 |
|---|---|---|---|---|---|---|
| ambientCG LeafSet022, 023 | ambientcg.com/a/LeafSet022 | "All ambientCG assets are provided under the Creative Commons CC0 1.0 Universal License." "You don't need to give credit" [V] | Generic green broadleaf (tags: green, leaf, light) [V] | color, displacement, normal, roughness, opacity, **scattering**. 1K–8K JPG/PNG. LeafSet022 is 25×25 cm [V] | Yes, scattering map [V] | 3 |
| ambientCG LeafSet029 | ambientcg.com/a/LeafSet029 | CC0 [V] | Ivy [V] | Same as above incl. **scattering**, 1K–8K, "PBRMultiAngle" [V] | Yes [V] | 3 (heart-ish shape, like pothos) |
| ambientCG LeafSet025, 026, 027, 028, 030 | ambientcg.com/a/LeafSet025 … | CC0 [V] | Garden leaves, grass, maple, autumn, dried [V] | Incl. scattering [V] | Yes [V] | 2 |
| ambientCG LeafSet024, 014, 016, 018, Leaf001–003 | ambientcg.com/a/LeafSet024 | CC0 [V] | Generic / oak [V] | No scattering map [V] | No | 2 |
| Poly Haven `anthurium_botany_01` | polyhaven.com/a/anthurium_botany_01 | "Our assets are all licensed as CC0" [V] | Anthurium [V] | Diffuse, nor_gl/dx, Alpha, arm, AO, Displacement, Rough. 1K/2K/4K/8K, jpg/png/exr [V] | No [V] | **4** |
| Poly Haven `calathea_orbifolia_01` | polyhaven.com/a/calathea_orbifolia_01 | CC0 [V] | Calathea; site category "Tropical Plants" [V] | Same, 1K–8K, about 202 px/cm at 8K [V] | No | **4** |
| Poly Haven `pachira_aquatica_01` | polyhaven.com/a/pachira_aquatica_01 | CC0 [V] | Pachira (palmate) [V] | leaves_diff/alpha/nor/rough/arm/ao/disp, 1K–8K [V] | No | 4 |
| Poly Haven `fern_02` | polyhaven.com/a/fern_02 | CC0 [V] | Fern [V] | Same set, 1K–8K [V] | No | 4 |
| Poly Haven `potted_plant_01/02`, `shrub_sorrel_01` | polyhaven.com/a/potted_plant_02 | CC0 [V] | Scalloped leaves; variegated heart leaves; sorrel [V] | leaves_* maps 1K–8K [V] | No | 3 |
| Poly Haven translucency maps | `periwinkle_plant`, `didelta_spinosa`, `flower_heliophila`, `leipoldtia_schultzei`, `cheiridopsis_succulent` | CC0 [V] | Non-tropical [V] | Includes a `translucency` map [V]. Only 5 of 59 plant/tree models have one [V] | Yes | 2 (useful as a reference for how to author one) |
| CGBookcase leaves | cgbookcase.com/textures/bush-leaf-02 (also autumn-leaf-*, oak-leaf-04, bilberry-leaf-02) | "100% free, no restrictions" (home page) [V]. CC0 per alt text [U] | Bush, oak, bilberry, autumn [V] | AO, base color, height, normal, roughness, **front and back** sets. 1K–4K [V] | No translucency [V] | 2 |
| ShareTextures foliage atlases | sharetextures.com/atlases/foliage (e.g. Morus alba, Gardenia urvillei) | "Custom CC0 … with specific restrictions". "No asset redistribution on other websites…" [V] | Mulberry, gardenia [V] | Base color, normal, roughness, alpha [V] | Not listed [V] | 1 (licence) |
| 3DTextures.me | 3dtextures.me/tag/leaves | "All textures on this site are licensed as CC0." "You can redistribute them" [V] | Stylized leaves, hedge, dead leaves [V, via search] | 1K–2K tileables [U] | No | 1 |
| Poliigon leaf atlases | poliigon.com/texture/beautyberry-leaves-texture-atlas/9853 | Premium. Browser apps must pack assets so users cannot open them [V] | Beautyberry, oak, elm, maple [V] | Incl. **Translucency**, 1K–8K [V] | Yes | 1 (licence) |
| Textures.com | textures.com | No redistribution. No open-source release [V] | Various | n/a | n/a | 1 (licence) |
| Fab / Megascans "Huge Banana Tree Leaf" | fab.com/listings/fa73aa73-4355-47d3-be8c-4ce3a8edc968 | Free. Licence field shows "–" on the page. Fab Standard License applies [U] | Banana [V] | Basecolor, Opacity, Normal, Roughness, Gloss, Specular, AO, Cavity, Bump, Displacement. 8192 px/m, 1×0.5 m scan, glTF [V] | No translucency listed [V] | 4 for look, **1 for licence until confirmed** |
| Pawel Olas (treesDesigner) leaf packs | cgchannel.com/2020/06/download-free-packs-of-scanned-pbr-leaf-textures | "Licensed for use in commercial work" (secondary) [U] | 9 temperate species [U] | 2K EXR: alpha, colour, displacement, roughness, **SSS** [U] | Yes [U] | 2 |

Note on ambientCG "scattering": it is listed as a separate map in the API [V]. It works as a translucency mask and tint for a back-light term. It is not a three.js `transmission` (refraction) input [I].

---

## 2. CC0 / PD photos of tropical leaves

All file data below come from the Commons API `extmetadata.LicenseShortName` [V].

| File / set | URL | Licence | Size | Species | Backlit? | Fit 1–5 |
|---|---|---|---|---|---|---|
| Sunlit Musa (banana) leaf blade venation detail.jpg | commons.wikimedia.org/wiki/File:Sunlit_Musa_(banana)_leaf_blade_venation_detail.jpg | CC0 | 4096×3072 | Banana | **Yes** (title: "sunlit … venation") | **5** as a vein/transmission reference |
| Backlit leaf showing reticulate venation and leaf spot.jpg | commons.wikimedia.org/wiki/File:Backlit_leaf_showing_reticulate_venation_and_leaf_spot.jpg | CC0 | 4000×3000 | Unnamed dicot | **Yes**, with a disease spot | 4 |
| Backlit leaf in the Parc du Bois-de-Coulonge.jpg | commons.wikimedia.org/wiki/File:Backlit_leaf_in_the_Parc_du_Bois-de-Coulonge.jpg | CC0 | 7203×4017 | Temperate (Quebec) | **Yes** | 3 |
| Monstera deliciosa WPC.jpg | commons.wikimedia.org/wiki/File:Monstera_deliciosa_WPC.jpg | Public domain | 1900×2850 | Monstera | Unknown | 4 |
| Feuille Plante.png | commons.wikimedia.org/wiki/File:Feuille_Plante.png | CC0 | 1386×1040 | "Tropical plant leaf in a Paris greenhouse" | Unknown | 3 |
| Banana leaf green.jpg, Banana leaf green (1).jpg | Commons category "Musa leaves" | Public domain | 1280×960 | Banana | Unknown | 3 |
| Coconut leaf.JPG | commons.wikimedia.org/wiki/File:Coconut_leaf.JPG | CC0 | 4000×3000 | Coconut | Unknown | 3 |
| *Dypsis lutescens* category | commons.wikimedia.org/wiki/Category:Dypsis_lutescens | 31 of 200 files CC0/PD | Up to 3648×5472 | Areca palm | Some outdoors | 3 |
| *Epipremnum aureum* category | Category:Epipremnum_aureum | 9 of 137 CC0/PD | Up to 4320×3240 | Pothos | Unknown | 3 |
| Philodendron "Poss. Bacterial leaf blight" series (6 files) | Commons search "Philodendron leaf" | CC0 | ~2340×4160 | Philodendron | Unknown | 4 for real damage/necrosis decals |
| *Samanea saman* category | Category:Samanea_saman | 20 of 200 CC0/PD | Up to 4608×3456 | Rain tree | Habit shots | 2 |
| wordpress.org/photos monstera (3 photos) | wordpress.org/photos/photo/1106b01d93/ (also 8306b025ed, 2726ad8f11) | "Contributors submit content under CC0" [V] | 2296×4080 etc. | Monstera | Not stated [V] | 4 |
| rawpixel "Free Monstera leaf image" | rawpixel.com/image/5915701 | CC0 per Openverse [V]. Site terms [U] | 2950×2094 | Monstera | Unknown | 3 (licence check) |
| Openverse CC0/PDM search | api.openverse.org | Filter `license=cc0,pdm` works [V]. 29 hits for "monstera leaf" [V] | — | — | — | Throttled after 1 query [V] |
| GBIF CC0 records with images | api.gbif.org occurrence search, `license=CC0_1_0` | Record licence is CC0. Image licence can differ [U] | — | Monstera 270, Musa acuminata 203, Cocos 842, Dypsis 102, Samanea 736, Epipremnum 431, Nephrolepis 950 records (many are herbarium sheets) [V counts] | No | 2 |
| Smithsonian Open Access (botany) | si.edu/openaccess | CC0 for items marked so [U, page 403]. Herbarium media on iDigBio are tagged CC0 [U] | Large | Herbarium sheets (dried, brown) | No | 1 (silhouettes only) |
| USDA PLANTS images | plants.sc.egov.usda.gov | The usage page did not render [V]. Mixed copyright is known [U] | — | — | — | 1 |
| Unsplash / Pexels | unsplash.com/license, pexels.com/license | See caveats [V] | High | Many | Many backlit | 3 (in-scene use only) |

Practical note: Commons category counts show that most good monstera and banana photos there are CC BY-SA, not CC0 (for example 3 of 99 in "Monstera deliciosa (leaves)") [V]. CC BY-SA is usable with attribution plus share-alike on the derived image. That is a decision for the user [I].

---

## 3. Leaf image datasets

| Dataset | URL | Licence | Content | Backlit / silhouette | Tropical? | Fit 1–5 |
|---|---|---|---|---|---|---|
| Bornean leaf venation networks (Blonder et al. 2019, *Ecology*) | doi 10.1002/ecy.2844 (Dryad) | "Open Data Commons Attribution License" [V, read from the paper text] | 726 cleared leaves, 295 species, 50 families. ~1×1 cm patches at ~50 MP, with hand-traced vein masks [V] | Cleared-leaf imaging (vein network only) [V] | **Yes**, Sabah forest trees [V] | 3 for procedural vein textures (attribution required) |
| Cleared, x-rayed and fossil leaves (Wilf et al. 2021, *PhytoKeys*) | plus.figshare.com/articles/dataset/…/14980698 | Article is CC BY 4.0 [U]. Dataset licence not confirmed. Figshare shows "download restrictions" [U] | 26,176 cleared/x-ray images, 354 families [V] | Cleared leaves show venation [V] | Many families [V] | 2 |
| LeafSnap | leafsnap.com | Original licence not found [U]. LeafSnap30 subset is CC BY 4.0 [U] | Lab scans of pressed leaves (Smithsonian) plus field photos [U] | Clean lab scans | No (NE USA trees) | 1 |
| Flavia | flavia.sourceforge.net | Only the software is GPL. No image licence stated [V] | 1,907 images, 32 species incl. "pubescent bamboo" [V] | Plain background [U] | Few | 1 |
| Swedish Leaf | cvl.isy.liu.se/research/datasets/swedish-leaf | No licence stated [V] | 15 Swedish tree classes, TIFF scans [V] | Scanned | No | 1 |
| PlantCLEF / Pl@ntNet | my.plantnet.org/doc/references/using-images | Pl@ntNet images "usually" CC BY-SA [U] | Huge. 2019 and 2021 editions focus on the Guiana Shield / Amazon [U] | Field photos | **Yes** | 2 (attribution + share-alike) |
| MalayaKew (MK) | — | Licence not found [U] | Malaysian leaf patches [U] | — | Yes | 1 |
| D-Leaf (University of Malaya) | figshare.com/articles/dataset/D-Leaf_Dataset/5732955 | Page 403 [U] | 43 tropical species [U] | — | Yes | 1 (unverified) |
| **ANGERS 2003** spectra | data.ecosis.org (id 2231d4f6-981e-4408-bf23-1b2b303f475e) | "other-open / Other (Open)" [V] | 276 leaf samples, 39 species, **reflectance + transmittance** 400–2500 nm, with pigments [V] | Spectra, not images | Mixed | **5** for numbers |
| **LOPEX93** spectra | data.ecosis.org (id 13aef0ce-dd6f-4b35-91d9-28932e506c41) | "other-open / Other (Open)" [V] | >2,000 R and T spectra of European species [U] | Spectra | No | 4 |
| NGEE-Tropics Puerto Rico leaf R+T (2017) | data.ecosis.org (id 7b5fd8dc-…) | ODC-By [V] | Tropical leaf **reflectance and transmittance** [V, from the title] | Spectra | **Yes** | 4 for tropical numbers (not read) |

---

## 4. Measured leaf optical values (for shading)

### 4.1 Tropical species, three wavelengths (Ritchie & Runcie 2014, *Photosynthetica* 52:614)

Measured in Phuket and Sydney with an RGB-LED meter. Values are % of incident light, from Tables 1–4 and the text [V]. T at 525 nm is quoted where the paper gives it, otherwise derived as 100 − A − R [I].

| Leaf | R 465 | T 465 | R 525 | T 525 | R 625 | T 625 |
|---|---|---|---|---|---|---|
| **Banana** (*Musa × paradisiaca*) | 3.91 | 0.41 | 3.20 | **3.78** (quoted) | 0.80 | 2.72 |
| Bird's nest fern (*Asplenium nidus*) | 1.27 | 0.43 | 9.53 | ~11.5 [I] | 3.45 | 6.00 |
| Oil palm, mature | 2.32 | 0.52 | 4.82 | ~7.4 [I] | 2.16 | 2.33 |
| Oil palm, seedling | 3.82 | 2.69 | 9.92 | ~20.8 [I] | 4.59 | 10.91 |
| Orchid (*Dendrobium*) | 3.07 | 0.22 | 9.26 | ~3.6 [I] | 7.37 | 3.39 |
| Sugarcane | — | — | 10.8 | **9.71** (quoted) | 7.01 | 5.30 |
| Rice (thin, grass-like) | 0.85 | 6.90 | 7.99 | ~22.7 [I] | 7.46 | 17.4 |
| **Mean, 12 species** | **3.03** | **1.05** | **9.24** | **~9.9 [I]** (A 80.9) | **6.28** | **5.06** |

Other measured points:
- Bamboo (55-species study, transmittance under test lights): blue 1.57–1.80 %, **green 8.56–8.93 %**, red 4.56–4.78 %. Blue reflectance is about 5 %. Absorptance is about 92 % in blue and red [V, Plants 2026, CC BY].
- Classic broadleaf averages: leaves absorb 80–95 % of blue, 60–80 % of green and 80–90 % of red [U, Gates et al. 1965 via snippet]. Textbook reflectance is about 15 % at 550 nm and about 5 % near 675 nm [U].
- PAR-average absorptance is about 85–90 %. The standard assumed value is 0.84 [V, Ritchie & Runcie].
- PROSPECT inputs seen across LOPEX, CALMIT, ANGERS and HAWAII: Chl a 0.3–76.8 µg/cm², Chl b 0.2–29.9, carotenoids 0–25.3, water 0.0043–0.0713 cm, dry matter 0.0017–0.0331 g/cm². An example fresh leaf is N 1.5, Cab 84, Car 5, Cw 0.011, Cm 0.005 [V, jgomezdans leaf_optics notebook].
- Chlorosis (less chlorophyll) raises both visible R and T. Chlorophyll absorption is lowest at 550 nm [V, Jacquemoud & Ustin].

### 4.2 What this means for our shader [I]

1. **The transmitted colour is yellow-green, not leaf-green.** Mean T normalised to green gives roughly **(R 0.51, G 1.00, B 0.11)** at 625/525/465 nm. Deep red near 670–680 nm is absorbed more than 625 nm, so for sRGB primaries use a **linear transmission tint of about (0.35–0.5, 1.0, 0.08–0.12)**. That is more saturated and yellower than the reflected tint (3.0 / 9.2 / 6.3 → about (0.68, 1.0, 0.33)).
2. **Magnitude.** A thin leaf transmits about as much green as it reflects (T 525 ≈ 10 % against R 525 ≈ 9 %). So a sun-backlit leaf should glow about as bright as a front-lit one, but in a more saturated colour. Thick, glossy tropical leaves are darker: banana T 525 ≈ 4 %, orchid about 4 %, mature oil palm about 7 %. Young leaves, ferns and grass-like leaves are brighter: 11–23 %. **Give each species, and each leaf's age, its own `transmittance` value.** This is a cheap win against the "all alike" complaint.
3. **Diffuse albedo (linear)** is about R 0.06, G 0.09–0.10, B 0.03 for the mean leaf. Banana is darker, at about (0.01, 0.03, 0.04) by these RGB-LED numbers. Treat that as a lower bound.
4. **Blue nearly vanishes in transmission** (T 465 ≈ 0.2–1 %). Any blue in a backlit leaf comes from sky reflection on the cuticle (specular), not from transmission.
5. **A transmission map we can derive** (since no tropical CC0 one exists): start from the scan's albedo, and multiply by:
   - a vein mask: major veins have less chlorophyll and more tissue, so they read paler or yellower in many species, and the midrib can read darker where it is thick [U, from looking at backlit photos generally];
   - a thickness falloff toward the midrib;
   - random per-leaf variation of ±30 % in brightness and a small hue shift toward yellow for young leaves.

   Use the ambientCG `scattering` maps (LeafSet022/029) as a model for contrast and range.
6. **Calibrate by eye against the CC0 backlit references** listed in section 2 (the banana venation and reticulate venation photos).

---

## Sources

- ambientCG licence: https://docs.ambientcg.com/license/ [V]
- ambientCG API (asset maps, tags, creation method): https://ambientcg.com/api/v2/full_json?type=Atlas&include=mapData,tagData [V]
- Poly Haven licence: https://polyhaven.com/license [V]
- Poly Haven API: https://api.polyhaven.com/assets?t=models, https://api.polyhaven.com/files/{id}, https://api.polyhaven.com/info/{id} [V]
- Poly Haven calathea page: https://polyhaven.com/a/calathea_orbifolia_01 [V]
- ShareTextures licence: https://www.sharetextures.com/p/license [V]. Foliage blog: https://www.sharetextures.com/blog/leaf-and-foliage-texture-collection [V]
- CGBookcase: https://www.cgbookcase.com/ [V], https://www.cgbookcase.com/textures/bush-leaf-02 [V]
- 3DTextures.me licence: https://3dtextures.me/about/ [V]
- Poliigon terms: https://www.poliigon.com/terms [V]. Atlas example: https://www.poliigon.com/texture/beautyberry-leaves-texture-atlas/9853 [V]
- Textures.com licence FAQ: https://www.textures.com/faq-license [V]
- Fab EULA summary: https://www.fab.com/eula [V]. Banana leaf: https://www.fab.com/listings/fa73aa73-4355-47d3-be8c-4ce3a8edc968 [V]. Web-app question: https://forums.unrealengine.com/t/can-i-use-3d-assets-from-fab-s-standard-license-in-a-revenue-generating-web-app/2453541 [V]
- Megascans free again (Nov 2026): https://digitalproduction.com/2026/11/13/quixel-megascans-free-again [V]. https://cgchannel.com/2026/11/epic-has-made-megascans-free-again-for-good-this-time [U, 403]
- Pawel Olas leaf packs: https://www.cgchannel.com/2020/06/download-free-packs-of-scanned-pbr-leaf-textures [U, 403]. https://digitalproduction.com/2020/07/03/kostenlose-blaettertexturen-fuer-treesdesigner.md [V]
- Wikimedia Commons API (extmetadata licence fields): https://commons.wikimedia.org/w/api.php [V]
- Openverse API: https://api.openverse.org/v1/images/?license=cc0,pdm [V, then throttled]
- wordpress.org photo: https://wordpress.org/photos/photo/1106b01d93/ [V]
- Unsplash licence: https://unsplash.com/license [V]. Pexels licence: https://www.pexels.com/license/ [V]
- rawpixel licence: https://www.rawpixel.com/services/licenses [U, 403]. https://licenseorg.com/guide/images/rawpixel [U]
- GBIF occurrence API: https://api.gbif.org/v1/occurrence/search [V counts]
- Smithsonian Open Access: https://www.si.edu/openaccess [U, 403]
- USDA PLANTS: https://plants.sc.egov.usda.gov/about/image-usage [V, page empty]
- EcoSIS CKAN API (ANGERS, LOPEX, tropical sets): https://data.ecosis.org/api/3/action/package_show?id=2231d4f6-981e-4408-bf23-1b2b303f475e [V]. https://data.ecosis.org/api/3/action/package_search?q=LOPEX [V]
- Blonder et al. 2019, Bornean venation: https://par.nsf.gov/servlets/purl/10120721 [V]
- Wilf et al. 2021 cleared leaves: https://archive.org/details/imagedatasetcle187wilf [V]. https://plus.figshare.com/articles/dataset/_/14980698 [U]
- Swedish Leaf: https://cvl.isy.liu.se/research/datasets/swedish-leaf [V]. Flavia: https://flavia.sourceforge.net/ [V]
- LeafSnap30: https://portal.mardi4nfdi.de/wiki/LeafSnap30 [U]. Pl@ntNet images: https://my.plantnet.org/doc/references/using-images [U]
- Ritchie & Runcie 2014, Photosynthetica 52(4):614–626: https://www.ps.ueb.cas.cz/pdfs/phs/2014/04/17.pdf [V, tables read]
- Bamboo photon absorption (Plants 2026, 15(7):1105): https://pmc.ncbi.nlm.nih.gov/articles/PMC13074584/ [V]
- Jacquemoud & Ustin, Modeling leaf optical properties: https://sites.bu.edu/cliveg/files/2023/10/leaf-optics-jacquemoud-ustin.pdf [V, qualitative]
- PROSPECT notebook (parameter ranges): http://jgomezdans.github.io/barrax_2015/leaf_optics.html [V]
- Gausman & Allen 1973, optical parameters of 30 species: https://pmc.ncbi.nlm.nih.gov/articles/PMC366438 [V, abstract only]
