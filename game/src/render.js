// All drawing for Emberfall: terrain, nodes, structures, wolves, the
// wanderer, day/night light, and the HUD. render.js never mutates game
// state; it reads the state main.js owns and paints one frame.
import { WORLD, DAY, BUILD, COSTS, COLORS } from './config.js';
import { TILE, tileAt } from './world.js';
import { tileHash } from './random.js';

const VIEW_W = 1280;
const VIEW_H = 720;

// Darkness of the world for a point in the day cycle (0 = noon, 1 = pitch night).
export function darknessAt(cycleT) {
  if (cycleT < DAY.dayEnd) return 0;
  if (cycleT < DAY.duskEnd) return ((cycleT - DAY.dayEnd) / (DAY.duskEnd - DAY.dayEnd)) * 0.55;
  if (cycleT < DAY.nightEnd) return 0.55 + ((cycleT - DAY.duskEnd) / (DAY.nightEnd - DAY.duskEnd)) * 0.25;
  return 0.8 - ((cycleT - DAY.nightEnd) / (1 - DAY.nightEnd)) * 0.8;
}

export function phaseName(cycleT) {
  if (cycleT < DAY.dayEnd) return 'Day';
  if (cycleT < DAY.duskEnd) return 'Dusk';
  if (cycleT < DAY.nightEnd) return 'Night';
  return 'Dawn';
}

export function isNight(cycleT) {
  return cycleT >= DAY.duskEnd && cycleT < DAY.nightEnd;
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function groundColor(kind, tx, ty) {
  const h = tileHash(tx, ty, 7);
  if (kind === TILE.WATER) return h < 0.5 ? '#2a6484' : '#33779a';
  if (kind === TILE.SAND) return h < 0.5 ? '#b09a62' : '#a68f57';
  if (kind === TILE.FOREST) return h < 0.5 ? '#3f6b2c' : '#466f31';
  if (kind === TILE.ROCKY) return h < 0.5 ? '#6d6a58' : '#76735f';
  if (h < 0.33) return COLORS.grassA;
  if (h < 0.66) return COLORS.grassB;
  return COLORS.grassC;
}

function drawGround(ctx, world, camX, camY) {
  const t = WORLD.tile;
  const x0 = Math.max(0, Math.floor(camX / t));
  const y0 = Math.max(0, Math.floor(camY / t));
  const x1 = Math.min(WORLD.tiles - 1, Math.ceil((camX + VIEW_W) / t));
  const y1 = Math.min(WORLD.tiles - 1, Math.ceil((camY + VIEW_H) / t));
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const kind = world.tiles[ty * WORLD.tiles + tx];
      ctx.fillStyle = groundColor(kind, tx, ty);
      ctx.fillRect(tx * t - camX, ty * t - camY, t + 1, t + 1);
      // Speckles: pebbles on rock, tufts on grass, ripples on water.
      const h1 = tileHash(tx, ty, 11);
      const px = tx * t + 8 + h1 * 26;
      const py = ty * t + 8 + tileHash(tx, ty, 13) * 26;
      if (kind === TILE.WATER) {
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px - camX, py - camY, 5 + h1 * 4, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      } else if (kind === TILE.ROCKY) {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.arc(px - camX, py - camY, 3 + h1 * 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(0,0,0,0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - camX, py - camY);
        ctx.lineTo(px - camX + 3, py - camY - 6);
        ctx.moveTo(px - camX + 6, py - camY);
        ctx.lineTo(px - camX + 9, py - camY - 5);
        ctx.stroke();
      }
    }
  }
  // World edge: dark treeline beyond the vale.
  ctx.strokeStyle = 'rgba(10,30,12,0.9)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5 - camX, 5 - camY, WORLD.tiles * t - 10, WORLD.tiles * t - 10);
}

