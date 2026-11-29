import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Procedural 75,000 DWT Panamax bulk carrier, modelled in metres: 225 m long,
 * 32.2 m beam, bow towards +X, waterline at y = 0, ballast condition. Gearless,
 * seven holds with side-rolling hatch covers, accommodation and funnel aft,
 * free-fall lifeboat on its stern ramp. Four medium Flettner rotors (24 m tall,
 * 4 m diameter, end plates) stand on foundation towers on the centreline
 * between hatches; they rise when the retrofit is introduced.
 *
 * Detail level 'low' (phones, low-memory devices) drops railings, window
 * panes, plating relief and some fittings.
 */

export const HALF_BEAM = 16.1;
const KEEL = -6;
const TRANSOM_X = -111;
export const ROTOR_X = [-50.4, -2.9, 44.6, 90.6];
export const ROTOR_H = 24;
const ROTOR_R = 2;
const BASE_H = 3.2;
const HATCH_X = [-62.25, -38.5, -14.75, 9, 32.75, 56.5, 80.25];
const HATCH_L = 15.4, HATCH_W = 16.6;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Main-deck height with sheer, forecastle and poop deck. */
export function deckY(x: number) {
  const fwd = Math.max(0, (x - 30) / 82);
  let y = 10 + fwd * fwd * 1.4;
  y += 2.5 * smoothstep(91.5, 95, x);
  y += 2.5 * smoothstep(-85.5, -89, x);
  return y;
}

/** Half-breadth of the hull at (x, y), with bow flare and a finer stern below the waterline. */
export function halfBreadth(x: number, y: number) {
  const yn = clamp((y - KEEL) / (deckY(x) - KEEL), 0, 1);
  if (x >= 56) {
    const stem = 109 + 0.36 * (y - KEEL) - 0.004 * (y - KEEL) * (y - KEEL);
    const u = clamp((x - 56) / (stem - 56), 0, 1);
    const p = 1.75 + 1.25 * yn * yn;
    return HALF_BEAM * Math.pow(Math.max(0, 1 - Math.pow(u, p)), 1 / p);
  }
  if (x <= -76) {
    const u = clamp((-76 - x) / (-76 - TRANSOM_X), 0, 1);
    const knuckle = y > 6.5 ? 0.24 : lerp(0.7, 0.3, smoothstep(KEEL, 6.5, y));
    return HALF_BEAM * (1 - knuckle * Math.pow(u, 1.55));
  }
  return HALF_BEAM;
}

const C = (hex: string) => new THREE.Color(hex);
const COL = {
  bottom: C('#7d2c27'),
  boot: C('#e3e6e8'),
  topside: C('#1f3247'),
  sheer: C('#d8dde1'),
};

/* ── geometry helpers ──────────────────────────────────────────────── */
type G = THREE.BufferGeometry;
const prep = (g: G) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); if (!n.attributes.normal) n.computeVertexNormals(); return n; };
class Bucket { parts: G[] = []; add(g: G) { this.parts.push(prep(g)); return g; } merged() { return this.parts.length ? mergeGeometries(this.parts) : null; } }
const box = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, rz = 0, rx = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry);
  return g.translate(x, y, z);
};
const cyl = (rt: number, rb: number, h: number, seg: number, x: number, y: number, z: number, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open).translate(x, y, z);
/** A thin bar between two points (rails, stays, pipes). */
function bar(a: THREE.Vector3, b: THREE.Vector3, t: number) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const g = new THREE.BoxGeometry(len, t, t);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
  g.applyQuaternion(q);
  const m = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}

/* ── hull ──────────────────────────────────────────────────────────── */
function hullColor(y: number, top: number) {
  if (y < 2.6) return COL.bottom;
  if (y < 2.95) return COL.boot;
  if (y > top - 0.42) return COL.sheer;
  return COL.topside;
}

function stations(): ((y: number) => number)[] {
  const list: ((y: number) => number)[] = [];
  const aft = 16, mid = 8, fore = 40;
  for (let i = 0; i <= aft; i++) { const x = lerp(TRANSOM_X, -76, i / aft); list.push(() => x); }
  for (let i = 1; i < mid; i++) { const x = lerp(-76, 56, i / mid); list.push(() => x); }
  for (let i = 0; i <= fore; i++) {
    const u = 1 - Math.pow(1 - i / fore, 1.6);
    list.push((y: number) => 56 + u * (109 + 0.36 * (y - KEEL) - 0.004 * (y - KEEL) * (y - KEEL) - 56));
  }
  return list;
}

