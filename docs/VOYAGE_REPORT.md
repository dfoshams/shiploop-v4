# SHIPLOOP Voyage — final report

This upgrade adds voyage route intelligence and an arrow-controlled cinematic experience to SHIPLOOP Cinematic V2. It is an upgrade of the existing site, not a rebuild.

The plan, audit and architecture are in `docs/VOYAGE_PLAN.md`. The generated data checks are in `docs/VOYAGE_DATA_CHECKS.md`.

## What was built

| Part of the brief | What the site now does |
|---|---|
| 1 · Realistic route map | **Map.** Chapter 05, *The voyage*, is a MapLibre map drawn from local Natural Earth coastlines. There is no tile service and no key. The map loads 1:110m first and switches to 1:50m (with borders) once idle. |
| | **Ports and routes.** Port positions come only from Natural Earth. Sea routes come from the Eurostat SeaRoute network, labelled *approximate · not for navigation*. |
| | **Vessel.** The detailed procedural Panamax from the 3D stage is drawn into the map at the simulated position and heading. It has navigation lights, a Kelvin wake, exhaust and a halo, is enlarged and labelled *not to scale*, and moves smoothly. |
| | **Sequence.** region → load port → discharge port → the route draws → the vessel sets off → the camera follows → milestones (passages) → arrival → the whole route and the comparison. |
| | **Controls.** Play/pause (button or Space), replay, entire route, follow, and skip to arrival. Dragging the map hands the camera to the visitor. |
| 2 · Multi-route comparison | **Coverage.** Four load ports × three Indian discharge ports gives 12 trades, all computed. Alternatives are offered only when real: Hampton Roads → India via Suez or the Cape; Banjarmasin → Kandla via Malacca or Sunda. The other trades say why there is no alternative. |
| | **Per route.** Name, ports, distance, passage days, assumed speed, fuel, fuel cost, modelled saving (with its band), CO₂, and the differences from the shortest route. |
| | **Selecting a route** highlights it, dims the others, moves the vessel and updates every figure. The formulas are in `src/logic/voyageModel.ts`; the existing engine is untouched. |
| 3 · Before / after | **Switch.** A *Baseline / Modelled retrofit* switch. The rotor sails rise on the map vessel, the exhaust thins by the modelled saving, the route colour shifts, and every metric updates together. |
| | **End of the sequence.** The cinematic sequence finishes on the retrofit view unless the visitor has already chosen one. |
| 4 · Control panel | **Desktop.** Map in the centre, voyage set-up on the left, routes and milestones on the right, metrics at the bottom, HUD and controls above the map. |
| | **Below 1,100 px** the layout reflows into a single column: the map first, its HUD and controls at its foot, then the metrics, set-up and routes. Scrolling stays native. |
| 5 · Arrow navigation | **Control.** A fixed-size ‹ › control shows the chapter number and name and how far through the chapter you are. |
| | **Stops.** ← / → glide to the next stop: every chapter opener, and every beat inside the pinned cinematic scenes, eased in both directions. |
| | **Keys and touch.** Space plays or pauses the voyage when it is on screen. Esc closes menus, drawers and the data dialog. A horizontal swipe steps a stop. |
| | **Never hijacked:** ↑ / ↓, PgUp / PgDn, the wheel and touch scrolling, form fields, sliders, radio groups and the map. A wheel or touch gesture cancels a glide. |
| 6 · Continuity | **Into the map.** The stage camera lifts off the ship to a top-down shot and the map takes over at the same spot, with the vessel at its load port. |
| | **Out of the map.** The camera comes back down to the ship for the hand-off into the calculator. |
| | **Calculator link.** *Use this route in the calculator* sends a year on the trade (annual fuel, days at sea) to the calculator. Its results then follow route and speed changes; *Restore my values* undoes it. |
| 7 · Faster | **Static first screen.** The opening's headline, introduction and base-case figures are written into `index.html` at build time from the same model, and the app's JavaScript starts once it has painted. |
| | **Lazy loading.** The voyage chapter mounts only within two screens of the viewport. MapLibre loads only near it. Detailed coastlines load after the map is idle, and the render loop runs only while the voyage plays on screen. |
| 8 · Transparency | **Labels.** Every figure is labelled as geographic data, approximate route geometry, calculated, assumption or modelled. *Measured* and *independently verified* are shown as not available. The HUD says *Simulated · not live AIS*. |
| | **Data & method dialog.** Lists sources, licences, versions and the rebuild command. |

## Data sources

| Data | Source | Licence | Version |
|---|---|---|---|
| Coastlines and land | Natural Earth 1:10m / 1:50m / 1:110m, via `world-atlas` | Public domain (data); ISC (package) | world-atlas 2.0.2 (Natural Earth 4.1.0) |
| Port positions | Natural Earth 1:10m Ports | Public domain | natural-earth-vector `ca96624a`, SHA-256 `c5a5028f…` |
| Maritime network | Eurostat SeaRoute `marnet_plus_5km` | EUPL-1.2 | eurostat/searoute `88a2e568`, SHA-256 `75ca6cc1…` |
| Map rendering | MapLibre GL JS | BSD-3-Clause | 5.24.1 |

