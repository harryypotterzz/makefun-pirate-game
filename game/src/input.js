// Karang Emas — keyboard and mouse input. Keys steer the helm and work the sails;
// the mouse aims the cannons and clicks fire. Actions are a bitmask the main loop
// drains once per frame, so a press is never read twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FIRE = 4;
export const ACTION_FIRE_PORT = 8;
export const ACTION_FIRE_STARBOARD = 16;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouse = { x: 0, y: 0, inside: false };
  let clicked = false;

  function code(event) {
    return event.code;
  }

  window.addEventListener('keydown', (event) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(code(event));
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM | ACTION_FIRE;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyQ') actions |= ACTION_FIRE_PORT;
    if (event.code === 'KeyE') actions |= ACTION_FIRE_STARBOARD;
  });
  window.addEventListener('keyup', (event) => keys.delete(code(event)));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, inside: true };
  });
  canvas.addEventListener('mousedown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse = { x: event.clientX - rect.left, y: event.clientY - rect.top, inside: true };
    clicked = true;
    actions |= ACTION_CONFIRM | ACTION_FIRE;
  });

  return {
    /** -1 port, +1 starboard, from A/D or the arrow keys. */
    turn() {
      const left = keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0;
      const right = keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0;
      return right - left;
    },
    /** Sail trim: W / ArrowUp full sail, S / ArrowDown reefed (slow). */
    sail() {
      if (keys.has('KeyW') || keys.has('ArrowUp')) return 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) return 0.35;
      return 0.7;
    },
    aim() {
      return { ...mouse, clicked };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      clicked = false;
      return taken;
    },
  };
}