function hullGeometry() {
  const st = stations();
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const ROWS = [KEEL, -3.5, -1, 1.2, 2.55, 2.62, 2.9, 2.97, 4.6, 6.4, 8.2];
  const rings: number[][] = [];
  for (const sx of st) {
    let top = deckY(sx(10)); top = deckY(sx(top)); top = deckY(sx(top));
    const ys = [...ROWS.filter(y => y < top - 0.7), top - 0.62, top - 0.4, top];
    const ring: number[] = [];
    const push = (x: number, y: number, z: number, c: THREE.Color) => { ring.push(pos.length / 3); pos.push(x, y, z); col.push(c.r, c.g, c.b); };
    for (const y of [...ys].reverse()) { const x = sx(y); push(x, y, halfBreadth(x, y), hullColor(y, top)); }
    push(sx(KEEL), KEEL, 0, COL.bottom);
    for (const y of ys) { const x = sx(y); push(x, y, -halfBreadth(x, y), hullColor(y, top)); }
    rings.push(ring);
  }
  const n = Math.max(...rings.map(r => r.length));
  const norm = rings.map(r => (r.length === n ? r : Array.from({ length: n }, (_, i) => r[Math.round((i / (n - 1)) * (r.length - 1))])));
  for (let s = 0; s < norm.length - 1; s++) {
    const a = norm[s], b = norm[s + 1];
    for (let i = 0; i < n - 1; i++) { idx.push(a[i], a[i + 1], b[i]); idx.push(a[i + 1], b[i + 1], b[i]); }
  }
  // flat transom
  const t = norm[0];
  const ci = pos.length / 3;
  pos.push(TRANSOM_X - 0.02, 4, 0); col.push(COL.topside.r, COL.topside.g, COL.topside.b);
  for (let i = 0; i < n - 1; i++) idx.push(ci, t[i + 1], t[i]);
  idx.push(ci, t[0], t[n - 1]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Bulbous bow — in ballast its crown sits just under the surface. */
function bulb() {
  const g = new THREE.SphereGeometry(1, 28, 16);
  g.scale(9.5, 3.1, 3.3);
  g.translate(109.5, -3.6, 0);
  const cols: number[] = [];
  for (let i = 0; i < g.attributes.position.count; i++) cols.push(COL.bottom.r, COL.bottom.g, COL.bottom.b);
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  return g;
}

function deckGeometry() {
  const pos: number[] = [], idx: number[] = [];
  const N = 120, W = 10;
  for (let i = 0; i <= N; i++) {
    const x = lerp(TRANSOM_X + 0.3, 112.4, i / N);
    const y0 = deckY(x);
    const b = Math.max(0.05, halfBreadth(x, y0) - 0.12);
    for (let j = 0; j <= W; j++) { const v = j / W * 2 - 1; pos.push(x, y0 + 0.02 + 0.28 * (1 - v * v), v * b); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Side-rolling hatch covers: coamings with brackets, peaked covers with transverse ribs, rails and cleats. */
function hatches(detail: boolean, steel: Bucket, dark: Bucket, coam: Bucket) {
  for (const x of HATCH_X) {
    const y = deckY(x);
    coam.add(box(HATCH_L, 1.6, HATCH_W, x, y + 0.8, 0));
    // peaked cover in two halves
    for (const side of [-1, 1]) {
      const g = new THREE.BoxGeometry(HATCH_L - 0.3, 0.7, HATCH_W / 2 - 0.1, 1, 1, 1);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && p.getZ(i) * side < 0) p.setY(i, p.getY(i) + 0.42);
      g.translate(x, y + 1.95, side * (HATCH_W / 4 - 0.05));
      g.computeVertexNormals();
      steel.add(g);
    }
    // transverse ribs on top
    const ribs = detail ? 9 : 4;
    for (let r = 0; r < ribs; r++) {
      const rx = x - HATCH_L / 2 + 0.8 + (r * (HATCH_L - 1.6)) / (ribs - 1);
      for (const side of [-1, 1]) {
        const g = box(0.22, 0.22, HATCH_W / 2 - 0.4, rx, y + 2.45, side * (HATCH_W / 4 - 0.05));
        g.rotateX(0); steel.add(g);
      }
    }
    // centre joint, cleats, coaming brackets, side-rolling rails on deck
    dark.add(box(HATCH_L - 0.2, 0.18, 0.4, x, y + 2.75, 0));
    if (detail) {
      for (let c = -2; c <= 2; c++) for (const side of [-1, 1]) dark.add(box(0.35, 0.3, 0.25, x + c * 3.4, y + 1.7, side * (HATCH_W / 2 + 0.05)));
      for (let c = -3; c <= 3; c++) for (const side of [-1, 1]) coam.add(box(0.12, 1.2, 0.9, x + c * 2.4, y + 0.6, side * (HATCH_W / 2 + 0.45)));
      for (const dx of [-HATCH_L / 2 + 0.6, HATCH_L / 2 - 0.6]) for (const side of [-1, 1]) dark.add(box(0.3, 0.25, 7.2, x + dx, y + 0.15, side * (HATCH_W / 2 + 3.6)));
    }
  }
}

/** Railings along the main deck and around the poop deck and bridge wings. */
function railings(white: Bucket, from: number, to: number, step: number, inset: number, height: number, yOf: (x: number) => number) {
  for (const side of [-1, 1]) {
    let prev: THREE.Vector3[] | null = null;
    for (let x = from; x <= to + 0.01; x += step) {
      const y = yOf(x);
      const z = side * (halfBreadth(x, y) - inset);
      const pts = [new THREE.Vector3(x, y + height, z), new THREE.Vector3(x, y + height * 0.52, z)];
      white.add(box(0.06, height, 0.06, x, y + height / 2, z));
      if (prev) { white.add(bar(prev[0], pts[0], 0.07)); white.add(bar(prev[1], pts[1], 0.05)); }
      prev = pts;
    }
  }
}

/* ── hull markings (draft marks, Plimsoll line) ───────────────────── */
function markingsTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.strokeStyle = ctx.fillStyle = '#eef1f3';
  ctx.lineWidth = 7;
  // Plimsoll disc and load lines (left half)
  ctx.beginPath(); ctx.arc(200, 300, 90, 0, Math.PI * 2); ctx.stroke();
  ctx.fillRect(80, 296, 240, 9);
  ctx.font = 'bold 44px sans-serif'; ctx.fillText('L', 120, 270); ctx.fillText('R', 255, 270);
  ctx.fillRect(390, 150, 8, 260);
  [['TF', 170], ['F', 205], ['T', 245], ['S', 300], ['W', 340], ['WNA', 380]].forEach(([t, y]) => { ctx.fillRect(398, Number(y), 90, 7); ctx.font = 'bold 30px sans-serif'; ctx.fillText(String(t), 500, Number(y) + 12); });
  // draft marks (right half): numerals every 2 m with 0.2 m ticks
  ctx.font = 'bold 54px sans-serif';
  for (let m = 0; m < 4; m++) {
    const y = 470 - m * 112;
    ctx.fillText(`${2 * m + 2}M`, 760, y);
    for (let t = 1; t < 5; t++) ctx.fillRect(880, y - t * 22, 34, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ── superstructure ───────────────────────────────────────────────── */
function superstructure(detail: boolean, white: Bucket, glass: Bucket, lit: { m: THREE.Matrix4 }[], unlit: { m: THREE.Matrix4 }[], dark: Bucket, rails: Bucket) {
  const base = deckY(-95);
  const tiers = 5, th = 2.85;
  const back = -103.5, frontAt = (t: number) => -87 - (t >= 3 ? -0.8 : 0);
  const halfAt = (t: number) => (t >= 3 ? 11.6 : 12.4);
  const pane = (x: number, y: number, z: number, ry: number, w = 0.95, h = 0.82) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(w, h, 1));
    (Math.random() < 0.38 ? lit : unlit).push({ m });
  };
  for (let t = 0; t < tiers; t++) {
    const y0 = base + t * th, f = frontAt(t), half = halfAt(t);
    white.add(box(f - back, th - 0.22, half * 2, (f + back) / 2, y0 + th / 2, 0));
    white.add(box(f - back + 0.5, 0.18, half * 2 + 0.5, (f + back) / 2, y0 + th - 0.05, 0)); // deck edge
    const wy = y0 + th * 0.56;
    if (detail) {
      for (let i = 0; i < 7; i++) pane(f + 0.04, wy, -half + 2.2 + (i * (half * 2 - 4.4)) / 6, Math.PI / 2);
      for (let i = 0; i < 5; i++) for (const s of [-1, 1]) pane(back + 2.2 + i * ((f - back - 4.4) / 4), wy, s * (half + 0.04), 0);
    } else {
      glass.add(box(0.1, 0.8, half * 2 - 2.4, f + 0.05, wy, 0));
      for (const s of [-1, 1]) glass.add(box(f - back - 2.6, 0.8, 0.1, (f + back) / 2, wy, s * (half + 0.05)));
    }
  }
  // navigation bridge with wings and inclined wraparound glazing
  const by = base + tiers * th;
  white.add(box(13, 2.9, HALF_BEAM * 2 + 0.8, -94.5, by + 1.45, 0));
  white.add(box(14, 0.25, HALF_BEAM * 2 + 1.2, -94.5, by + 3.0, 0));
  const tilt = -0.2;
  if (detail) {
    for (let i = 0; i < 18; i++) {
      const z = -HALF_BEAM + 1 + (i * (HALF_BEAM * 2 - 2)) / 17;
      glass.add(box(0.08, 1.45, 1.58, -87.95, by + 1.65, z, 0, tilt));
      dark.add(box(0.14, 1.5, 0.12, -87.92, by + 1.65, z + 0.86, 0, tilt));
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) glass.add(box(1.5, 1.4, 0.08, -89.5 - i * 2.2, by + 1.65, s * (HALF_BEAM + 0.42)));
    railings(rails, -100.5, -88.5, 1.5, -0.6, 1.05, () => by + 3.1);
  } else {
    glass.add(box(0.1, 1.4, HALF_BEAM * 2 - 1.4, -87.95, by + 1.65, 0, 0, tilt));
  }
  // monkey island, radar mast, antennas, domes
  white.add(box(8, 0.5, 10, -95, by + 3.35, 0));
  white.add(cyl(0.35, 0.45, 9, 10, -95.6, by + 7.8, 0));
  white.add(box(1.2, 0.2, 4.5, -95.6, by + 9.6, 0));
  white.add(box(1.2, 0.2, 3.4, -95.6, by + 6.8, 0));
  if (detail) {
    for (const [dx, dz, h] of [[-92, 3.2, 4.5], [-92.5, -3.4, 3.6], [-97.5, 2.6, 3.2], [-98, -2.8, 5]] as const) white.add(cyl(0.05, 0.08, h, 6, dx, by + 3.6 + h / 2, dz));
    white.add(new THREE.SphereGeometry(1.15, 16, 12).translate(-98.4, by + 5, 3.4));
    white.add(cyl(0.3, 0.3, 1.2, 10, -98.4, by + 4.1, 3.4));
    white.add(new THREE.SphereGeometry(0.7, 14, 10).translate(-91.8, by + 4.6, -3.6));
    // external stair towers on the aft face
    for (const s of [-1, 1]) dark.add(box(1.4, tiers * th, 1.6, back - 0.8, base + (tiers * th) / 2, s * 9.5));
  }
  const radarA = new THREE.Group(); radarA.position.set(-95.6, by + 9.95, 0);
  const radarB = new THREE.Group(); radarB.position.set(-95.6, by + 7.15, 0);
  return { bridgeY: by, radarA, radarB };
}

function funnel(detail: boolean, navy: Bucket, band: Bucket, soot: Bucket, white: Bucket) {
  const base = deckY(-106);
  const h = 19;
  const shape = new THREE.Shape();
  const w = 7.2, d = 4.6, r = 1.6;
  shape.moveTo(-w / 2 + r, -d / 2);
  shape.lineTo(w / 2 - r, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
  shape.lineTo(w / 2, d / 2 - r); shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
  shape.lineTo(-w / 2 + r, d / 2); shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
  shape.lineTo(-w / 2, -d / 2 + r); shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
  const make = (y0: number, y1: number) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: detail ? 6 : 3 });
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const yy = p.getY(i) + y0;
      const k = 1 - (yy / h) * 0.12;
      p.setXYZ(i, p.getX(i) * k - yy * 0.13, yy, p.getZ(i) * k);
    }
    g.translate(-106.5, base, 0);
    g.computeVertexNormals();
    return g;
  };
  navy.add(make(0, h - 5));
  band.add(make(h - 5, h - 2.4));
  navy.add(make(h - 2.4, h));
  soot.add(box(5.4, 0.3, 3.2, -106.5 - h * 0.13 + 0.4, base + h + 0.1, 0));
  const top = new THREE.Vector3(-106.5 - h * 0.13 - 1.1, base + h + 2.4, 0);
  for (const [dx, dz, rr, hh] of [[-1.4, 0.9, 0.85, 3], [-1.0, -0.9, 0.6, 2.6], [0.6, 0, 0.35, 2.2]] as const) {
    soot.add(cyl(rr, rr, hh, 14, -106.5 - h * 0.13 + dx, base + h + hh / 2, dz));
  }
  if (detail) for (let i = 0; i < 6; i++) white.add(box(0.06, 0.06, 0.6, -106.5 + 3.4 - i * 0.18, base + 2 + i * 2.6, 2.4)); // ladder rungs
  // engine casing between funnel and accommodation
  white.add(box(6, 4, 9, -104.5, base + 2, 0));
  return { top };
}

/** Free-fall lifeboat on its launching ramp at the stern. */
function lifeboat(orange: Bucket, white: Bucket, dark: Bucket) {
  const y = deckY(-110) + 5.2;
  const g = new THREE.CapsuleGeometry(1.45, 5.6, 6, 14);
  g.rotateZ(Math.PI / 2);
  g.scale(1, 0.9, 1);
  const top = box(4.2, 1.1, 2.4, 0.4, 0.9, 0);
  const boat = mergeGeometries([prep(g), prep(top)]);
  boat.rotateZ(0.55);
  boat.translate(-113, y, 0);
  orange.add(boat);
  for (const s of [-1, 1]) { white.add(box(9, 0.3, 0.3, -112.4, y - 1.6, s * 1.2, 0, 0.55)); white.add(box(0.3, 4.2, 0.3, -109.6, y - 1.8, s * 1.8)); }
  dark.add(box(1.4, 0.3, 2.6, -114.6, y + 0.4, 0, 0, 0.55));
}

/** Bow: forecastle bulwark, anchors in hawse pockets, windlass, foremast. Stern and bow mooring fittings. */
function fittings(detail: boolean, white: Bucket, green: Bucket, black: Bucket, steel: Bucket) {
  const fy = deckY(102);
  // bulwark plates around the forecastle
  for (const side of [-1, 1]) {
    for (let x = 92; x < 112.5; x += 1.5) {
      const x2 = Math.min(112.6, x + 1.5);
      const a = new THREE.Vector3(x, deckY(x) + 0.7, side * (halfBreadth(x, deckY(x)) - 0.1));
      const b = new THREE.Vector3(x2, deckY(x2) + 0.7, side * (halfBreadth(x2, deckY(x2)) - 0.1));
      const plate = new THREE.BoxGeometry(a.distanceTo(b) + 0.02, 1.4, 0.12);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), b.clone().sub(a).normalize());
      plate.applyQuaternion(q); const m = a.clone().add(b).multiplyScalar(0.5); plate.translate(m.x, m.y, m.z);
      white.add(plate);
    }
  }
  // windlasses, chain pipes and the chain on deck
  for (const s of [-1, 1]) {
    green.add(box(2.6, 1.3, 1.8, 101, fy + 0.65, s * 3.6));
    green.add(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 16).rotateX(Math.PI / 2).translate(101, fy + 1.5, s * 3.6));
    black.add(bar(new THREE.Vector3(102.4, fy + 0.25, s * 3.6), new THREE.Vector3(106.5, fy + 0.25, s * 6.4), 0.32));
    // anchor in its hawse pocket
    const ax = 104.6, ay = 7.3;
    const z = s * (halfBreadth(ax, ay) + 0.25);
    const slope = Math.atan2(halfBreadth(ax + 1, ay) - halfBreadth(ax - 1, ay), 2);
    black.add(new THREE.CircleGeometry(1.25, 18).rotateY(s > 0 ? 0 : Math.PI).rotateY(-s * slope).translate(ax + 0.6, ay + 1.6, z - s * 0.05));
    const shank = box(0.45, 3.3, 0.38, 0, 0, 0);
    const crown = box(2.6, 0.55, 0.5, 0, -1.65, 0);
    const flL = box(0.5, 1.6, 0.42, -1.1, -1.05, 0, 0, 0.55);
    const flR = box(0.5, 1.6, 0.42, 1.1, -1.05, 0, 0, -0.55);
    const anchor = mergeGeometries([shank, crown, flL, flR].map(prep));
    anchor.rotateY(s > 0 ? 0 : Math.PI);
    anchor.rotateY(-s * slope);
    anchor.translate(ax + 0.6, ay, z);
    black.add(anchor);
  }
  // foremast with crossbar
  white.add(cyl(0.22, 0.32, 10, 10, 104.5, fy + 5, 0));
  white.add(box(0.2, 0.2, 2.8, 104.5, fy + 8.6, 0));
  // bollards, fairleads, mooring winches fore and aft
  const bollard = (x: number, z: number, y: number) => { black.add(cyl(0.32, 0.36, 0.75, 10, x - 0.45, y + 0.38, z)); black.add(cyl(0.32, 0.36, 0.75, 10, x + 0.45, y + 0.38, z)); black.add(box(1.5, 0.12, 0.8, x, y + 0.06, z)); };
  for (const s of [-1, 1]) {
    for (const x of [94.5, 98.5, 108]) bollard(x, s * (halfBreadth(x, deckY(x)) - 1.3), deckY(x));
    for (const x of [-108, -100.5, -90]) bollard(x, s * (halfBreadth(x, deckY(x)) - 1.3), deckY(x));
    for (const x of [-40, 20, 70]) bollard(x, s * (HALF_BEAM - 1.3), deckY(x));
    green.add(box(3, 1.4, 2, -97, deckY(-97) + 0.7, s * 13.6));
    green.add(new THREE.CylinderGeometry(0.75, 0.75, 1.8, 14).rotateX(Math.PI / 2).translate(-97, deckY(-97) + 1.5, s * 12.1));
    if (detail) green.add(box(2.4, 1.2, 1.8, 96.5, fy + 0.6, s * 9.5));
  }
  // fuel / ballast pipe run along the port side of the main deck
  if (detail) steel.add(new THREE.CylinderGeometry(0.28, 0.28, 172, 10).rotateZ(Math.PI / 2).translate(3, deckY(3) + 0.55, -13.6));
}

