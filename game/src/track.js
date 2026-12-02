// Track geometry: a closed Catmull-Rom loop through the config's control
// points, sampled into a dense centreline. Everything the race needs —
// where a car is on the road, how far along the lap it is, where the start
// line sits — comes from this module.

import { BOOST_PAD_LENGTH, ROAD_HALF_WIDTH } from './config.js';
import { clamp } from './random.js';

const SAMPLE_STEP = 4;

/** One Catmull-Rom segment between p1 and p2, t in [0, 1). */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/**
 * Build a track from its config: a dense centreline with per-sample heading,
 * curvature and cumulative distance, the world bounds, two boost pads on the
 * longest straights, and scattered decor spots clear of the road.
 */
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  // Cumulative distance along the loop, and heading per sample. Snapshot
  // the raw points first: the loop below replaces each entry with an object,
  // and the last sample's neighbour is samples[0], already converted.
  const raw = samples.slice();
  let total = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy);
    samples[i] = { x: a[0], y: a[1], heading: Math.atan2(dy, dx), dist: total };
    total += d;
  }
  // Curvature: how sharply the heading turns over the next 40 units.
  for (let i = 0; i < samples.length; i += 1) {
    const ahead = samples[(i + 10) % samples.length];
    let dh = ahead.heading - samples[i].heading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    samples[i].curve = dh;
  }
  const track = {
    def,
    samples,
    length: total,
    halfWidth: ROAD_HALF_WIDTH,
    bounds: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
    boostPads: [],
    decor: [],
  };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of samples) {
    minX = Math.min(minX, s.x);
    minY = Math.min(minY, s.y);
    maxX = Math.max(maxX, s.x);
    maxY = Math.max(maxY, s.y);
  }
  track.bounds = {
    minX: minX - 220, minY: minY - 220, maxX: maxX + 220, maxY: maxY + 220,
  };
  track.boostPads = pickBoostPads(track);
  track.decor = scatterDecor(track);
  return track;
}

/** The two longest near-straight stretches get boost pads. */
function pickBoostPads(track) {
  const { samples, length } = track;
  const scored = [];
  for (let i = 0; i < samples.length; i += 20) {
    let curve = 0;
    for (let k = 0; k < 20; k += 1) curve += Math.abs(samples[(i + k) % samples.length].curve);
    scored.push({ index: i, curve });
  }
  scored.sort((a, b) => a.curve - b.curve);
  const pads = [];
  for (const cand of scored) {
    if (pads.length >= 2) break;
    const dist = cand.index === 0 ? 0 : samples[cand.index].dist;
    if (pads.some((p) => Math.abs(p.dist - dist) < length * 0.25 || Math.abs(p.dist - dist) > length * 0.75)) continue;
    pads.push({ dist, index: cand.index, length: BOOST_PAD_LENGTH });
  }
  return pads;
}

/** Decor spots (trees, cacti, crates) scattered off the road, kept clear of it. */
function scatterDecor(track) {
  const spots = [];
  let seed = 1234567 + track.def.points.length * 7919;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < 260; i += 1) {
    const x = track.bounds.minX + rand() * (track.bounds.maxX - track.bounds.minX);
    const y = track.bounds.minY + rand() * (track.bounds.maxY - track.bounds.minY);
    const near = nearestSample(track, x, y, 0);
    if (near.lateral > track.halfWidth + 46 && near.lateral < 900) {
      spots.push({ x, y, size: 10 + rand() * 22, kind: rand() });
    }
  }
  return spots;
}

/**
 * The centreline sample nearest (x, y), searching outward from `hintIndex`
 * (the caller's last answer) so a moving car costs almost nothing to locate.
 * Returns the sample, its index and the signed lateral offset (positive =
 * left of the driving direction).
 */
export function nearestSample(track, x, y, hintIndex) {
  const { samples } = track;
  const count = samples.length;
  let best = hintIndex >= 0 && hintIndex < count ? hintIndex : 0;
  let bestD = Infinity;
  const probe = (i) => {
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    return dx * dx + dy * dy;
  };
  // Walk both ways from the hint until the distance starts growing.
  let d = probe(best);
  bestD = d;
  for (let step = 1; step < 240; step += 1) {
    const i = (best + step) % count;
    const di = probe(i);
    if (di < bestD) {
      bestD = di;
      best = i;
    } else if (step > 8) break;
  }
  for (let step = 1; step < 240; step += 1) {
    const i = (best - step + count * 2) % count;
    const di = probe(i);
    if (di < bestD) {
      bestD = di;
      best = i;
    } else if (step > 8) break;
  }
  const s = samples[best];
  const dx = x - s.x;
  const dy = y - s.y;
  const lateral = -Math.sin(s.heading) * dx + Math.cos(s.heading) * dy;
  return { sample: s, index: best, lateral, distance: Math.sqrt(bestD) };
}

/** Progress along the lap in [0, length): sample distance plus the along-track remainder. */
export function progressAlong(track, x, y, hintIndex) {
  const near = nearestSample(track, x, y, hintIndex);
  const s = near.sample;
  const dx = x - s.x;
  const dy = y - s.y;
  const along = Math.cos(s.heading) * dx + Math.sin(s.heading) * dy;
  let progress = s.dist + clamp(along, -20, 20);
  if (progress < 0) progress += track.length;
  if (progress >= track.length) progress -= track.length;
  return { progress, near };
}

/** The start/finish line sits at centreline distance 0: the first sample. */
export function startPose(track, laneOffset) {
  const s = track.samples[0];
  const nx = -Math.sin(s.heading);
  const ny = Math.cos(s.heading);
  return {
    x: s.x + nx * laneOffset,
    y: s.y + ny * laneOffset,
    angle: s.heading,
  };
}

/** World point at a centreline distance, offset sideways by `lateral`. */
export function pointAt(track, dist, lateral) {
  let d = ((dist % track.length) + track.length) % track.length;
  let lo = 0;
  let hi = track.samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].dist <= d) lo = mid;
    else hi = mid - 1;
  }
  const s = track.samples[lo];
  return {
    x: s.x - Math.sin(s.heading) * lateral,
    y: s.y + Math.cos(s.heading) * lateral,
    heading: s.heading,
  };
}
