// Staged scenes for screenshots: ?shot=day|dusk|night|dawn.
// Each one poses the live game (real state, real render code) at a moment
// that shows the game at its best, then freezes the simulation so the
// frame a screenshot takes is the frame that was posed. The title screen
// is the default (?shot=start or no query). Nothing here is a mock: the
// same world, structures and wolves a player would meet.
import { WORLD, BUILD } from './config.js';
import { addStructure, addFloater, addToast, nearestNode } from './world.js';

function valeCentre() {
  const c = (WORLD.tiles * WORLD.tile) / 2;
  return { x: c, y: c };
}

// Clear nodes around the camp so placed structures never overlap a tree.
function clearCamp(world, cx, cy, r) {
  world.nodes = world.nodes.filter((n) => Math.hypot(n.x - cx, n.y - cy) > r);
}

// A small defended camp: one campfire, two torches, a wall arc, spikes.
function buildCamp(G) {
  const { x: cx, y: cy } = valeCentre();
  clearCamp(G.world, cx, cy, 190);
  addStructure(G.world, 'campfire', cx, cy + 40);
  addStructure(G.world, 'torch', cx - 90, cy - 30);
  addStructure(G.world, 'torch', cx + 90, cy - 30);
  addStructure(G.world, 'wall', cx - 70, cy + 110);
  addStructure(G.world, 'wall', cx, cy + 118);
  addStructure(G.world, 'wall', cx + 70, cy + 110);
  addStructure(G.world, 'spikes', cx - 120, cy + 60);
  addStructure(G.world, 'spikes', cx + 120, cy + 60);
}

function poseWolf(G, x, y, state) {
  const p = G.player;
  const dx = p.x - x;
  const dy = p.y - y;
  const d = Math.hypot(dx, dy) || 1;
  G.world.wolves.push({ x, y, hp: 34, state, biteTimer: 0, targetWall: null, flash: 0, faceX: dx / d, faceY: dy / d });
}

export function applyShot(G, name) {
  const { x: cx, y: cy } = valeCentre();
  G.phase = 'play';
  G.shotFrozen = true; // the simulation holds still for the screenshot
  const p = G.player;
  p.x = cx;
  p.y = cy - 60;
  p.vx = 0;
  p.vy = 0;
  p.faceX = 0;
  p.faceY = 1;

  if (name === 'day') {
    G.day = 1;
    G.cycleT = 0.25;
    G.score = 120;
    p.inv = { wood: 5, stone: 2, fiber: 3, berries: 2, meals: 0 };
    // Stand beside a pine, axe mid-swing, wood flying off it.
    const tree = nearestNode(G.world, p.x, p.y, 500);
    if (tree) {
      const dx = tree.x - p.x;
      const dy = tree.y - p.y;
      const d = Math.hypot(dx, dy) || 1;
      p.x = tree.x - (dx / d) * 62;
      p.y = tree.y - (dy / d) * 62;
      p.faceX = dx / d;
      p.faceY = dy / d;
      p.swingT = 0.14;
      p.swingTarget = tree;
      addFloater(G.world, tree.x, tree.y - 30, '+2 Wood', '#ffd23e');
    }
    G.camX = p.x - 640;
    G.camY = p.y - 360;
    addToast(G.world, 'Chop pines for wood — build before dark');
  } else if (name === 'dusk') {
    G.day = 1;
    G.cycleT = 0.58;
    G.score = 640;
    p.inv = { wood: 12, stone: 6, fiber: 4, berries: 5, meals: 1 };
    buildCamp(G);
    G.buildOpen = true;
    G.buildSel = 'wall';
    G.ghost = { x: cx - 150, y: cy + 40 };
    G.ghostOk = true;
    G.banner = 'Dusk — build now, the wolves come at night';
    G.bannerLife = 1;
    G.camX = p.x - 640;
    G.camY = p.y - 360;
  } else if (name === 'night') {
    G.day = 2;
    G.cycleT = 0.78;
    G.score = 2540;
    p.hp = 64;
    p.hunger = 41;
    p.inv = { wood: 9, stone: 7, fiber: 6, berries: 4, meals: 2 };
    buildCamp(G);
    poseWolf(G, cx - 170, cy - 140, 'hunt');
    poseWolf(G, cx + 165, cy - 165, 'hunt');
    poseWolf(G, cx + 20, cy - 215, 'hunt');
    G.banner = 'Night 2 — the wolves are coming';
    G.bannerLife = 1;
    G.camX = p.x - 640;
    G.camY = p.y - 360;
  } else if (name === 'dawn') {
    G.day = 2;
    G.cycleT = 0.97;
    G.score = 2540;
    G.nightsSurvived = 1;
    p.hp = 82;
    p.hunger = 58;
    p.inv = { wood: 6, stone: 4, fiber: 5, berries: 3, meals: 1 };
    buildCamp(G);
    poseWolf(G, cx + 320, cy - 240, 'flee');
    addToast(G.world, 'Night 1 survived — dawn breaks over the vale');
    G.banner = 'Dawn — you lived to see another day';
    G.bannerLife = 1;
    G.camX = p.x - 640;
    G.camY = p.y - 360;
  }
  // Keep the camera inside the world.
  const size = WORLD.tiles * WORLD.tile;
  G.camX = Math.max(0, Math.min(size - 1280, G.camX));
  G.camY = Math.max(0, Math.min(size - 720, G.camY));
  return true;
}
