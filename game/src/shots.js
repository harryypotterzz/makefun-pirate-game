// Karang Emas — the screenshot scenes behind ?shot=start|play|trade|end. Each one
// plays the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (sail toward the nearest crate, then the port,
// turn the broadside on the nearest enemy and fire when she is in range), so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { EVENT_OVER, EVENT_SINK } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { SHIP, WORLD } from './config.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 40;
const TRADE_SECONDS = 55;
const END_LIMIT_SECONDS = 300;
const SAMPLE = 1 / 30;

function angleTo(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

/** Steer toward a point: -1 port, 0 straight, 1 starboard. */
function steerToward(ship, tx, ty) {
  const want = angleTo(ship.x, ship.y, tx, ty);
  const d = angleDiff(want, ship.heading);
  if (d > 0.12) return 1;
  if (d < -0.12) return -1;
  return 0;
}

/** The play autopilot: chase crates, sell at the port, broadside the nearest enemy. */
function autopilot(state, cautious) {
  const player = state.player;
  const enemy = state.enemies.filter((e) => e.alive).sort((a, b) => dist(player.x, player.y, a.x, a.y) - dist(player.x, player.y, b.x, b.y))[0];
  let fire = 0;
  let aimAngle = player.heading;
  let turn = 0;
  let sail = 1;

  if (enemy && dist(player.x, player.y, enemy.x, enemy.y) < SHIP.cannonRange * 0.9) {
    // Broadside stance: keep the beam on her and fire.
    const beam = angleDiff(angleTo(player.x, player.y, enemy.x, enemy.y), player.heading + Math.PI / 2);
    const beamOther = angleDiff(angleTo(player.x, player.y, enemy.x, enemy.y), player.heading - Math.PI / 2);
    const useStarboard = Math.abs(beam) <= Math.abs(beamOther);
    const off = useStarboard ? beam : beamOther;
    turn = off > 0.1 ? 1 : off < -0.1 ? -1 : 0;
    sail = 0.5;
    fire = useStarboard ? 2 : 1;
    aimAngle = angleTo(player.x, player.y, enemy.x, enemy.y);
  } else if ((player.cargo || 0) >= 2 && enemy) {
    // Hold full, guns ready: hunt the nearest enemy so the frame shows a fight.
    turn = steerToward(player, enemy.x, enemy.y);
  } else if ((player.cargo || 0) >= 3 && state.port) {
    turn = steerToward(player, state.port.x, state.port.y);
  } else {
    const crate = state.crates.filter((c) => !c.taken).sort((a, b) => dist(player.x, player.y, a.x, a.y) - dist(player.x, player.y, b.x, b.y))[0];
    if (crate) turn = steerToward(player, crate.x, crate.y);
    else if (enemy) turn = steerToward(player, enemy.x, enemy.y);
  }
  if (cautious) sail = 0.5;
  return { turn, sail, aimAngle, fire };
}

/** The end-scene pilot: a hurried captain who sails straight at the guns, never fires. */
function doomedPilot(state) {
  const player = state.player;
  const enemy = state.enemies.filter((e) => e.alive).sort((a, b) => dist(player.x, player.y, a.x, a.y) - dist(player.x, player.y, b.x, b.y))[0];
  const turn = enemy ? steerToward(player, enemy.x, enemy.y) : 0;
  return { turn, sail: 1, aimAngle: enemy ? angleTo(player.x, player.y, enemy.x, enemy.y) : player.heading, fire: 0 };
}

/**
 * Set `world` to the named scene (start, play, trade or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'trade' && name !== 'end') {
    for (let i = 0; i < START_SECONDS * 60; i += 1) {
      const helm = autopilot(state, false);
      world.step(1 / 60, helm, 0);
    }
    // Aim the arc at the nearest enemy so the title frame shows it.
    const enemy = state.enemies[0];
    return { screen: SCREEN_TITLE, best: 0, aimAngle: angleTo(state.player.x, state.player.y, enemy.x, enemy.y) };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : name === 'trade' ? TRADE_SECONDS : PLAY_SECONDS;
  let over = false;
  for (let i = 0; i < limit * 60; i += 1) {
    const helm = name === 'end' ? doomedPilot(state) : autopilot(state, false);
    const events = world.step(1 / 60, helm, helm.fire);
    if (events & EVENT_OVER) {
      over = true;
      break;
    }
  }
  const enemy = state.enemies.filter((e) => e.alive)[0] || state.enemies[0];
  return {
    screen: over ? SCREEN_OVER : SCREEN_PLAY,
    best: state.score,
    aimAngle: angleTo(state.player.x, state.player.y, enemy.x, enemy.y),
  };
}
