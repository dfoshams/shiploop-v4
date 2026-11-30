#!/usr/bin/env python3
"""
Build SHIPLOOP's voyage data: ports, curated trades, approximate sea routes and
the map's coastline layers.

Standard library only (Python 3.9+). Every input is pinned (commit or package
version) and checked by SHA-256, so the output can be rebuilt and audited.

    python3 scripts/voyage-data/build_voyage_data.py

Inputs
  - Eurostat SeaRoute maritime network, marnet_plus_5km.gpkg (EUPL-1.2),
    github.com/eurostat/searoute @ 88a2e568 — based on the Oak Ridge National
    Laboratory global shipping lane network, generalised by Eurostat.
  - Natural Earth 1:10m Ports (public domain), natural-earth-vector @ ca96624a.
  - Natural Earth land and countries via the world-atlas@2.0.2 npm package
    (TopoJSON; Natural Earth is public domain, package ISC).

Method (documented in docs/VOYAGE_PLAN.md):
  1. Ports are taken from Natural Earth by name; no coordinate is typed in.
  2. Each port is joined to the maritime network by the shortest path over
     water on a 0.01° grid rasterised from Natural Earth 1:10m land. This is a
     computed approach, not a charted channel.
  3. Routes are shortest paths (Dijkstra, geodesic edge length) on the network,
     with the same passage handling as Eurostat SeaRoute (Kiel, Corinth and the
     Arctic passages closed). Alternatives come from closing a named passage
     (Suez; Malacca; Sunda) and are kept only under the rule in ALTERNATIVE_RULE.
  4. Distances are summed on the WGS84 ellipsoid (Vincenty) along the drawn line.
Outputs
  - src/data/voyage/voyageData.json   ports, trades, routes, milestones, provenance
  - src/data/voyage/land-50m.json     GeoJSON land polygons for the map
  - src/data/voyage/borders-50m.json  GeoJSON land borders between countries
  - docs/VOYAGE_DATA_CHECKS.md        generated checks (land crossings, benchmarks)
"""
from __future__ import annotations

import hashlib
import heapq
import json
import math
import os
import sqlite3
import struct
import sys
import urllib.request
from datetime import date

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(os.path.dirname(__file__), '.cache')
OUT_DIR = os.path.join(ROOT, 'src', 'data', 'voyage')
DOCS = os.path.join(ROOT, 'docs')

MARNET = {
    'url': 'https://raw.githubusercontent.com/eurostat/searoute/88a2e568a8e0144d1f5a81c3931a7bc2bcce6901/modules/core/src/main/resources/marnet/marnet_plus_5km.gpkg',
    'sha256': '75ca6cc130b3748f568196a9caf62889e9f096ec358f65223b4095ac070be0e7',
    'file': 'marnet_plus_5km.gpkg',
}
NE_PORTS = {
    'url': 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ca96624a56bd078437bca8184e78163e5039ad19/geojson/ne_10m_ports.geojson',
    'sha256': 'c5a5028f5187a5e1b9fe7f0fab99804a8be7482099a2365d404fb7e9dd6b5457',
    'file': 'ne_10m_ports.geojson',
}
WORLD_ATLAS = os.path.join(ROOT, 'node_modules', 'world-atlas')

R_KM = 6371.0088
NM_KM = 1.852

# ── Ports: Natural Earth feature name → how the site shows it ────────────────
PORTS = [
    # id, Natural Earth name, display name, role
    ('richards-bay', 'Richards Bay', 'Richards Bay', 'load'),
    ('maputo', 'Maputo', 'Maputo', 'load'),
    ('newport-news', 'Newport News', 'Newport News (Hampton Roads)', 'load'),
    ('banjarmasin', 'Banjarmasin', 'Banjarmasin', 'load'),
    ('visakhapatnam', 'Visakhapatnam', 'Visakhapatnam', 'discharge'),
    ('chennai', 'Madras', 'Chennai', 'discharge'),
    ('kandla', 'Kandla', 'Kandla (Deendayal Port)', 'discharge'),
]
# Benchmarks only (not shown on the site): published Rotterdam–Singapore distances
BENCH_PORTS = [('rotterdam', 'Rotterdam'), ('singapore', 'Singapore')]

# ── Passage handling ─────────────────────────────────────────────────────────
DEFAULT_CLOSED = {'kiel', 'corinth', 'northwest', 'northeast'}  # as Eurostat SeaRoute's defaults
SUNDA_BOX = (104.8, -6.9, 106.6, -5.4)
# Closed for a loaded Panamax bulk carrier: the Palk Strait and Adam's Bridge between India and Sri Lanka
# are too shallow for ocean-going ships (vessels round Sri Lanka). The network contains a lane through it.
PALK_BOX = (78.9, 8.6, 80.4, 10.4)
ALWAYS_CLOSED_BOXES = [PALK_BOX]
# The Suez Canal is not cut into Natural Earth land: the line may cross "land" only inside this box.
SUEZ_CANAL_BOX = (32.15, 29.85, 32.65, 31.35)
LOMBOK_BOX = (115.4, -9.2, 116.2, -8.0)
VARIANTS = {
    'shortest': {'closed': set(), 'boxes': []},
    'no-suez': {'closed': {'suez'}, 'boxes': []},
    'no-malacca': {'closed': {'malacca'}, 'boxes': []},
    'no-sunda': {'closed': set(), 'boxes': [SUNDA_BOX]},
}
ALTERNATIVE_RULE = (
    'A route is offered as an alternative only if it passes a different named passage from the '
    'shortest route and either (a) is at most 5% longer, or (b) is the established diversion '
    'around the Cape of Good Hope instead of the Suez Canal.'
)
PASSAGE_NAMES = {
    'suez': 'Suez Canal', 'babelmandeb': 'Bab-el-Mandeb', 'gibraltar': 'Strait of Gibraltar',
    'malacca': 'Strait of Malacca', 'dover': 'Strait of Dover', 'sunda': 'Sunda Strait',
    'lombok': 'Lombok Strait', 'cape': 'Cape of Good Hope', 'srilanka': 'South of Sri Lanka',
    'singapore': 'Singapore Strait', 'panama': 'Panama Canal', 'magellan': 'Strait of Magellan', 'bering': 'Bering Strait',
}