/* ── Flettner rotor ───────────────────────────────────────────────── */
function rotorGeometry(detail: boolean) {
  const seg = detail ? 48 : 28;
  const cyl0 = new THREE.CylinderGeometry(ROTOR_R, ROTOR_R, ROTOR_H, seg, detail ? 12 : 6);
  cyl0.translate(0, BASE_H + ROTOR_H / 2, 0);
  const cols: number[] = [];
  const p = cyl0.attributes.position as THREE.BufferAttribute;
  const white = C('#f2f4f5'), seam = C('#9aa6b1'), band = C('#46617a');
  for (let i = 0; i < p.count; i++) {
    const a = (Math.atan2(p.getZ(i), p.getX(i)) + Math.PI) / (Math.PI * 2);
    const y = p.getY(i) - BASE_H;
    let c = white;
    if (Math.abs(((a * 8) % 1) - 0.5) > 0.47) c = seam;             // 8 vertical panel joints
    if (y > ROTOR_H - 3.2 && y < ROTOR_H - 1.6) c = band;            // upper band
    cols.push(c.r, c.g, c.b);
  }
  cyl0.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const paint = (g: G, hex: string) => { const c = C(hex); const n = g.attributes.position.count; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i % 3 === 0 ? c.r : i % 3 === 1 ? c.g : c.b)), 3)); return g; };
  const parts: G[] = [cyl0];
  // horizontal joint rings
  for (let k = 1; k < 5; k++) parts.push(paint(new THREE.CylinderGeometry(ROTOR_R + 0.04, ROTOR_R + 0.04, 0.16, seg, 1, true).translate(0, BASE_H + (k * ROTOR_H) / 5, 0), '#c9d1d8'));
  // end plate (Thom fence) and cap
  parts.push(paint(new THREE.CylinderGeometry(3.2, 3.2, 0.32, seg).translate(0, BASE_H + ROTOR_H + 0.16, 0), '#e9edf0'));
  parts.push(paint(new THREE.CylinderGeometry(3.25, 3.25, 0.08, seg, 1, true).translate(0, BASE_H + ROTOR_H + 0.34, 0), '#7f8c97'));
  parts.push(paint(new THREE.SphereGeometry(0.7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, BASE_H + ROTOR_H + 0.32, 0), '#d8dee3'));
  return mergeGeometries(parts.map(g => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));
}

