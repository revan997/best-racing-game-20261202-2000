// Screenshot staging: each named pose plays the real race forward from a
// fresh seeded race with the autopilot driving, then freezes it. Nothing is
// hand-placed except a rival nudged alongside for the duel; every pixel in a
// screenshot comes from the game's own code.

import { createRace, startRace, updateRace } from './race.js';
import { autopilotInput } from './cars.js';
import { lapProgress, trackPointAt } from './track.js';

const STEP = 1 / 60;

function freshRace(race) {
  const next = createRace(race.seed);
  for (const key of Object.keys(next)) race[key] = next[key];
  return race;
}

function drive(race, playerFactor, maxSteps, brave = false) {
  for (let i = 0; i < maxSteps; i++) {
    if (race.screen === 'finish') return true;
    const input = autopilotInput(race.player, race.track, { topSpeedFactor: playerFactor, brave });
    updateRace(race, input, STEP);
  }
  return race.screen === 'finish';
}

function anchorApex(race) {
  return lapProgress(208, 395, race.track);
}

/** Stage a pose. name is 'grid' | 'hairpin' | 'duel' | 'finish'; anything else is 'grid'. */
export function stageShot(name, race) {
  const shot = ['grid', 'hairpin', 'duel', 'finish'].includes(name) ? name : 'grid';
  freshRace(race);
  startRace(race);

  if (shot === 'grid') {
    // Countdown, all three red lights lit, cars on the grid.
    race.countdown = 2.5;
    race.camera = { x: 700, y: 754, zoom: 1.35 };
    return { screen: race.screen, best: race.bestLap };
  }

  if (shot === 'hairpin') {
    const apex = anchorApex(race);
    for (let i = 0; i < 20000; i++) {
      const input = autopilotInput(race.player, race.track, { topSpeedFactor: 1 });
      // Hold the handbrake through the Anchor Hairpin on lap 2: a real drift
      // with tyre marks and smoke, not just a fast corner.
      const inApproach = race.player.lap === 2
        && race.player.progress > apex - 200 && race.player.progress < apex + 40;
      if (inApproach && race.player.speed > 22) input.handbrake = true;
      updateRace(race, input, STEP);
      const inZone = race.player.lap === 2
        && race.player.progress > apex - 20 && race.player.progress < apex + 60;
      if (inZone && race.tireMarks.length > 10) {
        // Tight on the apex, not the whole west leg: the player car renders
        // 2.0x larger than v1 (zoom 1.0 -> 2.0) while the U-bend — both legs
        // and the apex — stays in frame around the drifting player. The pose
        // fires ~20 m before the apex, so the bend (y 270..520) fits inside
        // the 360 m-tall frame with margin top and bottom.
        race.camera = { x: race.player.x, y: race.player.y, zoom: 2.0 };
        return { screen: race.screen, best: race.bestLap };
      }
      if (race.screen === 'finish') break;
    }
    return { screen: race.screen, best: race.bestLap };
  }

  if (shot === 'duel') {
    const start = race.startProgress;
    for (let i = 0; i < 20000; i++) {
      const input = autopilotInput(race.player, race.track, { topSpeedFactor: 1 });
      updateRace(race, input, STEP);
      const onStraight = race.player.lap === 2
        && race.player.progress > start + 60 && race.player.progress < start + 700;
      if (onStraight && race.player.speed > 55) {
        // Nudge the nearest rival alongside for the side-by-side frame.
        let rival = null;
        let bestGap = Infinity;
        for (const car of race.cars) {
          if (car.isPlayer || car.finished) continue;
          const gap = Math.abs(car._race - race.player._race);
          if (gap < bestGap) {
            bestGap = gap;
            rival = car;
          }
        }
        if (rival) {
          const ahead = race.player.progress + 4;
          const tp = trackPointAt(ahead, race.track);
          const nx = -Math.sin(tp.angle);
          const ny = Math.cos(tp.angle);
          const side = race.player.y > tp.y ? -1 : 1;
          const target = {
            x: tp.x + nx * side * 13,
            y: tp.y + ny * side * 13,
          };
          rival.x = target.x;
          rival.y = target.y;
          rival.angle = tp.angle;
          const raw = lapProgress(rival.x, rival.y, race.track);
          rival._prevRaw = raw;
          rival._race = raw - race.startProgress + race.track.length * (rival.lap - 1);
          rival.progress = raw;
          rival.vx = Math.cos(tp.angle) * race.player.speed;
          rival.vy = Math.sin(tp.angle) * race.player.speed;
          rival.speed = race.player.speed;
        }
        race.camera.x = (race.player.x + (rival ? rival.x : race.player.x)) / 2;
        race.camera.y = (race.player.y + (rival ? rival.y : race.player.y)) / 2;
        // 1.35 -> 2.2: both duel cars render ~1.63x larger. The pose fires
        // ~60 m past the start line, so the checkered line stays in frame
        // left of the cars at this zoom.
        race.camera.zoom = 2.2;
        return { screen: race.screen, best: race.bestLap };
      }
      if (race.screen === 'finish') break;
    }
    return { screen: race.screen, best: race.bestLap };
  }

  // finish: run whole 3-lap races until the autopilot lands P2, so the
  // banner reads "FINISH — P2". Attempts are tried in order, deterministically
  // (seed 7: 0.96 and 0.98 both land P2; brave runs are the fallback).
  for (const attempt of [
    { f: 0.96 }, { f: 0.98 }, { f: 1.02 }, { f: 1.0 }, { f: 0.94 }, { f: 0.9 },
    { f: 1.0, brave: true }, { f: 0.96, brave: true },
  ]) {
    freshRace(race);
    startRace(race);
    if (drive(race, attempt.f, 18000, attempt.brave) && race.results && race.results.position === 2) {
      race.camera.x = race.player.x;
      race.camera.y = race.player.y;
      race.camera.zoom = 1.3;
      return { screen: race.screen, best: race.bestLap };
    }
  }
  // No factor landed P2: keep the last full race as-is rather than faking it.
  race.camera.x = race.player.x;
  race.camera.y = race.player.y;
  race.camera.zoom = 1.3;
  return { screen: race.screen, best: race.bestLap };
}