# ── Inputs ───────────────────────────────────────────────────────────────────
def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def fetch(spec):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, spec['file'])
    if not os.path.exists(path):
        print(f'  downloading {spec["url"]}')
        with urllib.request.urlopen(spec['url'], timeout=120) as r, open(path, 'wb') as f:
            f.write(r.read())
    digest = sha256(path)
    if digest != spec['sha256']:
        raise SystemExit(f'{spec["file"]}: SHA-256 mismatch ({digest}); delete {path} and retry')
    return path


# ── Geodesy ──────────────────────────────────────────────────────────────────
def hav_km(a, b):
    lon1, lat1 = math.radians(a[0]), math.radians(a[1])
    lon2, lat2 = math.radians(b[0]), math.radians(b[1])
    d = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * R_KM * math.asin(min(1.0, math.sqrt(d)))


def vincenty_km(a, b):
    """WGS84 inverse geodesic (Vincenty). Falls back to haversine if it does not converge."""
    A, F = 6378137.0, 1 / 298.257223563
    B = A * (1 - F)
    L = math.radians(b[0] - a[0])
    U1 = math.atan((1 - F) * math.tan(math.radians(a[1])))
    U2 = math.atan((1 - F) * math.tan(math.radians(b[1])))
    sinU1, cosU1, sinU2, cosU2 = math.sin(U1), math.cos(U1), math.sin(U2), math.cos(U2)
    lam = L
    for _ in range(200):
        sinLam, cosLam = math.sin(lam), math.cos(lam)
        sinSig = math.hypot(cosU2 * sinLam, cosU1 * sinU2 - sinU1 * cosU2 * cosLam)
        if sinSig == 0:
            return 0.0
        cosSig = sinU1 * sinU2 + cosU1 * cosU2 * cosLam
        sig = math.atan2(sinSig, cosSig)
        sinAlpha = cosU1 * cosU2 * sinLam / sinSig
        cos2Alpha = 1 - sinAlpha ** 2
        cos2SigM = cosSig - 2 * sinU1 * sinU2 / cos2Alpha if cos2Alpha else 0.0
        C = F / 16 * cos2Alpha * (4 + F * (4 - 3 * cos2Alpha))
        prev = lam
        lam = L + (1 - C) * F * sinAlpha * (sig + C * sinSig * (cos2SigM + C * cosSig * (-1 + 2 * cos2SigM ** 2)))
        if abs(lam - prev) < 1e-12:
            break
    else:
        return hav_km(a, b)
    u2 = cos2Alpha * (A * A - B * B) / (B * B)
    Ak = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)))
    Bk = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)))
    dSig = Bk * sinSig * (cos2SigM + Bk / 4 * (cosSig * (-1 + 2 * cos2SigM ** 2) - Bk / 6 * cos2SigM * (-3 + 4 * sinSig ** 2) * (-3 + 4 * cos2SigM ** 2)))
    return B * Ak * (sig - dSig) / 1000.0


def line_km(coords, fn=vincenty_km):
    return sum(fn(coords[i], coords[i + 1]) for i in range(len(coords) - 1))


# ── TopoJSON ─────────────────────────────────────────────────────────────────
def load_topology(path):
    with open(path) as f:
        t = json.load(f)
    sx, sy = t['transform']['scale']
    tx, ty = t['transform']['translate']
    arcs = []
    for arc in t['arcs']:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)
    return t, arcs


def topo_ring(arcs, idxs):
    out = []
    for i in idxs:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        out.extend(a if not out else a[1:])
    return unwrap_ring(out)


