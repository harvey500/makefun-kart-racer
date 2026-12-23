// Sunset circuit geometry: a closed spline through hand-placed corners,
// sampled once so racing, rendering and the minimap share one truth.

export const WORLD = { w: 2600, h: 1700 };
export const ROAD_HALF = 86;

const CORNERS = [
  [420, 1250], [760, 1320], [1180, 1280], [1520, 1360], [1960, 1300],
  [2280, 1080], [2200, 760], [1880, 640], [1960, 380], [1620, 250],
  [1220, 360], [900, 240], [560, 330], [330, 620], [470, 930],
];

function splinePoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  const mix = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t +
    (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [mix(p0[0], p1[0], p2[0], p3[0]), mix(p0[1], p1[1], p2[1], p3[1])];
}

export function buildTrack(samplesPerCorner = 44) {
  const pts = [];
  const n = CORNERS.length;
  for (let i = 0; i < n; i++) {
    const p0 = CORNERS[(i + n - 1) % n], p1 = CORNERS[i];
    const p2 = CORNERS[(i + 1) % n], p3 = CORNERS[(i + 2) % n];
    for (let s = 0; s < samplesPerCorner; s++) {
      pts.push(splinePoint(p0, p1, p2, p3, s / samplesPerCorner));
    }
  }
  const seg = [], cum = [0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    seg.push(d);
    cum.push(cum[i] + d);
  }
  return { pts, seg, cum, length: cum[pts.length], count: pts.length };
}

export function pointAt(track, index) {
  const i = ((index % track.count) + track.count) % track.count;
  const a = track.pts[i], b = track.pts[(i + 1) % track.count];
  return { x: a[0], y: a[1], angle: Math.atan2(b[1] - a[1], b[0] - a[0]), index: i };
}

// Nearest centreline sample near a hint index; karts move smoothly, so a
// local window is enough and keeps eight racers cheap every frame.
export function nearestOnTrack(track, x, y, hint = 0) {
  let best = hint, bestD = Infinity;
  for (let off = -70; off <= 130; off++) {
    const i = (((hint + off) % track.count) + track.count) % track.count;
    const p = track.pts[i];
    const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const here = pointAt(track, best);
  const side = Math.sign((x - here.x) * -Math.sin(here.angle) +
    (y - here.y) * Math.cos(here.angle)) || 1;
  return { index: best, dist: Math.sqrt(bestD), side, angle: here.angle,
    arc: track.cum[best] };
}

export function surfaceAt(near) {
  if (near.dist <= ROAD_HALF) return 'road';
  if (near.dist <= ROAD_HALF + 34) return 'kerb';
  if (near.dist <= ROAD_HALF + 120) return 'grass';
  return 'meadow';
}

export function gridSlot(track, slot) {
  const back = 26 + Math.floor(slot / 2) * 74;
  const lane = slot % 2 === 0 ? -42 : 42;
  const base = pointAt(track, track.count - Math.round(back / 9));
  return {
    x: base.x - Math.sin(base.angle) * lane,
    y: base.y + Math.cos(base.angle) * lane,
    angle: base.angle, index: base.index,
  };
}

export function itemBoxRows(track) {
  const rows = [];
  for (const frac of [0.08, 0.27, 0.46, 0.65, 0.84]) {
    const at = pointAt(track, Math.floor(track.count * frac));
    const row = [];
    for (const lane of [-58, -29, 0, 29, 58]) {
      row.push({ x: at.x - Math.sin(at.angle) * lane,
        y: at.y + Math.cos(at.angle) * lane, taken: 0 });
    }
    rows.push(row);
  }
  return rows;
}

export function boostPads(track) {
  return [0.17, 0.38, 0.58, 0.78, 0.94].map((frac) => {
    const at = pointAt(track, Math.floor(track.count * frac));
    return { x: at.x, y: at.y, angle: at.angle };
  });
}