function drawNode(ctx, node, camX, camY, time) {
  const x = node.x - camX;
  const y = node.y - camY;
  const sway = Math.sin(time * 1.3 + node.sway) * 2;
  const hpFrac = node.hp / node.maxHp;
  if (node.kind === 'tree' || node.kind === 'oak') {
    // Trunk.
    ctx.fillStyle = '#5d4126';
    ctx.fillRect(x - 4, y - 6, 8, 16);
    if (node.kind === 'tree') {
      ctx.fillStyle = hpFrac > 0.66 ? COLORS.pine : hpFrac > 0.33 ? '#2c5c33' : '#3a6b3a';
      for (let i = 0; i < 3; i++) {
        const w = 34 - i * 9;
        const yy = y - 8 - i * 13;
        ctx.beginPath();
        ctx.moveTo(x - w / 2 + sway * (i + 1) * 0.3, yy);
        ctx.lineTo(x + w / 2 + sway * (i + 1) * 0.3, yy);
        ctx.lineTo(x + sway * (i + 1) * 0.3, yy - 18);
        ctx.closePath();
        ctx.fill();
      }
    } else {
      ctx.fillStyle = hpFrac > 0.5 ? COLORS.oak : '#557a35';
      ctx.beginPath();
      ctx.arc(x - 12 + sway, y - 22, 15, 0, Math.PI * 2);
      ctx.arc(x + 12 + sway, y - 22, 15, 0, Math.PI * 2);
      ctx.arc(x + sway, y - 34, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#7a4a1e';
      ctx.beginPath();
      ctx.arc(x - 6 + sway, y - 26, 2.5, 0, Math.PI * 2);
      ctx.arc(x + 8 + sway, y - 30, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'boulder') {
    ctx.fillStyle = COLORS.rockDark;
    ctx.beginPath();
    ctx.moveTo(x - 20, y + 8);
    ctx.lineTo(x - 14, y - 14);
    ctx.lineTo(x + 6, y - 18);
    ctx.lineTo(x + 20, y + 2);
    ctx.lineTo(x + 12, y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.moveTo(x - 16, y + 6);
    ctx.lineTo(x - 11, y - 11);
    ctx.lineTo(x + 5, y - 14);
    ctx.lineTo(x + 15, y + 1);
    ctx.lineTo(x + 9, y + 7);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(x - 11, y - 11);
    ctx.lineTo(x + 5, y - 14);
    ctx.lineTo(x + 2, y - 6);
    ctx.closePath();
    ctx.fill();
  } else if (node.kind === 'bush') {
    ctx.fillStyle = '#2e5c26';
    ctx.beginPath();
    ctx.arc(x - 10, y - 4, 11, 0, Math.PI * 2);
    ctx.arc(x + 10, y - 4, 11, 0, Math.PI * 2);
    ctx.arc(x, y - 12, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.berry;
    const berries = Math.ceil(hpFrac * 5);
    for (let i = 0; i < berries; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 10, y - 6 + Math.sin(a) * 7, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (node.kind === 'grass') {
    ctx.strokeStyle = COLORS.fiber;
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 7, y + 6);
      ctx.quadraticCurveTo(x + i * 7 + sway, y - 8, x + i * 9 + sway * 1.5, y - 16);
      ctx.stroke();
    }
  }
  // Damage cracks as a node is worn down.
  if (hpFrac < 1 && hpFrac > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 8, y - 26);
    ctx.lineTo(x - 2, y - 18);
    ctx.lineTo(x - 7, y - 10);
    ctx.stroke();
  }
}

function drawStructure(ctx, s, camX, camY, time) {
  const x = s.x - camX;
  const y = s.y - camY;
  const flick = Math.sin(time * 9 + s.x) * 0.5 + Math.sin(time * 13 + s.y) * 0.5;
  if (s.kind === 'campfire') {
    // Stone ring.
    ctx.fillStyle = COLORS.rockDark;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 16, y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Logs.
    ctx.strokeStyle = '#5d4126';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 4);
    ctx.lineTo(x + 10, y + 4);
    ctx.moveTo(x + 10, y - 4);
    ctx.lineTo(x - 10, y + 4);
    ctx.stroke();
    if (s.lit) {
      const fh = 20 + flick * 3;
      ctx.fillStyle = COLORS.fire;
      ctx.beginPath();
      ctx.moveTo(x - 9, y);
      ctx.quadraticCurveTo(x - 7, y - fh, x, y - fh - 8);
      ctx.quadraticCurveTo(x + 7, y - fh, x + 9, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = COLORS.fireCore;
      ctx.beginPath();
      ctx.moveTo(x - 5, y);
      ctx.quadraticCurveTo(x - 3, y - fh * 0.55, x, y - fh * 0.7);
      ctx.quadraticCurveTo(x + 3, y - fh * 0.55, x + 5, y);
      ctx.closePath();
      ctx.fill();
    }
  } else if (s.kind === 'torch') {
    ctx.fillStyle = '#5d4126';
    ctx.fillRect(x - 3, y - 14, 6, 20);
    if (s.lit) {
      ctx.fillStyle = COLORS.fire;
      ctx.beginPath();
      ctx.arc(x, y - 18 + flick, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.fireCore;
      ctx.beginPath();
      ctx.arc(x, y - 18 + flick, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (s.kind === 'wall') {
    // Three stacked logs, ends showing.
    for (let i = 0; i < 3; i++) {
      const yy = y + 8 - i * 9;
      ctx.fillStyle = i % 2 ? COLORS.wall : COLORS.wallDark;
      rr(ctx, x - 22, yy - 4, 44, 8, 4);
      ctx.fill();
    }
    ctx.fillStyle = '#c9a06a';
    ctx.beginPath();
    ctx.arc(x - 22, y - 1, 4, 0, Math.PI * 2);
    ctx.arc(x + 22, y - 1, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (s.kind === 'spikes') {
    ctx.fillStyle = '#4a3a22';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, 20, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8cdb4';
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j += 2) {
        ctx.beginPath();
        ctx.moveTo(x + i * 11 - 4, y + 4 + j * 2);
        ctx.lineTo(x + i * 11, y - 14 - Math.abs(i) * 2);
        ctx.lineTo(x + i * 11 + 4, y + 4 + j * 2);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
  // Breakage: a damaged structure shows cracks / a lean.
  const frac = s.hp / s.maxHp;
  if (frac < 0.6) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 10, y - 8);
    ctx.lineTo(x - 2, y + 2);
    ctx.lineTo(x - 8, y + 10);
    ctx.stroke();
  }
  if (frac < 1) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 18, y - 30, 36, 5);
    ctx.fillStyle = frac > 0.5 ? '#7fd07f' : frac > 0.25 ? '#e8c33c' : '#e05a4e';
    ctx.fillRect(x - 18, y - 30, 36 * frac, 5);
  }
}

function drawWolf(ctx, w, camX, camY, time) {
  const x = w.x - camX;
  const y = w.y - camY;
  const bob = Math.sin(time * 10 + w.x * 0.1) * 2;
  const dir = w.faceX >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(x, y + bob * 0.3);
  if (w.flash > 0) ctx.globalAlpha = 0.7;
  // Tail.
  ctx.strokeStyle = COLORS.wolfDark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-dir * 16, -4);
  ctx.quadraticCurveTo(-dir * 26, -8 + Math.sin(time * 6 + w.y) * 3, -dir * 24, 2);
  ctx.stroke();
  // Body.
  ctx.fillStyle = w.flash > 0 ? '#ffffff' : COLORS.wolf;
  ctx.beginPath();
  ctx.ellipse(0, -6, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head.
  ctx.beginPath();
  ctx.arc(dir * 18, -12, 10, 0, Math.PI * 2);
  ctx.fill();
  // Ears.
  ctx.fillStyle = w.flash > 0 ? '#ffffff' : COLORS.wolfDark;
  ctx.beginPath();
  ctx.moveTo(dir * 12, -20);
  ctx.lineTo(dir * 15, -30);
  ctx.lineTo(dir * 20, -20);
  ctx.closePath();
  ctx.fill();
  // Snout.
  ctx.fillStyle = w.flash > 0 ? '#ffffff' : COLORS.wolfDark;
  ctx.beginPath();
  ctx.moveTo(dir * 24, -14);
  ctx.lineTo(dir * 32, -10);
  ctx.lineTo(dir * 24, -7);
  ctx.closePath();
  ctx.fill();
  // Eye: red glow at night, amber by day.
  ctx.fillStyle = '#ff2e2e';
  ctx.beginPath();
  ctx.arc(dir * 20, -14, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = COLORS.wolfDark;
  ctx.lineWidth = 4;
  const step = Math.sin(time * 12 + w.x * 0.2) * 4;
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(-10 + step, 10);
  ctx.moveTo(10, 2);
  ctx.lineTo(10 - step, 10);
  ctx.stroke();
  ctx.restore();
  if (w.hp < 34) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 16, y - 34, 32, 5);
    ctx.fillStyle = '#e05a4e';
    ctx.fillRect(x - 16, y - 34, 32 * (w.hp / 34), 5);
  }
}

function drawPlayer(ctx, p, camX, camY, time) {
  const x = p.x - camX;
  const y = p.y - camY;
  const moving = Math.hypot(p.vx, p.vy) > 10;
  const step = moving ? Math.sin(time * 11) * 4 : 0;
  const dir = p.faceX >= 0 ? 1 : -1;
  ctx.save();
  ctx.translate(x, y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#2a2118';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(-4 + step, 12);
  ctx.moveTo(4, 2);
  ctx.lineTo(4 - step, 12);
  ctx.stroke();
  // Cloak.
  ctx.fillStyle = COLORS.cloak;
  ctx.beginPath();
  ctx.moveTo(-11, 12);
  ctx.quadraticCurveTo(-13, -6, -6, -10);
  ctx.lineTo(6, -10);
  ctx.quadraticCurveTo(13, -6, 11, 12);
  ctx.closePath();
  ctx.fill();
  // Belt + satchel.
  ctx.fillStyle = '#c9a06a';
  ctx.fillRect(-11, 2, 22, 3);
  // Hooded head.
  ctx.fillStyle = '#24395c';
  ctx.beginPath();
  ctx.arc(0, -16, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c98a';
  ctx.beginPath();
  ctx.arc(dir * 3, -15, 6, 0, Math.PI * 2);
  ctx.fill();
  // Lantern in the leading hand.
  const lx = dir * 14;
  ctx.strokeStyle = '#3a2c14';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(dir * 8, -2);
  ctx.lineTo(lx, 2);
  ctx.stroke();
  ctx.fillStyle = '#2c2110';
  ctx.fillRect(lx - 3, 0, 6, 8);
  ctx.fillStyle = COLORS.lantern;
  ctx.beginPath();
  ctx.arc(lx, 4, 3 + Math.sin(time * 7) * 0.6, 0, Math.PI * 2);
  ctx.fill();
  // Axe swing.
  if (p.swingT > 0) {
    const prog = 1 - p.swingT / 0.28;
    const ang = -1.2 + prog * 2.4;
    const ax = Math.cos(ang) * 26;
    const ay = Math.sin(ang) * 26 - 8;
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-dir * 8, -2);
    ctx.lineTo(ax, ay);
    ctx.stroke();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(ax, ay, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawFloaters(ctx, world, camX, camY) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px Georgia, serif';
  for (const f of world.floaters) {
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x - camX, f.y - camY - (1.4 - f.life) * 34);
  }
  ctx.globalAlpha = 1;
}

function drawLights(ctx, G, camX, camY) {
  const dark = darknessAt(G.cycleT);
  if (dark <= 0.01) return;
  const light = document.createElement('canvas');
  light.width = VIEW_W;
  light.height = VIEW_H;
  const lctx = light.getContext('2d');
  lctx.fillStyle = `rgba(6,10,34,${dark})`;
  lctx.fillRect(0, 0, VIEW_W, VIEW_H);
  lctx.globalCompositeOperation = 'destination-out';
  const hole = (x, y, r, strength) => {
    const g = lctx.createRadialGradient(x, y, 4, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(x, y, r, 0, Math.PI * 2);
    lctx.fill();
  };
  // Lantern glow around the player.
  hole(G.player.x - camX, G.player.y - camY, 150, 0.85);
  for (const s of G.world.structures) {
    if (!s.lit) continue;
    const r = s.kind === 'campfire' ? 210 : 130;
    hole(s.x - camX, s.y - camY, r, 0.95);
  }
  ctx.drawImage(light, 0, 0);
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  rr(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0) {
    rr(ctx, x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4, 4);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, 5);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + h / 2 + 5);
}

function drawHud(ctx, G) {
  const p = G.player;
  ctx.textAlign = 'left';
  // Top-left: vitals.
  ctx.fillStyle = 'rgba(10,16,10,0.55)';
  rr(ctx, 14, 12, 250, 64, 10);
  ctx.fill();
  bar(ctx, 24, 22, 230, 18, p.hp / 100, '#c0392b', `♥ ${Math.ceil(p.hp)}`);
  bar(ctx, 24, 46, 230, 18, p.hunger / 100, '#d98a2b', `🍖 ${Math.ceil(p.hunger)}`);
  // Top-center: day dial.
  const cx = VIEW_W / 2;
  ctx.fillStyle = 'rgba(10,16,10,0.55)';
  rr(ctx, cx - 130, 12, 260, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${G.day} — ${phaseName(G.cycleT)}`, cx, 34);
  // Sun/moon arc.
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, 58, 16, Math.PI, 0);
  ctx.stroke();
  const ang = Math.PI + G.cycleT * Math.PI;
  const ox = cx + Math.cos(ang) * 16;
  const oy = 58 - Math.sin(ang) * 16;
  ctx.fillStyle = isNight(G.cycleT) ? '#e8ecf5' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(ox, oy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = '#cfd6c2';
  ctx.fillText(G.day < DAY.nightsToWin ? `${DAY.nightsToWin - G.day + 1} nights to survive` : 'Final night — hold on!', cx, 78);
  // Top-right: score.
  ctx.fillStyle = 'rgba(10,16,10,0.55)';
  rr(ctx, VIEW_W - 214, 12, 200, 52, 10);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Score ${G.score}`, VIEW_W - 26, 34);
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = '#cfd6c2';
  ctx.fillText(`Best ${G.best} · Wolves felled ${p.kills}`, VIEW_W - 26, 53);
  // Bottom: inventory hotbar.
  const inv = [
    ['🪵', 'Wood', p.inv.wood],
    ['🪨', 'Stone', p.inv.stone],
    ['🌾', 'Fiber', p.inv.fiber],
    ['🫐', 'Berries', p.inv.berries],
    ['🍲', 'Meals', p.inv.meals],
  ];
  const bw = 74;
  const totalW = inv.length * bw + (inv.length - 1) * 8;
  let hx = (VIEW_W - totalW) / 2;
  const hy = VIEW_H - 58;
  ctx.textAlign = 'center';
  for (const [icon, name, n] of inv) {
    ctx.fillStyle = 'rgba(10,16,10,0.6)';
    rr(ctx, hx, hy, bw, 46, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    rr(ctx, hx, hy, bw, 46, 8);
    ctx.stroke();
    ctx.font = '20px Georgia, serif';
    ctx.fillText(icon, hx + bw / 2, hy + 22);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillText(`${name} ${n}`, hx + bw / 2, hy + 40);
    hx += bw + 8;
  }
  // Build menu.
  if (G.buildOpen) {
    const items = ['campfire', 'torch', 'wall', 'spikes'];
    const mw = 430;
    const mx = (VIEW_W - mw) / 2;
    const my = VIEW_H - 190;
    ctx.fillStyle = 'rgba(10,16,10,0.78)';
    rr(ctx, mx, my, mw, 118, 10);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('BUILD  —  press 1–4, then click the ground', VIEW_W / 2, my + 22);
    ctx.font = '13px Georgia, serif';
    items.forEach((kind, i) => {
      const def = BUILD[kind];
      const cost = Object.entries(COSTS[kind]).map(([r, n]) => `${n} ${r}`).join(' + ');
      const bx = mx + 14 + i * 104;
      const by = my + 34;
      const sel = G.buildSel === kind;
      ctx.fillStyle = sel ? 'rgba(255,210,62,0.3)' : 'rgba(255,255,255,0.07)';
      rr(ctx, bx, by, 96, 70, 8);
      ctx.fill();
      if (sel) {
        ctx.strokeStyle = '#ffd23e';
        ctx.lineWidth = 2;
        rr(ctx, bx, by, 96, 70, 8);
        ctx.stroke();
      }
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px Georgia, serif';
      ctx.fillText(`${def.key} · ${def.name}`, bx + 48, by + 20);
      ctx.font = '12px Georgia, serif';
      ctx.fillStyle = '#cfd6c2';
      ctx.fillText(cost, bx + 48, by + 40);
      ctx.fillStyle = canAffordNow(G, kind) ? '#8fd68f' : '#e05a4e';
      ctx.fillText(canAffordNow(G, kind) ? 'ready' : 'need more', bx + 48, by + 58);
    });
  } else if (G.phase === 'play') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('B build · Q eat · C cook at fire · F stoke · P pause · M mute', VIEW_W / 2, VIEW_H - 66);
  }
  // Toasts.
  ctx.textAlign = 'left';
  ctx.font = 'bold 14px Georgia, serif';
  G.world.toasts.forEach((t, i) => {
    ctx.globalAlpha = Math.min(1, t.life);
    ctx.fillStyle = 'rgba(10,16,10,0.65)';
    const w = ctx.measureText(t.text).width + 20;
    rr(ctx, 14, VIEW_H - 130 - i * 30, w, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(t.text, 24, VIEW_H - 113 - i * 30);
  });
  ctx.globalAlpha = 1;
  // Banner (night warnings, dawn relief).
  if (G.banner) {
    ctx.globalAlpha = Math.min(1, G.bannerLife);
    ctx.fillStyle = 'rgba(10,16,10,0.7)';
    const w = ctx.measureText(G.banner).width + 40;
    rr(ctx, (VIEW_W - w) / 2, 96, w, 38, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 18px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(G.banner, VIEW_W / 2, 121);
    ctx.globalAlpha = 1;
  }
  // Ghost placement preview.
  if (G.buildOpen && G.ghost) {
    const ok = G.ghostOk;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(G.ghost.x - G.camX, G.ghost.y - G.camY);
    ctx.fillStyle = ok ? '#7fd07f' : '#e05a4e';
    ctx.beginPath();
    ctx.arc(0, 0, BUILD[G.buildSel].radius + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Vignette.
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.45, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.85);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function canAffordNow(G, kind) {
  const cost = COSTS[kind];
  return Object.entries(cost).every(([r, n]) => (G.player.inv[r] ?? 0) >= n);
}

function drawTitle(ctx, G) {
  ctx.fillStyle = '#101a12';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Painted backdrop: a vale at dusk behind the title.
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, '#1c2f4a');
  g.addColorStop(0.55, '#3a4a2e');
  g.addColorStop(1, '#101a12');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = '#ff9a2e';
  ctx.beginPath();
  ctx.arc(VIEW_W - 260, 150, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,154,46,0.25)';
  ctx.beginPath();
  ctx.arc(VIEW_W - 260, 150, 80, 0, Math.PI * 2);
  ctx.fill();
  // Pines along the bottom.
  ctx.fillStyle = '#16281a';
  for (let i = 0; i < 14; i++) {
    const x = 40 + i * 92;
    const h = 90 + ((i * 37) % 60);
    ctx.beginPath();
    ctx.moveTo(x - 34, VIEW_H);
    ctx.lineTo(x, VIEW_H - h);
    ctx.lineTo(x + 34, VIEW_H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERFALL', VIEW_W / 2, 210);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText('Survive the Hollow Vale — five nights, one lantern.', VIEW_W / 2, 258);
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#cfd6c2';
  const lines = [
    'Gather wood, stone, fiber and berries by day.',
    'Build campfires, torches, log walls and spike traps before dark.',
    'Wolves hunt at night. Cook meals at a lit fire. Survive 5 nights.',
    '',
    'WASD / arrows move · mouse aims · click (or Space) chop, mine & fight',
    'B build menu · 1–4 choose · Q eat · C cook · F stoke the fire · P pause',
  ];
  lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 320 + i * 28));
  const pulse = 0.65 + Math.sin(G.time * 3) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('Press ENTER to begin', VIEW_W / 2, 540);
  ctx.globalAlpha = 1;
  if (G.best > 0) {
    ctx.fillStyle = '#ffd23e';
    ctx.font = '15px Georgia, serif';
    ctx.fillText(`Best score: ${G.best}`, VIEW_W / 2, 580);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('An original game — art, sound and music made for this vale. No files loaded from the network.', VIEW_W / 2, VIEW_H - 24);
}

function drawEnd(ctx, G, won) {
  ctx.fillStyle = won ? 'rgba(16,40,20,0.82)' : 'rgba(40,10,10,0.82)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd23e' : '#ff8a7a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText(won ? 'DAWN BREAKS' : 'THE VALE CLAIMS YOU', VIEW_W / 2, 250);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(
    won
      ? `You survived all five nights of the Hollow Vale.`
      : G.loseReason || 'Your lantern goes dark.',
    VIEW_W / 2,
    300,
  );
  ctx.font = '17px Georgia, serif';
  ctx.fillStyle = '#cfd6c2';
  ctx.fillText(`Score ${G.score}  ·  Nights survived ${G.nightsSurvived}  ·  Wolves felled ${G.player.kills}  ·  Best ${G.best}`, VIEW_W / 2, 350);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px Georgia, serif';
  const pulse = 0.65 + Math.sin(G.time * 3) * 0.35;
  ctx.globalAlpha = pulse;
  ctx.fillText('Press ENTER to play again', VIEW_W / 2, 430);
  ctx.globalAlpha = 1;
}

// One frame. G is the whole game state; ctx is the canvas 2D context.
export function render(ctx, G) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (G.phase === 'title') {
    drawTitle(ctx, G);
    return;
  }
  const camX = G.camX;
  const camY = G.camY;
  drawGround(ctx, G.world, camX, camY);
  // Y-sorted drawables: nodes, structures, wolves, player.
  const drawables = [];
  for (const n of G.world.nodes) drawables.push({ y: n.y, draw: () => drawNode(ctx, n, camX, camY, G.time) });
  for (const s of G.world.structures) drawables.push({ y: s.y, draw: () => drawStructure(ctx, s, camX, camY, G.time) });
  for (const w of G.world.wolves) drawables.push({ y: w.y, draw: () => drawWolf(ctx, w, camX, camY, G.time) });
  drawables.push({ y: G.player.y, draw: () => drawPlayer(ctx, G.player, camX, camY, G.time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawFloaters(ctx, G.world, camX, camY);
  drawLights(ctx, G, camX, camY);
  drawHud(ctx, G);
  if (G.phase === 'paused') {
    ctx.fillStyle = 'rgba(8,12,8,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 10);
    ctx.font = '18px Georgia, serif';
    ctx.fillText('Press P to carry on', VIEW_W / 2, VIEW_H / 2 + 30);
  }
  if (G.phase === 'won') drawEnd(ctx, G, true);
  if (G.phase === 'lost') drawEnd(ctx, G, false);
}
