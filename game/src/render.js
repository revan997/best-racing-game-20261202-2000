// The renderer: paints the race state onto a 1280x720 canvas. World space
// is metres; the camera centres on the player and the HUD is drawn in screen
// space, off the road, with text big enough to read at 768x480.

import { CONFIG, FONT, PALETTE, TRACK_POINTS, BEST_LAP_BONUS, BEST_LAP_BONUS_MAX } from './config.js';
import { trackPointAt } from './track.js';
import { CAR_SIZE } from './cars.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';

const W = 1280;
const H = 720;

// Decorations, placed once from fixed coordinates (no randomness at draw time).
const PALMS = [
  [760, 815], [980, 820], [1220, 815], [560, 810], [1380, 818], [420, 805],
  [300, 700], [1500, 700], [1300, 90], [700, 70], [1050, 80], [180, 500],
  [1520, 420], [330, 120], [1450, 250], [90, 812], [900, 822], [1150, 814],
];
const TYRE_STACKS = [
  [1310, 620], [1330, 520], [1180, 250], [1120, 210], [180, 320],
  [170, 470], [300, 600], [1290, 730], [400, 180], [1180, 90],
];

function fmtTime(t) {
  if (t === null || t === undefined || !isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtGap(seconds) {
  if (!isFinite(seconds)) return '';
  return `+${seconds.toFixed(2)}s`;
}

function worldToScreen(ctx, race, x, y) {
  const cam = race.camera;
  return {
    x: (x - cam.x) * cam.zoom + W / 2,
    y: (y - cam.y) * cam.zoom + H / 2,
  };
}

function drawPalm(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(2 * s, -14 * s);
  ctx.stroke();
  ctx.fillStyle = '#2e8b3a';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(2 * s + Math.cos(a) * 7 * s, -14 * s + Math.sin(a) * 5 * s, 9 * s, 3.5 * s, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#6b4a1f';
  ctx.beginPath();
  ctx.arc(2 * s, -12 * s, 2.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCar(ctx, car, zoom) {
  const s = zoom;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const L = CAR_SIZE.length;
  const Wid = CAR_SIZE.width;
  const color = car.def.color;
  const dark = '#1c1f24';
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 2, L * 0.55, Wid * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();

  if (car.def.silhouette === 'openwheel') {
    // Open-wheeler: slim body, exposed wheels, front + rear wings.
    ctx.fillStyle = dark;
    for (const [wx, wy] of [[-L * 0.32, -Wid * 0.52], [-L * 0.32, Wid * 0.52], [L * 0.34, -Wid * 0.52], [L * 0.34, Wid * 0.52]]) {
      ctx.fillRect(wx - 2.4, wy - 1.8, 4.8, 3.6);
    }
    ctx.fillStyle = color;
    ctx.fillRect(-L * 0.5, -Wid * 0.2, L, Wid * 0.4);
    ctx.beginPath();
    ctx.moveTo(L * 0.5, -Wid * 0.18);
    ctx.lineTo(L * 0.62, 0);
    ctx.lineTo(L * 0.5, Wid * 0.18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#22262b';
    ctx.fillRect(-L * 0.52, -Wid * 0.42, 2.2, Wid * 0.84);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(-L * 0.1, -Wid * 0.14, L * 0.22, Wid * 0.28);
  } else if (car.def.silhouette === 'f1') {
    ctx.fillStyle = dark;
    for (const [wx, wy] of [[-L * 0.3, -Wid * 0.55], [-L * 0.3, Wid * 0.55], [L * 0.36, -Wid * 0.55], [L * 0.36, Wid * 0.55]]) {
      ctx.fillRect(wx - 2.2, wy - 1.7, 4.4, 3.4);
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-L * 0.48, -Wid * 0.2);
    ctx.lineTo(L * 0.42, -Wid * 0.14);
    ctx.lineTo(L * 0.58, 0);
    ctx.lineTo(L * 0.42, Wid * 0.14);
    ctx.lineTo(-L * 0.48, Wid * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#22262b';
    ctx.fillRect(-L * 0.55, -Wid * 0.5, 2.4, Wid);
    ctx.fillRect(L * 0.42, -Wid * 0.32, 2.4, Wid * 0.64);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(L * 0.08, 0, 2.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (car.def.silhouette === 'pickup') {
    ctx.fillStyle = dark;
    for (const [wx, wy] of [[-L * 0.3, -Wid * 0.5], [-L * 0.3, Wid * 0.5], [L * 0.34, -Wid * 0.5], [L * 0.34, Wid * 0.5]]) {
      ctx.fillRect(wx - 2.4, wy - 1.8, 4.8, 3.6);
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-L * 0.5, -Wid * 0.48, L, Wid * 0.96, 2);
    ctx.fill();
    ctx.fillStyle = '#22262b';
    ctx.fillRect(-L * 0.48, -Wid * 0.38, L * 0.34, Wid * 0.76);
    ctx.fillStyle = '#bfe3ff';
    ctx.fillRect(L * 0.02, -Wid * 0.36, L * 0.2, Wid * 0.72);
  } else {
    // Coupe / hatch / GT: one rounded body, different roofs and noses.
    const nose = car.def.silhouette === 'gt' ? 0.62 : car.def.silhouette === 'hatch' ? 0.5 : 0.56;
    ctx.fillStyle = dark;
    for (const [wx, wy] of [[-L * 0.3, -Wid * 0.52], [-L * 0.3, Wid * 0.52], [L * 0.34, -Wid * 0.52], [L * 0.34, Wid * 0.52]]) {
      ctx.fillRect(wx - 2.4, wy - 1.8, 4.8, 3.6);
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-L * 0.5, -Wid * 0.3);
    ctx.lineTo(L * 0.34, -Wid * 0.48);
    ctx.lineTo(L * nose, 0);
    ctx.lineTo(L * 0.34, Wid * 0.48);
    ctx.lineTo(-L * 0.5, Wid * 0.3);
    ctx.quadraticCurveTo(-L * 0.56, 0, -L * 0.5, -Wid * 0.3);
    ctx.fill();
    ctx.fillStyle = '#22262b';
    ctx.beginPath();
    ctx.roundRect(-L * 0.12, -Wid * 0.34, L * 0.3, Wid * 0.68, 2);
    ctx.fill();
    ctx.fillStyle = '#bfe3ff';
    ctx.beginPath();
    ctx.roundRect(-L * 0.08, -Wid * 0.28, L * 0.22, Wid * 0.56, 2);
    ctx.fill();
  }
  // Player marker: white ring + name tag, so the eye finds Comet at once.
  if (car.isPlayer) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4 / s;
    ctx.beginPath();
    ctx.arc(0, 0, L * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(-car.angle);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(13, 16 / s)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('YOU', 0, -Wid * 0.95);
  }
  ctx.restore();
}

function drawTrack(ctx, race) {
  const track = race.track;
  const pts = track.samples;
  const half = CONFIG.TRACK.width / 2;
  const kerb = CONFIG.TRACK.kerb;

  // Kerb band: red/white dashes along both edges.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.strokeStyle = PALETTE.kerbRed;
    ctx.lineWidth = half * 2 + kerb * 2;
    ctx.setLineDash([26, 26]);
    ctx.beginPath();
    pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = PALETTE.kerbWhite;
    ctx.setLineDash([26, 26]);
    ctx.lineDashOffset = 26;
    ctx.stroke();
  }
  ctx.setLineDash([]);
  // Asphalt.
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.lineWidth = half * 2;
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.closePath();
  ctx.stroke();
  // Edge lines + centre dashes.
  ctx.strokeStyle = PALETTE.asphaltEdge;
  ctx.lineWidth = 1.2;
  ctx.setLineDash([18, 22]);
  ctx.beginPath();
  pts.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish checkered line across the straight.
  const sl = trackPointAt(race.startProgress, track);
  ctx.save();
  ctx.translate(sl.x, sl.y);
  ctx.rotate(sl.angle);
  const rows = 2;
  const cols = 8;
  const cw = (half * 2) / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(-3 + r * 3, -half + c * cw, 3, cw);
    }
  }
  ctx.restore();
}

function drawWorld(ctx, race) {
  const cam = race.camera;
  const view = {
    x0: cam.x - W / 2 / cam.zoom - 60,
    y0: cam.y - H / 2 / cam.zoom - 60,
    x1: cam.x + W / 2 / cam.zoom + 60,
    y1: cam.y + H / 2 / cam.zoom + 60,
  };
  // Grass everywhere, then sand, then sea along the south edge.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
  ctx.fillStyle = PALETTE.sand;
  ctx.fillRect(view.x0, 776, view.x1 - view.x0, 60);
  ctx.fillStyle = PALETTE.sea;
  ctx.fillRect(view.x0, 836, view.x1 - view.x0, view.y1 - 836 + 60);
  // Wave lines in the sea.
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  for (let wy = 860; wy < view.y1 + 60; wy += 34) {
    ctx.beginPath();
    for (let wx = view.x0; wx < view.x1; wx += 46) {
      const yo = Math.sin((wx + wy) * 0.05) * 4;
      if (wx === view.x0) ctx.moveTo(wx, wy + yo);
      else ctx.lineTo(wx, wy + yo);
    }
    ctx.stroke();
  }
  // Grandstands north of the start straight.
  ctx.fillStyle = '#5b6470';
  ctx.fillRect(480, 668, 460, 26);
  ctx.fillStyle = '#7c8794';
  for (let gx = 490; gx < 930; gx += 18) ctx.fillRect(gx, 672, 12, 18);
  // Boats moored off the beach (fixed positions).
  for (const [bx, by] of [[980, 880], [1150, 920], [700, 905]]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(bx - 12, by);
    ctx.lineTo(bx + 12, by);
    ctx.lineTo(bx, by + 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff5a4e';
    ctx.fillRect(bx - 1, by - 12, 2, 12);
  }
  ctx.fillStyle = '#2f7fe0';
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('CORAL COAST GRANDSTAND', 710, 712);

  drawTrack(ctx, race);

  // Tyre stacks at the hairpins.
  for (const [tx, ty] of TYRE_STACKS) {
    ctx.fillStyle = '#1c1f24';
    ctx.beginPath();
    ctx.arc(tx, ty, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // Palms.
  for (const [px, py] of PALMS) drawPalm(ctx, px, py, 1);

  // Tyre marks.
  ctx.strokeStyle = 'rgba(20,20,24,0.55)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const m of race.tireMarks) {
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
  }
  ctx.stroke();

  // Cars, sorted so the player draws last (on top).
  const sorted = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of sorted) drawCar(ctx, car, cam.zoom);

  // Particles: smoke, sparks, confetti.
  for (const p of race.particles) {
    const a = 1 - p.life / p.maxLife;
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(210,210,210,${0.5 * a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + p.life), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.strokeStyle = `rgba(255,210,60,${a})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else {
      ctx.fillStyle = p.color || '#ffd34d';
      ctx.globalAlpha = a;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.6);
      ctx.globalAlpha = 1;
    }
  }

  // Speed lines at 200+ km/h: streaks past the camera edges only (never
  // across the middle of the frame, where they read as scratches).
  const kmh = race.player.speed * 3.6;
  if (race.screen === 'race' && kmh > 200) {
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    const n = Math.min(6, Math.floor((kmh - 200) / 5));
    const vw = Math.max(1, view.x1 - view.x0);
    const vh = Math.max(1, view.y1 - view.y0);
    for (let i = 0; i < n; i++) {
      const left = i % 2 === 0;
      const sx = left ? view.x0 + 8 + ((i * 37) % 46) : view.x1 - 8 - ((i * 41) % 46);
      const sy = view.y0 + ((i * 113 + 30) % vh);
      const len = 24 + (i % 3) * 8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (left ? len : -len), sy + len * 0.2);
      ctx.stroke();
    }
  }
}

function drawHUD(ctx, race) {
  const p = race.player;
  const kmh = Math.round(p.speed * 3.6);
  const ahead = race.positions[0] === p ? null : race.positions[p.position - 2];
  const gap = ahead ? Math.max(0, (ahead._race - p._race) / Math.max(1, Math.abs(ahead.speed))) : 0;

  // Top bar.
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, W, 66);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 66.5);
  ctx.lineTo(W, 66.5);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const cell = (x, label, value, valueColor) => {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(label, x, 22);
    ctx.fillStyle = valueColor || PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(value, x, 56);
  };
  cell(24, 'LAP', `${Math.min(race.lap, 3)}/3`, PALETTE.gold);
  cell(170, 'POS', `${p.position}/6`, p.position <= 2 ? '#7ed321' : PALETTE.text);
  cell(310, 'SPEED', `${kmh}`, kmh > 195 ? '#ffd34d' : PALETTE.text);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText('km/h', 310 + ctx.measureText(`${kmh}`).width + 34, 56);
  cell(520, 'TIME', fmtTime(race.time));
  cell(720, 'BEST LAP', fmtTime(race.bestLap));
  const gapText = race.screen === 'race' && ahead ? `GAP ${fmtGap(gap)}` : race.screen === 'race' ? 'LEADER' : 'CORAL COAST GP';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 26px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(gapText, W - 24, 46);
  ctx.textAlign = 'left';

  // Minimap, bottom right: the whole loop with a dot per car.
  const mw = 220;
  const mh = 132;
  const mx = W - mw - 18;
  const my = H - mh - 18;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(mx, my, mw, mh, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  const xs = TRACK_POINTS.map((pt) => pt.x);
  const ys = TRACK_POINTS.map((pt) => pt.y);
  const minX = Math.min(...xs) - 40;
  const maxX = Math.max(...xs) + 40;
  const minY = Math.min(...ys) - 40;
  const maxY = Math.max(...ys) + 40;
  const sx = mw / (maxX - minX);
  const sy = mh / (maxY - minY);
  const s = Math.min(sx, sy);
  const ox = mx + (mw - (maxX - minX) * s) / 2;
  const oy = my + (mh - (maxY - minY) * s) / 2;
  const map = (x, y) => ({ x: ox + (x - minX) * s, y: oy + (y - minY) * s });
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  TRACK_POINTS.forEach((pt, i) => {
    const m = map(pt.x, pt.y);
    if (i === 0) ctx.moveTo(m.x, m.y);
    else ctx.lineTo(m.x, m.y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    const m = map(car.x, car.y);
    ctx.fillStyle = car.isPlayer ? '#ff5a4e' : '#ffffff';
    ctx.beginPath();
    ctx.arc(m.x, m.y, car.isPlayer ? 6 : 4, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `bold 12px ${FONT}`;
  ctx.fillText('CORAL COAST', mx + 10, my + 16);
}

function drawLights(ctx, race) {
  // Start gantry: three red lights, then GO.
  const cx = W / 2;
  const cy = 150;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(cx - 150, cy - 46, 300, 92, 12);
  ctx.fill();
  const lit = race.screen === 'countdown'
    ? (race.countdown > 2 ? 3 : race.countdown > 1 ? 2 : race.countdown > 0 ? 1 : 0)
    : 0;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lit ? '#ff2e1f' : '#4a1512';
    ctx.beginPath();
    ctx.arc(cx - 90 + i * 90, cy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (race.screen === 'countdown') {
    const n = Math.ceil(race.countdown);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 64px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(n > 0 ? String(n) : 'GO!', cx, cy + 150);
    ctx.textAlign = 'left';
  }
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 76px ${FONT}`;
  ctx.fillText('CORAL COAST GP', W / 2, 190);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText('3 LAPS  •  6 CARS  •  ONE COASTAL LOOP', W / 2, 232);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `22px ${FONT}`;
  ctx.fillText('You are Comet, the coral-red open-wheeler. Beat five rivals around', W / 2, 300);
  ctx.fillText('the Anchor Hairpin, the Reef Esses and the Palm Sweep.', W / 2, 330);
  // Lineup chips.
  const defs = race.cars.map((c) => c.def);
  const cw = 150;
  const x0 = W / 2 - (defs.length * cw) / 2;
  defs.forEach((def, i) => {
    const x = x0 + i * cw;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x + 8, 372, cw - 16, 62, 10);
    ctx.fill();
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(x + cw / 2, 392, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(def.name, x + cw / 2, 420);
  });
  // Start button.
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 130, 470, 260, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText('START RACE', W / 2, 512);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `18px ${FONT}`;
  ctx.fillText('Arrows / WASD drive  •  Space handbrake  •  R restart  •  P pause', W / 2, 580);
  ctx.fillText('Brake early, drift the hairpins, mind the tyre walls.', W / 2, 608);
  ctx.textAlign = 'left';
}

function drawFinish(ctx, race) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.62)';
  ctx.fillRect(0, 0, W, H);
  const r = race.results;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 72px ${FONT}`;
  ctx.fillText(`FINISH — P${r.position}`, W / 2, 200);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText(`SCORE  ${r.score}`, W / 2, 258);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `26px ${FONT}`;
  ctx.fillText(`Total time  ${fmtTime(r.totalTime)}`, W / 2, 320);
  ctx.fillText(`Best lap  ${fmtTime(r.bestLap)}   •   Laps  3/3`, W / 2, 358);
  ctx.fillText(`Position points ${r.score - (r.bestLap !== null && r.bestLap < BEST_LAP_BONUS_MAX ? BEST_LAP_BONUS : 0)} + best-lap bonus ${r.bestLap !== null && r.bestLap < BEST_LAP_BONUS_MAX ? BEST_LAP_BONUS : 0}`, W / 2, 396);
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 150, 440, 300, 64, 12);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 28px ${FONT}`;
  ctx.fillText('RACE AGAIN  (R)', W / 2, 482);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `18px ${FONT}`;
  ctx.fillText('Press R or click to race again', W / 2, 560);
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 14, 24, 0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 56px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', W / 2, 330);
  ctx.font = `22px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('Press P to resume', W / 2, 372);
  ctx.textAlign = 'left';
}

/** Paint one frame. `view` is {width, height} in logical pixels (1280x720). */
export function drawGame(ctx, race, view = { width: W, height: H }) {
  ctx.save();
  ctx.clearRect(0, 0, view.width, view.height);
  const scaleX = view.width / W;
  const scaleY = view.height / H;
  ctx.scale(scaleX, scaleY);
  ctx.save();
  const cam = race.camera;
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  drawWorld(ctx, race);
  ctx.restore();
  drawHUD(ctx, race);
  if (race.screen === SCREEN_TITLE) drawTitle(ctx, race);
  if (race.screen === SCREEN_COUNTDOWN) drawLights(ctx, race);
  if (race.screen === SCREEN_FINISH && race.results) drawFinish(ctx, race);
  if (race.paused) drawPaused(ctx);
  ctx.restore();
}

export { fmtTime };
