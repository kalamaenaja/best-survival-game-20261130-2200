// Emberfall — game loop and simulation.
// Owns the game state, the tick (movement, gathering, building, wolves,
// hunger, day/night) and the wiring to input, audio and render. The world
// data lives in world.js, the drawing in render.js.
import { WORLD, DAY, PLAYER, COSTS, BUILD, WOLF, FOOD } from './config.js';
import { mulberry32 } from './random.js';
import { createWorld, nearestNode, nearestStructure, placementOk, addStructure, canAfford, payCost, spawnWolves, addFloater, addToast, tileAt, TILE } from './world.js';
import { createInput, moveVector, wasPressed, endFrame } from './input.js';
import { sfx, unlockAudio, toggleMute, setNightPad } from './audio.js';
import { render, darknessAt, isNight } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function loadBest() {
  try {
    return Number(localStorage.getItem('emberfall-best') || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    localStorage.setItem('emberfall-best', String(score));
  } catch {
    // Storage unavailable (private mode, hosted sandbox): best is session-only.
  }
}

function newPlayer(cx, cy) {
  return {
    x: cx,
    y: cy,
    vx: 0,
    vy: 0,
    faceX: 0,
    faceY: 1,
    hp: PLAYER.maxHp,
    hunger: PLAYER.maxHunger,
    inv: { wood: 0, stone: 0, fiber: 0, berries: 0, meals: 0 },
    kills: 0,
    swingT: 0,
    swingTarget: null,
    hurtT: 0,
  };
}

function newGame(seed) {
  const world = createWorld(seed);
  const c = (WORLD.tiles * WORLD.tile) / 2;
  return {
    phase: 'title',
    world,
    player: newPlayer(c, c),
    day: 1,
    cycleT: 0.12, // a little into the morning
    time: 0,
    score: 0,
    best: loadBest(),
    nightsSurvived: 0,
    buildOpen: false,
    buildSel: 'campfire',
    ghost: null,
    ghostOk: false,
    banner: null,
    bannerLife: 0,
    camX: 0,
    camY: 0,
    loseReason: '',
    shotFrozen: false,
    wolvesSpawnedTonight: false,
    nightPadOn: false,
    rng: mulberry32(seed ^ 0x9e3779b9),
  };
}

const params = new URLSearchParams(location.search);
const seedParam = Number(params.get('seed') || WORLD.seed) || WORLD.seed;
let G = newGame(seedParam);
const input = createInput(canvas);
const shotName = params.get('shot');
if (shotName && shotName !== 'start') {
  applyShot(G, shotName);
  G.time = 3; // a settled moment, not the first frame
}
window.__emberfall = G;

function showBanner(text, seconds = 3.5) {
  G.banner = text;
  G.bannerLife = seconds;
}

function startGame() {
  const best = G.best;
  G = newGame(seedParam);
  G.best = best;
  G.phase = 'play';
  window.__emberfall = G;
  showBanner('Day 1 — gather by daylight, build before dark');
  addToast(G.world, 'Chop trees, crack boulders, pick berries');
}

function endGame(won, reason) {
  G.phase = won ? 'won' : 'lost';
  G.loseReason = reason || '';
  if (G.score > G.best) {
    G.best = G.score;
    saveBest(G.score);
  }
  setNightPad(false);
  G.nightPadOn = false;
  if (won) sfx.win();
  else sfx.lose();
}

// --- collision -------------------------------------------------------------
function blockedAt(x, y, radius) {
  if (tileAt(G.world, x, y) === TILE.WATER) return true;
  const size = WORLD.tiles * WORLD.tile;
  if (x < radius || y < radius || x > size - radius || y > size - radius) return true;
  for (const n of G.world.nodes) {
    if (Math.hypot(n.x - x, n.y - y) < radius + 16) return true;
  }
  for (const s of G.world.structures) {
    if (s.kind === 'spikes') continue;
    if (Math.hypot(s.x - x, s.y - y) < radius + BUILD[s.kind].radius - 4) return true;
  }
  return false;
}

function tryMove(entity, dx, dy, radius) {
  const nx = entity.x + dx;
  if (!blockedAt(nx, entity.y, radius)) entity.x = nx;
  const ny = entity.y + dy;
  if (!blockedAt(entity.x, ny, radius)) entity.y = ny;
}

// --- gathering & fighting --------------------------------------------------
function swingAt(wx, wy) {
  const p = G.player;
  if (p.swingT > 0) return;
  p.swingT = 0.28;
  const dx = wx - p.x;
  const dy = wy - p.y;
  const d = Math.hypot(dx, dy) || 1;
  p.faceX = dx / d;
  p.faceY = dy / d;
  // A wolf close to the click point takes the hit.
  let wolf = null;
  let wolfD = 90;
  for (const w of G.world.wolves) {
    const dd = Math.hypot(w.x - wx, w.y - wy);
    if (dd < wolfD && Math.hypot(w.x - p.x, w.y - p.y) < 110) {
      wolf = w;
      wolfD = dd;
    }
  }
  if (wolf) {
    wolf.hp -= 12;
    wolf.flash = 0.18;
    wolf.x += p.faceX * 14;
    wolf.y += p.faceY * 14;
    addFloater(G.world, wolf.x, wolf.y - 24, '-12', '#ff8a7a');
    sfx.hurt();
    if (wolf.hp <= 0) {
      G.world.wolves = G.world.wolves.filter((w) => w !== wolf);
      p.kills++;
      G.score += 100;
      addFloater(G.world, wolf.x, wolf.y - 30, '+100  wolf felled', '#ffd23e');
      addToast(G.world, 'Wolf felled — the vale is quieter now');
      sfx.wolfDie();
    }
    return;
  }
  // Otherwise a node close to the click point, within the player's reach.
  const node = nearestNode(G.world, p.x, p.y, PLAYER.gatherRange);
  if (node && Math.hypot(node.x - wx, node.y - wy) < 70) {
    node.hp -= 1;
    p.swingTarget = node;
    if (node.kind === 'boulder') sfx.mine();
    else if (node.kind === 'bush' || node.kind === 'grass') sfx.pick();
    else sfx.chop();
    if (node.hp <= 0) {
      G.world.nodes = G.world.nodes.filter((n) => n !== node);
      const yields = { tree: { wood: 2 }, oak: { wood: 3 }, boulder: { stone: 2 }, bush: { berries: 3 }, grass: { fiber: 2 } }[node.kind];
      for (const [res, n] of Object.entries(yields)) {
        p.inv[res] = (p.inv[res] ?? 0) + n;
        addFloater(G.world, node.x, node.y - 24, `+${n} ${res}`, '#ffd23e');
      }
      G.score += 10;
      sfx.gather();
    }
  } else {
    sfx.chop();
  }
}

// --- building --------------------------------------------------------------
function updateGhost() {
  if (!G.buildOpen) {
    G.ghost = null;
    return;
  }
  const wx = input.mouseWorldX;
  const wy = input.mouseWorldY;
  G.ghost = { x: wx, y: wy };
  G.ghostOk = placementOk(G.world, G.buildSel, wx, wy) && canAfford(G.player.inv, G.buildSel);
}

function tryBuild(wx, wy) {
  const p = G.player;
  if (!canAfford(p.inv, G.buildSel)) {
    addToast(G.world, `Need ${Object.entries(COSTS[G.buildSel]).map(([r, n]) => `${n} ${r}`).join(' + ')} for a ${BUILD[G.buildSel].name}`);
    sfx.error();
    return;
  }
  if (!placementOk(G.world, G.buildSel, wx, wy)) {
    addToast(G.world, 'No room there — pick open ground');
    sfx.error();
    return;
  }
  payCost(p.inv, G.buildSel);
  const s = addStructure(G.world, G.buildSel, wx, wy);
  G.score += 25;
  addFloater(G.world, wx, wy - 26, `${BUILD[G.buildSel].name} built  +25`, '#8fd68f');
  if (s.kind === 'campfire') sfx.fire();
  else sfx.build();
}

function nearestLitFire(x, y, range) {
  let best = null;
  let bestD = range;
  for (const s of G.world.structures) {
    if (!s.lit || s.kind !== 'campfire') continue;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

// --- wolves ------------------------------------------------------------------
function updateWolves(dt) {
  const p = G.player;
  const night = isNight(G.cycleT);
  for (const w of [...G.world.wolves]) {
    w.flash = Math.max(0, w.flash - dt);
    w.biteTimer = Math.max(0, w.biteTimer - dt);
    if (w.state === 'flee') {
      // Run for the nearest edge, then vanish into the dark.
      const size = WORLD.tiles * WORLD.tile;
      const tx = w.x < size / 2 ? -1 : 1;
      const ty = w.y < size / 2 ? -1 : 1;
      const ax = Math.abs(w.x - size / 2) > Math.abs(w.y - size / 2) ? tx : 0;
      const ay = ax === 0 ? ty : 0;
      w.x += ax * WOLF.fleeSpeed * dt;
      w.y += ay * WOLF.fleeSpeed * dt;
      w.faceX = ax;
      w.faceY = ay;
      if (w.x < 30 || w.y < 30 || w.x > size - 30 || w.y > size - 30) {
        G.world.wolves = G.world.wolves.filter((v) => v !== w);
      }
      continue;
    }
    // Spikes underfoot bleed.
    for (const s of G.world.structures) {
      if (s.kind === 'spikes' && Math.hypot(s.x - w.x, s.y - w.y) < 24) {
        w.hp -= WOLF.spikeDps * dt;
        w.flash = Math.max(w.flash, 0.08);
      }
    }
    if (w.hp <= 0) {
      G.world.wolves = G.world.wolves.filter((v) => v !== w);
      p.kills++;
      G.score += 100;
      addFloater(G.world, w.x, w.y - 30, '+100  wolf felled', '#ffd23e');
      sfx.wolfDie();
      continue;
    }
    const dPlayer = Math.hypot(p.x - w.x, p.y - w.y);
    // A lit campfire holds wolves at bay.
    let fleeFire = null;
    for (const s of G.world.structures) {
      if (s.lit && Math.hypot(s.x - w.x, s.y - w.y) < 120) fleeFire = s;
    }
    let mx = 0;
    let my = 0;
    if (fleeFire) {
      const d = Math.hypot(w.x - fleeFire.x, w.y - fleeFire.y) || 1;
      mx = (w.x - fleeFire.x) / d;
      my = (w.y - fleeFire.y) / d;
    } else if (dPlayer < WOLF.sight) {
      mx = (p.x - w.x) / (dPlayer || 1);
      my = (p.y - w.y) / (dPlayer || 1);
    } else {
      // Drift toward the camp's light when the player is out of sight.
      const fire = nearestLitFire(w.x, w.y, 900);
      if (fire) {
        const d = Math.hypot(fire.x - w.x, fire.y - w.y) || 1;
        mx = (fire.x - w.x) / d;
        my = (fire.y - w.y) / d;
      }
    }
    if (mx !== 0 || my !== 0) {
      w.faceX = mx;
      w.faceY = my;
      // A wall in the way gets gnawed, not walked through.
      const aheadX = w.x + mx * (WOLF.radius + 16);
      const aheadY = w.y + my * (WOLF.radius + 16);
      let wall = null;
      for (const s of G.world.structures) {
        if (s.kind !== 'wall') continue;
        if (Math.hypot(s.x - aheadX, s.y - aheadY) < 26) wall = s;
      }
      if (wall) {
        wall.hp -= WOLF.gnawDps * dt;
        if (wall.hp <= 0) {
          G.world.structures = G.world.structures.filter((s) => s !== wall);
          addFloater(G.world, wall.x, wall.y - 26, 'Wall destroyed!', '#ff8a7a');
        }
      } else {
        const step = WOLF.speed * dt;
        const nx = w.x + mx * step;
        const ny = w.y + my * step;
        if (tileAt(G.world, nx, ny) !== TILE.WATER) {
          w.x = nx;
          w.y = ny;
        }
      }
    }
    // Bite the player up close.
    if (dPlayer < 40 && w.biteTimer <= 0) {
      w.biteTimer = WOLF.biteCooldown;
      p.hp -= WOLF.bite;
      p.hurtT = 0.25;
      addFloater(G.world, p.x, p.y - 30, `-${WOLF.bite} hp`, '#ff8a7a');
      sfx.hurt();
      if (p.hp <= 0) {
        p.hp = 0;
        endGame(false, 'Torn down by wolves under a cold moon.');
        return;
      }
    }
  }
}

// --- day / night -------------------------------------------------------------
function updateCycle(dt) {
  const before = G.cycleT;
  G.cycleT += dt / DAY.length;
  if (G.cycleT >= 1) {
    G.cycleT -= 1;
    G.day += 1;
    G.wolvesSpawnedTonight = false;
    if (G.day > DAY.nightsToWin) {
      G.nightsSurvived = DAY.nightsToWin;
      endGame(true);
      return;
    }
    showBanner(`Day ${G.day} — the vale wakes`);
    sfx.dawn();
  }
  // Dusk falls: the night's wolves arrive.
  if (!G.wolvesSpawnedTonight && before < DAY.duskEnd && G.cycleT >= DAY.duskEnd) {
    G.wolvesSpawnedTonight = true;
    const count = WOLF.perNight[Math.min(G.day - 1, WOLF.perNight.length - 1)];
    spawnWolves(G.world, G.player, count, G.rng);
    showBanner(`Night ${G.day} — ${count} wolves hunt in the dark`);
    sfx.howl();
  }
  // Dawn: wolves flee, the night is survived.
  if (before < DAY.nightEnd && G.cycleT >= DAY.nightEnd) {
    for (const w of G.world.wolves) w.state = 'flee';
    G.nightsSurvived = G.day;
    G.score += 250;
    addToast(G.world, `Night ${G.day} survived  +250`);
    showBanner('Dawn — you lived to see another day');
    sfx.dawn();
  }
  // Night ambience follows the dark.
  const night = isNight(G.cycleT);
  if (night && !G.nightPadOn) {
    setNightPad(true);
    G.nightPadOn = true;
  } else if (!night && G.nightPadOn) {
    setNightPad(false);
    G.nightPadOn = false;
  }
}

// --- one tick ------------------------------------------------------------------
function update(dt) {
  const p = G.player;
  G.time += dt;
  // Mouse position in world coordinates (camera-aware).
  input.mouseWorldX = input.mouseX + G.camX;
  input.mouseWorldY = input.mouseY + G.camY;

  if (wasPressed(input, 'p') || wasPressed(input, 'P')) {
    G.phase = G.phase === 'paused' ? 'play' : 'paused';
    sfx.click();
  }
  if (wasPressed(input, 'm') || wasPressed(input, 'M')) {
    const muted = toggleMute();
    addToast(G.world, muted ? 'Sound off' : 'Sound on');
  }
  if (G.phase !== 'play') return;

  // Build menu.
  if (wasPressed(input, 'b') || wasPressed(input, 'B')) {
    G.buildOpen = !G.buildOpen;
    sfx.click();
  }
  if (G.buildOpen) {
    for (const [kind, def] of Object.entries(BUILD)) {
      if (wasPressed(input, def.key)) {
        G.buildSel = kind;
        sfx.click();
      }
    }
    if (wasPressed(input, 'Escape')) G.buildOpen = false;
  }
  updateGhost();

  // Eat / cook / stoke.
  if (wasPressed(input, 'q') || wasPressed(input, 'Q')) {
    if (p.inv.meals > 0) {
      p.inv.meals -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.meal);
      p.hp = Math.min(PLAYER.maxHp, p.hp + FOOD.mealHeal);
      addFloater(G.world, p.x, p.y - 30, `+${FOOD.meal} hunger  +${FOOD.mealHeal} hp`, '#8fd68f');
      sfx.eat();
    } else if (p.inv.berries > 0) {
      p.inv.berries -= 1;
      p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berries);
      addFloater(G.world, p.x, p.y - 30, `+${FOOD.berries} hunger`, '#8fd68f');
      sfx.eat();
    } else {
      addToast(G.world, 'Nothing to eat — pick berries first');
      sfx.error();
    }
  }
  if (wasPressed(input, 'c') || wasPressed(input, 'C')) {
    const fire = nearestLitFire(p.x, p.y, 90);
    if (!fire) {
      addToast(G.world, 'Stand by a lit campfire to cook');
      sfx.error();
    } else if (p.inv.berries < 2) {
      addToast(G.world, 'Cooking needs 2 berries');
      sfx.error();
    } else {
      p.inv.berries -= 2;
      p.inv.meals += 1;
      G.score += 15;
      addFloater(G.world, fire.x, fire.y - 30, 'Cooked a meal  +15', '#8fd68f');
      sfx.cook();
    }
  }
  if (wasPressed(input, 'f') || wasPressed(input, 'F')) {
    const fire = nearestStructure(G.world, p.x, p.y, 90);
    if (!fire || fire.kind !== 'campfire') {
      addToast(G.world, 'Stand by a campfire to stoke it');
      sfx.error();
    } else if (p.inv.wood < 1) {
      addToast(G.world, 'Stoking needs 1 wood');
      sfx.error();
    } else {
      p.inv.wood -= 1;
      fire.fuel = Math.min(100, fire.fuel + 45);
      if (!fire.lit) {
        fire.lit = true;
        addToast(G.world, 'The fire catches again');
      }
      sfx.fire();
    }
  }

  // Click: build when the menu is open, swing otherwise.
  if (input.clicked) {
    unlockAudio();
    if (G.buildOpen) tryBuild(input.mouseWorldX, input.mouseWorldY);
    else swingAt(input.mouseWorldX, input.mouseWorldY);
  }
  if (wasPressed(input, ' ')) {
    swingAt(p.x + p.faceX * 60, p.y + p.faceY * 60);
  }

  // Movement.
  const mv = moveVector(input);
  p.vx = mv.x * PLAYER.speed;
  p.vy = mv.y * PLAYER.speed;
  if (mv.x !== 0 || mv.y !== 0) {
    p.faceX = mv.x;
    p.faceY = mv.y;
  }
  tryMove(p, p.vx * dt, p.vy * dt, PLAYER.radius);
  p.swingT = Math.max(0, p.swingT - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);

  // Vitals.
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
  if (p.hunger <= 0) {
    p.hp -= PLAYER.starveDps * dt;
    if (p.hp <= 0) {
      p.hp = 0;
      endGame(false, 'Hunger took you before the wolves could.');
      return;
    }
  }
  G.score += dt * 2;

  // Campfire fuel burns down; a spent fire goes dark.
  for (const s of G.world.structures) {
    if (s.kind === 'campfire' && s.lit) {
      s.fuel -= dt * (isNight(G.cycleT) ? 1.6 : 0.9);
      if (s.fuel <= 0) {
        s.lit = false;
        s.fuel = 0;
        addToast(G.world, 'Your campfire has gone out — stoke it (F)');
      }
    }
  }

  updateCycle(dt);
  if (G.phase !== 'play') return;
  updateWolves(dt);

  // Floaters, toasts, banner decay.
  for (const f of G.world.floaters) {
    f.life -= dt / 1.4;
    f.y -= dt * 12;
  }
  G.world.floaters = G.world.floaters.filter((f) => f.life > 0);
  for (const t of G.world.toasts) t.life -= dt;
  G.world.toasts = G.world.toasts.filter((t) => t.life > 0);
  G.bannerLife = Math.max(0, G.bannerLife - dt);
  if (G.bannerLife <= 0) G.banner = null;

  // Camera follows the player, clamped to the vale.
  const size = WORLD.tiles * WORLD.tile;
  G.camX = Math.max(0, Math.min(size - 1280, p.x - 640));
  G.camY = Math.max(0, Math.min(size - 720, p.y - 360));
}

// --- frame loop ---------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (G.phase === 'title') {
    G.time += dt;
    if (wasPressed(input, 'Enter') || input.clicked) {
      unlockAudio();
      startGame();
    }
  } else if (G.phase === 'won' || G.phase === 'lost') {
    G.time += dt;
    if (wasPressed(input, 'Enter')) {
      unlockAudio();
      startGame();
    }
  } else if (!G.shotFrozen) {
    update(dt);
  }
  render(ctx, G);
  endFrame(input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
