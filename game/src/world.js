// The vale: terrain, gatherable nodes, built structures and wolves.
// World owns the map data and the rules for placing and removing things;
// main.js owns the tick-by-tick simulation that uses them.
import { WORLD, NODE, COSTS, BUILD, WOLF } from './config.js';
import { mulberry32, randInt, randPick } from './random.js';

// Terrain kinds, one per tile.
export const TILE = { GRASS: 0, FOREST: 1, ROCKY: 2, WATER: 3, SAND: 4 };

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const n = WORLD.tiles;
  const tiles = new Uint8Array(n * n);
  // Base: grass everywhere, then paint biomes as soft blobs.
  for (let i = 0; i < n * n; i++) tiles[i] = TILE.GRASS;
  const blob = (kind, count, rMin, rMax) => {
    for (let b = 0; b < count; b++) {
      const cx = randInt(rng, 4, n - 5);
      const cy = randInt(rng, 4, n - 5);
      const r = randInt(rng, rMin, rMax);
      for (let y = cy - r; y <= cy + r; y++) {
        for (let x = cx - r; x <= cx + r; x++) {
          if (x < 1 || y < 1 || x >= n - 1 || y >= n - 1) continue;
          const d = Math.hypot(x - cx, y - cy);
          if (d <= r && rng() < 0.85) tiles[y * n + x] = kind;
        }
      }
    }
  };
  blob(TILE.FOREST, 7, 3, 6);
  blob(TILE.ROCKY, 5, 2, 4);
  blob(TILE.WATER, 3, 2, 4);
  blob(TILE.SAND, 3, 2, 3);
  // Keep the spawn clearing open: a grassy heart in the middle.
  const c = Math.floor(n / 2);
  for (let y = c - 3; y <= c + 3; y++) {
    for (let x = c - 3; x <= c + 3; x++) tiles[y * n + x] = TILE.GRASS;
  }

  const world = {
    seed,
    tiles,
    nodes: [], // {kind, x, y, hp, maxHp, sway}
    structures: [], // {kind, x, y, hp, maxHp, lit, fuel}
    wolves: [], // {x, y, hp, state, biteTimer, targetWall, flash}
    floaters: [], // {x, y, text, color, life}
    toasts: [], // {text, life}
  };

  const at = (x, y) => tiles[Math.floor(y / WORLD.tile) * n + Math.floor(x / WORLD.tile)];
  const clearOf = (x, y, margin) => {
    for (const node of world.nodes) {
      if (Math.hypot(node.x - x, node.y - y) < margin) return false;
    }
    return true;
  };
  const scatter = (kind, count, tileKinds, margin) => {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = randInt(rng, 2, n - 3) * WORLD.tile + WORLD.tile / 2;
      const y = randInt(rng, 2, n - 3) * WORLD.tile + WORLD.tile / 2;
      if (!tileKinds.includes(at(x, y))) continue;
      if (Math.hypot(x - c * WORLD.tile, y - c * WORLD.tile) < 3.2 * WORLD.tile) continue;
      if (!clearOf(x, y, margin)) continue;
      const def = NODE[kind];
      world.nodes.push({ kind, x, y, hp: def.hp, maxHp: def.hp, sway: rng() * Math.PI * 2 });
      placed++;
    }
  };
  scatter('tree', 46, [TILE.FOREST, TILE.GRASS], 52);
  scatter('oak', 18, [TILE.FOREST], 56);
  scatter('boulder', 22, [TILE.ROCKY, TILE.GRASS], 60);
  scatter('bush', 20, [TILE.GRASS, TILE.FOREST], 56);
  scatter('grass', 30, [TILE.GRASS, TILE.SAND], 44);
  return world;
}

export function tileAt(world, x, y) {
  const tx = Math.floor(x / WORLD.tile);
  const ty = Math.floor(y / WORLD.tile);
  if (tx < 0 || ty < 0 || tx >= WORLD.tiles || ty >= WORLD.tiles) return TILE.WATER;
  return world.tiles[ty * WORLD.tiles + tx];
}

export function walkable(world, x, y) {
  return tileAt(world, x, y) !== TILE.WATER;
}

// Nearest gatherable node within range of a point, or null.
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range;
  for (const node of world.nodes) {
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      best = node;
      bestD = d;
    }
  }
  return best;
}

// Nearest structure within range of a point, or null.
export function nearestStructure(world, x, y, range) {
  let best = null;
  let bestD = range;
  for (const s of world.structures) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

// Can a structure of this kind be placed here? Not on water, not on top
// of a node or another structure, and inside the world.
export function placementOk(world, kind, x, y) {
  if (!walkable(world, x, y)) return false;
  const pad = BUILD[kind].radius + 6;
  if (x < pad || y < pad || x > WORLD.tiles * WORLD.tile - pad || y > WORLD.tiles * WORLD.tile - pad) return false;
  for (const node of world.nodes) {
    if (Math.hypot(node.x - x, node.y - y) < BUILD[kind].radius + 20) return false;
  }
  for (const s of world.structures) {
    if (Math.hypot(s.x - x, s.y - y) < BUILD[kind].radius + s.radius + 8) return false;
  }
  return true;
}

export function addStructure(world, kind, x, y) {
  const def = BUILD[kind];
  const s = { kind, x, y, hp: def.hp, maxHp: def.hp, lit: kind === 'campfire' || kind === 'torch', fuel: kind === 'campfire' ? 100 : 0 };
  world.structures.push(s);
  return s;
}

export function canAfford(inv, kind) {
  const cost = COSTS[kind];
  return Object.entries(cost).every(([res, n]) => (inv[res] ?? 0) >= n);
}

export function payCost(inv, kind) {
  const cost = COSTS[kind];
  for (const [res, n] of Object.entries(cost)) inv[res] -= n;
}

// Spawn the night's wolves at the world's edge, away from the player.
export function spawnWolves(world, player, count, rng) {
  const size = WORLD.tiles * WORLD.tile;
  for (let i = 0; i < count; i++) {
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      const side = randPick(rng, ['n', 's', 'e', 'w']);
      if (side === 'n') { x = randInt(rng, 60, size - 60); y = 60; }
      if (side === 's') { x = randInt(rng, 60, size - 60); y = size - 60; }
      if (side === 'e') { x = size - 60; y = randInt(rng, 60, size - 60); }
      if (side === 'w') { x = 60; y = randInt(rng, 60, size - 60); }
      tries++;
    } while (tries < 20 && Math.hypot(x - player.x, y - player.y) < 420);
    world.wolves.push({ x, y, hp: WOLF.hp, state: 'hunt', biteTimer: 0, targetWall: null, flash: 0 });
  }
}

export function addFloater(world, x, y, text, color) {
  world.floaters.push({ x, y, text, color, life: 1.4 });
}

export function addToast(world, text) {
  world.toasts.push({ text, life: 4 });
  if (world.toasts.length > 3) world.toasts.shift();
}