/** Static foundation tower under each rotor (does not spin). */
function rotorFoundation(detail: boolean) {
  const parts: G[] = [
    new THREE.BoxGeometry(7, 0.35, 7).translate(0, 0.17, 0),
    new THREE.CylinderGeometry(2.25, 2.6, BASE_H, detail ? 32 : 20).translate(0, BASE_H / 2, 0),
    new THREE.CylinderGeometry(2.45, 2.45, 0.25, detail ? 32 : 20).translate(0, BASE_H - 0.1, 0),
  ];
  if (detail) {
    parts.push(new THREE.BoxGeometry(0.1, 1.9, 0.9).translate(2.42, 1.35, 0)); // access hatch
    for (let i = 0; i < 8; i++) parts.push(new THREE.BoxGeometry(0.05, 0.05, 0.5).translate(2.65, 0.4 + i * 0.35, 1.1)); // ladder
  }
  return mergeGeometries(parts.map(prep));
}

/** A translucent preview of the rotors — the "after" state glimpsed in the opening. */
function ghostRotors() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: C('#7fe9f8'), wireframe: true, transparent: true, opacity: 0, depthWrite: false });
  const geo = new THREE.CylinderGeometry(ROTOR_R, ROTOR_R, ROTOR_H, 16, 6, true).translate(0, BASE_H + ROTOR_H / 2, 0);
  for (const x of ROTOR_X) { const m = new THREE.Mesh(geo, mat); m.position.set(x, deckY(x), 0); group.add(m); }
  return { group, mat, geo };
}