The Eurostat network is based on the Oak Ridge National Laboratory *Global Shipping Lane Network, World, 2000*, enriched and generalised by Eurostat. The generated route file (`src/data/voyage/voyageData.json`) is derived from it. It is attributed on the map, in the data dialog and here. If this repository is given a licence, note that the route data is derived from an EUPL-1.2 dataset.

**Port cross-checks.** These lists were compared but not redistributed:

- **UN/LOCODE (UNECE):** agrees within 1.5–2.6 km where it has coordinates.
- **The `searoute` Python package's port list:** agrees within 0.7–4.6 km for all seven ports.

**Not used:**

- **Live AIS (MarineTraffic, Spire, Kpler and similar).** These are paid, keyed services, and a key cannot be kept private on a static site.
- **NGA World Port Index.** It was unreachable from the build environment.

## Are the routes actual or illustrative?

**Illustrative and approximate.** Each route is the shortest path on a generalised global shipping-lane network, joined to the ports by a computed path over water. It is a credible sea route (it follows real lanes and passages and stays off land), not a straight or great-circle line. It is not a voyage plan, a charted channel or a recorded track. The site never claims navigational guidance or safe passage.

Route geometry is adjusted in two ways, both computed and documented:

- **Closed passage.** The Palk Strait is closed because it is too shallow for a Panamax.
- **Island detours.** Where the 5 km network clipped an island, the line is replaced by the shortest path over water around it: Bermuda, Ascension, Perim, Hanish, Kuria Muria, Little Andaman, Nicobar and the Batu Islands.

The only remaining "land" on any route is the Suez Canal, which Natural Earth does not cut into its land polygons, and the last few kilometres at a berth.

**Benchmark.** The same pipeline was run for Rotterdam → Singapore and compared with published figures:

| Route | This pipeline | Published range |
|---|---|---|
| Via Suez | 8,390 nm | 8,288–8,440 nm |
| Via the Cape | 11,844 nm | 11,755–11,940 nm |

The published ranges are from shipping press and the Hofstra University *Port Economics, Management and Policy* Suez/Cape map. They were seen through web search: https://transportgeography.org/media/maps/map_panama-suez-shortcuts and https://www.hellenicshippingnews.com/?p=1021740. The pages themselves were not reachable from the build environment.

| Trade | Routes (nm) |
|---|---|
| Richards Bay → Visakhapatnam / Chennai / Kandla | 4,493 / 4,201 / 3,985 |
| Maputo → Visakhapatnam / Chennai / Kandla | 4,364 / 4,072 / 3,857 |
| Hampton Roads → Visakhapatnam | 9,688 via Suez · 12,008 via the Cape (+24 %) |
| Hampton Roads → Chennai | 9,396 via Suez · 11,716 via the Cape |
| Hampton Roads → Kandla | 8,464 via Suez · 11,696 via the Cape |
| Banjarmasin → Visakhapatnam / Chennai | 2,362 / 2,414 (Malacca; Sunda is 10–16 % longer, so it is not offered) |
| Banjarmasin → Kandla | 3,691 via Malacca · 3,748 via Sunda (+1.5 %) |

## Methodology and assumptions

The voyage model, `src/logic/voyageModel.ts`:

