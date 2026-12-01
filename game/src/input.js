// Keyboard and mouse state for Emberfall.
// Tracks held keys, click positions (in world coordinates) and edge
// triggers for single-press actions, so main.js never reads DOM events
// directly. Mouse coordinates are converted with the camera each frame.
export function createInput(canvas) {
  const input = {
    keys: new Set(), // currently held keys, lower-cased
    pressed: new Set(), // keys pressed since the last frame (edge)
    mouseX: 0,
    mouseY: 0, // screen pixels inside the canvas
    mouseWorldX: 0,
    mouseWorldY: 0,
    clicked: false, // a mouse click happened since the last frame
    wheel: 0, // accumulated wheel delta since the last frame
  };

  const keyName = (e) => e.key.length === 1 ? e.key.toLowerCase() : e.key;
  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!e.repeat) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(keyName(e)));
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.pressed.clear();
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
    if (e.button === 0) input.clicked = true;
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    input.wheel += Math.sign(e.deltaY);
  }, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  return input;
}

// Movement vector from WASD / arrow keys, normalised.
export function moveVector(input) {
  let x = 0;
  let y = 0;
  if (input.keys.has('a') || input.keys.has('ArrowLeft')) x -= 1;
  if (input.keys.has('d') || input.keys.has('ArrowRight')) x += 1;
  if (input.keys.has('w') || input.keys.has('ArrowUp')) y -= 1;
  if (input.keys.has('s') || input.keys.has('ArrowDown')) y += 1;
  if (x !== 0 && y !== 0) {
    const inv = 1 / Math.hypot(x, y);
    x *= inv;
    y *= inv;
  }
  return { x, y };
}

// True once when the key was pressed since the last frame.
export function wasPressed(input, key) {
  return input.pressed.has(key);
}

// Clear per-frame edge state. Call once per tick, after main.js reads it.
export function endFrame(input) {
  input.pressed.clear();
  input.clicked = false;
  input.wheel = 0;
}