/** A thin light strip along the boot-top — the "efficiency" glow in the closing. */
function glowStrip() {
  const pos: number[] = [], idx: number[] = [];
  const N = 120;
  for (const sign of [1, -1]) {
    const start = pos.length / 3;
    for (let i = 0; i <= N; i++) { const x = lerp(TRANSOM_X + 0.5, 108.5, i / N); for (const y of [2.62, 2.84]) pos.push(x, y, sign * (halfBreadth(x, y) + 0.09)); }
    for (let i = 0; i < N; i++) { const a = start + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

/** Plating relief and subtle weathering for painted steel (screen-space bump; fades with distance). */
function plateShader(mat: THREE.MeshStandardMaterial, strength: number) {
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPlate;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlate = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vPlate;
float pHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pNoise(vec2 p) { vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(pHash(i), pHash(i + vec2(1, 0)), u.x), mix(pHash(i + vec2(0, 1)), pHash(i + vec2(1, 1)), u.x), u.y); }
float plateH(vec3 w) {
  float sy = abs(fract(w.y / 2.4) - 0.5) * 2.4;
  float sx = abs(fract(w.x / 7.5) - 0.5) * 7.5;
  return -(1.0 - smoothstep(0.0, 0.05, sy)) * 0.012 - (1.0 - smoothstep(0.0, 0.04, sx)) * 0.007 + pNoise(w.xz * 0.6 + w.y) * 0.003;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float wear = pNoise(vec2(vPlate.x * 0.08, vPlate.y * 0.5)) * pNoise(vec2(vPlate.x * 0.9, vPlate.y * 0.06));
diffuseColor.rgb *= 1.0 - 0.07 * wear;`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
{
  float fadeP = smoothstep(220.0, 30.0, length(vViewPosition)) * ${strength.toFixed(2)};
  vec3 pv = -vViewPosition;
  vec3 dpdx = dFdx(pv), dpdy = dFdy(pv);
  float h = plateH(vPlate);
  float dhdx = dFdx(h), dhdy = dFdy(h);
  vec3 r1 = cross(dpdy, normal), r2 = cross(normal, dpdx);
  float det = dot(dpdx, r1);
  vec3 grad = sign(det) * (dhdx * r1 + dhdy * r2) * fadeP * 6.0;
  normal = normalize(abs(det) * normal - grad);
}`);
  };
}

export interface Vessel {
  group: THREE.Group;
  rotors: THREE.Group[];
  windows: THREE.MeshStandardMaterial;
  glow: THREE.MeshBasicMaterial;
  navLights: THREE.Mesh[];
  funnelTop: THREE.Vector3;
  anchors: Record<string, THREE.Vector3>;
  radars: THREE.Object3D[];
  ghost: { group: THREE.Group; mat: THREE.MeshBasicMaterial };
  shadowCasters: THREE.Mesh[];
  dispose: () => void;
}

export function buildVessel(detailLevel: 'high' | 'low' = 'high'): Vessel {
  const detail = detailLevel === 'high';
  const group = new THREE.Group();
  const disposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  const casters: THREE.Mesh[] = [];
  const add = (g: G | null, m: THREE.Material, shadow = true) => {
    if (!g) return null;
    const mesh = new THREE.Mesh(g, m);
    mesh.castShadow = shadow; mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(g, m);
    if (shadow) casters.push(mesh);
    return mesh;
  };

  const hullMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.15 });
  if (detail) plateShader(hullMat, 1);
  add(hullGeometry(), hullMat);
  add(bulb(), hullMat);

  const deckMat = new THREE.MeshStandardMaterial({ color: C('#5a2c26'), roughness: 0.82, metalness: 0.08 });
  add(deckGeometry(), deckMat, false);

  const steel = new Bucket(), dark = new Bucket(), coam = new Bucket(), white = new Bucket(), glass = new Bucket(), rails = new Bucket();
  const green = new Bucket(), black = new Bucket(), navy = new Bucket(), band = new Bucket(), soot = new Bucket(), orange = new Bucket(), pipe = new Bucket();
  hatches(detail, steel, dark, coam);
  if (detail) {
    railings(rails, -84, 91, 3, 0.45, 1.1, deckY);
    railings(rails, -110.5, -87, 2.5, 0.45, 1.1, deckY);
  }
  const lit: { m: THREE.Matrix4 }[] = [], unlit: { m: THREE.Matrix4 }[] = [];
  const sup = superstructure(detail, white, glass, lit, unlit, dark, rails);
  const fun = funnel(detail, navy, band, soot, white);
  lifeboat(orange, white, dark);
  fittings(detail, white, green, black, pipe);

  const hatchMat = new THREE.MeshStandardMaterial({ color: C('#40586b'), roughness: 0.58, metalness: 0.3 });
  if (detail) plateShader(hatchMat, 0.6);
  add(steel.merged(), hatchMat);
  add(coam.merged(), new THREE.MeshStandardMaterial({ color: C('#4c3029'), roughness: 0.8, metalness: 0.1 }));
  add(dark.merged(), new THREE.MeshStandardMaterial({ color: C('#232b33'), roughness: 0.7, metalness: 0.3 }));
  const whiteMat = new THREE.MeshStandardMaterial({ color: C('#e3e7ea'), roughness: 0.62, metalness: 0.05 });
  if (detail) plateShader(whiteMat, 0.5);
  add(white.merged(), whiteMat);
  add(rails.merged(), new THREE.MeshStandardMaterial({ color: C('#d4d9dd'), roughness: 0.5, metalness: 0.2 }), false);
  const glassMat = new THREE.MeshStandardMaterial({ color: C('#0b141c'), roughness: 0.08, metalness: 0.9, envMapIntensity: 1.6 });
  add(glass.merged(), glassMat, false);
  add(green.merged(), new THREE.MeshStandardMaterial({ color: C('#3c6a59'), roughness: 0.55, metalness: 0.25 }));
  add(black.merged(), new THREE.MeshStandardMaterial({ color: C('#16191d'), roughness: 0.6, metalness: 0.4 }));
  add(navy.merged(), new THREE.MeshStandardMaterial({ color: C('#243446'), roughness: 0.5, metalness: 0.25 }));
  add(band.merged(), new THREE.MeshStandardMaterial({ color: C('#cfd6dc'), roughness: 0.55, metalness: 0.1 }));
  add(soot.merged(), new THREE.MeshStandardMaterial({ color: C('#0e1013'), roughness: 0.95 }));
  add(orange.merged(), new THREE.MeshStandardMaterial({ color: C('#e0571a'), roughness: 0.45, metalness: 0.05 }));
  add(pipe.merged(), new THREE.MeshStandardMaterial({ color: C('#8a949c'), roughness: 0.45, metalness: 0.6 }), false);

  // window panes: unlit glass and lit cabins (lit share glows at night)
  const windows = new THREE.MeshStandardMaterial({ color: C('#0c151d'), roughness: 0.15, metalness: 0.75, emissive: C('#ffd59a'), emissiveIntensity: 0, envMapIntensity: 1.3 });
  const paneGeo = new THREE.BoxGeometry(1, 1, 0.06);
  disposables.push(paneGeo, windows);
  const unlitMat = new THREE.MeshStandardMaterial({ color: C('#0c151d'), roughness: 0.1, metalness: 0.85, envMapIntensity: 1.5 });
  disposables.push(unlitMat);
  for (const [list, mat] of [[lit, windows], [unlit, unlitMat]] as const) {
    if (!list.length) continue;
    const inst = new THREE.InstancedMesh(paneGeo, mat, list.length);
    list.forEach((w, i) => inst.setMatrixAt(i, w.m));
    group.add(inst);
  }
  if (!detail) glassMat.emissive = C('#ffd59a');

  // hull markings — Plimsoll mark amidships, draft marks fore and aft, both sides
  const markTex = markingsTexture();
  const markMat = new THREE.MeshBasicMaterial({ map: markTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  disposables.push(markTex, markMat);
  const mark = (u0: number, u1: number, w: number, h: number, x: number, y: number, side: number) => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
    const slope = Math.atan2(halfBreadth(x + 1, y) - halfBreadth(x - 1, y), 2);
    g.rotateY(side > 0 ? 0 : Math.PI);
    g.rotateY(-side * slope);
    g.translate(x, y, side * (halfBreadth(x, y) + 0.06));
    const m = new THREE.Mesh(g, markMat);
    group.add(m);
    disposables.push(g);
  };
  for (const side of [1, -1]) {
    mark(0, 0.58, 7.2, 6.3, -2, 6.3, side);
    mark(0.7, 0.92, 2.4, 6.6, 96, 5.6, side);
    mark(0.7, 0.92, 2.4, 6.6, -104, 5.6, side);
  }

  // rotors: static foundations + spinning cylinders
  const rotorGeo = rotorGeometry(detail);
  const rotorMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.08, emissive: C('#22d3ee'), emissiveIntensity: 0 });
  const baseGeo = rotorFoundation(detail);
  const baseMat = new THREE.MeshStandardMaterial({ color: C('#6d7b87'), roughness: 0.55, metalness: 0.35 });
  disposables.push(rotorGeo, rotorMat, baseGeo, baseMat);
  const rotors: THREE.Group[] = ROTOR_X.map(x => {
    const g = new THREE.Group();
    const spin = new THREE.Mesh(rotorGeo, rotorMat);
    spin.castShadow = true; spin.receiveShadow = true;
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.castShadow = true; base.receiveShadow = true;
    g.add(spin, base);
    g.position.set(x, deckY(x), 0);
    g.scale.set(1, 0.001, 1);
    g.visible = false;
    group.add(g);
    casters.push(spin, base);
    return g;
  });

  const ghost = ghostRotors();
  group.add(ghost.group);
  disposables.push(ghost.geo, ghost.mat);

  const glow = new THREE.MeshBasicMaterial({ color: C('#5eead4'), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  add(glowStrip(), glow, false);

  // radar scanners
  const scannerMat = new THREE.MeshStandardMaterial({ color: C('#e8ecef'), roughness: 0.5 });
  const scA = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 5.6), scannerMat);
  const scB = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 3.8), scannerMat);
  disposables.push(scA.geometry, scB.geometry, scannerMat);
  sup.radarA.add(scA); sup.radarB.add(scB);
  group.add(sup.radarA, sup.radarB);

  // navigation lights: port red, starboard green, mastheads white, stern white
  const lightGeo = new THREE.SphereGeometry(0.5, 10, 8);
  disposables.push(lightGeo);
  const mk = (hex: string, x: number, y: number, z: number) => {
    const m = new THREE.MeshBasicMaterial({ color: C(hex), transparent: true, opacity: 0 });
    disposables.push(m);
    const mesh = new THREE.Mesh(lightGeo, m);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const by = sup.bridgeY;
  const navLights = [
    mk('#ff4d4d', -89, by + 1.6, -HALF_BEAM - 0.2),
    mk('#3dff8a', -89, by + 1.6, HALF_BEAM + 0.2),
    mk('#fff6e0', -95.6, by + 12.6, 0),
    mk('#fff6e0', 104.5, deckY(104) + 10.4, 0),
    mk('#fff6e0', TRANSOM_X - 0.3, deckY(-110) + 1.6, 0),
  ];

  const anchors: Record<string, THREE.Vector3> = {
    funnel: fun.top.clone().add(new THREE.Vector3(0, 2, 0)),
    bridge: new THREE.Vector3(-88, by + 3, HALF_BEAM),
    bow: new THREE.Vector3(110, deckY(110) + 2, 0),
    stern: new THREE.Vector3(TRANSOM_X, 6, 0),
    midship: new THREE.Vector3(-45, 6, HALF_BEAM),
    deck: new THREE.Vector3(40, deckY(40) + 3, 0),
    waterline: new THREE.Vector3(72, 0.6, halfBreadth(72, 0.6)),
    hatch: new THREE.Vector3(HATCH_X[1], deckY(HATCH_X[1]) + 2.8, 0),
    wake: new THREE.Vector3(-190, 0, 0),
  };
  ROTOR_X.forEach((x, i) => { anchors[`rotor${i}`] = new THREE.Vector3(x, deckY(x) + BASE_H + ROTOR_H + 1, 0); });

  return {
    group, rotors, windows, glow, navLights, funnelTop: fun.top, anchors,
    radars: [sup.radarA, sup.radarB], ghost: { group: ghost.group, mat: ghost.mat }, shadowCasters: casters,
    dispose: () => disposables.forEach(d => d.dispose()),
  };
}
