/**
 * Checks on the shipped voyage data (src/data/voyage/voyageData.json) —
 * run with: npm run test:voyage   (or: npx tsx scripts/tests/voyage-data.test.ts)
 *
 * Independent of the Python build: distances are recomputed here, port
 * positions are compared with the Natural Earth source file when it is in the
 * build cache, and the alternative rule is re-applied.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import data from '../../src/data/voyage/voyageData.json';

type LonLat = [number, number];
let fails = 0;
let checks = 0;
const ok = (name: string, pass: boolean, info = '') => {
  checks++;
  if (!pass) fails++;
  if (!pass || process.env.VERBOSE) console.log(`${pass ? 'ok  ' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`);
};

const R = 6371.0088;
const rad = (d: number) => (d * Math.PI) / 180;
const hav = (a: LonLat, b: LonLat) => {
  const h = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

const ports = Object.fromEntries(data.ports.map(p => [p.id, p]));
const routes = Object.fromEntries(data.routes.map(r => [r.id, r]));

// 1. ports: every port is a Natural Earth feature, at the source's coordinates
const neFile = join(dirname(fileURLToPath(import.meta.url)), '..', 'voyage-data', '.cache', 'ne_10m_ports.geojson');
if (existsSync(neFile)) {
  const ne = JSON.parse(readFileSync(neFile, 'utf8')).features as { properties: { name: string; ne_id: number }; geometry: { coordinates: LonLat } }[];
  for (const p of data.ports) {
    const f = ne.find(x => x.properties.name === p.neName);
    ok(`port ${p.name} is the Natural Earth feature "${p.neName}"`, !!f && Math.abs(f.geometry.coordinates[0] - p.lon) < 1e-6 && Math.abs(f.geometry.coordinates[1] - p.lat) < 1e-6 && f.properties.ne_id === p.neId);
  }
} else {
  console.log('note: Natural Earth source not cached — run the data build to compare port coordinates with the source');
}
ok('seven ports: four load, three discharge', data.ports.length === 7 && data.ports.filter(p => p.role === 'load').length === 4);
ok('discharge ports are in India', data.ports.filter(p => p.role === 'discharge').every(p => p.country === 'India'));

// 2. trades: every load × discharge pair, each with at least one route
ok('12 trades (4 × 3)', data.trades.length === 12);
for (const t of data.trades) {
  ok(`trade ${t.id} has routes`, t.routes.length >= 1 && t.routes.every(id => !!routes[id]));
  ok(`trade ${t.id}: first route is the shortest`, t.routes.every(id => routes[id].nm >= routes[t.routes[0]].nm));
}

// 3. routes: endpoints are the ports, distance matches the geometry, plausible path
for (const r of data.routes) {
  const c = r.coordinates as LonLat[];
  const a = ports[r.from], b = ports[r.to];
  ok(`${r.id} starts at ${a.name}`, hav(c[0], [a.lon, a.lat]) < 0.05);
  ok(`${r.id} ends at ${b.name}`, hav(c[c.length - 1], [b.lon, b.lat]) < 0.05);
  let km = 0;
  let maxStep = 0;
  for (let i = 1; i < c.length; i++) { const d = hav(c[i - 1], c[i]); km += d; maxStep = Math.max(maxStep, d); }
  // the build sums WGS84 (ellipsoid) lengths; the sphere differs by well under 0.5 %
  ok(`${r.id}: distance ${r.nm} nm matches its geometry`, Math.abs(km - r.km) / r.km < 0.005, `sphere ${(km / 1.852).toFixed(0)} nm`);
  ok(`${r.id}: nm = km / 1.852`, Math.abs(r.nm - r.km / 1.852) < 0.2);
  ok(`${r.id}: no jump between vertices (max ${maxStep.toFixed(0)} km)`, maxStep < 60);
  const direct = hav(c[0], c[c.length - 1]);
  ok(`${r.id}: longer than the great circle (sea route, not a straight line)`, km > direct * 1.01, `${(km / direct).toFixed(2)}× great circle`);
  ok(`${r.id}: avoids the Palk Strait`, !c.some(([x, y]) => x > 78.9 && x < 80.4 && y > 8.6 && y < 10.4));
  ok(`${r.id}: milestones in order along the route`, r.milestones.every((m, i) => i === 0 || m.nm >= r.milestones[i - 1].nm) && r.milestones.every(m => m.nm >= 0 && m.nm <= r.nm));
}

// 4. alternatives: only real ones, by the published rule
for (const t of data.trades) {
  const base = routes[t.routes[0]];
  for (const id of t.routes.slice(1)) {
    const r = routes[id];
    const differs = JSON.stringify([...r.passages].sort()) !== JSON.stringify([...base.passages].sort());
    const near = r.nm <= base.nm * 1.05;
    const capeDiversion = base.passages.includes('Suez Canal') && !r.passages.includes('Suez Canal') && r.passages.includes('Cape of Good Hope');
    ok(`${id}: a real alternative (different passage; ≤5 % longer or the Cape diversion)`, differs && (near || capeDiversion));
  }
}
const suez = data.routes.filter(r => r.passages.includes('Suez Canal'));
ok('every Suez route has its Cape of Good Hope alternative', suez.every(r => data.trades.find(t => t.routes.includes(r.id))!.routes.some(id => routes[id].passages.includes('Cape of Good Hope'))));
ok('Suez routes pass Gibraltar and Bab-el-Mandeb', suez.every(r => r.passages.includes('Strait of Gibraltar') && r.passages.includes('Bab-el-Mandeb')));

// 5. distances against hand-checkable references
const rt = (id: string) => routes[id].nm;
ok('Hampton Roads → Visakhapatnam: the Cape adds 20–30 %', rt('newport-news--visakhapatnam--no-suez') / rt('newport-news--visakhapatnam--shortest') > 1.2 && rt('newport-news--visakhapatnam--no-suez') / rt('newport-news--visakhapatnam--shortest') < 1.3);
ok('Banjarmasin → Kandla: Sunda within 5 % of Malacca', rt('banjarmasin--kandla--no-malacca') / rt('banjarmasin--kandla--shortest') < 1.05);
ok('Richards Bay → Visakhapatnam: 4,300–4,700 nm', rt('richards-bay--visakhapatnam--shortest') > 4300 && rt('richards-bay--visakhapatnam--shortest') < 4700);

// 6. provenance is shipped with the data
ok('sources: Eurostat SeaRoute (EUPL-1.2), Natural Earth ports and land', ['marnet', 'ne-ports', 'ne-land'].every(id => data.sources.some(s => s.id === id)) && data.sources.find(s => s.id === 'marnet')!.licence === 'EUPL-1.2');
ok('method notes say the routes are approximate and not for navigation', /approximate/i.test(data.method.routes) && /not navigation/i.test(data.method.routes));

console.log(fails ? `\n${fails} of ${checks} checks FAILED` : `\nall ${checks} voyage data checks passed`);
process.exit(fails ? 1 : 0);