def unwrap_ring(ring):
    """Make longitudes continuous across the antimeridian (Fiji, Chukotka), and close rings that circle a
    pole (Antarctica) along the pole, so the ring is a valid planar polygon for rasterising and for the map."""
    out = [ring[0]]
    off = 0.0
    for x, y in ring[1:]:
        x2 = x + off
        if x2 - out[-1][0] > 180:
            off -= 360
            x2 -= 360
        elif x2 - out[-1][0] < -180:
            off += 360
            x2 += 360
        out.append((x2, y))
    if abs(out[-1][0] - out[0][0]) > 1e-9:
        pole = -90.0 if sum(y for _, y in out) < 0 else 90.0
        out += [(out[-1][0], pole), (out[0][0], pole), out[0]]
    # bring the ring back into the main world (its median longitude within ±180)
    xs = sorted(x for x, _ in out)
    k = round(xs[len(xs) // 2] / 360)
    if k:
        out = [(x - 360 * k, y) for x, y in out]
    return out


def topo_polygons(t, arcs, obj):
    polys = []

    def geom(g):
        if g['type'] == 'Polygon':
            polys.append([topo_ring(arcs, r) for r in g['arcs']])
        elif g['type'] == 'MultiPolygon':
            for p in g['arcs']:
                polys.append([topo_ring(arcs, r) for r in p])
        elif g['type'] == 'GeometryCollection':
            for gg in g['geometries']:
                geom(gg)
    geom(t['objects'][obj])
    return polys


def topo_interior_mesh(t, arcs, obj):
    """Arcs shared by two different geometries (country borders), like topojson.mesh(a !== b)."""
    owners = {}
    for gi, g in enumerate(t['objects'][obj]['geometries']):
        rings = []
        if g['type'] == 'Polygon':
            rings = g['arcs']
        elif g['type'] == 'MultiPolygon':
            rings = [r for p in g['arcs'] for r in p]
        for r in rings:
            for i in r:
                k = i if i >= 0 else ~i
                owners.setdefault(k, set()).add(gi)
    return [arcs[k] for k, s in owners.items() if len(s) > 1]


# ── Land mask (0.01° tiles, rasterised on demand from Natural Earth 1:10m) ───
class LandMask:
    RES = 0.01
    TILE = 5.0

    def __init__(self, polygons):
        self.edges = []
        self.bands = {}  # 1° latitude band → indices of the edges that span it
        for poly in polygons:
            for ring in poly:
                for i in range(len(ring) - 1):
                    (x1, y1), (x2, y2) = ring[i], ring[i + 1]
                    if y1 == y2:
                        continue
                    lo, hi = min(y1, y2), max(y1, y2)
                    k = len(self.edges)
                    self.edges.append((x1, y1, x2, y2))
                    for b in range(math.floor(lo), math.floor(hi) + 1):
                        self.bands.setdefault(b, []).append(k)
        self.tiles = {}

    def _tile(self, tx, ty):
        key = (tx, ty)
        if key in self.tiles:
            return self.tiles[key]
        n = int(round(self.TILE / self.RES))
        x0, y0 = tx * self.TILE, ty * self.TILE
        rows = [[] for _ in range(n)]
        seen = set()
        for b in range(math.floor(y0), math.floor(y0 + self.TILE) + 1):
            for k in self.bands.get(b, ()):
                if k in seen:
                    continue
                seen.add(k)
                x1, y1, x2, y2 = self.edges[k]
                lo, hi = min(y1, y2), max(y1, y2)
                r0 = max(0, math.ceil((lo - y0) / self.RES - 0.5))
                r1 = min(n - 1, math.floor((hi - y0) / self.RES - 0.5))
                for r in range(r0, r1 + 1):
                    yc = y0 + (r + 0.5) * self.RES
                    if lo <= yc < hi:
                        rows[r].append(x1 + (yc - y1) * (x2 - x1) / (y2 - y1))
        grid = bytearray(n * n)
        for r, xs in enumerate(rows):
            if not xs:
                continue
            xs.sort()
            for k in range(0, len(xs) - 1, 2):
                c0 = max(0, math.ceil((xs[k] - x0) / self.RES - 0.5))
                c1 = min(n - 1, math.floor((xs[k + 1] - x0) / self.RES - 0.5))
                if c1 >= c0:
                    grid[r * n + c0: r * n + c1 + 1] = b'\x01' * (c1 - c0 + 1)
        self.tiles[key] = grid
        return grid

    def land(self, lon, lat):
        tx, ty = math.floor(lon / self.TILE), math.floor(lat / self.TILE)
        g = self._tile(tx, ty)
        n = int(round(self.TILE / self.RES))
        c = min(n - 1, int((lon - tx * self.TILE) / self.RES))
        r = min(n - 1, int((lat - ty * self.TILE) / self.RES))
        return g[r * n + c] == 1


def land_km_on_segment(mask, a, b, step_km=0.5):
    L = hav_km(a, b)
    n = max(1, int(L / step_km))
    hits = 0
    for i in range(1, n):
        t = i / n
        if mask.land(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t):
            hits += 1
    return hits * (L / n)


# ── Maritime network ─────────────────────────────────────────────────────────
def gpkg_lines(path):
    db = sqlite3.connect(path)
    out = []
    for fid, blob, pas in db.execute('select fid, geometry, pass from type'):
        flags = blob[3]
        env = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(flags >> 1) & 0x07]
        wkb = blob[8 + env:]
        bo = '<' if wkb[0] == 1 else '>'
        gtype = struct.unpack(bo + 'I', wkb[1:5])[0]
        dim = 3 if gtype in (1002, 0x80000002) else 2
        n = struct.unpack(bo + 'I', wkb[5:9])[0]
        pts = []
        off = 9
        for _ in range(n):
            v = struct.unpack(bo + 'd' * dim, wkb[off:off + 8 * dim])
            pts.append((v[0], v[1]))
            off += 8 * dim
        out.append((pts, pas))
    return out


class Network:
    def __init__(self, lines):
        self.key2id = {}
        self.xy = []
        self.adj = []
        self.edges = []
        for pts, pas in lines:
            a, b = self._node(pts[0]), self._node(pts[-1])
            L = line_km(pts, hav_km)
            ei = len(self.edges)
            self.edges.append((a, b, L, pas, pts))
            self.adj[a].append((b, ei))
            self.adj[b].append((a, ei))

    def _node(self, p):
        k = (round(p[0], 7), round(p[1], 7))
        if k not in self.key2id:
            self.key2id[k] = len(self.xy)
            self.xy.append(k)
            self.adj.append([])
        return self.key2id[k]

    def nodes_in(self, box):
        x0, y0, x1, y1 = box
        return [i for i, (x, y) in enumerate(self.xy) if x0 <= x <= x1 and y0 <= y <= y1 and self.adj[i]]


def in_box(pts, box):
    x0, y0, x1, y1 = box
    return any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in pts)


