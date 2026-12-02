// The race: grid, countdown lights, laps, positions, finish and score.
// One fixed step advances every car, the clock, the camera and the
// particles; the renderer only ever paints this state.

import {
  CONFIG, CAR_DEFS, GRID_ORDER, START_LINE,
  POSITION_POINTS, BEST_LAP_BONUS, BEST_LAP_BONUS_MAX,
} from './config.js';
import { buildTrack, lapProgress } from './track.js';
import { createCar, updateCar, CAR_SIZE } from './cars.js';
import { createSeededRandom } from './random.js';

export const EVENT_LAP = 'lap';
export const EVENT_FINISH = 'finish';

/** Fresh race in title state: cars on the grid, clock at zero. */
export function createRace(seed) {
  const track = buildTrack();
  const cars = GRID_ORDER.map((defIdx, slot) => createCar(CAR_DEFS[defIdx], defIdx === 0, slot));
  const player = cars.find((c) => c.isPlayer);
  const race = {
    seed, screen: 'title', countdown: CONFIG.RACE.countdownSeconds,
    cars, player, lap: 1, totalLaps: CONFIG.RACE.laps,
    positions: [...cars], time: 0, lapStart: 0, lapTimes: [],
    bestLap: null, finished: false, paused: false,
    results: null, tireMarks: [], particles: [],
    camera: { x: START_LINE.x, y: START_LINE.y, zoom: 1.05 },
    track, rng: createSeededRandom(seed),
  };
  placeOnGrid(race);
  return race;
}

/** Put every car on its grid slot and zero its race progress. */
function placeOnGrid(race) {
  const startProgress = lapProgress(START_LINE.x, START_LINE.y, race.track);
  race.startProgress = startProgress;
  for (const car of race.cars) {
    const raw = lapProgress(car.x, car.y, race.track);
    car._prevRaw = raw;
    car._race = raw - startProgress;
    car.progress = raw;
    car.lap = 1;
    car.finished = false;
    car.finishTime = 0;
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
  }
  race.positions = [...race.cars].sort((a, b) => b._race - a._race);
  race.positions.forEach((c, i) => { c.position = i + 1; });
}

/** Grid + lights: the race is live once the countdown hits zero. */
export function startRace(race) {
  placeOnGrid(race);
  race.screen = 'countdown';
  race.countdown = CONFIG.RACE.countdownSeconds;
  race.time = 0;
  race.lapStart = 0;
  race.lap = 1;
  race.lapTimes = [];
  race.bestLap = null;
  race.finished = false;
  race.results = null;
  race.tireMarks = [];
  race.particles = [];
}

function scoreFor(position, bestLap) {
  const base = POSITION_POINTS[position - 1] ?? 8;
  const bonus = bestLap !== null && bestLap < BEST_LAP_BONUS_MAX ? BEST_LAP_BONUS : 0;
  return base + bonus;
}

