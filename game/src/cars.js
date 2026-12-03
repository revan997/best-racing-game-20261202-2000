// Cars: one object per driver, player physics and the AI that steers the
// rivals. The model is arcade, not a simulator: a velocity vector, forward
// engine force, steering that bites harder the faster you go, and lateral
// grip that bleeds away when you pull the handbrake (drift) or leave the
// asphalt — so braking early into a corner is genuinely faster.

import { CONFIG, CAR_DEFS, START_LINE } from './config.js';
import { lapProgress, nearestTrackDistance, trackPointAt } from './track.js';

export { CAR_DEFS } from './config.js';

/** Car length/width in metres (stylised: bigger than real life so the cars read). */
export const CAR_SIZE = { length: 22, width: 11 };

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Build a car on the grid. gridSlot 0 is the front row. */
export function createCar(def, isPlayer, gridSlot) {
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2;
  const x = START_LINE.x - 34 - row * 38;
  const y = START_LINE.y + (col === 0 ? -11 : 11);
  return {
    def, isPlayer,
    x, y, angle: START_LINE.angle,
    vx: 0, vy: 0, speed: 0,
    progress: 0, lap: 1, position: gridSlot + 1,
    offTrack: false, drifting: false, finished: false, finishTime: 0,
    // Race bookkeeping (not part of the drawn state).
    _race: 0, _prevRaw: 0, _sample: 0, _scrape: 0,
  };
}

/**
 * The racing line driver: steer at a point ahead on the centreline, brake
 * when the corner ahead is tighter than the current speed allows, drift the
 * handbrake into hairpins. Used by the AI and by the screenshot autopilot.
 */
export function autopilotInput(car, track, opts = {}) {
  const topFactor = opts.topSpeedFactor ?? 1;
  const skill = car.def.skill;
  const lookahead = 20 + Math.max(0, car.speed) * 0.85;
  const target = trackPointAt(car.progress + lookahead, track);
  // Overtaking: if a rival is right ahead on the racing line, step off it
  // to the clear side instead of sitting behind them and braking.
  const others = track.race?.cars;
  if (others && car.speed > 18) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;
    for (const other of others) {
      if (other === car || other.finished) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const fwd = dx * fx + dy * fy;
      const lat = dx * rx + dy * ry;
      if (fwd > 4 && fwd < 34 && Math.abs(lat) < 13) {
        const side = lat >= 0 ? -1 : 1;
        target.x += rx * side * 15;
        target.y += ry * side * 15;
        break;
      }
    }
  }
  const desired = Math.atan2(target.y - car.y, target.x - car.x);
  const steerErr = wrapAngle(desired - car.angle);
  const left = steerErr < -0.02;
  const right = steerErr > 0.02;

  // How much the road turns in the next stretch decides the safe speed.
  // `brave` (screenshot finish drive) carries a little more speed through corners.
  const a1 = trackPointAt(car.progress + 26, track).angle;
  const a2 = trackPointAt(car.progress + 78, track).angle;
  const turn = Math.abs(wrapAngle(a2 - a1));
  const hairpin = turn > 0.55;
  const brave = opts.brave ? 1.07 : 1;
  const safeSpeed = hairpin ? 28 * brave : turn > 0.3 ? 38 * brave : turn > 0.14 ? 48 * brave : 62;
  const top = car.def.topSpeed * (0.94 + 0.06 * skill) * topFactor;
  const want = Math.min(safeSpeed, top);
  const up = car.speed < want;
  const down = car.speed > want + 2;
  const handbrake = hairpin && car.speed > 30 && (opts.drift ?? true);
  return { up, down, left, right, handbrake };
}

/** One fixed step of driving for one car. AI cars steer themselves. */
export function updateCar(car, input, dt, track) {
  const cfg = CONFIG.CAR;
  if (!car.isPlayer) {
    // Rubber-banding: a rival far ahead of the player loses pace, one far
    // behind gains it, so the field stays close for a whole race.
    let factor = 1;
    const ctx = track.race;
    if (ctx && ctx.playerProgress !== undefined && !car.finished) {
      const gap = car._race - ctx.playerProgress;
      if (gap > 160) factor = 1 - CONFIG.RACE.rubberBand;
      else if (gap < -160) factor = 1 + CONFIG.RACE.rubberBand * 0.6;
    }
    input = autopilotInput(car, track, { topSpeedFactor: factor });
  }
  const prev = car._prevRaw;

  // --- longitudinal: engine, brake, reverse -------------------------------
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let vF = car.vx * fx + car.vy * fy;
  if (input.up) vF += cfg.accel * dt;
  if (input.down) vF -= (vF > 1 ? cfg.brake : cfg.reverse) * dt;
  if (!input.up && !input.down) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 6 * dt);

  // --- steering: bites with speed, sharper while drifting ------------------
  const steerIn = (input.left ? -1 : 0) + (input.right ? 1 : 0);
  const speedFactor = Math.min(1, Math.max(-0.4, vF / 14));
  const steerBoost = input.handbrake ? 1.45 : 1;
  car.angle += steerIn * cfg.steer * speedFactor * steerBoost * dt;

  // --- lateral grip: drift and runoff both let the tail step out -----------
  const rx = -Math.sin(car.angle);
  const ry = Math.cos(car.angle);
  let vL = car.vx * rx + car.vy * ry;
  const grip = input.handbrake ? cfg.driftGrip : car.offTrack ? cfg.offTrackGrip : cfg.grip;
  vL *= Math.exp(-grip * dt);

  // --- top speed, off-track drag -------------------------------------------
  const top = car.def.topSpeed * (car.isPlayer ? 1 : 0.94 + 0.06 * car.def.skill);
  if (vF > top) vF = top;
  if (vF < -cfg.reverse * 0.55) vF = -cfg.reverse * 0.55;
  if (car.offTrack && vF > top * 0.55) vF -= (vF - top * 0.55) * 1.6 * dt;

  car.vx = fx * vF + rx * vL;
  car.vy = fy * vF + ry * vL;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  car.drifting = !!input.handbrake && Math.abs(vL) > 2.5 && car.speed > 12;

  // --- track position, runoff, tyre-wall scrape ----------------------------
  const near = nearestTrackDistance(car.x, car.y, track);
  const half = CONFIG.TRACK.width / 2;
  car.offTrack = Math.abs(near.lateral) > half;
  if (Math.abs(near.lateral) > half + 16) {
    // Tyre wall: shove the car back inside, bleed speed, spark.
    const p = trackPointAt(near.distance, track);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    const over = Math.abs(near.lateral) - (half + 16);
    const sign = near.lateral > 0 ? 1 : -1;
    car.x -= nx * sign * over;
    car.y -= ny * sign * over;
    car.vx *= 0.82;
    car.vy *= 0.82;
    car.speed *= 0.82;
    car._scrape = 0.25;
  } else if (car._scrape > 0) {
    car._scrape -= dt;
  }

  // --- progress along the loop, unwrapped across the start line ------------
  const raw = near.distance;
  let delta = raw - prev;
  if (delta > track.length / 2) delta -= track.length;
  if (delta < -track.length / 2) delta += track.length;
  car._race += delta;
  car._prevRaw = raw;
  car.progress = raw;
  car._sample = near.index;
}
