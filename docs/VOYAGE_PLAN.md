# SHIPLOOP Voyage — audit, route data research and architecture

This upgrade builds on SHIPLOOP Cinematic V2 (`dfoshams/shiploop-cinematic-v2` at `e416207`). It adds:

- realistic voyage-route intelligence;
- an arrow-controlled cinematic experience.

It is an upgrade, not a rebuild. The financial engine (`src/logic/financialModel.ts`, `projectAnalysis.ts`) and its types, data and evidence classifications are not modified.

## Phase 1 — audit

| Area | Current state | Gap against the brief |
|---|---|---|
| Geography | No map. The India chapter uses a stylised port-cluster diagram (relative 0–100 coordinates). | Needs real coastlines, real port positions and credible sea routes. |
| Voyage economics | The calculator models a year: annual fuel, sailing days, price, efficiency gain. | Needs per-voyage figures: distance, duration at an assumed speed, fuel, cost, saving and CO₂, plus route alternatives. |
| Vessel | A detailed procedural 3D Panamax on the persistent stage (`stage/scene/vessel.ts`). | Needs to appear on the map at the vessel's position and heading, with wake and lights. |
| Before/after | SVG split view in the calculator; a 3D carbon chapter. | Needs a voyage-level baseline/retrofit switch with synchronised updates. |
| Navigation | ↑/↓ and PgUp/PgDn jump chapters, which overrides native scrolling. There is a bottom-right dock (prev/next chapter) and a menu. | Needs ←/→ chapter and beat navigation, Space for play/pause, Esc to close, touch gestures, a chapter indicator and progress. Native scrolling must be left alone. |
| Continuity | The stage moves from the hand-off to the calculator. | Needs ship → camera rises → ocean becomes the map → route → voyage → figures → calculator. |
| Performance | Mobile Lighthouse 84–91, desktop 99–100. The 3D stage and chapters load after the first paint. | A map library and geographic data must not touch the first screen. They load only near the voyage chapter. |

## Phase 2 — route data research

### Sources chosen

| Data | Source | Licence | How it is used |
|---|---|---|---|
| Coastlines and land | Natural Earth 1:10m, 1:50m and 1:110m, via `world-atlas@2.0.2` | Public domain (data); ISC (package) | 1:110m and 1:50m for the map; 1:10m for water/land tests at build time |
| Port positions | Natural Earth 1:10m Ports, `natural-earth-vector` commit `ca96624a` | Public domain | The only source of port coordinates. Nothing is typed in by hand. |
| Maritime network | Eurostat SeaRoute `marnet_plus_5km`, commit `88a2e568` | EUPL-1.2 | Shortest paths for route geometry and distance. The network is based on the Oak Ridge National Laboratory Global Shipping Lane Network, enriched and generalised by Eurostat. |
| Map rendering | MapLibre GL JS 5.24.1 | BSD-3-Clause | Renders local GeoJSON. No tile service, no API key, no account. |

### Port position cross-checks

The Natural Earth positions were compared with two independent lists. Neither list is redistributed.

**UN/LOCODE (UNECE).** Where it gives coordinates, it agrees within 1.5–2.6 km:

| Port | Difference |
|---|---|
| Visakhapatnam | 1.5 km |
| Chennai | 2.6 km |
| Newport News | 1.8 km |
| Kandla | 2.3 km |

**The `searoute` (Python) port list.** It agrees within 0.7–4.6 km for all seven ports.

### Considered and not used

| Option | Why not |
|---|---|
| NGA World Port Index | Public domain, but its host was not reachable from the build environment. |
| UN/LOCODE as the primary source | The licence for redistribution is unclear (see the `datasets/un-locode` notes). Several ports have no coordinates. |
| Live AIS (MarineTraffic, Spire, Kpler and others) | Paid, keyed APIs. A key cannot be kept private in a static GitHub Pages site. The brief rules out any live claim, so no live data is used, and none is implied. |

### Method

The build is reproducible: `scripts/voyage-data/build_voyage_data.py`, standard library only. Inputs are pinned and SHA-256 checked.

1. **Ports.** Taken from Natural Earth by feature name.
2. **Port approach.** Each port is joined to the network by the shortest path over water on a 0.01° grid rasterised from Natural Earth 1:10m land. This is computed, not a charted channel.
3. **Routes.** Routes are shortest paths (Dijkstra, geodesic edge length) on the network.
   - Passage handling follows SeaRoute: Kiel, Corinth and Arctic passages are closed.
   - The Palk Strait is also closed. The network has a lane through it, but it is too shallow for a Panamax, which must round Sri Lanka.
4. **Display geometry.** Lines follow great circles between vertices. Any stretch where the 5 km network clips an island or headland is replaced by the shortest water path around it. Examples: Bermuda, Ascension, Perim, Hanish, the Kuria Muria islands, the Andaman and Nicobar islands, and the Batu Islands.
5. **Distance.** The sum of WGS84 (Vincenty) geodesic lengths along the drawn line, in nautical miles.
6. **Alternatives.** Alternatives come only from closing a named passage (Suez, Malacca or Sunda). A route is offered as an alternative only if:
   - it passes a different named passage from the shortest route; and
   - it is either at most 5 % longer, or it is the established Cape of Good Hope diversion around the Suez Canal.

   Otherwise the site says there is no practical alternative.

### Curated trades

There are four load ports and three Indian discharge ports. All twelve pairs are computed.

