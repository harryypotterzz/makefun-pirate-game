// Karang Emas — configuration: every tunable number for the pirate game lives here,
// so balancing the helm, the wind, the guns and the cargo trade means editing one file.
export const STEP = 1 / 60;
export const BEST_KEY = 'karang-emas-best-gold';

export const WORLD = { width: 2600, height: 1800 };

export const VIEW = { width: 1280, height: 720 };

export const SHIP = {
  length: 64,
  beam: 22,
  turnRate: 1.9,
  baseSpeed: 150,
  maxHull: 100,
  maxCrew: 14,
  cannonRange: 340,
  cannonCooldown: 0.9,
  ballSpeed: 520,
  ballDamage: 12,
};

export const ENEMY = {
  count: 3,
  length: 56,
  beam: 20,
  baseSpeed: 128,
  maxHull: 60,
  cannonRange: 300,
  cannonCooldown: 1.6,
  ballDamage: 9,
  chaseRange: 1100,
  fireRange: 320,
};

export const WIND = {
  // Wind strength in knots shown on the HUD; it drifts slowly and swings the sailing.
  minSpeed: 4,
  maxSpeed: 18,
  startSpeed: 11,
  changeEvery: 9,
};

export const CARGO = {
  crateValue: 25,
  // Each crate in the hold drags the hull: speed falls, guns stay the same.
  speedPenaltyPerCrate: 0.045,
  maxCrates: 8,
  crateCount: 7,
};

export const SCORE = {
  sinkBonus: 150,
  sinkGold: 60,
  portSaleBonus: 10,
};

export const PALETTE = {
  deepSea: '#0b3d5c',
  sea: '#14658a',
  shallow: '#2a8fae',
  sand: '#e8d29a',
  palm: '#2f7d4f',
  reef: '#8a7a5a',
  playerSail: '#e8e0c8',
  playerHull: '#7a3b1e',
  enemySail: '#2b2b33',
  enemyHull: '#3a2a22',
  gold: '#f2c14e',
  hullGreen: '#58c96b',
  hullRed: '#e05252',
  ink: '#10222e',
  parchment: '#f4e8c8',
};
