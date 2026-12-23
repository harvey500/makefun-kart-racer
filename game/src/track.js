// track.js — the Sunspill circuit: a closed Catmull-Rom centreline
// sampled once, plus everything that asks "where am I on it?".
// One lap is a hairpin, a fast sweep past the pond, a chicane by the
// grandstand and a long back straight. A dirt cut across the hairpin
// is shorter but slow: the shortcut you find by trying.

export const ROAD_HALF = 86;          // half the asphalt width, px
export const SAMPLES = 900;           // centreline samples per lap

// Control points of the centreline, clockwise from the start line.
const CONTROL = [
  [0, 620], [520, 620], [980, 560], [1240, 380], [1290, 90],
  [1120, -190], [820, -300], [560, -210], [430, 30], [470, 270],
  [300, 430], [30, 400], [-260, 470], [-430, 300], [-400, 20],
  [-560, -240], [-880, -330], [-1180, -210], [-1290, 90],
  [-1120, 380], [-760, 560], [-380, 620],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline with tangents, normals and curvature.
export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  for (let i = 0; i < SAMPLES; i++) {
    const f = (i / SAMPLES) * n, seg = Math.floor(f), t = f - seg;
    const p = catmull(
      CONTROL[(seg + n - 1) % n], CONTROL[seg % n],
      CONTROL[(seg + 1) % n], CONTROL[(seg + 2) % n], t);
    pts.push({ x: p[0], y: p[1] });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = pts[i], b = pts[(i + 1) % SAMPLES], c = pts[(i + SAMPLES - 1) % SAMPLES];
    a.seg = Math.hypot(b.x - a.x, b.y - a.y);
    length += a.seg;
    const tx = b.x - c.x, ty = b.y - c.y, m = Math.hypot(tx, ty) || 1;
    a.tx = tx / m; a.ty = ty / m;          // tangent (direction of travel)
    a.nx = -a.ty; a.ny = a.tx;             // left normal
    a.dist = length;                        // metres-ish along the lap
  }
  for (let i = 0; i < SAMPLES; i++) {       // curvature: heading change ahead
    const a = pts[i], b = pts[(i + 14) % SAMPLES];
    a.curve = Math.abs(Math.atan2(
      a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty));
  }
  return { pts, length };
}

export const wrapIndex = (i) => ((i % SAMPLES) + SAMPLES) % SAMPLES;

// Nearest centreline sample to (x, y), searching a window around a hint
// index so a kart can never snap to a far-off part of the circuit.
export function nearestSample(track, x, y, hint) {
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = wrapIndex(hint + k), p = track.pts[i];
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

// The dirt shortcut: a corridor cutting the hairpin on the east side.
// Returns 0..1 how deep inside the corridor a point sits.
const CUT_A = [1180, 470], CUT_B = [1010, -60];
export function shortcutDepth(x, y) {
  const vx = CUT_B[0] - CUT_A[0], vy = CUT_B[1] - CUT_A[1];
  const t = Math.max(0, Math.min(1,
    ((x - CUT_A[0]) * vx + (y - CUT_A[1]) * vy) / (vx * vx + vy * vy)));
  const d = Math.hypot(x - (CUT_A[0] + vx * t), y - (CUT_A[1] + vy * t));
  return Math.max(0, 1 - d / 95);
}
export const CUT = { a: CUT_A, b: CUT_B };

// What is under a kart: 'road' | 'kerb' | 'dirt' | 'grass', and how far
// from the centreline it sits (signed, left positive).
export function surfaceAt(track, x, y, sampleIdx) {
  const p = track.pts[sampleIdx];
  const side = (x - p.x) * p.nx + (y - p.y) * p.ny;
  const off = Math.abs(side);
  if (off <= ROAD_HALF) return { kind: 'road', side };
  if (off <= ROAD_HALF + 16) return { kind: 'kerb', side };
  if (shortcutDepth(x, y) > 0.25) return { kind: 'dirt', side };
  return { kind: 'grass', side };
}

// Item-box rows: sample index + lateral offsets across the road.
export const ITEM_ROWS = [120, 300, 470, 640, 800].map((at) => ({
  at, offsets: [-52, 0, 52],
}));

// Deterministic scenery: trees, rocks, lamps and the pond, kept clear
// of the asphalt. Seeded so every run (and screenshot) matches.
export function buildScenery(track, rng) {
  const trees = [], rocks = [], lamps = [];
  for (let i = 0; i < 260; i++) {
    const x = -1650 + rng() * 3300, y = -720 + rng() * 1750;
    const near = nearestSample(track, x, y, Math.floor(rng() * SAMPLES));
    // coarse global check: sample the centreline every 6th point
    let clear = true;
    for (let j = 0; j < SAMPLES; j += 6) {
      const p = track.pts[j];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 < 190 ** 2) { clear = false; break; }
    }
    if (!clear || shortcutDepth(x, y) > 0.1) continue;
    const r = rng();
    if (r < 0.72) trees.push({ x, y, s: 0.8 + rng() * 0.9, hue: rng() });
    else if (r < 0.9) rocks.push({ x, y, s: 0.6 + rng() * 1.1, rot: rng() * 6.28 });
    void near;
  }
  for (let i = 0; i < SAMPLES; i += 45) {
    const p = track.pts[i], side = (i / 45) % 2 ? 1 : -1;
    lamps.push({ x: p.x + p.nx * side * (ROAD_HALF + 34),
                 y: p.y + p.ny * side * (ROAD_HALF + 34) });
  }
  return { trees, rocks, lamps, pond: { x: -760, y: -60, rx: 300, ry: 190 } };
}

// World bounds, for the minimap and title-screen course map.
export function trackBounds(track) {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of track.pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}
