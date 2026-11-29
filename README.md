# SHIPLOOP — cinematic V2

An interactive maritime-finance experience: follow a detailed 75,000 DWT Panamax bulk carrier through its fuel bill, a Flettner-rotor retrofit and a pay-as-you-save financing loop, run the real SHIPLOOP financial model on your own vessel, and see its money flows and modelled carbon impact.

This is the second stage of the redesign. It builds on `shiploop-awwwards-redesign` (commit `b0b4fa0`), which stays as the working backup. See `docs/CINEMATIC_V2_PLAN.md`.

SHIPLOOP is presented as a retrofit decision and financing-coordination platform. It is not a technology vendor, a lender, a certification authority or an independent verifier. All figures are modelled from public research and illustrative assumptions.

## Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # production build in dist/
npm run lint       # TypeScript check
```

## Deploy

`.github/workflows/deploy.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`. In the repository settings, set **Pages → Source** to **GitHub Actions**. Assets use relative paths (`base: './'`), so the site works under any repository name.

## Where things are

- `src/logic/` — the financial engine (`calculateSimulation`) and analysis layer. Unchanged by the redesign.
- `src/stage/` — the persistent three.js vessel stage and its scroll director.
- `src/motion/` — shared motion tokens and GSAP setup (ScrollTrigger, SplitText, DrawSVG, MotionPath).
- `src/story/` — the cinematic chapters (opening → mechanism, hand-off, finale).
- `src/components/` — calculator, FEET, India, verification, risk, evidence library and the rest.
- `src/data/` — defaults, research, FEET, India finance, evidence registry, story copy.
- `docs/` — audit, experience architecture, design system, data audit, India research.
