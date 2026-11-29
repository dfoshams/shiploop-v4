# SHIPLOOP Cinematic V2 — inspection and plan

This plan builds on the Awwwards redesign: `dfoshams/shiploop-awwwards-redesign` at `b0b4fa0`, which is what the live site runs. That repository is not modified. This version will live in `dfoshams/shiploop-cinematic-v2`.

## Phase 1 — what limits the current quality

| Area | Current state | Limitation |
|---|---|---|
| Vessel (`stage/scene/vessel.ts`) | Lofted hull, box superstructure, flat window strips, plain hatch boxes, four plain cylinders | No railings, anchors, mooring gear, lifeboat, antennas, radar, bridge glazing, hull markings or plating. Uniform materials. Reads as a model kit. |
| Rotors | Single cylinder with a seam, base and end plate | No foundation tower, panel joints, access ladder or cap. Spin reads only from one seam. |
| Lighting | Hemisphere and sun, one environment map, no shadows | The ship looks pasted onto the scene: no self-shadowing (rotors on deck, bridge on hatches) and dull reflections. |
| Ocean (`shaders.ts`) | Four Gerstner waves, value-noise ripples, analytic wake | No bow wave or hull displacement, little layering, no hull reflection or contact shadow, wake lacks transverse waves. |
| Camera | One keyframe pair per chapter | Mostly broadside or three-quarter views. No deck-level, bridge or orbit shots. |
| Scroll motion (`story/kit.tsx`) | Beats fade and rise over scroll ranges | The same treatment everywhere: no line drawing, data flows, character-level type or scene-specific choreography. |
| Hand-off | Chips move from fixed scattered points to a row | They don't come from the ship. |
| Calculator | Animated numbers and Recharts transitions | No visual of money moving, no before-and-after, no carbon visual. |
| Carbon | Compliance calculator inside the model | No baseline-versus-retrofit emissions scene. |

A licensed, high-quality bulk-carrier model (GLB) cannot be obtained from this environment: no marketplace access, and licences can't be verified here. The vessel stays procedural and is rebuilt in far more detail.

## Phase 2 — plan

**Vessel realism (procedural, PBR):**
- **Hull:** finer hull with flare, raked stem, bulb hint, transom knuckle, plating strakes and frames, draft marks and a Plimsoll line, boot-top and weathering.
- **Bow:** forecastle bulwark, anchors in hawse pockets, windlass and chain, foremast.
- **Deck:** deck railings (instanced), mooring winches, bollards and fairleads.
- **Hatches:** ribbed hatch covers with cleats and coaming brackets.
- **Superstructure:** stepped accommodation, wraparound bridge glazing with mullions, bridge wings, radar mast with two rotating scanners, antennas and satcom domes, a free-fall lifeboat on its stern ramp, and a funnel with exhaust pipes.
- **Rotors:** foundation tower, panelled cylinder with joint rings, end plates and cap.
- **Lighting:** shadow-casting sun (desktop), environment maps per mood, glass and paint materials, deck floodlights at night.

**Ocean:** layered waves, a generated tiling ripple normal map at two scales, bow and hull displacement, Kelvin wake with transverse waves, contact foam, hull reflection and contact darkening. Smoke follows the model: the exhaust after retrofit is in proportion to the modelled fuel saving.

**Camera choreography:** a distinct shot per beat:
- aerial reveal, low tracking, funnel close-up, bridge, broadside;
- deck-level among the hatches looking up at the rotors;
- top-down loop;
- bow rise into the hand-off;
- an orbit in the finale.

**Motion system:**
- **Tools:** GSAP and ScrollTrigger for scrubbed SVG timelines, SplitText for kinetic type, DrawSVG for connectors, MotionPath for particles on SVG paths.
- **Ownership:** Motion keeps React interface transitions, and the director keeps the 3D camera. Each property is owned by one library.
- **Tokens:** shared easing, durations and staggers in `src/motion/tokens.ts`.

**Scene choreography:**
- **Opening:** the ocean, then the light, then the ship; ghost rotors preview the "after"; the identity, then the headline by line, then the CTAs.
- **Problem:** labels pinned to the ship draw leader lines into a cost panel; figures count up; the annual fuel bill is emphasised.
- **Retrofit:** rotors rise one by one and spin up, wind streamlines, labels, then the investment.
- **Money gap:** a scrubbed cash-flow timeline (CAPEX at year 0, yearly savings, repayment, cumulative line, payback marker) from `analyseProject`.
- **Mechanism:** particles travel the loop and each stage lights in turn.
- **Hand-off:** values detach from their projected positions on the ship and land in the calculator's spec strip.
- **Calculator:** a money-flow diagram (lender → retrofit → savings → charterer share / repayment / owner → profit-period split → owner) with particle streams in proportion to model values; before-and-after split view; carbon comparison. All are driven by `calculateSimulation` and `analyseProject`.
- **Carbon impact chapter (new, 3D):** baseline exhaust → retrofit exhaust reduced in proportion → brighter atmosphere → modelled CO₂ figures (fuel × 3.114 t CO₂/t, EMISSIONS-001) → "Reducing emissions. Improving efficiency. Building a better maritime future."
- **FEET:** a per-stage party diagram with animated flows.
- **India:** animated connectors and maturity lanes.
- **Verification:** an animated evidence ladder.
- **Finale:** an orbit at dawn, outcomes in sequence, the final headline by character, and the brand reveal.

