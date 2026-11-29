/**
 * Scene director for the persistent vessel stage.
 *
 * Story chapters register keyframes ("at this point of my scroll, the camera
 * is here, the rotors are up, the sky is at dawn…"). The director turns the
 * page's scroll position into one blended StageState. It has no dependency on
 * three.js, so chapters can register before the 3D scene has loaded.
 *
 * Keyframe positions are measured from the live DOM and re-measured whenever
 * the page height changes (chapters mount progressively), so they never drift.
 */

export type Vec3 = [number, number, number];

export interface StageState {
  cam: Vec3;          // camera position (m, ship-relative)
  target: Vec3;       // camera look-at
  fov: number;        // vertical field of view (deg)
  mood: number;       // 0 dusk · 1 night / blue hour · 2 dawn
  rotors: number;     // 0 not installed · 1 deployed
  spin: number;       // rotor spin speed 0–1
  smoke: number;      // funnel exhaust 0–1
  ring: number;       // pay-as-you-save loop ring visibility 0–1
  ringStep: number;   // 0–6 stages of the loop lit
  wind: number;       // wind streamlines 0–1
  speed: number;      // ship speed factor (wake)
  opacity: number;    // whole-stage opacity 0–1
  glow: number;       // efficiency glow along the hull 0–1 (closing)
  drift: number;      // slow automatic camera drift 0–1
  ghost: number;      // translucent preview of the rotors (opening) 0–1
  retrofit: number;   // 0 baseline · 1 retrofit in service (exhaust scales with the modelled fuel saving)
  orbit: number;      // finale: degrees the camera has circled the ship
}

export type StageFrame = { at: number; state: Partial<StageState> };
export type Mode = 'pin' | 'pass';

export const BASE_STATE: StageState = {
  cam: [-205, 9, 300],
  target: [8, 21, 0],
  fov: 34,
  mood: 0,
  rotors: 0,
  spin: 0,
  smoke: 0.7,
  ring: 0,
  ringStep: 0,
  wind: 0,
  speed: 1,
  opacity: 1,
  glow: 0,
  drift: 1,
  ghost: 0,
  retrofit: 0,
  orbit: 0,
};

interface Registration {
  key: string;
  el: HTMLElement;
  frames: StageFrame[];
  mode: Mode;
  order: number;
}

interface Measured { y: number; state: StageState; key: string }

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const NUM_KEYS: (keyof StageState)[] = ['fov', 'mood', 'rotors', 'spin', 'smoke', 'ring', 'ringStep', 'wind', 'speed', 'opacity', 'glow', 'drift', 'ghost', 'retrofit', 'orbit'];

function blend(a: StageState, b: StageState, t: number): StageState {
  const out = { ...a, cam: [0, 0, 0] as Vec3, target: [0, 0, 0] as Vec3 };
  for (let i = 0; i < 3; i++) {
    out.cam[i] = lerp(a.cam[i], b.cam[i], t);
    out.target[i] = lerp(a.target[i], b.target[i], t);
  }
  for (const k of NUM_KEYS) (out as Record<string, unknown>)[k] = lerp(a[k] as number, b[k] as number, t);
  return out;
}

/** The establishing shot the opening sequence starts from: high, wide, dark, no rotors yet. */
const INTRO_FROM: Partial<StageState> = { cam: [260, 120, 520], target: [-40, 6, 0], fov: 30, mood: -0.25, ghost: 0 };
function introBlend(to: StageState, t: number): StageState {
  const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const from = { ...to, ...INTRO_FROM, cam: INTRO_FROM.cam as Vec3, target: INTRO_FROM.target as Vec3 };
  const out = blend(from, to, e);
  out.ghost = to.ghost * smooth(Math.min(1, Math.max(0, (t - 0.62) / 0.3)));
  return out;
}

class Director {
  private regs = new Map<string, Registration>();
  private measured: Measured[] = [];
  private dirty = true;
  private counter = 0;
  private listeners = new Set<() => void>();
  reduced = false;
  /** Opening sequence progress (0 → 1, time-based on first load); blends the establishing shot into the first keyframe. */
  intro = 1;

