// Coral Coast GP — every tuning number, colour and car in one place.
// World units are metres; the canvas is a fixed 1280x720 logical area and the
// renderer scales it, so no rule below depends on the screen size.

// ---- flat tuning groups (the contract's exact names) -----------------------

export const CONFIG = {
  // Track: 46 m of asphalt, a 6 m kerb each side, lap length measured from
  // TRACK_POINTS by track.js (kept here so the HUD and dossier agree).
  TRACK: { width: 46, kerb: 6, lapMetres: 3158, scale: 1 },
  // Car physics, speeds in m/s. topSpeed 62 m/s is about 223 km/h.
  CAR: {
    accel: 34, brake: 58, reverse: 16, topSpeed: 62,
    grip: 3.4, offTrackGrip: 1.4, driftGrip: 1.9, steer: 2.6,
  },
  RACE: { laps: 3, cars: 6, countdownSeconds: 3, rubberBand: 0.12 },
  HUD: { width: 1280, height: 720 },
};

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Start/finish line: on the beach straight, cars race east (+x) from here. */
export const START_LINE = { x: 700, y: 754, angle: 0 };

// Coral Coast Circuit centreline, ordered counter-clockwise, starting on the
// start/finish straight. The loop runs east along the beach, through the
// Harbour Hairpin, up the Reef Esses, across the Palm Sweep, around the
// Anchor Hairpin and back down the west side to the straight.
export const TRACK_POINTS = [
  { x: 312, y: 754 }, { x: 624, y: 754 }, { x: 936, y: 754 },
  { x: 1144, y: 754 }, { x: 1248, y: 692 }, { x: 1264, y: 572 },
  { x: 1217, y: 468 }, { x: 1138, y: 416 }, { x: 1208, y: 333 },
  { x: 1123, y: 260 }, { x: 1186, y: 197 }, { x: 1082, y: 146 },
  { x: 884, y: 120 }, { x: 650, y: 114 }, { x: 442, y: 130 },
  { x: 312, y: 187 }, { x: 224, y: 270 }, { x: 208, y: 395 },
  { x: 239, y: 520 }, { x: 250, y: 650 },
];

// The six cars. Silhouettes differ on purpose (criterion 4): open-wheeler,
// coupe, hatchback, F1-style, pickup and GT — each with its own skill,
// aggression and top speed, so the field plays differently.
export const CAR_DEFS = [
  { name: 'Comet', color: '#ff5a4e', silhouette: 'openwheel', skill: 0.92, aggression: 0.55, topSpeed: 62.0 },
  { name: 'Azure Arrow', color: '#2f7fe0', silhouette: 'coupe', skill: 0.95, aggression: 0.60, topSpeed: 60.8 },
  { name: 'Lime Lightning', color: '#7ed321', silhouette: 'hatch', skill: 0.88, aggression: 0.80, topSpeed: 59.8 },
  { name: 'Violet Vortex', color: '#8b5cf6', silhouette: 'f1', skill: 0.90, aggression: 0.50, topSpeed: 61.0 },
  { name: 'Amber Ace', color: '#f5a623', silhouette: 'pickup', skill: 0.84, aggression: 0.70, topSpeed: 58.8 },
  { name: 'Mono Mist', color: '#e8e8e8', silhouette: 'gt', skill: 0.86, aggression: 0.40, topSpeed: 60.0 },
];

// Grid order (front to back): Azure, Violet, Comet (player, P3), Lime, Mono, Amber.
export const GRID_ORDER = [1, 3, 0, 2, 5, 4];

export const PALETTE = {
  grass: '#4c9a4f', grassDark: '#438a47', sand: '#e8d29a', sea: '#1e7fa8',
  seaDeep: '#14688f', asphalt: '#3a3f46', asphaltEdge: '#f2f2f2',
  kerbRed: '#d9382b', kerbWhite: '#f5f5f5', line: '#ffffff',
  panel: 'rgba(12, 18, 28, 0.82)', panelEdge: 'rgba(255,255,255,0.25)',
  text: '#f4f7fa', muted: '#b9c4d0', accent: '#ff5a4e', gold: '#ffd34d',
  tyre: '#22262b', smoke: 'rgba(200,200,200,0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Points for each finishing position, then the best-lap bonus rule. */
export const POSITION_POINTS = [25, 18, 15, 12, 10, 8];
export const BEST_LAP_BONUS = 5;
export const BEST_LAP_BONUS_MAX = 62.0;
