# Asset licences — zombie Tokyo base defense

Downloaded/verified 2026-12-31. Small selection only: **44 GLB files, 4,903,164 bytes total
(4.68 MiB)** in `assets-src/`, for Chromebook / GitHub Pages (1 GB site limit).
Every GLB was parse-checked (glTF magic, declared length, JSON chunk) and has **no external
buffer/texture URIs** — each file loads standalone in Three.js `GLTFLoader`. Not render-tested.
Do not edit `game/` from this folder without copying the chosen files in and keeping the credits below.

## 1. Polyfork — Contemporary Tokyo Downtown kit (CC BY 4.0, credit required)

- Catalog repo: https://github.com/lucas-martinic/polyfork-catalog (commit `5faa71ba6f46d93c97a901a01078d40875618625`).
  The repo is an index only — it holds no model files (`LICENSE.md` in the repo says so).
- Kit page: https://polyfork.dev/kit/contemporary-tokyo-downtown-da1b75 (114 parts; 12 taken here).
- Licence verified at https://polyfork.dev/licensing and repo `LICENSE.md`: free models' **mesh files
  (GLB/FBX/USD/OBJ) are CC BY 4.0 or the Polyfork licence, your choice**. We use **CC BY 4.0** because
  the game will host/redistribute the GLBs (GitHub Pages); CC BY allows use/share/modify/sell with credit
  and a note if changed. The `.mjs` source modules and HD editions are **not** CC BY and were **not** downloaded.
- Downloaded from `https://polyfork.dev/cdn/<asset>.glb` (URLs listed in the catalog's
  `kits/contemporary-tokyo-downtown-da1b75.md`). Subtotal 2,702,364 bytes.
- Note: `japanese-suburban-house` and `narrow-three-storey-tokyo` contain a `tick` animation clip.

| File | Bytes |
|---|---:|
| `polyfork-tokyo/avenue-road-tile-3cce24.glb` | 38,208 |
| `polyfork-tokyo/avenue-street-light-b7000e.glb` | 57,900 |
| `polyfork-tokyo/business-hotel-64a420.glb` | 346,324 |
| `polyfork-tokyo/condominium-tower-40c515.glb` | 312,448 |
| `polyfork-tokyo/illuminated-sign-column-e01dcf.glb` | 119,460 |
| `polyfork-tokyo/japanese-suburban-house-0d0479.glb` | 330,320 |
| `polyfork-tokyo/kabukicho-ichibangai-neon-gate-0d3289.glb` | 295,664 |
| `polyfork-tokyo/mixed-use-tenant-building-8d6adf.glb` | 370,392 |
| `polyfork-tokyo/narrow-three-storey-tokyo-a03d11.glb` | 330,940 |
| `polyfork-tokyo/pencil-building-e311d6.glb` | 263,964 |
| `polyfork-tokyo/subway-entrance-46d10e.glb` | 122,596 |
| `polyfork-tokyo/vehicle-traffic-signal-7c30fc.glb` | 114,148 |