  register(key: string, el: HTMLElement, frames: StageFrame[], mode: Mode = 'pin') {
    this.regs.set(key, { key, el, frames, mode, order: this.counter++ });
    this.invalidate();
    return () => {
      const r = this.regs.get(key);
      if (r && r.el === el) { this.regs.delete(key); this.invalidate(); }
    };
  }

  invalidate() { this.dirty = true; this.listeners.forEach(l => l()); }
  onChange(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }

  private measure() {
    const vh = window.innerHeight;
    const sy = window.scrollY;
    const points: { y: number; partial: Partial<StageState>; key: string }[] = [];
    for (const r of this.regs.values()) {
      if (!r.el.isConnected) continue;
      const rect = r.el.getBoundingClientRect();
      const top = rect.top + sy;
      const h = rect.height;
      for (const f of r.frames) {
        const y = r.mode === 'pin'
          ? top + f.at * Math.max(1, h - vh)
          : top - vh + f.at * (h + vh);
        points.push({ y, partial: f.state, key: r.key });
      }
    }
    points.sort((a, b) => a.y - b.y);
    // Carry every field forward so each keyframe is a complete state
    let acc: StageState = { ...BASE_STATE, cam: [...BASE_STATE.cam] as Vec3, target: [...BASE_STATE.target] as Vec3 };
    this.measured = points.map(p => {
      acc = { ...acc, ...p.partial, cam: (p.partial.cam ?? acc.cam).slice() as Vec3, target: (p.partial.target ?? acc.target).slice() as Vec3 };
      return { y: p.y, state: acc, key: p.key };
    });
    this.dirty = false;
  }

  /** The blended stage state at the current scroll position. */
  state(scrollY = window.scrollY): StageState {
    if (this.dirty) this.measure();
    const m = this.measured;
    if (!m.length) return BASE_STATE;
    if (scrollY <= m[0].y) return this.intro < 1 ? introBlend(m[0].state, this.intro) : m[0].state;
    if (scrollY >= m[m.length - 1].y) return m[m.length - 1].state;
    let i = 1;
    while (i < m.length && m[i].y < scrollY) i++;
    const a = m[i - 1];
    const b = m[i];
    const span = b.y - a.y;
    const t = span > 0 ? (scrollY - a.y) / span : 1;
    if (this.reduced) {
      // Reduced motion: cut between keyframes instead of flying, but still
      // cross-fade the stage itself so it never pops.
      const pick = t < 0.5 ? a.state : b.state;
      return { ...pick, opacity: lerp(a.state.opacity, b.state.opacity, t) };
    }
    return blend(a.state, b.state, smooth(t));
  }
}

export const director = new Director();

/** Live figures from the calculator that the 3D scene must respect (e.g. exhaust after retrofit). */
export const stageModel = { reduction: 0.075 };

/* ── Anchors: DOM labels pinned to points on the 3D vessel ─────────────── */

export type AnchorName =
  | 'funnel' | 'bridge' | 'bow' | 'stern' | 'midship' | 'deck' | 'waterline' | 'hatch' | 'wake'
  | 'rotor0' | 'rotor1' | 'rotor2' | 'rotor3'
  | 'ring0' | 'ring1' | 'ring2' | 'ring3' | 'ring4' | 'ring5';

class Anchors {
  readonly items = new Map<HTMLElement, AnchorName>();
  /** Last projected screen position of every anchor the scene was asked about. */
  readonly pos = new Map<string, { x: number; y: number; ok: boolean }>();
  /** Anchors that DOM diagrams want projected even without a label. */
  readonly watched = new Set<AnchorName>();
  live = false; // true once the 3D scene is positioning labels
  add(el: HTMLElement, name: AnchorName) {
    this.items.set(el, name);
    el.dataset.off = '1';
    return () => { this.items.delete(el); };
  }
}

export const anchors = new Anchors();
