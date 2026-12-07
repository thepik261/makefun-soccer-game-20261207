// input.js — keyboard and mouse, kept in one place so the game loop only
// ever reads this one object. Space passes, Shift shoots, X sprints,
// clicking a teammate switches control to them.

export function makeInput() {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    sprint: false,
    passPressed: false,   // edge-triggered: true for one frame
    shootPressed: false,  // edge-triggered: true for one frame
    clickX: null,         // a mouse click waiting to be handled
    clickY: null,
    anyKey: false,
  };
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyX: 'sprint',
};

export function attachInput(input, canvas) {
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      input.passPressed = true;
      e.preventDefault();
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      input.shootPressed = true;
      e.preventDefault();
    } else if (e.code === 'KeyR') {
      input.anyKey = true;
    } else if (KEYMAP[e.code]) {
      input[KEYMAP[e.code]] = true;
      input.anyKey = true;
      if (e.code.startsWith('Arrow')) e.preventDefault();
    } else {
      input.anyKey = true;
    }
  });
  window.addEventListener('keyup', (e) => {
    if (KEYMAP[e.code]) input[KEYMAP[e.code]] = false;
  });
  canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = ((e.clientX - rect.left) / rect.width) * 1280;
    input.clickY = ((e.clientY - rect.top) / rect.height) * 720;
  });
  // Keep focus off the page so arrows never scroll it.
  window.addEventListener('blur', () => {
    input.up = false;
    input.down = false;
    input.left = false;
    input.right = false;
    input.sprint = false;
  });
}

export function consumeClick(input) {
  if (input.clickX === null) return null;
  const c = { x: input.clickX, y: input.clickY };
  input.clickX = null;
  input.clickY = null;
  return c;
}