**Transitions:** wave edges where the product surfaces meet the ocean (into and out of the carbon chapter and the finale), continuous background tone, and shared easing.

**Performance:**
- Story chapters and GSAP load after the first paint.
- Quality tiers cover shadows, railings, particle density, ripple maps and resolution; the static fallback stays.
- Lighthouse and the interaction suites run again.

**Preservation:** no change to `src/logic`, `src/types`, `demoData`, FEET, India, references or evidence classifications. The calculator is compared against the v3 build with identical inputs, and the test suites run again.

## Phase 4 — what was built

| Area | Change |
|---|---|
| Vessel | Rebuilt procedurally in much more detail: hull with flare, bulb, plating relief, draft marks and Plimsoll line, white sheer line; bow anchors in hawse pockets, windlasses and chain, forecastle bulwark and foremast; deck railings, bollards, mooring winches, pipe run; ribbed side-rolling hatch covers with cleats, coaming brackets and rails; windowed accommodation with stair towers, glazed bridge with mullions and wings, radar mast with two rotating scanners, domes and antennas; rounded raked funnel with band and exhaust pipes; free-fall lifeboat on its stern ramp; navigation lights. Phones get a lighter detail level. |
| Rotors | Foundation towers (hatch, ladder), 24 m × 4 m panelled cylinders with joint rings, Thom end plates and caps. They are installed one after another, then spin; the foundations stay still. |
| Light and water | Shadow-casting sun on desktop; an environment map per mood; ripple normal map at three scales; ocean grid concentrated near the camera; bow wave, shoulder trough, stern wave, Kelvin transverse wake (≈29 m at 13 kn); hull reflection and contact shading. |
| Exhaust | Constant baseline; once the retrofit is in service it is reduced by exactly the modelled fuel saving (`stageModel.reduction` from the live calculator). |
| Motion system | `src/motion/tokens.ts` (shared easing, durations, staggers), `src/motion/gsap.ts` (GSAP 3.13 with ScrollTrigger, SplitText, DrawSVG and MotionPath), `useGsap` (scoped contexts that start only near the viewport). |
| Opening | A time-based establishing shot once the 3D scene is ready: dark and high, then the light develops, the camera descends beside the ship and ghost rotors preview the retrofit. The headline arrives letter by letter; lines part at different speeds on scroll. |
| Problem | Cost web: connectors drawn from the live funnel, hull and bow positions into a counting cost panel that ends on the annual fuel bill. |
| Retrofit | A deck-level shot as each rotor rises, with per-rotor labels and wind; then a scroll-drawn cash-flow timeline (investment, savings that repay the loan, owner share, profit-period split, cumulative line, simple payback marker). All model outputs. |
| Mechanism | Particles circulate the loop; the active stage node pulses. |
| Hand-off | Calculator figures detach from their projected positions on the ship and land in the spec strip. |
| Calculator | Money-flow diagram with particle density proportional to each model flow, six explained stages and totals; before-and-after split view with evidence levels (reported, measured and verified marked as not available). |
| Carbon chapter (new, 3D) | Baseline exhaust and CO₂ (fuel × 3.114, EMISSIONS-001) → rotors in service, exhaust lightened by the modelled share → bars and the CO₂ avoided count-up → "Reducing emissions. Improving efficiency. Building a better maritime future." |
| FEET | Each stage draws its parties and flows (from FEET_FLOW) with travelling tokens. |
| India | Maturity lanes: operating, announced, draft and concept, coloured by retrofit eligibility; no channel implies SHIPLOOP qualifies. |
| Verification | The network draws in; a marker climbs the four evidence levels and settles on "modelled". |
| Finale | Orbit around the ship from night to dawn; outcomes in sequence; the headline and wordmark assemble letter by letter (SplitText, scrubbed). |
| Transitions | Wave edges where the product surfaces meet the ocean on both sides of the carbon chapter; one shared easing language. |

## Phase 4 — verification

- Financial model, types, demo data, references, FEET data and India research are byte-identical to `b0b4fa0`. A 3,888-case model regression is identical to the v3 baseline.
- Calculator, 12 input scenarios × 5 output groups against the v3 build: 60 / 60 identical. One earlier run lost a typed value in one scenario to an automation timing race; the re-run was identical.
- Calculator suite 21 / 21. Component interaction suite 63 / 63, no console errors in normal or reduced motion. Navigation 10 / 10 (17-chapter menu). No horizontal overflow at 1440, 1280, 1024, 820 and 390 px.
- **Lighthouse 12.6:**
  - Mobile: performance 84–91, accessibility, best practices and SEO all 100, CLS 0, TBT 100–310 ms.
  - Desktop: performance 99–100, other categories 100, CLS 0.
  - The headless browser renders WebGL in software, so Lighthouse measured the static-stage path; the 3D chunk loads after first paint on hardware GPUs.

## Remaining limitations

- The ship is still procedural, so it does not match a photographed vessel. No licensed high-quality model could be sourced and checked from this environment; a licensed GLB could replace `buildVessel` behind the same interface.
- Shadows are desktop-only. Phones use lighter geometry and no shadow map.
- The before-and-after vessels inside the calculator are the existing SVG illustration, not the 3D ship.
- 3D frame rates were tested only in a software renderer here. Real GPUs are expected to be far faster; the stage lowers resolution and then falls back to the static stage if frames stay slow.