/** One fixed step. `input` drives the player; rivals steer themselves. */
export function updateRace(race, input, dt) {
  const events = [];
  if (race.screen === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.screen = 'race';
      race.time = 0;
      race.lapStart = 0;
    }
    return { events };
  }
  if (race.screen !== 'race') return { events };

  race.time += dt;
  race.track.race = { playerProgress: race.player._race, cars: race.cars };

  for (const car of race.cars) {
    if (car.finished) continue;
    const wasLap = car.lap;
    updateCar(car, car.isPlayer ? input : null, dt, race.track);
    const lapsDone = Math.max(0, Math.floor(car._race / race.track.length));
    car.lap = Math.min(CONFIG.RACE.laps, lapsDone + 1);
    if (car.isPlayer && lapsDone + 1 > wasLap && lapsDone >= 1 && lapsDone <= CONFIG.RACE.laps) {
      const lapTime = race.time - race.lapStart;
      race.lapTimes.push(lapTime);
      if (race.bestLap === null || lapTime < race.bestLap) race.bestLap = lapTime;
      race.lapStart = race.time;
      race.lap = car.lap;
      events.push(EVENT_LAP);
    }
    if (!car.finished && car._race >= CONFIG.RACE.laps * race.track.length) {
      car.finished = true;
      car.finishTime = race.time;
      if (car.isPlayer) {
        race.finished = true;
        events.push(EVENT_FINISH);
      }
    }
    // Tyre marks while drifting: one segment per step from the rear axle.
    if (car.drifting) {
      const bx = car.x - Math.cos(car.angle) * CAR_SIZE.length * 0.42;
      const by = car.y - Math.sin(car.angle) * CAR_SIZE.length * 0.42;
      const px = -Math.sin(car.angle);
      const py = Math.cos(car.angle);
      for (const side of [-1, 1]) {
        race.tireMarks.push({
          x1: bx + px * side * 3.4, y1: by + py * side * 3.4,
          x2: bx + px * side * 3.4 - car.vx * dt, y2: by + py * side * 3.4 - car.vy * dt,
          t: 0,
        });
      }
      if (race.tireMarks.length > 700) race.tireMarks.splice(0, race.tireMarks.length - 700);
      // Drift smoke.
      race.particles.push({
        x: bx, y: by, vx: (race.rng() - 0.5) * 6, vy: -4 - race.rng() * 4,
        life: 0, maxLife: 0.7, kind: 'smoke', size: 5 + race.rng() * 5,
      });
    }
    // Wall scrape sparks.
    if (car._scrape > 0.2 && race.rng() < 0.6) {
      race.particles.push({
        x: car.x, y: car.y, vx: (race.rng() - 0.5) * 40, vy: (race.rng() - 0.5) * 40,
        life: 0, maxLife: 0.3, kind: 'spark', size: 2,
      });
    }
  }

  // Car-car contact: push apart, bleed a little speed each.
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      const a = race.cars[i];
      const b = race.cars[j];
      if (a.finished && b.finished) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_SIZE.length * 0.85;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.vx *= 0.985; a.vy *= 0.985;
        b.vx *= 0.985; b.vy *= 0.985;
      }
    }
  }

  // Positions: finished cars by finish time, the rest by race progress.
  race.positions = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b._race - a._race;
  });
  race.positions.forEach((c, i) => { c.position = i + 1; });
  race.lap = Math.min(CONFIG.RACE.laps, race.player.lap);

  // Particles age out; tyre marks fade after a while.
  race.particles = race.particles.filter((p) => {
    p.life += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    return p.life < p.maxLife;
  });
  for (const m of race.tireMarks) m.t += dt;
  if (race.tireMarks.length > 0 && race.tireMarks[0].t > 14) {
    race.tireMarks = race.tireMarks.filter((m) => m.t <= 14);
  }

  // Camera follows the player and pulls back as speed rises.
  const p = race.player;
  const targetZoom = Math.max(1.45, 2.05 - p.speed * 0.008);
  race.camera.zoom += (targetZoom - race.camera.zoom) * Math.min(1, dt * 3);
  race.camera.x += (p.x - race.camera.x) * Math.min(1, dt * 5);
  race.camera.y += (p.y - race.camera.y) * Math.min(1, dt * 5);

  // Player finished: results screen, score, confetti.
  if (race.finished && !race.results) {
    const position = race.player.position;
    race.results = {
      position,
      totalTime: race.player.finishTime,
      bestLap: race.bestLap,
      score: scoreFor(position, race.bestLap),
    };
    race.screen = 'finish';
    for (let i = 0; i < 160; i++) {
      race.particles.push({
        x: race.player.x + (race.rng() - 0.5) * 260,
        y: race.player.y + (race.rng() - 0.5) * 160,
        vx: (race.rng() - 0.5) * 30, vy: 10 + race.rng() * 30,
        life: 0, maxLife: 1.6 + race.rng(), kind: 'confetti',
        size: 3 + race.rng() * 4,
        color: ['#ff5a4e', '#ffd34d', '#7ed321', '#2f7fe0', '#8b5cf6'][i % 5],
      });
    }
  }
  return { events };
}
