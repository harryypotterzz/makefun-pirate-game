// Karang Emas — the world: one ship, her crew and cargo, three enemy sloops, the
// islands and reefs of the chart, the wind, and every cannonball and splash.
// The world knows nothing about drawing or keys; step() takes the helm, the sail
// trim and a fire order and returns the events that happened this tick.
import { CARGO, ENEMY, SCORE, SHIP, STEP, WIND, WORLD } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_SINK = 2;
export const EVENT_PICKUP = 4;
export const EVENT_SALE = 8;
export const EVENT_OVER = 16;

const TAU = Math.PI * 2;

function angleTo(fromX, fromY, toX, toY) {
  return Math.atan2(toY - fromY, toX - fromX);
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TAU;
  while (d < -Math.PI) d += TAU;
  return d;
}

function dist(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

function makeShip(x, y, heading, hull, crew) {
  return { x, y, heading, speed: 0, hull, crew, cooldown: 0, alive: true };
}

export function createWorld(random) {
  const state = {
    time: 0,
    player: makeShip(WORLD.width / 2, WORLD.height / 2 + 260, -Math.PI / 2, SHIP.maxHull, 12),
    enemies: [],
    balls: [],
    splashes: [],
    crates: [],
    islands: [],
    reefs: [],
    port: null,
    windAngle: random.range(0, TAU),
    windSpeed: WIND.startSpeed,
    windTimer: WIND.changeEvery,
    gold: 40,
    score: 0,
    sunk: 0,
    cratesCollected: 0,
    shotsFired: 0,
    message: '',
    messageTimer: 0,
  };

  function buildChart() {
    state.islands = [
      { x: 420, y: 380, r: 130, name: 'Pulau Karang' },
      { x: 2140, y: 420, r: 110, name: 'Pulau Bara' },
      { x: 380, y: 1420, r: 120, name: 'Pulau Ombak' },
      { x: 2180, y: 1420, r: 140, name: 'Pulau Emas' },
      { x: 1300, y: 220, r: 80, name: 'Batu Layar' },
    ];
    state.port = state.islands[3];
    state.reefs = [
      { x: 900, y: 700, r: 46 }, { x: 1650, y: 620, r: 58 }, { x: 1250, y: 1080, r: 52 },
      { x: 700, y: 1150, r: 40 }, { x: 1950, y: 1000, r: 48 }, { x: 1500, y: 1500, r: 44 },
    ];
    state.crates = [];
    for (let i = 0; i < CARGO.crateCount; i += 1) {
      state.crates.push({
        x: random.range(300, WORLD.width - 300),
        y: random.range(300, WORLD.height - 300),
        bob: random.range(0, TAU),
        taken: false,
      });
    }
    // Keep crates and the player clear of land.
    state.crates = state.crates.filter((c) => !state.islands.some((is) => dist(c.x, c.y, is.x, is.y) < is.r + 60));
    while (state.crates.length < CARGO.crateCount) {
      const c = { x: random.range(300, WORLD.width - 300), y: random.range(300, WORLD.height - 300), bob: 0, taken: false };
      if (!state.islands.some((is) => dist(c.x, c.y, is.x, is.y) < is.r + 60)) state.crates.push(c);
    }
    state.enemies = [];
    const spots = [
      { x: 1300, y: 500, heading: Math.PI / 2 },
      { x: 700, y: 950, heading: 0 },
      { x: 1900, y: 1050, heading: Math.PI },
    ];
    for (const spot of spots) {
      state.enemies.push(makeShip(spot.x, spot.y, spot.heading, ENEMY.maxHull, 8));
    }
  }

  function reset() {
    state.time = 0;
    state.player = makeShip(WORLD.width / 2, WORLD.height / 2 + 260, -Math.PI / 2, SHIP.maxHull, 12);
    state.balls = [];
    state.splashes = [];
    state.gold = 40;
    state.score = 0;
    state.sunk = 0;
    state.cratesCollected = 0;
    state.shotsFired = 0;
    state.windAngle = random.range(0, TAU);
    state.windSpeed = WIND.startSpeed;
    state.windTimer = WIND.changeEvery;
    state.message = 'Angkat sauh! Cari peti, hindari karang, tenggelamkan tiga kapal musuh.';
    state.messageTimer = 6;
    buildChart();
  }

  /** How the wind helps or hinders a heading: full with the wind, half against it. */
  function windFactor(heading) {
    const along = Math.cos(angleDiff(heading, state.windAngle));
    return 0.55 + 0.45 * along;
  }

  function cargoPenalty() {
    return 1 - CARGO.speedPenaltyPerCrate * state.player.cargo;
  }

  function fireBall(from, angle, friendly) {
    const range = friendly ? SHIP.cannonRange : ENEMY.cannonRange;
    state.balls.push({
      x: from.x + Math.cos(angle) * 30,
      y: from.y + Math.sin(angle) * 30,
      vx: Math.cos(angle) * SHIP.ballSpeed,
      vy: Math.sin(angle) * SHIP.ballSpeed,
      life: range / SHIP.ballSpeed,
      friendly,
    });
    state.shotsFired += 1;
  }

  function fireBroadside(ship, side, friendly) {
    // A broadside is three balls fanned across the beam, port (-1) or starboard (+1).
    const base = ship.heading + (side * Math.PI) / 2;
    for (const off of [-0.16, 0, 0.16]) fireBall(ship, base + off, friendly);
    ship.cooldown = friendly ? SHIP.cannonCooldown : ENEMY.cannonCooldown;
  }

  function hitLand(x, y, margin) {
    for (const island of state.islands) if (dist(x, y, island.x, island.y) < island.r + margin) return island;
    for (const reef of state.reefs) if (dist(x, y, reef.x, reef.y) < reef.r + margin) return reef;
    return null;
  }

  function stepShip(ship, turn, sail, dt, maxSpeed) {
    ship.heading += turn * SHIP.turnRate * dt;
    const target = maxSpeed * sail * windFactor(ship.heading) * (ship === state.player ? cargoPenalty() : 1);
    ship.speed += (target - ship.speed) * Math.min(1, dt * 1.4);
    const nx = ship.x + Math.cos(ship.heading) * ship.speed * dt;
    const ny = ship.y + Math.sin(ship.heading) * ship.speed * dt;
    if (!hitLand(nx, ny, 26)) {
      ship.x = nx;
      ship.y = ny;
    } else {
      ship.speed *= 0.4;
      ship.heading += 0.35 * dt * 10;
    }
    ship.x = Math.max(40, Math.min(WORLD.width - 40, ship.x));
    ship.y = Math.max(40, Math.min(WORLD.height - 40, ship.y));
    ship.cooldown = Math.max(0, ship.cooldown - dt);
  }

  function step(dt, helm, fire) {
    // helm: { turn, sail, aimAngle, side } — fire: 0 none, 1 port, 2 starboard, 3 both.
    let events = 0;
    state.time += dt;
    const player = state.player;
    if (!player.cargo) player.cargo = 0;

    // The wind drifts: a slow random walk in direction, a slow swing in strength.
    state.windTimer -= dt;
    if (state.windTimer <= 0) {
      state.windTimer = WIND.changeEvery;
      state.windAngle += (random.next() - 0.5) * 0.9;
      state.windSpeed = Math.max(WIND.minSpeed, Math.min(WIND.maxSpeed, state.windSpeed + (random.next() - 0.5) * 6));
    }
    if (state.messageTimer > 0) state.messageTimer -= dt;

    stepShip(player, helm.turn, helm.sail, dt, SHIP.baseSpeed);

    // Fire toward the aim: the nearer broadside answers the mouse.
    if (fire && player.cooldown <= 0 && player.alive) {
      const toAim = angleDiff(helm.aimAngle, player.heading);
      const side = fire === 1 ? -1 : fire === 2 ? 1 : (toAim >= 0 ? 1 : -1);
      fireBroadside(player, side, true);
      if (fire === 3) fireBroadside(player, -side, true);
    }

    // Enemies: chase inside range, hold off and shoot inside gun range, flee when crippled.
    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      const d = dist(player.x, player.y, enemy.x, enemy.y);
      const toPlayer = angleTo(enemy.x, enemy.y, player.x, player.y);
      let turn = 0;
      let sail = 0.7;
      if (enemy.hull < 18) {
        turn = angleDiff(toPlayer + Math.PI, enemy.heading) > 0 ? 1 : -1;
        sail = 1;
      } else if (d > ENEMY.chaseRange) {
        turn = angleDiff(toPlayer, enemy.heading) > 0 ? 1 : -1;
        sail = 0.8;
      } else if (d < 170) {
        turn = angleDiff(toPlayer + Math.PI / 2, enemy.heading) > 0 ? 1 : -1;
        sail = 0.6;
      } else {
        // Broadside stance: turn the beam toward the player.
        const beam = angleDiff(toPlayer, enemy.heading + Math.PI / 2);
        turn = Math.abs(beam) < Math.PI / 2 ? (beam > 0 ? 1 : -1) : (angleDiff(toPlayer, enemy.heading - Math.PI / 2) > 0 ? 1 : -1);
        sail = 0.45;
      }
      stepShip(enemy, turn, sail, dt, ENEMY.baseSpeed);
      if (d < ENEMY.fireRange && enemy.cooldown <= 0 && player.alive) {
        const side = angleDiff(toPlayer, enemy.heading) >= 0 ? 1 : -1;
        fireBroadside(enemy, side, false);
      }
    }

    // Cannonballs fly, splash on the water, and bite hulls and crew.
    for (const ball of state.balls) {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.life -= dt;
      if (ball.life <= 0) {
        state.splashes.push({ x: ball.x, y: ball.y, age: 0 });
        ball.dead = true;
        continue;
      }
      const targets = ball.friendly ? state.enemies : [player];
      for (const target of targets) {
        if (!target.alive) continue;
        if (dist(ball.x, ball.y, target.x, target.y) < 34) {
          ball.dead = true;
          target.hull -= ball.friendly ? SHIP.ballDamage : ENEMY.ballDamage;
          if (random.next() < 0.4) target.crew = Math.max(0, target.crew - 1);
          state.splashes.push({ x: ball.x, y: ball.y, age: 0, hit: true });
          if (ball.friendly) {
            state.score += 5;
            if (target.hull <= 0) {
              target.alive = false;
              target.hull = 0;
              state.sunk += 1;
              state.score += SCORE.sinkBonus;
              state.gold += SCORE.sinkGold;
              state.message = `Kapal musuh tenggelam! +${SCORE.sinkBonus} skor, +${SCORE.sinkGold} emas.`;
              state.messageTimer = 5;
              events |= EVENT_SINK;
            }
          } else {
            events |= EVENT_HIT;
            if (target.hull <= 0) {
              target.hull = 0;
              target.alive = false;
              events |= EVENT_OVER;
            }
          }
          break;
        }
      }
      if (hitLand(ball.x, ball.y, 0)) {
        ball.dead = true;
        state.splashes.push({ x: ball.x, y: ball.y, age: 0 });
      }
    }
    state.balls = state.balls.filter((b) => !b.dead);
    for (const splash of state.splashes) splash.age += dt;
    state.splashes = state.splashes.filter((s) => s.age < 0.9);

    // Floating cargo: pick it up, feel it in the helm, sell it at the port island.
    for (const crate of state.crates) {
      if (crate.taken) continue;
      crate.bob += dt;
      if (player.alive && player.cargo < CARGO.maxCrates && dist(player.x, player.y, crate.x, crate.y) < 52) {
        crate.taken = true;
        player.cargo += 1;
        state.cratesCollected += 1;
        state.score += 10;
        state.message = `Peti naik! Muatan ${player.cargo}/${CARGO.maxCrates} — kapal makin berat. Jual di Pulau Emas.`;
        state.messageTimer = 5;
        events |= EVENT_PICKUP;
      }
    }
    if (player.alive && player.cargo > 0 && state.port && dist(player.x, player.y, state.port.x, state.port.y) < state.port.r + 40) {
      const earned = player.cargo * CARGO.crateValue + SCORE.portSaleBonus;
      state.gold += earned;
      state.score += player.cargo * 15;
      state.message = `Muatan terjual di Pulau Emas! +${earned} emas.`;
      state.messageTimer = 5;
      player.cargo = 0;
      events |= EVENT_SALE;
    }

    // Reef rash: scraping a reef costs hull, slowly, so charts matter.
    if (player.alive) {
      for (const reef of state.reefs) {
        if (dist(player.x, player.y, reef.x, reef.y) < reef.r + 24) {
          player.hull = Math.max(0, player.hull - 6 * dt);
          if (player.hull <= 0) {
            player.alive = false;
            events |= EVENT_OVER;
          }
        }
      }
    }
    return events;
  }

  reset();
  return {
    state,
    reset,
    step,
    windFactor,
    /** Aim angle from the player ship to a screen point, for the cannon arc. */
    aimAngleTo(x, y) {
      return angleTo(state.player.x, state.player.y, x, y);
    },
  };
}