- **Load ports:** Richards Bay (South Africa), Maputo (Mozambique), Newport News / Hampton Roads (USA), Banjarmasin (Indonesia).
- **Discharge ports:** Visakhapatnam, Chennai, Kandla (Deendayal Port).

Real alternatives arise for:

- **Hampton Roads → India:** via Suez or via the Cape of Good Hope.
- **Banjarmasin → Kandla:** via the Strait of Malacca or via the Sunda Strait (+1.6 %).

### Benchmark

Rotterdam → Singapore on the same pipeline, compared with published distances:

| Route | This pipeline | Published |
|---|---|---|
| Via Suez | 8,390 nm | 8,288–8,440 nm |
| Via the Cape | 11,844 nm | 11,755–11,940 nm |

All checks are generated into `docs/VOYAGE_DATA_CHECKS.md`.

## Phase 3 — architecture

```
App.tsx
 ├─ … MechanismChapter → EngineStage
 ├─ VoyageChapter (new, chapter 05)            src/voyage/VoyageChapter.tsx  (lazy chunk)
 │   ├─ rise runway: stage keyframes lift the camera to a top-down shot; the map fades in under it
 │   ├─ VoyageMap (MapLibre, imported only near the chapter)   src/voyage/map/*
 │   │   ├─ land 1:110m → 1:50m when idle; borders; graticule; routes; ports
 │   │   └─ vessel custom layer (three.js, shares MapLibre's GL context, reuses buildVessel)
 │   ├─ sequence controller (time-based: region → origin → destination → route draws → vessel → follow → milestones → arrival → comparison)
 │   └─ panels: configuration (left) · route info + alternatives (right) · metrics (bottom) · data and method
 ├─ Handoff → calculator (inputs can be linked to the selected route)
 └─ …
src/logic/voyageModel.ts   transparent per-voyage formulas (the existing engine is untouched)
src/nav/*                  arrow navigation: stops, keyboard, touch, chapter indicator and progress
```

**Voyage model** (`src/logic/voyageModel.ts`):

- **Reference daily fuel** = calculator annual fuel ÷ calculator sailing days (10,000 t ÷ 300 = 33.3 t/day by default) at a reference speed of 14 kn. The reference speed is an assumption, consistent with the site's illustrative operating sample.
- **Daily fuel at speed v** = reference daily fuel × (v ÷ 14)³ × (1 + weather allowance). This is the admiralty cube approximation, labelled as a simplification, so fuel use is not assumed constant across speeds.
- **Passage time** = distance ÷ (v × 24).
- **Baseline voyage fuel** = daily fuel × passage time. The ballast return is optional, at an assumed share of laden consumption.
- **Fuel cost** = fuel × price. The price is the calculator's scenario price.
- **Retrofit saving** = baseline fuel × saving %.
  - The saving % is a per-route scenario value. It defaults to the calculator's modelled share and can be changed per route.
  - A ±50 % sensitivity band is always shown.
  - It is never presented as universal.
- **Cost saved** = fuel saved × price.
- **CO₂** = fuel × 3.114 (EMISSIONS-001, as in the calculator).
- **Year on this trade:**
  - round voyages = available days ÷ (round-trip sea days + port days);
  - annual fuel = voyages × voyage fuel.
- **Calculator link:** optional. "Link the calculator to this route" sends annual fuel and sailing days to the calculator. Its results then follow the selected route. "Restore" returns the visitor's own values.

**Data labels on screen** (Part 8):

| Label | Applies to |
|---|---|
| Geographic data (Natural Earth) | Coastlines, ports |
| Route geometry: approximate | Network path, not for navigation |
| Calculated | Distance |
| Assumption | Speed, port days, ballast share |
| Modelled | Fuel, cost, saving, CO₂ |
| Measured | Not available |
| Independently verified | Not available |

The vessel's position is a simulation along the route. It is not live, and there is no AIS.

**Navigation** (Part 5):

- **Stops** are chapter openers plus the beats inside pinned story chapters.
- **← / →** glide to the previous or next stop, so pinned chapters play like cinematic cuts in both directions.
- **Space** pauses or resumes the voyage when it is on screen. Elsewhere it scrolls as usual.
- **Esc** closes menus, drawers and the data panel.
- **Keys are ignored** in inputs, selects, sliders, editable content and open dialogs. ↑/↓, PgUp/PgDn, the wheel and touch scrolling are never hijacked.
- **Touch:** a horizontal swipe outside the map and the controls steps through stops. Buttons are at least 44 px.

**Performance** (Part 7):

- MapLibre (~276 KB gzip) is its own chunk. It is fetched only when the voyage chapter is within about one screen.
- Land loads at 1:110m first (34 KB gzip). The map swaps to 1:50m (268 KB) and adds borders (85 KB) only after it has rendered and gone idle.
- GeoJSON is parsed in MapLibre's worker, not on the main thread.
- The render loop runs only while the voyage plays or the camera moves. It stops off screen.
- The 3D stage stops when the map covers it.
- Phones get the light vessel, a lower pixel ratio, and no borders layer.

## Phase 4 — implementation stages

1. Data pipeline and voyage model, with unit checks for the formulas.
2. Map chapter: layers, ports, routes, the vessel layer, and the cinematic sequence with pause, resume, replay and view-all.
3. Comparison, before/after, the panel layout and its mobile reflow, the calculator link, and data and method notes.
4. Arrow navigation, the continuity transition, and keyboard and touch handling.
5. Performance pass, tests (geography, routes, formulas, the calculator against the baseline, interactions, navigation, mobile, Lighthouse, Pages build) and the final report.
