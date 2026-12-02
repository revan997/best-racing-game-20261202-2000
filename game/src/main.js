// Boot and the one loop: input is read every frame, the race advances in
// fixed 1/60 s steps, and the renderer paints what is there. The game moves
// between four screens: title, countdown, race and finish.
//
// ?seed=N fixes the random stream. ?shot=grid|hairpin|duel|finish (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { STEP } from './config.js';
import { createRace, startRace, updateRace, EVENT_LAP, EVENT_FINISH } from './race.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawGame } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

/**
 * Start the game on a canvas. Returns the race (and a stop handle) so a
 * host page — or a test — can drive it. When the page carries ?shot=, the
 * staged scene is painted instead of the live loop.
 */
export function startGame(canvas, seed = 7) {
  const ctx = canvas.getContext('2d');
  const race = createRace(seed);
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const audio = createAudio();
  let stopped = false;

  function paint() {
    drawGame(ctx, race, { width: 1280, height: 720 });
  }

  if (shot) {
    const scene = stageShot(shot, race);
    void scene;
    let painted = 0;
    const paintTwice = () => {
      if (stopped) return;
      paint();
      painted += 1;
      if (painted < 2) requestAnimationFrame(paintTwice);
      else window.__shotReady = true;
    };
    requestAnimationFrame(paintTwice);
    return { race, stop() { stopped = true; } };
  }

  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  const status = document.getElementById('status');
  const announce = (msg) => { if (status) status.textContent = msg; };

  function beginRace() {
    startRace(race);
    audio.unlock();
    accumulator = 0;
    announce('Lights out. Go!');
  }

  let skidTick = 0;
  function step() {
    const { events } = updateRace(race, input, STEP);
    if (events.includes(EVENT_LAP)) {
      audio.chime();
      announce(`Lap ${race.lap} of 3.`);
    }
    if (events.includes(EVENT_FINISH)) {
      audio.fanfare();
      announce(`Finished P${race.results.position}. Score ${race.results.score}.`);
    }
    // Skid sound at most every 12 steps while drifting (no randomness: a counter).
    if (race.player.drifting && ++skidTick % 12 === 0) audio.skid();
  }

  function frame(now) {
    if (stopped) return;
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    // One-shot actions: restart and menu clicks.
    if (input.consumeRestart() && (race.screen === 'race' || race.screen === 'finish' || race.screen === 'countdown')) {
      beginRace();
    }
    const click = input.consumeClick();
    if (click) {
      audio.unlock();
      if (race.screen === 'title' && click.y > 470 && click.y < 534 && Math.abs(click.x - 640) < 130) beginRace();
      else if (race.screen === 'finish' && click.y > 440 && click.y < 504 && Math.abs(click.x - 640) < 150) beginRace();
    }
    if (input._confirm && (race.screen === 'title' || race.screen === 'finish')) {
      // Space/Enter also starts, but only from the menu screens.
      if (input._confirm) {
        input._confirm = false;
        beginRace();
      }
    } else {
      input._confirm = false;
    }

    if (race.screen === 'title') {
      // Idle attract mode: slow camera drift over the grid.
      race.camera.x = 700 + Math.sin(now / 9000) * 60;
      race.camera.y = 754 + Math.cos(now / 12000) * 30;
    } else if (!input.paused) {
      while (accumulator >= STEP && (race.screen === 'countdown' || race.screen === 'race')) {
        step();
        accumulator -= STEP;
      }
      if (race.screen === 'countdown' || race.screen === 'race') {
        audio.engine(Math.min(1, race.player.speed / 62));
      }
    } else {
      accumulator = 0;
    }
    race.paused = input.paused && race.screen === 'race';
    paint();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && race.screen === 'race') input.paused = true;
  });

  announce('Coral Coast GP. Press Space or click Start Race.');
  requestAnimationFrame(frame);
  return { race, stop() { stopped = true; } };
}

// Auto-boot when loaded as the page's module.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const canvas = document.getElementById('game');
  const params = new URLSearchParams(window.location.search);
  const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
  const seed = Number.isInteger(seedParam) ? seedParam : 7;
  if (canvas) {
    canvas.width = 1280;
    canvas.height = 720;
    startGame(canvas, seed);
  }
}
