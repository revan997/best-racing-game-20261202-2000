// The track: a closed Catmull-Rom loop through TRACK_POINTS, sampled into a
// dense polyline once at boot. Every query (point at a distance, nearest
// point, off-track test) works off that sampled line, so the racing line,
// the AI and the minimap all agree on one shape.

import { CONFIG, TRACK_POINTS } from './config.js';

const SAMPLES_PER_SEGMENT = 16;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function sampleLoop(points) {
  const n = points.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      samples.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  return samples;
}

/** Build the sampled track once. Returns the object every module queries. */
export function buildTrack() {
  const samples = sampleLoop(TRACK_POINTS);
  const cum = [0];
  for (let i = 1; i <= samples.length; i++) {
    const a = samples[i - 1];
    const b = samples[i % samples.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cum[samples.length];
  const track = {
    samples, cum, length,
    // Mutable race context, set by race.js each step so the AI in cars.js
    // can rubber-band against the player's progress.
    race: null,
  };
  return track;
}

/** Total lap length in metres, from the sampled centreline. */
export const TRACK_LENGTH = buildTrack().length;

function wrapDistance(d, length) {
  let v = d % length;
  if (v < 0) v += length;
  return v;
}

/** Centreline point + heading at an arc distance along the loop. */
export function trackPointAt(distance, track) {
  const len = track.length;
  const d = wrapDistance(distance, len);
  const cum = track.cum;
  const samples = track.samples;
  // Binary search for the segment holding d.
  let lo = 0;
  let hi = samples.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, samples.length - 1);
  const a = samples[i];
  const b = samples[(i + 1) % samples.length];
  const segLen = cum[i + 1] - cum[i] || 1;
  const t = Math.min(1, Math.max(0, (d - cum[i]) / segLen));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: Math.atan2(b.y - a.y, b.x - a.x),
  };
}

/** Nearest centreline sample to (x, y): arc distance and signed lateral offset. */
export function nearestTrackDistance(x, y, track) {
  const samples = track.samples;
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < samples.length; i++) {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const a = samples[best];
  const b = samples[(best + 1) % samples.length];
  const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // Lateral offset: cross product of segment direction with (point - a).
  const lateral = ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) / segLen;
  return { distance: track.cum[best], lateral, index: best };
}

/** Arc distance of the centreline point nearest (x, y). */
export function lapProgress(x, y, track) {
  return nearestTrackDistance(x, y, track).distance;
}

/** True when (x, y) is off the asphalt (past the half-width). */
export function isOffTrack(x, y, track) {
  return Math.abs(nearestTrackDistance(x, y, track).lateral) > CONFIG.TRACK.width / 2;
}