# ── Port approach: shortest water path on the land mask ─────────────────────
def douglas_peucker(pts, tol):
    if len(pts) < 3:
        return pts[:]
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        (x1, y1), (x2, y2) = pts[i], pts[j]
        dx, dy = x2 - x1, y2 - y1
        dd = dx * dx + dy * dy
        best, bi = -1.0, -1
        for k in range(i + 1, j):
            px, py = pts[k]
            if dd == 0:
                d = math.hypot(px - x1, py - y1)
            else:
                t = max(0, min(1, ((px - x1) * dx + (py - y1) * dy) / dd))
                d = math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
            if d > best:
                best, bi = d, k
        if best > tol:
            keep[bi] = True
            stack.append((i, bi))
            stack.append((bi, j))
    return [p for p, k in zip(pts, keep) if k]


def safe_simplify(pts, mask, tol=0.012):
    """Douglas–Peucker, then split any simplified segment that crosses land until none does."""
    out = douglas_peucker(pts, tol)
    for _ in range(12):
        idx = {p: i for i, p in enumerate(pts)}
        fixed = [out[0]]
        changed = False
        for a, b in zip(out, out[1:]):
            ia, ib = idx[a], idx[b]
            if ib - ia > 1 and land_km_on_segment(mask, a, b, 0.25) > 0:
                mid = pts[(ia + ib) // 2]
                fixed.extend([mid, b])
                changed = True
            else:
                fixed.append(b)
        out = fixed
        if not changed:
            break
    return out


def approach_candidates(port, net, mask, radius=3.0):
    """Shortest water paths from the port to every network node within `radius` degrees.
    Returns {node: (km, [lon,lat]... from port to node)} and the land gap at the berth (km)."""
    res = LandMask.RES
    x0, y0 = port[0] - radius, port[1] - radius
    n = int(round(2 * radius / res))

    def cell_xy(c, r):
        return (x0 + (c + 0.5) * res, y0 + (r + 0.5) * res)

    water = bytearray(n * n)
    for r in range(n):
        for c in range(n):
            x, y = cell_xy(c, r)
            water[r * n + c] = 0 if mask.land(x, y) else 1
    pc, pr = int((port[0] - x0) / res), int((port[1] - y0) / res)
    # start from the nearest water cell (ports sit on the coastline; berth and river approach not modelled)
    start, gap = None, 0.0
    for rad in range(0, 40):
        best = None
        for r in range(max(0, pr - rad), min(n, pr + rad + 1)):
            for c in range(max(0, pc - rad), min(n, pc + rad + 1)):
                if max(abs(r - pr), abs(c - pc)) != rad or not water[r * n + c]:
                    continue
                d = hav_km(port, cell_xy(c, r))
                if best is None or d < best[0]:
                    best = (d, r * n + c)
        if best:
            gap, start = best
            break
    if start is None:
        raise RuntimeError(f'no water near port {port}')
    dist = {start: 0.0}
    prev = {}
    pq = [(0.0, start)]
    nbrs = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, 1e18):
            continue
        r, c = divmod(u, n)
        ux, uy = cell_xy(c, r)
        for dr, dc in nbrs:
            rr, cc = r + dr, c + dc
            if not (0 <= rr < n and 0 <= cc < n):
                continue
            v = rr * n + cc
            if not water[v]:
                continue
            if dr and dc and not (water[r * n + cc] and water[rr * n + c]):
                continue  # no diagonal squeeze between two land cells
            nd = d + hav_km((ux, uy), cell_xy(cc, rr))
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                prev[v] = u
                heapq.heappush(pq, (nd, v))
    out = {}
    box = (x0, y0, x0 + 2 * radius, y0 + 2 * radius)
    for node in net.nodes_in(box):
        nx, ny = net.xy[node]
        c, r = int((nx - x0) / res), int((ny - y0) / res)
        best = None
        for rr in range(r - 1, r + 2):
            for cc in range(c - 1, c + 2):
                v = rr * n + cc
                if 0 <= rr < n and 0 <= cc < n and v in dist:
                    d = dist[v] + hav_km(cell_xy(cc, rr), (nx, ny))
                    if best is None or d < best[0]:
                        best = (d, v)
        if best:
            out[node] = best
    paths = {}
    for node, (d, v) in out.items():
        cells = []
        while v != start:
            cells.append(v)
            v = prev[v]
        cells.append(start)
        cells.reverse()
        pts = [tuple(port)] + [cell_xy(c % n, c // n) for c in cells] + [net.xy[node]]
        paths[node] = (d + gap, pts)
    return paths, gap


# ── Routing ──────────────────────────────────────────────────────────────────
def shortest_route(net, orig, dest, closed=frozenset(), boxes=()):
    """Dijkstra from the origin's approach candidates to the destination's."""
    closed = DEFAULT_CLOSED | set(closed)
    boxes = list(boxes) + ALWAYS_CLOSED_BOXES
    O, D = -1, -2
    dist = {O: 0.0}
    prev = {}
    pq = [(0.0, O)]
    dest_c = dest['cands']
    best_end = None
    while pq:
        d, u = heapq.heappop(pq)
        if d > dist.get(u, 1e18):
            continue
        if u == D:
            break
        if u == O:
            steps = [(v, ('approach-o', v), km) for v, (km, _) in orig['cands'].items()]
        else:
            steps = []
            for v, ei in net.adj[u]:
                a, b, L, pas, pts = net.edges[ei]
                if pas in closed or (boxes and any(in_box(pts, bx) for bx in boxes)):
                    continue
                steps.append((v, ('edge', ei), L))
            if u in dest_c:
                steps.append((D, ('approach-d', u), dest_c[u][0]))
        for v, how, w in steps:
            nd = d + w
            if nd < dist.get(v, 1e18):
                dist[v] = nd
                prev[v] = (u, how)
                heapq.heappush(pq, (nd, v))
    if D not in dist:
        return None
    seq = []
    v = D
    while v != O:
        u, how = prev[v]
        seq.append((u, v, how))
        v = u
    seq.reverse()
    coords, passes = [], []
    for u, v, how in seq:
        kind = how[0]
        if kind == 'approach-o':
            seg = orig['paths'][how[1]]
        elif kind == 'approach-d':
            seg = dest['paths'][how[1]][::-1]
        else:
            a, b, L, pas, pts = net.edges[how[1]]
            seg = pts if net.xy[u] == (round(pts[0][0], 7), round(pts[0][1], 7)) else pts[::-1]
            if pas:
                mid = seg[len(seg) // 2]
                passes.append((pas, (mid[0], mid[1])))
        seg = [(round(x, 5), round(y, 5)) for x, y in seg]
        coords.extend(seg if not coords else seg[1:])
    return {'coords': coords, 'passes': passes}


def gc_interpolate(a, b, t):
    """Point a fraction t along the great circle from a to b."""
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    d = 2 * math.asin(min(1.0, math.sqrt(math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2)))
    if d == 0:
        return a
    A = math.sin((1 - t) * d) / math.sin(d)
    B = math.sin(t * d) / math.sin(d)
    x = A * math.cos(lat1) * math.cos(lon1) + B * math.cos(lat2) * math.cos(lon2)
    y = A * math.cos(lat1) * math.sin(lon1) + B * math.cos(lat2) * math.sin(lon2)
    z = A * math.sin(lat1) + B * math.sin(lat2)
    return (math.degrees(math.atan2(y, x)), math.degrees(math.atan2(z, math.hypot(x, y))))


def densify(coords, max_km=40.0):
    """Follow the great circle between vertices, so the drawn line matches the geodesic distance."""
    out = [coords[0]]
    for a, b in zip(coords, coords[1:]):
        n = int(hav_km(a, b) // max_km)
        for k in range(1, n + 1):
            out.append(gc_interpolate(a, b, k / (n + 1)))
        out.append(b)
    return [(round(x, 5), round(y, 5)) for x, y in out]


def water_path(a, b, mask, margin=0.6):
    """Shortest path over water between two sea points on the 0.01° grid (A*)."""
    res = LandMask.RES
    x0, y0 = min(a[0], b[0]) - margin, min(a[1], b[1]) - margin
    nx = int(round((max(a[0], b[0]) + margin - x0) / res))
    ny = int(round((max(a[1], b[1]) + margin - y0) / res))

    def xy(c, r):
        return (x0 + (c + 0.5) * res, y0 + (r + 0.5) * res)

    water = bytearray(nx * ny)
    for r in range(ny):
        for c in range(nx):
            water[r * nx + c] = 0 if mask.land(*xy(c, r)) else 1

    def cell(p):
        return int((p[1] - y0) / res) * nx + int((p[0] - x0) / res)
    s, g = cell(a), cell(b)
    if not water[s] or not water[g]:
        return None
    gx, gy = xy(g % nx, g // nx)
    dist = {s: 0.0}
    prev = {}
    pq = [(hav_km(xy(s % nx, s // nx), (gx, gy)), s)]
    while pq:
        f, u = heapq.heappop(pq)
        if u == g:
            break
        r, c = divmod(u, nx)
        du = dist[u]
        if f - hav_km(xy(c, r), (gx, gy)) > du + 1e-9:
            continue
        for dr in (-1, 0, 1):
            for dc in (-1, 0, 1):
                if not dr and not dc:
                    continue
                rr, cc = r + dr, c + dc
                if not (0 <= rr < ny and 0 <= cc < nx):
                    continue
                v = rr * nx + cc
                if not water[v] or (dr and dc and not (water[r * nx + cc] and water[rr * nx + c])):
                    continue
                nd = du + hav_km(xy(c, r), xy(cc, rr))
                if nd < dist.get(v, 1e18):
                    dist[v] = nd
                    prev[v] = u
                    heapq.heappush(pq, (nd + hav_km(xy(cc, rr), (gx, gy)), v))
    if g not in dist:
        return None
    cells = [g]
    while cells[-1] != s:
        cells.append(prev[cells[-1]])
    pts = [tuple(a)] + [xy(c % nx, c // nx) for c in reversed(cells)] + [tuple(b)]
    return safe_simplify(pts, mask, 0.008)


def segment_on_land(mask, a, b, step_km=0.5):
    L = hav_km(a, b)
    n = max(1, int(L / step_km))
    for i in range(1, n):
        t = i / n
        p = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        if in_box([p], SUEZ_CANAL_BOX):
            continue
        if mask.land(*p):
            return True
    return False


def repair_land(coords, mask, end_km=5.0, pad_km=45.0):
    """Replace stretches of the line that clip land (small islands, headlands generalised away in the
    5 km network) with the shortest water path around them. Port berths and the Suez Canal are left alone."""
    for _ in range(40):
        cum = [0.0]
        for a, b in zip(coords, coords[1:]):
            cum.append(cum[-1] + hav_km(a, b))
        total = cum[-1]
        bad = [i for i in range(len(coords) - 1)
               if cum[i + 1] > end_km and cum[i] < total - end_km and segment_on_land(mask, coords[i], coords[i + 1])]
        if not bad:
            return coords, True
        i0 = i1 = bad[0]
        while i1 + 1 in bad:
            i1 += 1
        s = i0
        while s > 0 and (cum[i0] - cum[s] < pad_km or mask.land(*coords[s])):
            s -= 1
        e = i1 + 1
        while e < len(coords) - 1 and (cum[e] - cum[i1 + 1] < pad_km or mask.land(*coords[e])):
            e += 1
        if mask.land(*coords[s]) or mask.land(*coords[e]):
            print(f'      unrepaired land near {coords[i0]} (anchors on land)')
            return coords, False
        path = None
        for margin in (0.6, 1.2, 2.0):
            path = water_path(coords[s], coords[e], mask, margin)
            if path:
                break
        if not path:
            print(f'      unrepaired land near {coords[i0]} (no water path)')
            return coords, False
        coords = coords[:s] + [(round(x, 5), round(y, 5)) for x, y in path] + coords[e + 1:]
    return coords, False


def passage_features(coords, net_passes):
    """Named passages a route goes through: network tags plus geometric tests."""
    found = []
    for tag, pos in net_passes:
        if tag in PASSAGE_NAMES and tag not in [f[0] for f in found]:
            found.append((tag, pos))
    tags = [f[0] for f in found]
    sunda = [p for p in coords if SUNDA_BOX[0] <= p[0] <= SUNDA_BOX[2] and SUNDA_BOX[1] <= p[1] <= SUNDA_BOX[3]]
    if sunda:
        found.append(('sunda', sunda[len(sunda) // 2]))
    lombok = [p for p in coords if LOMBOK_BOX[0] <= p[0] <= LOMBOK_BOX[2] and LOMBOK_BOX[1] <= p[1] <= LOMBOK_BOX[3]]
    if lombok:
        found.append(('lombok', lombok[len(lombok) // 2]))
    cape = [p for p in coords if 15 <= p[0] <= 25 and p[1] < -33.5]
    if cape:
        found.append(('cape', min(cape, key=lambda p: p[1])))
    sl = [p for p in coords if 79 <= p[0] <= 83 and 3.5 <= p[1] <= 6.6]
    if sl:
        found.append(('srilanka', min(sl, key=lambda p: abs(p[0] - 80.6))))
    sg = [p for p in coords if 103.4 <= p[0] <= 104.6 and 0.9 <= p[1] <= 1.6]
    if sg and 'malacca' in tags:
        found.append(('singapore', sg[len(sg) // 2]))
    return found


def cumulative_nm(coords):
    acc = [0.0]
    for i in range(len(coords) - 1):
        acc.append(acc[-1] + vincenty_km(coords[i], coords[i + 1]) / NM_KM)
    return acc


def nearest_index(coords, p):
    return min(range(len(coords)), key=lambda i: (coords[i][0] - p[0]) ** 2 + (coords[i][1] - p[1]) ** 2)


def country_of(pt, countries):
    """Natural Earth country containing the port (or the nearest one for points on the shoreline)."""
    def pip(p, ring):
        x, y = p
        inside = False
        j = len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i]
            xj, yj = ring[j]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                inside = not inside
            j = i
        return inside
    best = None
    for name, polys in countries:
        for poly in polys:
            if pip(pt, poly[0]) and not any(pip(pt, h) for h in poly[1:]):
                return name
            for ring in poly[:1]:
                for k in range(0, len(ring), 3):
                    d = hav_km(pt, ring[k])
                    if best is None or d < best[0]:
                        best = (d, name)
    return best[1]


def main():
    print('SHIPLOOP voyage data build')
    marnet_path = fetch(MARNET)
    ports_path = fetch(NE_PORTS)
    with open(os.path.join(WORLD_ATLAS, 'package.json')) as f:
        wa_version = json.load(f)['version']
    if wa_version != '2.0.2':
        raise SystemExit(f'world-atlas {wa_version}: expected 2.0.2 (run the package install first)')

    print('  land mask (Natural Earth 1:10m)…')
    t10, arcs10 = load_topology(os.path.join(WORLD_ATLAS, 'land-10m.json'))
    mask = LandMask(topo_polygons(t10, arcs10, 'land'))

    print('  maritime network…')
    net = Network(gpkg_lines(marnet_path))
    print(f'    {len(net.xy)} nodes, {len(net.edges)} edges')

    with open(ports_path) as f:
        ne_ports = json.load(f)['features']

    t50c, arcs50c = load_topology(os.path.join(WORLD_ATLAS, 'countries-50m.json'))
    countries = []
    for g in t50c['objects']['countries']['geometries']:
        rings = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']] if g['type'] == 'Polygon' else []
        countries.append((g.get('properties', {}).get('name', ''), [[topo_ring(arcs50c, r) for r in p] for p in rings]))

    def ne_port(name):
        feats = [f for f in ne_ports if f['properties']['name'] == name]
        coords = {tuple(f['geometry']['coordinates']) for f in feats}
        if not feats or len(coords) != 1:
            raise SystemExit(f'Natural Earth port "{name}": expected one location, found {len(coords)}')
        return feats[0]

    ports = {}
    for pid, ne_name, display, role in PORTS:
        f = ne_port(ne_name)
        lon, lat = f['geometry']['coordinates']
        print(f'  port {display}: approach…')
        paths, gap = approach_candidates((lon, lat), net, mask)
        simp = {}
        for node, (km, pts) in paths.items():
            s = safe_simplify(pts, mask)
            simp[node] = (line_km(s, hav_km), s)
        ports[pid] = {
            'id': pid, 'name': display, 'neName': ne_name, 'role': role,
            'country': country_of((lon, lat), countries),
            'lon': round(lon, 6), 'lat': round(lat, 6),
            'neId': f['properties'].get('ne_id'),
            'cands': {k: v for k, v in simp.items()}, 'paths': {k: v[1] for k, v in simp.items()},
            'berthGapKm': round(gap, 2),
        }

    loads = [p for p in PORTS if p[3] == 'load']
    discharges = [p for p in PORTS if p[3] == 'discharge']
    routes, trades, checks = [], [], []
    for o in loads:
        for d in discharges:
            O, D = ports[o[0]], ports[d[0]]
            found = []
            for vkey, v in VARIANTS.items():
                r = shortest_route(net, O, D, v['closed'], v['boxes'])
                if not r:
                    continue
                coords, clean = repair_land(densify(r['coords']), mask)
                if not clean:
                    print(f'    warning: {o[0]} → {d[0]} ({vkey}) still touches land after repair')
                # detours around islands are simplified paths; follow great circles along them too
                r['coords'] = densify(coords)
                feats = passage_features(r['coords'], r['passes'])
                km = line_km(r['coords'])
                sig = tuple(sorted({t for t, _ in feats}))
                if any(abs(km - f['km']) < 1.0 and f['sig'] == sig for f in found):
                    continue
                found.append({'variant': vkey, 'coords': r['coords'], 'km': km, 'feats': feats, 'sig': sig})
            found.sort(key=lambda f: f['km'])
            base = found[0]
            keep = [base]
            for f in found[1:]:
                differs = set(f['sig']) != set(base['sig'])
                near = f['km'] <= base['km'] * 1.05
                cape_div = 'suez' in base['sig'] and 'suez' not in f['sig'] and 'cape' in f['sig']
                if differs and (near or cape_div):
                    keep.append(f)
            trade_routes = []
            for f in keep:
                tags = [t for t, _ in f['feats']]
                if 'suez' in tags:
                    label = 'via Suez Canal'
                elif 'cape' in tags:
                    label = 'via Cape of Good Hope'
                elif 'sunda' in tags:
                    label = 'via Sunda Strait'
                elif 'malacca' in tags:
                    label = 'via Strait of Malacca'
                else:
                    label = 'Across the Indian Ocean'
                cum = cumulative_nm(f['coords'])
                milestones = []
                for t, pos in f['feats']:
                    i = nearest_index(f['coords'], pos)
                    milestones.append({'id': t, 'name': PASSAGE_NAMES[t], 'nm': round(cum[i], 1),
                                       'lon': round(f['coords'][i][0], 4), 'lat': round(f['coords'][i][1], 4),
                                       'source': 'network passage tag (Eurostat SeaRoute)' if t in {'suez', 'babelmandeb', 'gibraltar', 'malacca', 'dover'} else 'route geometry'})
                milestones.sort(key=lambda m: m['nm'])
                rid = f'{o[0]}--{d[0]}--{f["variant"]}'
                land_km = 0.0
                for a, b in zip(f['coords'], f['coords'][1:]):
                    land_km += land_km_on_segment(mask, a, b, 1.0)
                coords_out = [[round(x, 4), round(y, 4)] for x, y in f['coords']]
                routes.append({
                    'id': rid, 'from': o[0], 'to': d[0], 'label': label,
                    'nm': round(f['km'] / NM_KM, 1), 'km': round(f['km'], 1),
                    'kmSphere': round(line_km(f['coords'], hav_km), 1),
                    'passages': [m['name'] for m in milestones],
                    'milestones': milestones,
                    'variant': f['variant'],
                    'coordinates': coords_out,
                })
                trade_routes.append(rid)
                checks.append((rid, f['km'] / NM_KM, land_km, len(coords_out)))
            trades.append({'id': f'{o[0]}--{d[0]}', 'from': o[0], 'to': d[0], 'routes': trade_routes,
                           'shortest': trade_routes[0],
                           'note': None if len(trade_routes) > 1 else 'No practical alternative on the network for this pair under the alternative rule.'})
            print(f'  {o[2]} → {d[2]}: ' + ', '.join(f'{r["label"]} {r["nm"]:.0f} nm' for r in routes if r['id'] in trade_routes))

    # Benchmarks (published distances; not shown on the site)
    bench = []
    for pid, name in BENCH_PORTS:
        f = ne_port(name)
        lon, lat = f['geometry']['coordinates']
        paths, gap = approach_candidates((lon, lat), net, mask)
        ports[pid] = {'cands': {k: (line_km(safe_simplify(v[1], mask), hav_km), None) for k, v in paths.items()},
                      'paths': {k: safe_simplify(v[1], mask) for k, v in paths.items()}}
        for k in list(ports[pid]['cands']):
            ports[pid]['cands'][k] = (ports[pid]['cands'][k][0], ports[pid]['paths'][k])
    for closed, label in ((set(), 'via Suez'), ({'suez'}, 'via Cape of Good Hope')):
        r = shortest_route(net, ports['rotterdam'], ports['singapore'], closed)
        coords, _ = repair_land(densify(r['coords']), mask)
        bench.append(('Rotterdam → Singapore ' + label, line_km(coords) / NM_KM))

    os.makedirs(OUT_DIR, exist_ok=True)
    port_out = [{k: v for k, v in p.items() if k not in ('cands', 'paths')} for pid, p in ports.items() if pid not in dict(BENCH_PORTS)]
    data = {
        'generated': date.today().isoformat(),
        'method': {
            'routes': 'Shortest path on the Eurostat SeaRoute maritime network (marnet_plus_5km), Dijkstra on geodesic edge length; Kiel, Corinth and Arctic passages closed as in SeaRoute. Approximate — for illustration, not navigation.',
            'approach': 'Ports are joined to the network by the shortest path over water on a 0.01° grid rasterised from Natural Earth 1:10m land. Computed, not a charted channel; berth and river approach not modelled.',
            'distance': 'Sum of WGS84 geodesic (Vincenty) lengths along the drawn line, in nautical miles (1 nm = 1.852 km).',
            'alternatives': ALTERNATIVE_RULE,
        },
        'sources': [
            {'id': 'marnet', 'name': 'Eurostat SeaRoute maritime network (marnet_plus_5km)', 'licence': 'EUPL-1.2',
             'url': 'https://github.com/eurostat/searoute', 'version': 'commit 88a2e568', 'sha256': MARNET['sha256'],
             'notes': 'Based on Oak Ridge National Laboratory CTA Transportation Network Group, Global Shipping Lane Network, World, 2000; enriched and generalised by Eurostat.'},
            {'id': 'ne-ports', 'name': 'Natural Earth 1:10m Ports', 'licence': 'Public domain', 'url': 'https://www.naturalearthdata.com/',
             'version': 'natural-earth-vector commit ca96624a (5.2.0-pre)', 'sha256': NE_PORTS['sha256']},
            {'id': 'ne-land', 'name': 'Natural Earth land and countries 1:10m / 1:50m (via world-atlas 2.0.2)', 'licence': 'Public domain (data); ISC (package)',
             'url': 'https://github.com/topojson/world-atlas', 'version': '2.0.2'},
        ],
        'ports': port_out,
        'trades': trades,
        'routes': routes,
    }
    with open(os.path.join(OUT_DIR, 'voyageData.json'), 'w') as f:
        json.dump(data, f, separators=(',', ':'))

    # Map layers. 1:110m land loads first (small); 1:50m land and borders replace it once the map is idle.
    # 1:50m uses 2 decimals (≈1.1 km), in line with the accuracy of a 1:50 million source.
    def q(ring, k):
        out = []
        for x, y in ring:
            p = [round(x, k), round(y, k)]
            if not out or out[-1] != p:
                out.append(p)
        return out

    def write_land(src, name, k):
        t, arcs = load_topology(os.path.join(WORLD_ATLAS, src))
        fc = {'type': 'FeatureCollection', 'features': [
            {'type': 'Feature', 'properties': {}, 'geometry': {'type': 'Polygon', 'coordinates': [q(r, k) for r in poly]}}
            for poly in topo_polygons(t, arcs, 'land')]}
        with open(os.path.join(OUT_DIR, name), 'w') as f:
            json.dump(fc, f, separators=(',', ':'))
    write_land('land-110m.json', 'land-110m.json', 3)
    write_land('land-50m.json', 'land-50m.json', 2)
    def split_seam(line):
        """Border lines are cut where they cross the antimeridian, so none is drawn across the map."""
        parts, cur = [], [line[0]]
        for a, b in zip(line, line[1:]):
            if abs(b[0] - a[0]) > 180:
                parts.append(cur)
                cur = []
            cur.append(b)
        parts.append(cur)
        return [p for p in parts if len(p) > 1]
    border_lines = [q(part, 2) for a in topo_interior_mesh(t50c, arcs50c, 'countries') for part in split_seam(a)]
    borders = {'type': 'FeatureCollection', 'features': [
        {'type': 'Feature', 'properties': {}, 'geometry': {'type': 'MultiLineString', 'coordinates': [b for b in border_lines if len(b) > 1]}}]}
    with open(os.path.join(OUT_DIR, 'borders-50m.json'), 'w') as f:
        json.dump(borders, f, separators=(',', ':'))

    # Generated checks
    lines = ['# Voyage data — generated checks', '',
             f'Generated by `scripts/voyage-data/build_voyage_data.py` on {date.today().isoformat()}. Do not edit by hand.', '',
             '## Routes', '', '| Route | Distance (nm) | Vertices | Length over Natural Earth 1:10m land (km) |', '|---|---:|---:|---:|']
    for rid, nm, lkm, nv in checks:
        lines.append(f'| {rid} | {nm:,.0f} | {nv} | {lkm:.1f} |')
    lines += ['', 'Land length is sampled every 1 km along the drawn line. The Suez Canal is not cut into Natural Earth land, so routes through it show about 146–148 km "over land" there. The remaining values (≤ 5 km) are at the port end: the berth sits on the shoreline, or up the Barito River at Banjarmasin. Everywhere else the line stays over water: stretches where the 5 km network clipped an island or headland are replaced by the shortest path over water around it.', '',
              '## Ports', '', '| Port | Natural Earth name | Country (from Natural Earth countries) | Lon | Lat | Berth gap to first water cell (km) |', '|---|---|---|---:|---:|---:|']
    for p in port_out:
        lines.append(f'| {p["name"]} | {p["neName"]} | {p["country"]} | {p["lon"]} | {p["lat"]} | {p["berthGapKm"]} |')
    lines += ['', '## Benchmarks against published distances', '', '| Pair | This network (nm) | Published (nm) |', '|---|---:|---|']
    published = {'Rotterdam → Singapore via Suez': '8,288 – 8,440', 'Rotterdam → Singapore via Cape of Good Hope': '11,755 – 11,940'}
    for name, nm in bench:
        lines.append(f'| {name} | {nm:,.0f} | {published.get(name, "")} |')
    lines += ['', 'Published ranges as reported in shipping press and the Hofstra University "Port Economics, Management and Policy" map of Suez/Cape distances (see docs/VOYAGE_REPORT.md for citations).', '']
    with open(os.path.join(DOCS, 'VOYAGE_DATA_CHECKS.md'), 'w') as f:
        f.write('\n'.join(lines))
    sizes = {n: os.path.getsize(os.path.join(OUT_DIR, n)) for n in os.listdir(OUT_DIR)}
    print('  wrote', ', '.join(f'{n} {s / 1024:.0f} KB' for n, s in sorted(sizes.items())))
    for name, nm in bench:
        print(f'  benchmark {name}: {nm:,.0f} nm')


if __name__ == '__main__':
    sys.exit(main())