| Quantity | Formula | Status |
|---|---|---|
| Reference daily fuel | Calculator annual fuel ÷ calculator sailing days (10,000 t ÷ 300 = 33.3 t/day) | From your inputs |
| Reference speed | 14 kn: the speed at which that daily fuel applies (consistent with the site's illustrative operating sample) | Assumption |
| Daily fuel at speed v | Reference × (v ÷ 14)³ × (1 + weather allowance) | Cube law, an approximation |
| Passage days | Distance ÷ (v × 24) | Calculated |
| Baseline fuel | Daily fuel × passage days; optional ballast return at 85 % of laden fuel | Modelled; ballast share is an assumption |
| Fuel cost | Fuel × the calculator's scenario price | Modelled |
| Fuel saved | Baseline × saving % for this route. The default is the calculator's modelled share; you can set it per route. Always shown with a ×0.5–×1.5 band. | Scenario estimate |
| CO₂ | Fuel × 3.114 t/t (EMISSIONS-001) | Modelled |
| A year on the trade | Round voyages = (365 − 15 off-hire days) ÷ (2 × passage + 8 port days). Annual fuel = voyages × laden + ballast fuel. | Assumptions shown on screen |

**Simplifications, stated on screen:**

- one constant speed;
- no weather routing, currents, canal waits or slow steaming;
- the cube law;
- the same saving % along the whole route, although wind-assisted savings depend on wind, season and speed;
- canal tolls, insurance, port costs and charter hire are not included.

**Calculator link.** The link changes only annual fuel and sailing days. The voyage reference keeps using your own values, so the link cannot feed back on itself.

## Dependencies and API requirements

**New runtime dependency:**

- `maplibre-gl@5.24.1` (BSD-3-Clause). It is its own lazy chunk of 286 KB gzip, loaded only near the voyage chapter.

**New development dependency:**

- `world-atlas@2.0.2` (ISC; Natural Earth data), used by the data build.

**Data build:** Python 3.9+, standard library only.

**APIs:** none. No API keys, accounts, tile services or paid data are needed, and no key is in the code. The map data is served with the site.

## Performance

Lighthouse 12.6.1 ran on the same machine and in the same session for both builds. Mobile is simulated slow 4G with a 4× CPU slowdown.

| | V2 (before) | This version |
|---|---|---|
| Mobile performance | 88–91 | **94–97** |
| Mobile FCP | 2.3 s | **1.5–1.9 s** |
| Mobile LCP | 3.0 s | **2.2–2.8 s** |
| Mobile TBT | 90–240 ms | 120–150 ms |
| CLS | 0 | 0 |
| Desktop performance | 100 | 100 |
| Accessibility · Best practices · SEO | 100 · 100 · 100 | 100 · 100 · 100 |

**What made the difference:**

- the static first screen;
- the app's scripts starting after it paints;
- fonts preloaded first;
- the voyage chapter mounting only near the viewport;
- the arrow control keeping a fixed size (an earlier collapsing control caused a 0.025 layout shift);
- the map's own lazy loading.

**What loads, and when:**

| Asset | Size (gzip) | When |
|---|---|---|
| First-load files | react, motion, icons, main chunk, CSS — unchanged | First load |
| Voyage chapter | 32 KB, including route data | Within two screens of the chapter |
| MapLibre | 286 KB | When the map is near |
| 1:110m land | 34 KB | When the map is near |
| 1:50m land | 268 KB | After the map's first idle |
| Borders | 85 KB, desktop only | After the map's first idle |

The headless browser renders WebGL in software, so Lighthouse measured the static stage and never reached the map.

## Tests

All tests were run on the final build. The scripts are in `scripts/tests/`.

| Suite | Result |
|---|---|
| Voyage model formulas (`voyage-model.test.ts`) | 25 / 25 |
| Route data (`voyage-data.test.ts`): ports equal the Natural Earth source; routes start and end at their ports; distances match the geometry; no jumps; sea routes, not straight lines; Palk Strait avoided; milestones ordered; the alternative rule; reference ratios; provenance | 173 / 173 |
| Voyage end to end (`e2e/voyage.cjs`): map, sequence, HUD, route choice, retrofit maths, speed maths, trades, calculator link and restore, data dialog, static fallback, reduced motion, no errors | 21 / 21 |
| Navigation (`e2e/navigation.cjs`): no horizontal overflow at 1440 / 1280 / 1024 / 820 / 390; menu (18 chapters); acts; ← / → stops and chaining; native ↓ and PgDn; wheel cancels a glide; forward button; indicator; fields and sliders keep their keys; Space; Esc; route-list arrows; swipe | 35 / 35 |
| Calculator (`e2e/calculator.cjs`) | 21 / 21 |
| Interactions, normal and reduced motion (`e2e/interactions.cjs`) | 63 / 63, no console errors |
| Calculator against the v3 baseline build (`e2e/compare-calculator.cjs`): 12 scenarios × 5 output groups | 60 / 60 identical |
| Financial engine, types, demo data, references, FEET and India data | Byte-identical to V2 (`git diff` empty) |
| Static first screen | Identical boxes for headline, text, buttons and figures at 1440 and 390 px, with and without JavaScript; mobile CLS 0 |
| Production build and `tsc` | Pass |

Visual checks covered desktop (rise, region, follow, arrival, Cape plus retrofit, Banjarmasin → Kandla), tablet 820 px, phone 390 px, the static map (no WebGL) and reduced motion.

## Limitations

- Routes come from a generalised network. They are approximate: real voyages depend on weather routing, traffic separation schemes, draught, security, canal scheduling and commercial choices, none of which are modelled.
- Port positions mark the port, not a berth. At Banjarmasin, large bulk carriers usually load offshore. The river approach is not modelled.
- Distances include a computed approach over water to each port, so they differ from published port-to-port tables by up to about 1–2 %.
- The Suez Canal is drawn across Natural Earth land, because the data set does not cut the canal.
- Fuel use follows a cube-law approximation from one reference point. The saving % is a scenario value, not a wind-and-route model. No figure is measured or independently verified.
- The map vessel is the procedural model, drawn enlarged. A licensed GLB could replace `buildVessel` behind the same interface.
- The 3D stage and the map were tested here only in a software renderer, where both are slow. Real GPUs are expected to be far faster; both fall back to static versions when WebGL is unavailable.
- With the static first screen, the opening headline appears at once instead of letter by letter. The 3D establishing shot still plays behind it.
- The route data is derived from an EUPL-1.2 dataset. Keep the attribution, and mind the licence if the repository is relicensed.
