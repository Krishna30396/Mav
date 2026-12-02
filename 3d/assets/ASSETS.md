# MAV interior asset library (Poly Haven, CC0)

All assets are **CC0 1.0** (public domain) from [Poly Haven](https://polyhaven.com), fetched via `api.polyhaven.com`. No attribution required.
Total on disk: **284.0 MB** (23 models, 13 texture sets, 1 HDRI).

Notes
- Models are glTF 2.0 (`.gltf` + `.bin` + 2k JPG textures, relative paths preserved; all references verified present). Every model was under the 15 MB cap at 2k, so 2k was used throughout; drop to 1k on export if the USDZ gets heavy.
- Model dimensions come from the API `dimensions` field (mm, shown in m), axis order as the API gives it (typically width x depth x height); verify on import. Texture dims are the physical area the scan covers.
- Texture maps: `diff` base color, `nor_gl` OpenGL normal (Blender/glTF/USD convention), `rough`, `arm` (AO/Rough/Metal packed), `ao`, `disp`. For USDZ keep diff + nor_gl + rough (or arm); drop `disp`/`ao` to save size.

## Models
| id | what | room / use | files | size | real-world dims (API, m) | license + source |
|---|---|---|---|---|---|---|
| `sofa_02` | Fabric/leather sofa (~1.8 m), the only modern sofa on PH | Living (main sofa) | models/sofa_02/sofa_02_2k.gltf + 4 files (2k) | 1.3 MB | 1.81 x 0.82 x 0.71 m | CC0, https://polyhaven.com/a/sofa_02 |
| `modern_arm_chair_01` | Modern wood + leather lounge armchair | Living (armchair 1) | models/modern_arm_chair_01/modern_arm_chair_01_2k.gltf + 7 files (2k) | 9.2 MB | 0.82 x 0.99 x 1.02 m | CC0, https://polyhaven.com/a/modern_arm_chair_01 |
| `mid_century_lounge_chair` | Mid-century wood + leather lounge chair | Living (armchair 2) / master bedroom reading corner | models/mid_century_lounge_chair/mid_century_lounge_chair_2k.gltf + 4 files (2k) | 7.7 MB | 1.01 x 1.19 x 1.17 m | CC0, https://polyhaven.com/a/mid_century_lounge_chair |
| `Ottoman_01` | Upholstered leather/fabric ottoman | Living / bedroom | models/Ottoman_01/Ottoman_01_2k.gltf + 4 files (2k) | 2.5 MB | 0.88 x 0.62 x 0.62 m | CC0, https://polyhaven.com/a/Ottoman_01 |
| `modern_coffee_table_01` | Rectangular stone + wood coffee table | Living | models/modern_coffee_table_01/modern_coffee_table_01_2k.gltf + 4 files (2k) | 4.7 MB | 1.20 x 0.60 x 0.39 m | CC0, https://polyhaven.com/a/modern_coffee_table_01 |
| `coffee_table_round_01` | Round marble + metal coffee table | Living (alt) / balcony | models/coffee_table_round_01/coffee_table_round_01_2k.gltf + 4 files (2k) | 5.7 MB | 1.30 x 1.30 x 0.49 m | CC0, https://polyhaven.com/a/coffee_table_round_01 |
| `side_table_01` | Minimal wooden side table with shelf | Living side table / bedside table | models/side_table_01/side_table_01_2k.gltf + 4 files (2k) | 1.6 MB | 0.55 x 0.45 x 0.55 m | CC0, https://polyhaven.com/a/side_table_01 |
| `modern_wooden_cabinet` | Low modern wooden cabinet (2.44 m) | TV / media console; also dining sideboard | models/modern_wooden_cabinet/modern_wooden_cabinet_2k.gltf + 4 files (2k) | 8.2 MB | 2.44 x 0.52 x 0.68 m | CC0, https://polyhaven.com/a/modern_wooden_cabinet |
| `wooden_display_shelves_01` | Modern pine cube display shelf | Living / kid room | models/wooden_display_shelves_01/wooden_display_shelves_01_2k.gltf + 4 files (2k) | 1.4 MB | 1.08 x 0.37 x 1.56 m | CC0, https://polyhaven.com/a/wooden_display_shelves_01 |
| `potted_plant_01` | Tall leafy plant, terracotta pot (1.35 m) | Living / foyer | models/potted_plant_01/potted_plant_01_2k.gltf + 7 files (2k) | 9.0 MB | 0.59 x 0.64 x 1.35 m | CC0, https://polyhaven.com/a/potted_plant_01 |
| `potted_plant_02` | Medium leafy plant, terracotta pot | Living / bedroom | models/potted_plant_02/potted_plant_02_2k.gltf + 7 files (2k) | 4.9 MB | 0.70 x 0.66 x 0.84 m | CC0, https://polyhaven.com/a/potted_plant_02 |
| `potted_plant_04` | Small aloe/succulent pot | Tabletop / kitchen sill | models/potted_plant_04/potted_plant_04_2k.gltf + 4 files (2k) | 6.3 MB | 0.17 x 0.19 x 0.27 m | CC0, https://polyhaven.com/a/potted_plant_04 |
| `ceramic_vase_01` | Tall modern ceramic vase | Decor | models/ceramic_vase_01/ceramic_vase_01_2k.gltf + 4 files (2k) | 0.7 MB | 0.20 x 0.21 x 0.40 m | CC0, https://polyhaven.com/a/ceramic_vase_01 |
| `ceramic_vase_03` | Tall painted clay vase | Decor | models/ceramic_vase_03/ceramic_vase_03_2k.gltf + 4 files (2k) | 2.2 MB | 0.11 x 0.11 x 0.41 m | CC0, https://polyhaven.com/a/ceramic_vase_03 |
| `brass_vase_01` | Brass vase | Decor (Indian brass accent) | models/brass_vase_01/brass_vase_01_2k.gltf + 4 files (2k) | 1.7 MB | 0.23 x 0.23 x 0.69 m | CC0, https://polyhaven.com/a/brass_vase_01 |
| `brass_diya_lantern` | Hanging brass diya lantern | Pooja corner / foyer accent light | models/brass_diya_lantern/brass_diya_lantern_2k.gltf + 4 files (2k) | 5.5 MB | 0.12 x 0.12 x 0.38 m | CC0, https://polyhaven.com/a/brass_diya_lantern |
| `dining_chair_02` | Modern leather dining chair | Dining (x6) / kitchen | models/dining_chair_02/dining_chair_02_2k.gltf + 4 files (2k) | 1.9 MB | 0.43 x 0.58 x 0.97 m | CC0, https://polyhaven.com/a/dining_chair_02 |
| `modern_ceiling_lamp_01` | Modern round glass pendant lamp | Dining pendant / kitchen island pendants | models/modern_ceiling_lamp_01/modern_ceiling_lamp_01_2k.gltf + 4 files (2k) | 1.1 MB | 0.43 x 0.43 x 0.95 m | CC0, https://polyhaven.com/a/modern_ceiling_lamp_01 |
| `drawer_cabinet` | Modern wood + metal tall drawer cabinet (1.88 m) | Bedroom chest of drawers (stand-in, not a wardrobe) | models/drawer_cabinet/drawer_cabinet_2k.gltf + 4 files (2k) | 2.1 MB | 1.14 x 0.49 x 1.88 m | CC0, https://polyhaven.com/a/drawer_cabinet |
| `SchoolDesk_01` | Single-seat student desk (wood + metal) | Kid room desk | models/SchoolDesk_01/SchoolDesk_01_2k.gltf + 4 files (2k) | 1.1 MB | 0.71 x 0.55 x 0.88 m | CC0, https://polyhaven.com/a/SchoolDesk_01 |
| `SchoolChair_01` | Student chair (metal + plastic) | Kid room chair | models/SchoolChair_01/SchoolChair_01_2k.gltf + 4 files (2k) | 1.6 MB | 0.57 x 0.68 x 1.01 m | CC0, https://polyhaven.com/a/SchoolChair_01 |
| `book_encyclopedia_set_01` | Set of encyclopedia books | Shelf / console dressing | models/book_encyclopedia_set_01/book_encyclopedia_set_01_2k.gltf + 7 files (2k) | 4.7 MB | 0.55 x 0.16 x 0.24 m | CC0, https://polyhaven.com/a/book_encyclopedia_set_01 |
| `ceiling_fan` | Ceiling fan | Bedrooms / living (typical in Hyderabad homes) | models/ceiling_fan/ceiling_fan_2k.gltf + 6 files (2k) | 5.2 MB | 1.46 x 1.46 x 0.52 m | CC0, https://polyhaven.com/a/ceiling_fan |

## Textures
| id | what | room / use | files | size | real-world dims (API, m) | license + source |
|---|---|---|---|---|---|---|
| `marble_01` | Smooth light marble tiles | Living/dining floor; also usable for countertop | textures/marble_01/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 3.4 MB | 1.50 x 1.50 m | CC0, https://polyhaven.com/a/marble_01 |
| `oak_wood_planks` | Varnished oak floor planks | Bedroom floors | textures/oak_wood_planks/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 15.8 MB | 1.20 x 1.20 m | CC0, https://polyhaven.com/a/oak_wood_planks |
| `herringbone_parquet` | Coated herringbone parquet | Alt floor (master bedroom / study) | textures/herringbone_parquet/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 13.1 MB | 3.40 x 3.40 m | CC0, https://polyhaven.com/a/herringbone_parquet |
| `beige_wall_001` | Smooth painted wall (beige, tint to off-white) | Interior walls | textures/beige_wall_001/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 3.2 MB | 3.00 x 3.00 m | CC0, https://polyhaven.com/a/beige_wall_001 |
| `white_plaster_rough_01` | White plaster | Feature / ceiling / exterior walls | textures/white_plaster_rough_01/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 10.4 MB | 1.00 x 1.00 m | CC0, https://polyhaven.com/a/white_plaster_rough_01 |
| `interior_tiles` | Square ceramic floor/wall tiles | Bathrooms, kitchen backsplash | textures/interior_tiles/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 11.5 MB | 1.90 x 1.90 m | CC0, https://polyhaven.com/a/interior_tiles |
| `terrazzo_tiles` | Speckled terrazzo tiles | Countertop alt (quartz look-alike) / utility floor | textures/terrazzo_tiles/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 10.7 MB | 2.00 x 2.00 m | CC0, https://polyhaven.com/a/terrazzo_tiles |
| `wool_boucle` | Wool boucle fabric | Sofa / armchair upholstery | textures/wool_boucle/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 26.2 MB | 0.31 x 0.39 m | CC0, https://polyhaven.com/a/wool_boucle |
| `rough_linen` | Linen weave (blue; desaturate/tint) | Upholstery, bedding, curtains | textures/rough_linen/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 24.2 MB | 0.27 x 0.27 m | CC0, https://polyhaven.com/a/rough_linen |
| `poly_wool_herringbone` | Grey poly-wool herringbone weave | Rug | textures/poly_wool_herringbone/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 22.7 MB | 0.27 x 0.28 m | CC0, https://polyhaven.com/a/poly_wool_herringbone |
| `american_walnut_veneer` | American walnut veneer | Walnut furniture, TV wall panelling, doors | textures/american_walnut_veneer/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 13.4 MB | 1.00 x 1.00 m | CC0, https://polyhaven.com/a/american_walnut_veneer |
| `white_oak_veneer` | White oak veneer | Kitchen / wardrobe cabinet shutters | textures/white_oak_veneer/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 13.3 MB | 0.50 x 0.50 m | CC0, https://polyhaven.com/a/white_oak_veneer |
| `leather_white` | Smooth white leather | Dining chairs, bed headboard upholstery | textures/leather_white/ : diff, nor_gl, rough, arm, ao, disp (2k jpg) | 20.5 MB | 0.30 x 0.30 m | CC0, https://polyhaven.com/a/leather_white |

## HDRI
| id | what | room / use | files | size | real-world dims (API, m) | license + source |
|---|---|---|---|---|---|---|
| `kloofendal_48d_partly_cloudy_puresky` | Partly cloudy midday sky, sky-only (no ground) | World lighting + window views / baking | hdris/kloofendal_48d_partly_cloudy_puresky_2k.hdr | 5.5 MB | - | CC0, https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky |

## Gaps: nothing suitable on Poly Haven, so model these procedurally in Blender
Poly Haven furniture is mostly vintage, antique or industrial. The modern luxury pieces below were skipped instead of being replaced with something that doesn't fit:
- **Sectional / L-shaped sofa**: none. `sofa_02` is the only modern sofa (~1.8 m, so a compact 3-seater). `Sofa_01`, `sofa_03`, `chinese_sofa` and `painted_wooden_sofa` are Victorian or antique.
- **Floor lamp**: none. Only desk, industrial and oil lamps exist.
- **Rug model**: none, and the `dirty_carpet` texture is worn. Use a thin bevelled plane with `poly_wool_herringbone` or `wool_boucle`.
- **Modern 6-seat dining table**: none. The available tables are antique or farmhouse (`painted_wooden_table`, `round_wooden_table_01/02`, and `dining_table`, which has a checkered cloth). Build a 1.8-2.1 m slab table with a walnut veneer or marble top.
- **Bed / bed frame**: no modern bed. The only options are `GothicBed_01` (gothic), `old_bed_frame` (rusty metal hospital frame) and `vintage_day_bed`. Model king and queen beds with an upholstered headboard (`leather_white` or `rough_linen`) and linen bedding.
- **Bedside table**: only antique ones (`ClassicNightstand_01`, `painted_wooden_nightstand`). Reuse `side_table_01` or model a simple 2-drawer unit.
- **Wardrobe**: none modern. `GothicCabinet_01`, `vintage_cabinet_01` and `chinese_cabinet` are antique. Model floor-to-ceiling shutters in `white_oak_veneer` or `american_walnut_veneer`. `drawer_cabinet` is included as a dresser.
- **Kid's study desk**: only `SchoolDesk_01` + `SchoolChair_01`, which look like school furniture. They are included as stand-ins. `metal_office_desk` is old and dirty. A modelled wall-mounted desk would look better.
- **Bar stools**: only vintage or industrial ones (`bar_chair_round_01`, `metal_stool_01/03`), so none were downloaded. Model simple counter stools.
- **Kitchen appliances**: none modern (only `electric_stove`, `vintage_microwave`, `vintage_electric_kettle`). Model hob, chimney and built-in oven boxes, or use flush cabinet fronts.
- **Kitchen and bathroom cabinets, countertops, sanitaryware** (WC, basin, faucets, shower): none. Model these procedurally using the textures here.
- **Modern TV**: none (only the CRTs `Television_01` and `television_02`). A thin black slab with an emissive screen is enough.
- **Downlights / recessed ceiling lights / modern wall lights**: none. `industrial_wall_sconce` and `industrial_wall_lamp` are rustic or industrial. Use Blender area and spot lights with simple cylinder fixtures. `modern_ceiling_lamp_01` (pendant) and `ceiling_fan` are the only ceiling fixtures included.
- **Quartz countertop texture**: none. Use `marble_01` (light marble) or `terrazzo_tiles`.
- **Clean white wall paint**: no pure-white smooth paint. Use `beige_wall_001` (smooth, tint the diffuse toward white) or `white_plaster_rough_01`.
- **Curtains, cushions, bedding**: `throw_pillows_01` exists but has a bold African print, so it was skipped. Model these and use `rough_linen` or `wool_boucle`.
- `decorative_book_set_01` has no glTF export (blend/fbx/usd only), so `book_encyclopedia_set_01` was used instead.

## Procedural furniture library (`scripts/furniture_lib.py`)
`ob = furniture_lib.build(kind, params, mats, collection=None)` returns one joined mesh object. Conventions:
- The origin is at the floor centre of the footprint, z = 0 is the floor (wall-hung and ceiling items are built at their real height). The front faces -Y, the wall side is +Y, units are metres.
- There is one UV map, box-projected in metres. Use a Mapping scale of 1/texture_size. Wood grain runs along **U**, to match the Poly Haven veneers.
- Custom split normals: hard parts use area-weighted normals (crisp flats, soft bevels) and cloth/cushions are smooth.
- One material slot per role, taken from `mats[role]`. Extra roles fall back to a plan role when it is present (`_ALIAS`): cast_iron/profile→handle, pillow_front→pillow, front→door, track→metal, seat→ceramic, top→worktop. If a role is still missing, a Principled `FL_<role>` fallback is used.
- QA: `blender -b --factory-startup --python scripts/test_furniture.py -- check` prints triangle counts. Use `-- 1 2 3 4` for the previews in build/furniture_preview_*.png.

| kind | key params (defaults) | roles |
|---|---|---|
| bed | size king(1.83x1.98)/queen(1.52x1.98)/single(0.91x1.98); width/depth override the mattress; height = headboard (1.15); mattress_h .24, base_h .30, pillows 4/2, throw True | frame, headboard, mattress, bedding, pillow(, pillow_front), throw |
| bedside_table | width .5, depth .4, height .5, leg_h .12 | wood, metal |
| wardrobe | width 1.8, height 2.4, depth .6, doors round(w/.45), handle bar/recessed (3 mm gaps) | carcass, door, handle |
| sectional_sofa | width 2.8, depth 1.8 (total L depth), seat_depth .95, seat_h .42, height .80, chaise left/right, legs plinth/leg | upholstery, legs |
| sofa_3seat | width 2.2, depth .95, seats 3, seat_h .42, height .80, arm_h .60 | upholstery, legs |
| dining_table | seats 6 (1.8x0.9) / 8 (2.2x1.0), height .75, top_t .04, base legs/pedestal, top_material (role name, default "top") | top, base |
| rug | width 2.4, depth 1.7, height .012 | rug |
| floor_lamp | style arc/tripod, height 1.6, reach .42 | metal, shade |
| tv_unit | width 2.0, depth .42, height .40, floating True (z0 .22), fronts 4, tv True, tv_w 1.45, tv_h .84, tv_z 1.25 | wood, screen, metal |
| tv_panel | tv_w, tv_h, tv_t .03, tv_z | screen, metal |
| curtains | width 2.4, height 2.7 (track height), open .55, panels 2, fullness 2.0, pleat .15 | fabric, track |
| study_desk | width 1.2, depth .6, height .75 | wood, front, metal |
| study_chair | width .46, depth .44, height (seat) .45 | upholstery, legs, metal |
| bookshelf | width .9, depth .32, height 1.8, shelves 4, books True | wood, book_a/b/c |
| kitchen_run | length 3.6, depth .6, height .85, has_sink_at / has_hob_at (m from left end; omitted = none), uppers True, tall_unit False, chimney (default = has hob), ceiling | cabinet, worktop, metal, glass_black, handle, cast_iron |
| wc_wallhung | width .36, depth .52, height (rim) .40 | ceramic, seat, chrome |
| vanity_basin | width .9, depth .5, height (counter) .85, mirror True | ceramic, cabinet, worktop, chrome, mirror |
| shower_enclosure | width 1.0, depth .9, height 2.0, finish black/chrome, panel_w .8w | glass, chrome, profile, cast_iron |
| towel_rail | width .6, height 1.1, bars 2 | chrome |
| downlight | width (dia) .09, ceiling 3.0 | trim, shell, lens |
| pendant_linear | width 1.2, height (underside) 1.55, ceiling 3.0 | metal, diffuser |
