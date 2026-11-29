// Karang Emas — boot and the one loop: input is read every frame, the world
// advances in fixed 1/60 s steps (several in a slow frame, none in a fast one),
// and the renderer paints what is there. The game moves between four screens:
// title, play, paused and game over. The mouse aims the cannons; the dashed
// arc on the water shows where the next broadside will land.
//
// ?seed=N fixes the chart. ?shot=start|play|trade|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_FIRE, ACTION_FIRE_PORT, ACTION_FIRE_STARBOARD, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const WORLD_WIDTH = 2600;
const WORLD_HEIGHT = 1800;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.aimAngle);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastAim = world.state.player.heading;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Full sail, mind the wind.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.gold > best) {
      best = world.state.gold;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Gold ${world.state.gold}. Best ${best}.`);
  }

  // The world point under the mouse, for aiming the cannons.
  function cameraFor() {
    const p = world.state.player;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(320, rect.width || 1280);
    const h = Math.max(240, rect.height || 720);
    return {
      x: Math.max(0, Math.min(WORLD_WIDTH - w, p.x - w / 2)),
      y: Math.max(0, Math.min(WORLD_HEIGHT - h, p.y - h / 2)),
    };
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    // One drain of the actions per frame: confirm/pause change the screen,
    // fire orders go to the world on the first step of this frame only.
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }

    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      const aim = input.aim();
      const cam = cameraFor();
      if (aim.inside) lastAim = world.aimAngleTo(cam.x + aim.x, cam.y + aim.y);
      let fire = 0;
      if (actions & ACTION_FIRE_PORT) fire = 1;
      else if (actions & ACTION_FIRE_STARBOARD) fire = 2;
      else if (actions & ACTION_FIRE) fire = 3;
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        let events;
        if (screen === SCREEN_TITLE) {
          // The chart stays alive behind the title: the ship drifts on the swell.
          events = world.step(STEP, { turn: 0.12, sail: 0.4, aimAngle: lastAim, fire: 0 }, 0);
        } else {
          const helm = { turn: input.turn(), sail: input.sail(), aimAngle: lastAim, fire };
          events = world.step(STEP, helm, first ? fire : 0);
          first = false;
        }
        accumulator -= STEP;
        if (events & EVENT_OVER) endGame();
        else if (events & EVENT_HIT) announce(`Hit! Hull ${Math.ceil(world.state.player.hull)}.`);
        if (world.state.sunk >= 3 && world.state.player.alive) endGame();
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, lastAim);
  }

  // Leaving the tab pauses a running game rather than letting enemies fire unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Karang Emas. Press Space or click to sail.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
