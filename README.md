# SHIPLOOP — voyage route intelligence

An interactive maritime-finance experience. You can:

- follow a detailed 75,000 DWT Panamax bulk carrier through its fuel bill, a Flettner-rotor retrofit and a pay-as-you-save financing loop;
- watch it sail real sea routes to India on a real map;
- compare the real alternative routes and what each costs in fuel, money and CO₂;
- run the SHIPLOOP financial model on your own vessel.

This version adds the voyage chapter, arrow-controlled navigation and a faster first screen to SHIPLOOP Cinematic V2 (`shiploop-cinematic-v2`, commit `e416207`). It is an upgrade, not a rebuild: the financial engine is unchanged. See `docs/VOYAGE_PLAN.md` (audit, research, architecture) and `docs/VOYAGE_REPORT.md` (results).

SHIPLOOP is presented as a retrofit decision and financing-coordination platform. It is not a technology vendor, a lender, a certification authority or an independent verifier. All figures are modelled from public research and illustrative assumptions.

The voyage routes are approximate and for illustration and economic comparison only, **not for navigation**. The vessel's position is a simulation, not live AIS.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run build        # production build in dist/
npm run lint         # TypeScript check
npm run test:voyage  # voyage model formulas and route-data checks
```

### End-to-end checks

The end-to-end checks need Playwright with Chromium. Build the site and serve it first:

```bash
npm run build
npx vite preview --port 4173
```

Then run any of the suites in another terminal:

```bash
BASE_URL=http://localhost:4173/ node scripts/tests/e2e/voyage.cjs
BASE_URL=http://localhost:4173/ node scripts/tests/e2e/navigation.cjs
BASE_URL=http://localhost:4173/ node scripts/tests/e2e/calculator.cjs
BASE_URL=http://localhost:4173/ node scripts/tests/e2e/interactions.cjs
```

To compare the calculator with an earlier build:

```bash
node scripts/tests/e2e/compare-calculator.cjs <baseline URL> http://localhost:4173/
```

## Voyage data

The ports, routes and map layers in `src/data/voyage/` are generated, not hand-made. They come from Natural Earth (public domain) and the Eurostat SeaRoute maritime network (EUPL-1.2). The script needs only Python 3.9+ and its standard library, and every input is pinned and SHA-256 checked:

```bash
npm install                 # provides world-atlas (Natural Earth land)
npm run voyage:data         # python3 scripts/voyage-data/build_voyage_data.py
```

The script also writes `docs/VOYAGE_DATA_CHECKS.md` (land-crossing checks and benchmarks).

## Deploy

`.github/workflows/deploy.yml` builds `dist/` and publishes it to GitHub Pages on every push to `main`. In the repository settings, set **Pages → Source** to **GitHub Actions**. Assets use relative paths (`base: './'`), so the site works under any repository name. No API keys or external services are needed: the map data ships with the site.

## Where things are

- `src/logic/` — the financial engine (`calculateSimulation`) and analysis layer, unchanged.
  - `voyageModel.ts` is new: the per-voyage formulas.
- `src/voyage/` — the voyage chapter:
  - the map (MapLibre plus the three.js vessel layer);
  - the cinematic sequence;
  - the panels;
  - the static fallback map.
- `src/nav/` — arrow navigation: stops, glide, keyboard, swipe, and the chapter indicator.
- `src/stage/` — the persistent three.js vessel stage and its scroll director.
- `src/story/` — the cinematic chapters.
  - `heroContent.ts` holds the opening's words, which the static first screen shares.
- `src/components/` — the calculator, FEET, India, verification, risk, evidence library and the rest.
- `src/data/` — defaults, research, story copy, and `voyage/` (the generated voyage data).
- `scripts/voyage-data/` — the voyage data build.
- `scripts/tests/` — unit and end-to-end checks.
- `docs/` — audits, plans, the data checks and the reports.