Credit text (put in game credits; format is Polyfork's own example from the licensing page):

- Avenue Road Tile by Polyfork (https://polyfork.dev/asset/avenue-road-tile-3cce24), CC BY 4.0
- Avenue Street Light by Polyfork (https://polyfork.dev/asset/avenue-street-light-b7000e), CC BY 4.0
- Business Hotel by Polyfork (https://polyfork.dev/asset/business-hotel-64a420), CC BY 4.0
- Condominium Tower by Polyfork (https://polyfork.dev/asset/condominium-tower-40c515), CC BY 4.0
- Illuminated Sign Column by Polyfork (https://polyfork.dev/asset/illuminated-sign-column-e01dcf), CC BY 4.0
- Japanese Suburban House by Polyfork (https://polyfork.dev/asset/japanese-suburban-house-0d0479), CC BY 4.0
- Kabukicho Ichibangai Neon Gate by Polyfork (https://polyfork.dev/asset/kabukicho-ichibangai-neon-gate-0d3289), CC BY 4.0
- Mixed-Use Tenant Building by Polyfork (https://polyfork.dev/asset/mixed-use-tenant-building-8d6adf), CC BY 4.0
- Narrow Three-Storey Tokyo House by Polyfork (https://polyfork.dev/asset/narrow-three-storey-tokyo-a03d11), CC BY 4.0
- Pencil Building by Polyfork (https://polyfork.dev/asset/pencil-building-e311d6), CC BY 4.0
- Subway Entrance by Polyfork (https://polyfork.dev/asset/subway-entrance-46d10e), CC BY 4.0
- Vehicle Traffic Signal by Polyfork (https://polyfork.dev/asset/vehicle-traffic-signal-7c30fc), CC BY 4.0

## 2. Kenney — Starter Kit City Builder models (CC0)

- Source: https://github.com/KenneyNL/Starter-Kit-City-Builder (commit `4535092b740b378b700efd9df9e27a631815b84a`),
  sparse clone, `models/*.glb` only. No code taken.
- Licence verified in repo `README.md`: "Sprites and 3D Models (CC0 licensed)"; the repo code is MIT
  (not used). CC0: https://creativecommons.org/publicdomain/zero/1.0/ — no credit required.
- Change made: upstream GLBs reference an external `Textures/colormap.png`; that texture was embedded
  into each GLB (repack only, no geometry/material change) so each file is standalone.
  Subtotal 371,924 bytes.

| File | Bytes |
|---|---:|
| `kenney-city/building-garage.glb` | 29,368 |
| `kenney-city/building-small-a.glb` | 49,824 |
| `kenney-city/building-small-b.glb` | 59,932 |
| `kenney-city/building-small-c.glb` | 80,252 |
| `kenney-city/building-small-d.glb` | 49,512 |
| `kenney-city/pavement.glb` | 13,784 |
| `kenney-city/road-corner.glb` | 21,260 |
| `kenney-city/road-intersection.glb` | 23,304 |
| `kenney-city/road-straight-lightposts.glb` | 28,376 |
| `kenney-city/road-straight.glb` | 16,312 |

Credit text (optional): "City models by Kenney (www.kenney.nl), CC0."

## 3. Kenney — Furniture Kit 2.0 (CC0)

- Source page: https://kenney.nl/assets/furniture-kit ("CC0 License, 140 assets").
- Archive: https://kenney.nl/media/pages/assets/furniture-kit/440e0608a4-1677580847/kenney_furniture-kit.zip
  (redirects to a newer timestamped path), 5,130,729 bytes in /tmp only, SHA-256
  `e67652d0932cee41683f74711c03d3e192a2af9979ef8e6b237711f5482d46b0`. Only 12 of 140 GLBs kept here;
  the rest can be re-extracted from that zip URL later.
- Licence verified in the archive's `License.txt` (copied to `kenney-furniture/License.txt`):
  "License: (Creative Commons Zero, CC0) … free to use in personal, educational and commercial projects.
  Support us by crediting Kenney or www.kenney.nl (this is not mandatory)".
  Subtotal 165,900 bytes.

| File | Bytes |
|---|---:|
| `kenney-furniture/bedSingle.glb` | 18,636 |
| `kenney-furniture/bookcaseClosed.glb` | 23,132 |
| `kenney-furniture/cardboardBoxClosed.glb` | 5,400 |
| `kenney-furniture/chair.glb` | 10,756 |
| `kenney-furniture/desk.glb` | 15,048 |
| `kenney-furniture/kitchenFridgeLarge.glb` | 30,632 |
| `kenney-furniture/lampRoundFloor.glb` | 6,600 |
| `kenney-furniture/loungeChair.glb` | 9,648 |
| `kenney-furniture/loungeSofa.glb` | 9,644 |
| `kenney-furniture/radio.glb` | 25,020 |
| `kenney-furniture/rugRectangle.glb` | 3,188 |
| `kenney-furniture/table.glb` | 8,196 |

Credit text (optional): "Furniture Kit models by Kenney (www.kenney.nl), CC0."

## 4. KayKit — Furniture Bits 1.0 (CC0)

- Source: https://github.com/KayKit-Game-Assets/KayKit-Furniture-Bits-1.0
  (commit `96d5930a8dbdb363409bbc2d3341718b00e17c9c`), sparse clone of
  `addons/kaykit_furniture_bits/Assets/gltf/`. 8 of 50+ models kept.
- Licence verified in repo `LICENSE.txt` (copied to `kaykit-furniture/LICENSE.txt`):
  "KayKit: Furniture Bits (1.0), Created/distributed by Kay Lousberg … License: (Creative Commons Zero, CC0)
  … free to use in personal, educational and commercial projects. Support me by crediting Kay Lousberg,
  www.kaylousberg.com (this is not mandatory)".
- Change made: upstream ships `.gltf` + `.bin` + shared `furniturebits_texture.png`; each selected model
  was packed into a single `.glb` (buffer + texture embedded, no geometry/material change).
  Subtotal 251,764 bytes.

| File | Bytes |
|---|---:|
| `kaykit-furniture/bed_single_A.glb` | 38,996 |
| `kaykit-furniture/cabinet_medium.glb` | 40,244 |
| `kaykit-furniture/chair_A.glb` | 33,472 |
| `kaykit-furniture/couch.glb` | 38,380 |
| `kaykit-furniture/lamp_standing.glb` | 28,624 |
| `kaykit-furniture/rug_rectangle_A.glb` | 18,712 |
| `kaykit-furniture/shelf_B_large.glb` | 27,092 |
| `kaykit-furniture/table_medium.glb` | 26,244 |

Credit text (optional): "Furniture Bits models by Kay Lousberg (www.kaylousberg.com), CC0."

## 5. Quaternius — Zombie (CC0, animated)

- Official pack pages verified CC0: https://quaternius.com/packs/zombieapocalypsekit.html
  (60 models, FBX/OBJ/Blend/glTF, "License CC0") and https://quaternius.com/packs/animatedzombie.html
  ("License CC0"). Their downloads are whole Google Drive folders
  (https://drive.google.com/drive/folders/1mWP6sCHun7OUMHQeDNZLrXTteXlzWg_t and
  https://drive.google.com/drive/folders/1AfOPRgr5Gl8gll9KfGDEUSYq_Ag7yPJG) — not downloaded: whole-pack
  size breaks the small-selection budget, and the Drive embedded-folder view returned no file listing
  to pick single files from. Revisit if more zombie variants are needed.
- Instead downloaded the author's own Poly Pizza upload: https://poly.pizza/m/VlXjG0N8Eg
  ("Zombie — Free 3D Model By Quaternius", "Public Domain (CC0)", licence field "CC0 1.0", Animated),
  file https://static.poly.pizza/c4002f69-6979-42e8-ad6e-2f4e14fc3a9d.glb.
- Contains 2 skins and animation clips incl. `Idle`, `Walk`, `Run`, `Run_Arms`, `Crawl`, `Punch`,
  `Idle_Attack`, `Run_Attack`, `HitReact`, `Death` (each also duplicated with a `CharacterArmature|`
  prefix — strip duplicates later to shrink the file). Subtotal 981,672 bytes.

| File | Bytes |
|---|---:|
| `quaternius-zombie/zombie-quaternius.glb` | 981,672 |

Credit text (optional): "Zombie model by Quaternius (quaternius.com), CC0."

## 6. Melee — Antique Katana (CC0)

- Source page: https://mint.gg/free-3d-models/antique-katana — "Free under CC0 1.0: no account,
  no attribution, commercial use allowed", 6,670 triangles, creator Tal Swicegood, originally
  published by Poly Haven. Downloaded https://mint.gg/free-3d-models/download/antique-katana.glb
  (redirects to `/examples/library-imports/antique-katana.glb`).
- Original verified via Poly Haven API: https://api.polyhaven.com/info/antique_katana_01
  ("Antique Katana 01", author Tal Swicegood, polycount 6670); Poly Haven assets are CC0
  (https://docs.polyhaven.com/en/faq). Mint's 430 KB GLB was taken instead of Poly Haven's
  multi-MB 4K/8K texture sets, for Chromebook size. Subtotal 429,540 bytes.

| File | Bytes |
|---|---:|
| `melee/antique-katana.glb` | 429,540 |

Credit text (optional): "\"Antique Katana 01\" by Tal Swicegood (Poly Haven), CC0."

## Not downloaded / blockers

- Full Polyfork Tokyo kit (114 parts), full Kenney Furniture Kit (140), full KayKit Furniture Bits (50+),
  Quaternius Zombie Apocalypse / Animated Zombie Drive folders: deliberately skipped for size;
  source URLs above allow grabbing more later. Polyfork parts are ~110–470 KB each, so budget per part.
- Kenney's site download flow (`https://kenney.nl/download-link`, JS/donation popup) returns 404 to
  non-browser requests; the direct media zip URL in section 3 worked instead.

## Player models + realistic theme (2026-12-31)
- Cartoon co-op players: KayKit Adventurers (knight/barbarian/mage/rogue/hooded rogue) by Kay Lousberg, CC0 1.0, LICENSE.txt in assets-src/player-models/kaykit/. Stripped 76->8 animations, meshopt compressed 3.6MB -> ~390KB each, lazy-loaded per player.
- Realistic co-op players: Quaternius soldiers male/female, CC0 1.0 embedded in GLB, 181/225KB meshopt. Three.js Soldier.glb NOT used: Mixamo terms, not MIT/CC0.
- Realistic props: Poly Haven Barrel_01 (Jorge Camacho) + asphalt_02 diffuse (Rob Tuytel), CC0, textures resized 512, barrel repacked GLB 224KB, lazy-loaded only in Realistic theme.

## Mint black tactical soldiers (realistic theme, 2026-12-31)
- Special Forces Soldier (male) https://mint.gg/free-3d-models/special-forces-soldier — CC0 1.0, 1,833,908 B, 19,148 tris, static/unrigged (0 skins/0 anims verified).
- Female Soldier in Camouflage https://mint.gg/free-3d-models/female-soldier-in-camouflage — CC0 1.0, 2,407,844 B, 19,968 tris, static/unrigged; recolored black tactical in code.
- Mint rigged versions exist in paid animated bundle; not in free animated set, not downloaded. Procedural motion fallback.

## Map beauty pass (2026-12-31) — more Polyfork Tokyo kit + Poly Haven concrete

Downloaded from `https://polyfork.dev/cdn/<asset>.glb`, same kit/licence as section 1
(Contemporary Tokyo Downtown, 114 parts; mesh files CC BY 4.0, credit below).
26 more parts into `polyfork-tokyo/` (now 38 files there). GLB magic/length parse-checked
by the build + headless render; no external URIs.

- Cylindrical Corner Fashion Tower (Shibuya 109) by Polyfork (https://polyfork.dev/asset/cylindrical-corner-fashion-tower-31d112), CC BY 4.0
- Glass Media Building at Shibuya Scramble Crossing by Polyfork (https://polyfork.dev/asset/glass-media-building-at-a7e172), CC BY 4.0
- Department Store by Polyfork (https://polyfork.dev/asset/department-store-c5bdd3), CC BY 4.0
- Entertainment Building by Polyfork (https://polyfork.dev/asset/entertainment-building-bd3eff), CC BY 4.0
- Glass Office Tower by Polyfork (https://polyfork.dev/asset/glass-office-tower-dfc1d6), CC BY 4.0
- Glass Flagship Boutique by Polyfork (https://polyfork.dev/asset/glass-flagship-boutique-08dcbd), CC BY 4.0
- Mid-Rise Condominium Slab by Polyfork (https://polyfork.dev/asset/mid-rise-condominium-slab-c6e4a4), CC BY 4.0
- Machiya Townhouse by Polyfork (https://polyfork.dev/asset/machiya-townhouse-3d2d6b), CC BY 4.0
- Giant Video Screen by Polyfork (https://polyfork.dev/asset/giant-video-screen-41eb12), CC BY 4.0
- Hachiko Statue, Shibuya by Polyfork (https://polyfork.dev/asset/hachiko-statue-shibuya-66df49), CC BY 4.0
- Ginkgo Street Tree by Polyfork (https://polyfork.dev/asset/ginkgo-street-tree-ca98a4), CC BY 4.0
- Japanese Taxi by Polyfork (https://polyfork.dev/asset/japanese-taxi-2c83c4), CC BY 4.0
- Police Patrol Car by Polyfork (https://polyfork.dev/asset/police-patrol-car-1ad7b3), CC BY 4.0
- Low-Floor City Bus by Polyfork (https://polyfork.dev/asset/low-floor-city-bus-c64301), CC BY 4.0
- Bus Stop Shelter by Polyfork (https://polyfork.dev/asset/bus-stop-shelter-60dc63), CC BY 4.0
- Koban Police Box by Polyfork (https://polyfork.dev/asset/koban-police-box-28ab34), CC BY 4.0
- Pedestrian Crossing Signal by Polyfork (https://polyfork.dev/asset/pedestrian-crossing-signal-a080b8), CC BY 4.0
- Pedestrian Railing Run by Polyfork (https://polyfork.dev/asset/pedestrian-railing-run-461be6), CC BY 4.0
- Granite Plaza Bench by Polyfork (https://polyfork.dev/asset/granite-plaza-bench-bd4b97), CC BY 4.0
- Azalea Hedge Planter Run by Polyfork (https://polyfork.dev/asset/azalea-hedge-planter-run-cb5c3c), CC BY 4.0
- Rooftop Billboard Frame by Polyfork (https://polyfork.dev/asset/rooftop-billboard-frame-a0acca), CC BY 4.0
- Subway Sign Pillar by Polyfork (https://polyfork.dev/asset/subway-sign-pillar-e31182), CC BY 4.0
- Road Direction Sign by Polyfork (https://polyfork.dev/asset/road-direction-sign-6ab3a7), CC BY 4.0
- Hanging Lantern String by Polyfork (https://polyfork.dev/asset/hanging-lantern-string-00e560), CC BY 4.0
- Station Building by Polyfork (https://polyfork.dev/asset/station-building-b1e156), CC BY 4.0
- Broadcast Tower (Tokyo Tower) by Polyfork (https://polyfork.dev/asset/broadcast-tower-60f38d), CC BY 4.0

Poly Haven textures (CC0, https://polyhaven.com/license), 1K diffuse downscaled to 512:
- `realistic/concrete-pavement-diff-512.jpg` — Concrete Pavement 02 by Charlotte Baglioni (https://polyhaven.com/a/concrete_pavement_02), CC0
- `realistic/gravel-concrete-diff-512.jpg` — Gravel Concrete 03 by Charlotte Baglioni (https://polyhaven.com/a/gravel_concrete_03), CC0

## Procedural map techniques (2026-12-31)

- jeantimex/tokyo (https://github.com/jeantimex/tokyo, MIT License, 189 stars at check):
  techniques adapted in our own code (interior-mapped lit windows, lamp pools, road paint,
  detail-tier streaming/culling). No source code copied; no PLATEAU / OpenStreetMap / GSI
  data taken (that data keeps its own terms, per the repo's Attribution section).
- hxtnv/citygen (https://github.com/hxtnv/citygen, MIT License): technique adapted in our
  own code (seeded procedural placement, instanced buildings with a window shader).
  No source code copied.
