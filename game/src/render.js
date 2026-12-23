// render.js — all drawing: a pre-rendered sunset circuit (grass,
// pond, kerbs, grandstand, trees), karts with drift smoke and boost
// flames, and the HUD a racer reads at speed: place, lap, standings
// tower, minimap, item slot and drift-charge bar.

import { ROAD_HALF, SAMPLES, CUT, trackBounds, wrapIndex } from './track.js';
import { LAPS, ITEMS } from './race.js';

export const VIEW_W = 1280, VIEW_H = 720;
const FONT = '"Trebuchet MS","Segoe UI",system-ui,sans-serif';

export const ordinal = (n) =>
  n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');

export function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20,12,30,0.55)';
  ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

// ---- static world, painted once -------------------------------------
export function makeWorldCanvas(track, scenery, rng) {
  const b = trackBounds(track);
  const pad = 460;
  const ox = b.minX - pad, oy = b.minY - pad;
  const w = Math.ceil(b.maxX - b.minX + pad * 2);
  const h = Math.ceil(b.maxY - b.minY + pad * 2);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.translate(-ox, -oy);

  // Meadow base with mown patches and speckle.
  const grad = ctx.createLinearGradient(0, b.minY - pad, 0, b.maxY + pad);
  grad.addColorStop(0, '#7fae56');
  grad.addColorStop(0.55, '#6da34f');
  grad.addColorStop(1, '#5d9247');
  ctx.fillStyle = grad;
  ctx.fillRect(ox, oy, w, h);
  for (let i = 0; i < 240; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,240,180,0.05)' : 'rgba(30,80,30,0.06)';
    ctx.beginPath();
    ctx.ellipse(ox + rng() * w, oy + rng() * h, 60 + rng() * 220, 30 + rng() * 90, rng() * 3, 0, 6.29);
    ctx.fill();
  }
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,220,0.10)' : 'rgba(20,60,20,0.12)';
    ctx.fillRect(ox + rng() * w, oy + rng() * h, 3, 3);
  }
  // Wildflower drifts.
  const flowerColors = ['#ffd6e8', '#fff3b0', '#ffffff', '#c5f6fa'];
  for (let i = 0; i < 46; i++) {
    const cx = ox + rng() * w, cy = oy + rng() * h;
    ctx.fillStyle = flowerColors[i % flowerColors.length];
    for (let j = 0; j < 14; j++) {
      ctx.beginPath();
      ctx.arc(cx + (rng() - 0.5) * 90, cy + (rng() - 0.5) * 46, 2.6, 0, 6.29);
      ctx.fill();
    }
  }

  // The pond in the west infield.
  const pond = scenery.pond;
  const pg = ctx.createRadialGradient(pond.x, pond.y, 30, pond.x, pond.y, pond.rx);
  pg.addColorStop(0, '#7fd4e8'); pg.addColorStop(0.75, '#3f9dbd'); pg.addColorStop(1, '#2b7d9c');
  ctx.fillStyle = '#c9b078';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx + 22, pond.ry + 18, 0.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = pg;
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0.2, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.ellipse(pond.x + (rng() - 0.5) * pond.rx, pond.y + (rng() - 0.5) * pond.ry,
      26 + rng() * 60, 7 + rng() * 10, 0.2, 0.3, 2.6);
    ctx.stroke();
  }

  // Dirt shortcut across the hairpin, rutted and inviting.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#a97c4c'; ctx.lineWidth = 168;
  ctx.beginPath(); ctx.moveTo(CUT.a[0], CUT.a[1]); ctx.lineTo(CUT.b[0], CUT.b[1]); ctx.stroke();
  ctx.strokeStyle = '#bd8f5a'; ctx.lineWidth = 138;
  ctx.beginPath(); ctx.moveTo(CUT.a[0], CUT.a[1]); ctx.lineTo(CUT.b[0], CUT.b[1]); ctx.stroke();
  ctx.strokeStyle = 'rgba(90,60,30,0.35)'; ctx.lineWidth = 9; ctx.setLineDash([26, 30]);
  for (const off of [-34, 34]) {
    ctx.beginPath();
    ctx.moveTo(CUT.a[0] + off, CUT.a[1]); ctx.lineTo(CUT.b[0] + off, CUT.b[1]);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Kerbs first (red/white), then asphalt, then painted lines.
  const path = (offset) => {
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i += 3) {
      const p = track.pts[wrapIndex(i)];
      const x = p.x + p.nx * offset, y = p.y + p.ny * offset;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  path(0); ctx.strokeStyle = '#f4f1ea'; ctx.lineWidth = (ROAD_HALF + 17) * 2; ctx.stroke();
  path(0); ctx.strokeStyle = '#d64541'; ctx.lineWidth = (ROAD_HALF + 17) * 2;
  ctx.setLineDash([52, 52]); ctx.stroke(); ctx.setLineDash([]);
  path(0); ctx.strokeStyle = '#4a4e57'; ctx.lineWidth = ROAD_HALF * 2; ctx.stroke();
  path(0); ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = ROAD_HALF * 1.25; ctx.stroke();
  for (const off of [-(ROAD_HALF - 9), ROAD_HALF - 9]) {
    path(off); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.stroke();
  }
  path(0); ctx.strokeStyle = 'rgba(255,244,200,0.4)'; ctx.lineWidth = 6;
  ctx.setLineDash([36, 44]); ctx.stroke(); ctx.setLineDash([]);
  // Asphalt grain.
  for (let i = 0; i < 2600; i++) {
    const p = track.pts[Math.floor(rng() * SAMPLES)];
    const off = (rng() - 0.5) * ROAD_HALF * 1.85;
    ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.10)';
    ctx.fillRect(p.x + p.nx * off, p.y + p.ny * off, 3.4, 3.4);
  }

  // Start/finish checker band + grid slots.
  const s0 = track.pts[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(Math.atan2(s0.ty, s0.tx));
  const cell = 21.5;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 2; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#21242b' : '#f8f9fa';
    ctx.fillRect(-cell + c * cell, -ROAD_HALF + r * cell, cell, cell);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 4;
  for (let row = 0; row < 4; row++) for (const side of [-40, 40]) {
    ctx.strokeRect(-118 - row * 108, side - 34, 76, 68);
  }
  ctx.restore();

  // Grandstand south of the start straight, crowd and banner.
  const gx = -60, gy = 838;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundRect(ctx, gx - 330, gy - 58, 700, 150, 18); ctx.fill();
  ctx.fillStyle = '#e9e2d5'; roundRect(ctx, gx - 340, gy - 72, 700, 150, 18); ctx.fill();
  ctx.fillStyle = '#8d6e63'; roundRect(ctx, gx - 340, gy - 72, 700, 34, 14); ctx.fill();
  text(ctx, 'SUNSPILL GRAND PRIX', gx + 10, gy - 54, 27, '#fff7e6', 'center');
  const crowd = ['#e63b2e', '#2e7de6', '#ffd23f', '#37b24d', '#f06595', '#ffffff'];
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
    ctx.beginPath();
    ctx.arc(gx - 315 + rng() * 650, gy - 22 + rng() * 88, 4.6, 0, 6.29);
    ctx.fill();
  }
  // Pit tents along the straight.
  for (let i = 0; i < 5; i++) {
    const tx = 420 + i * 150, ty = 806;
    ctx.fillStyle = crowd[i % crowd.length];
    ctx.beginPath();
    ctx.moveTo(tx - 56, ty + 34); ctx.lineTo(tx, ty - 40); ctx.lineTo(tx + 56, ty + 34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(tx - 18, ty + 34); ctx.lineTo(tx, ty - 40); ctx.lineTo(tx + 18, ty + 34);
    ctx.closePath(); ctx.fill();
  }

  // Rocks, trees (warm sunset rim), lamps.
  for (const rock of scenery.rocks) {
    ctx.save(); ctx.translate(rock.x, rock.y); ctx.rotate(rock.rot); ctx.scale(rock.s, rock.s);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(6, 10, 30, 14, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#9aa0a8';
    ctx.beginPath();
    ctx.moveTo(-28, 14); ctx.lineTo(-16, -18); ctx.lineTo(8, -26); ctx.lineTo(28, -4); ctx.lineTo(22, 16);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c3c9d1';
    ctx.beginPath(); ctx.moveTo(-16, -18); ctx.lineTo(8, -26); ctx.lineTo(12, 2); ctx.lineTo(-6, 6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  const sortedTrees = [...scenery.trees].sort((a, b) => a.y - b.y);
  for (const tree of sortedTrees) drawTree(ctx, tree);
  for (const lamp of scenery.lamps) {
    const glow = ctx.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 66);
    glow.addColorStop(0, 'rgba(255,214,120,0.5)');
    glow.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 66, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#5b4a3a';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe6a3';
    ctx.beginPath(); ctx.arc(lamp.x, lamp.y, 3.2, 0, 6.29); ctx.fill();
  }
  return { canvas, ox, oy };
}

function drawTree(ctx, tree) {
  const s = tree.s;
  ctx.fillStyle = 'rgba(40,60,25,0.30)';
  ctx.beginPath(); ctx.ellipse(tree.x + 16 * s, tree.y + 20 * s, 40 * s, 17 * s, 0.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#6b4a2f';
  ctx.beginPath(); ctx.arc(tree.x, tree.y, 6 * s, 0, 6.29); ctx.fill();
  const greens = tree.hue < 0.22
    ? ['#c96f2e', '#e08a3c', '#eda653']            // a few autumn trees
    : ['#3f7d33', '#4f9a3e', '#65b34c'];
  const blobs = [[0, 0, 40], [-26, 12, 28], [26, 10, 30], [-8, -24, 30], [14, -16, 26]];
  blobs.forEach(([dx, dy, r], i) => {
    ctx.fillStyle = greens[i % greens.length];
    ctx.beginPath(); ctx.arc(tree.x + dx * s, tree.y + dy * s, r * s, 0, 6.29); ctx.fill();
  });
  ctx.strokeStyle = 'rgba(255,190,110,0.55)'; ctx.lineWidth = 4 * s;
  ctx.beginPath(); ctx.arc(tree.x, tree.y, 40 * s, -2.5, -1.1); ctx.stroke();
}

// ---- dynamic world ----------------------------------------------------
function drawKart(ctx, kart, now) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(25,35,20,0.32)';
  ctx.beginPath(); ctx.ellipse(5, 9, 34, 20, 0, 0, 6.29); ctx.fill();
  ctx.rotate(kart.angle);
  // Wheels.
  ctx.fillStyle = '#22252c';
  for (const [wx, wy] of [[17, -21], [17, 21], [-18, -22], [-18, 22]]) {
    roundRect(ctx, wx - 10, wy - 6, 20, 12, 5); ctx.fill();
  }
  ctx.fillStyle = '#3d434f';
  for (const [wx, wy] of [[17, -21], [17, 21], [-18, -22], [-18, 22]]) {
    ctx.beginPath(); ctx.arc(wx, wy, 4.4, 0, 6.29); ctx.fill();
  }
  // Body: nose, side pods, tail and spoiler.
  ctx.fillStyle = kart.color;
  ctx.beginPath();
  ctx.moveTo(34, 0); ctx.quadraticCurveTo(30, -15, 12, -17);
  ctx.lineTo(-16, -19); ctx.quadraticCurveTo(-30, -18, -30, -8);
  ctx.lineTo(-30, 8); ctx.quadraticCurveTo(-30, 18, -16, 19);
  ctx.lineTo(12, 17); ctx.quadraticCurveTo(30, 15, 34, 0);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  roundRect(ctx, 2, -19, 20, 7, 3); ctx.fill();
  roundRect(ctx, 2, 12, 20, 7, 3); ctx.fill();
  roundRect(ctx, -36, -24, 9, 48, 4); ctx.fill();          // spoiler
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.beginPath(); ctx.ellipse(16, -6, 15, 6, -0.25, 0, 6.29); ctx.fill();
  // Seat and driver.
  ctx.fillStyle = '#2b2f38';
  roundRect(ctx, -16, -13, 24, 26, 8); ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath(); ctx.arc(-4, 0, 11.5, 0, 6.29); ctx.fill();   // helmet
  ctx.fillStyle = '#20242e';
  ctx.beginPath(); ctx.ellipse(3, 0, 6.5, 8.5, 0, -1.25, 1.25); ctx.fill(); // visor
  ctx.fillStyle = kart.color;
  ctx.fillRect(-15, -3.4, 9, 6.8);                                // helmet stripe
  // Number roundel on the nose.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(22, 0, 8.6, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#22252c';
  ctx.font = `900 12px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.id + 1), 22, 0.5);
  ctx.restore();

  if (kart.shieldT > 0) {
    ctx.strokeStyle = 'rgba(165,216,255,0.9)'; ctx.lineWidth = 3.5;
    ctx.fillStyle = 'rgba(165,216,255,0.16)';
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 46 + Math.sin(now * 6) * 2.5, 0, 6.29);
    ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(kart.x, kart.y, 40, -2.4, -1.5); ctx.stroke();
  }
  if (kart.spinT > 0) {
    ctx.fillStyle = '#ffd43b';
    for (let i = 0; i < 3; i++) {
      const a = now * 9 + i * 2.09;
      const sx = kart.x + Math.cos(a) * 30, sy = kart.y - 34 + Math.sin(a) * 8;
      ctx.beginPath(); ctx.arc(sx, sy, 5, 0, 6.29); ctx.fill();
    }
  }
  if (kart.isPlayer) {
    const bob = Math.sin(now * 5) * 4;
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(90,50,0,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(kart.x, kart.y - 52 + bob);
    ctx.lineTo(kart.x - 13, kart.y - 74 + bob);
    ctx.lineTo(kart.x + 13, kart.y - 74 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    text(ctx, kart.name, kart.x, kart.y - 46, 15, 'rgba(255,255,255,0.92)', 'center', 700);
  }
}

// Item icons drawn as shapes, readable before they hit you.
export function drawItemIcon(ctx, item, x, y, size) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 40, size / 40);
  if (item === 'pepper') {
    ctx.fillStyle = '#e63b2e';
    ctx.beginPath();
    ctx.moveTo(-6, -14); ctx.quadraticCurveTo(16, -8, 10, 12);
    ctx.quadraticCurveTo(6, 22, -8, 20); ctx.quadraticCurveTo(2, 4, -6, -14);
    ctx.fill();
    ctx.fillStyle = '#37b24d';
    ctx.beginPath(); ctx.ellipse(-7, -15, 8, 5, -0.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#2b8a3e'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-8, -17); ctx.quadraticCurveTo(-14, -24, -8, -27); ctx.stroke();
  } else if (item === 'oil') {
    ctx.fillStyle = '#343a40'; roundRect(ctx, -13, -17, 26, 36, 5); ctx.fill();
    ctx.fillStyle = '#868e96'; ctx.fillRect(-13, -17, 26, 6); ctx.fillRect(-13, 12, 26, 5);
    ctx.fillStyle = '#ffd43b'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#343a40';
    ctx.beginPath(); ctx.moveTo(0, -6); ctx.quadraticCurveTo(6, 3, 0, 6);
    ctx.quadraticCurveTo(-6, 3, 0, -6); ctx.fill();
  } else if (item === 'acorn') {
    ctx.fillStyle = '#c98a4b';
    ctx.beginPath(); ctx.ellipse(0, 6, 13, 16, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.ellipse(0, -8, 15, 9, 0, 3.14, 6.29); ctx.fill();
    ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(0, -15); ctx.quadraticCurveTo(5, -22, 11, -21); ctx.stroke();
    ctx.fillStyle = '#37b24d';
    ctx.beginPath(); ctx.ellipse(13, -18, 8, 4.4, 0.5, 0, 6.29); ctx.fill();
  } else if (item === 'bubble') {
    const g = ctx.createRadialGradient(-7, -8, 3, 0, 0, 21);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.5, 'rgba(165,216,255,0.45)');
    g.addColorStop(1, 'rgba(90,160,230,0.55)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 20, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, 20, -2.5, -1.4); ctx.stroke();
  }
  ctx.restore();
}

export function drawWorld(ctx, race, world, cam, now) {
  ctx.save();
  ctx.translate(VIEW_W / 2, VIEW_H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x + (cam.shakeX || 0), -cam.y + (cam.shakeY || 0));
  ctx.drawImage(world.canvas, world.ox, world.oy);

  // Boost pads, chevrons pulsing toward travel.
  for (const pad of race.pads) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    ctx.fillStyle = 'rgba(255,146,43,0.9)';
    roundRect(ctx, -44, -40, 88, 80, 12); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const off = -26 + i * 26 + Math.sin(now * 7 - i) * 3;
      ctx.beginPath();
      ctx.moveTo(off - 11, -24); ctx.lineTo(off + 9, 0); ctx.lineTo(off - 11, 24);
      ctx.stroke();
    }
    ctx.restore();
  }
  // Skid marks.
  ctx.lineCap = 'round';
  for (const skid of race.skids) {
    ctx.strokeStyle = `rgba(30,30,36,${0.34 * (1 - skid.age / 14)})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(skid.x - Math.cos(skid.angle) * 9, skid.y - Math.sin(skid.angle) * 9);
    ctx.lineTo(skid.x + Math.cos(skid.angle) * 9, skid.y + Math.sin(skid.angle) * 9);
    ctx.stroke();
  }
  // Oil slicks with a rainbow sheen.
  for (const slick of race.slicks) {
    ctx.fillStyle = 'rgba(24,22,34,0.88)';
    ctx.beginPath(); ctx.ellipse(slick.x, slick.y, 34, 26, slick.age, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(140,200,255,0.5)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(slick.x - 6, slick.y - 5, 19, 12, slick.age, 3.4, 5.6); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,160,220,0.4)';
    ctx.beginPath(); ctx.ellipse(slick.x + 7, slick.y + 6, 15, 9, slick.age, 0.4, 2.4); ctx.stroke();
  }
  // Item boxes: spinning gift cubes with a question mark.
  for (const box of race.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(now * 3.4 + box.spin) * 4;
    ctx.fillStyle = 'rgba(25,35,20,0.28)';
    ctx.beginPath(); ctx.ellipse(box.x, box.y + 26, 24, 9, 0, 0, 6.29); ctx.fill();
    ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(box.spin) * 0.16);
    const g = ctx.createLinearGradient(-24, -24, 24, 24);
    g.addColorStop(0, '#ffe066'); g.addColorStop(0.55, '#ffb340'); g.addColorStop(1, '#ff7b54');
    ctx.fillStyle = g; roundRect(ctx, -25, -25, 50, 50, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3.4;
    roundRect(ctx, -25, -25, 50, 50, 11); ctx.stroke();
    ctx.fillStyle = '#7a2d12';
    ctx.font = `900 36px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
  // Seeker acorns in flight.
  for (const seeker of race.seekers) {
    ctx.save(); ctx.translate(seeker.x, seeker.y); ctx.rotate(seeker.angle + 1.57);
    drawItemIcon(ctx, 'acorn', 0, 0, 46);
    ctx.restore();
  }
  // Particles under karts (smoke), then karts by y, then sparks.
  for (const p of race.particles) {
    if (p.kind !== 'smoke') continue;
    ctx.globalAlpha = 0.5 * (1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const kart of [...race.karts].sort((a, b) => a.y - b.y)) drawKart(ctx, kart, now);
  for (const p of race.particles) {
    if (p.kind === 'smoke') continue;
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'flame' ? 1 - p.age / p.life : 1), 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Sunset grade + vignette over the whole frame.
  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42,
    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  vg.addColorStop(0, 'rgba(255,170,80,0.05)');
  vg.addColorStop(1, 'rgba(38,18,54,0.30)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// ---- HUD ---------------------------------------------------------------
function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(24,18,40,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

function drawMinimap(ctx, race, track, x, y, w, h) {
  panel(ctx, x, y, w, h, 0.55);
  const b = trackBounds(track);
  const scale = Math.min((w - 26) / (b.maxX - b.minX), (h - 22) / (b.maxY - b.minY));
  const mx = (wx) => x + w / 2 + (wx - (b.minX + b.maxX) / 2) * scale;
  const my = (wy) => y + h / 2 + (wy - (b.minY + b.maxY) / 2) * scale;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 9) {
    const p = track.pts[wrapIndex(i)];
    if (i === 0) ctx.moveTo(mx(p.x), my(p.y)); else ctx.lineTo(mx(p.x), my(p.y));
  }
  ctx.closePath(); ctx.stroke();
  const s0 = track.pts[0];
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(mx(s0.x) - 3, my(s0.y) - 7, 6, 14);
  for (const kart of race.karts) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.2;
    ctx.beginPath(); ctx.arc(mx(kart.x), my(kart.y), kart.isPlayer ? 6.4 : 4.6, 0, 6.29);
    ctx.fill(); ctx.stroke();
  }
}

export function drawHUD(ctx, race, track, banner, now) {
  const player = race.player;
  // Place + lap + clock, top left.
  panel(ctx, 18, 16, 252, 118);
  text(ctx, ordinal(player.place), 36, 58, 62, '#ffd23f');
  text(ctx, `/ ${race.karts.length}`, 150, 74, 30, 'rgba(255,255,255,0.85)');
  text(ctx, `LAP ${player.lap}/${LAPS}`, 38, 112, 27, '#ffffff');
  text(ctx, fmtTime(race.time), 160, 112, 27, '#cfe8ff');
  if (player.bestLap) {
    text(ctx, `best ${fmtTime(player.bestLap)}`, 38, 152, 19, 'rgba(255,255,255,0.8)');
  }
  // Standings tower, top right.
  panel(ctx, VIEW_W - 236, 16, 218, 16 + race.karts.length * 30);
  race.standings.forEach((kart, i) => {
    const y = 42 + i * 30;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.24)';
      roundRect(ctx, VIEW_W - 228, y - 13, 202, 27, 8); ctx.fill();
    }
    text(ctx, `${i + 1}`, VIEW_W - 216, y, 19, '#ffffff');
    ctx.fillStyle = kart.color;
    roundRect(ctx, VIEW_W - 192, y - 9, 22, 18, 5); ctx.fill();
    text(ctx, kart.name, VIEW_W - 162, y, 19, kart.isPlayer ? '#ffd23f' : '#ffffff');
    const gap = kart.finished ? 'fin'
      : i === 0 ? '' : `+${Math.max(0, (race.standings[0].progress - kart.progress) *
          (track.length / SAMPLES) / 380).toFixed(1)}`;
    if (gap) text(ctx, gap, VIEW_W - 34, y, 16, 'rgba(255,255,255,0.75)', 'right', 600);
  });
  drawMinimap(ctx, race, track, VIEW_W / 2 - 138, 14, 276, 148);

  // Item slot, bottom left.
  panel(ctx, 18, VIEW_H - 128, 196, 110);
  text(ctx, 'ITEM  [Space]', 36, VIEW_H - 104, 17, 'rgba(255,255,255,0.75)');
  if (player.rouletteT > 0) {
    const keys = Object.keys(ITEMS);
    drawItemIcon(ctx, keys[Math.floor(now * 13) % keys.length], 66, VIEW_H - 56, 62);
    text(ctx, 'rolling…', 108, VIEW_H - 56, 21, '#ffe066');
  } else if (player.item) {
    drawItemIcon(ctx, player.item, 66, VIEW_H - 56, 66);
    text(ctx, ITEMS[player.item].label, 108, VIEW_H - 66, 20, '#ffffff');
    text(ctx, ITEMS[player.item].blurb, 108, VIEW_H - 42, 15, 'rgba(255,255,255,0.75)', 'left', 600);
  } else {
    text(ctx, '— empty —', 66, VIEW_H - 56, 21, 'rgba(255,255,255,0.55)', 'center');
    text(ctx, 'grab a ? box', 130, VIEW_H - 56, 16, 'rgba(255,255,255,0.6)', 'left', 600);
  }
  if (player.shieldT > 0) {
    text(ctx, `shield ${player.shieldT.toFixed(0)}s`, 36, VIEW_H - 142, 18, '#a5d8ff');
  }

  // Speed + drift charge, bottom right.
  panel(ctx, VIEW_W - 250, VIEW_H - 128, 232, 110);
  const kmh = Math.round((player.speed || 0) * 0.36);
  text(ctx, `${kmh}`, VIEW_W - 140, VIEW_H - 82, 54, player.boostT > 0 ? '#ffb340' : '#ffffff', 'right');
  text(ctx, 'km/h', VIEW_W - 122, VIEW_H - 66, 20, 'rgba(255,255,255,0.8)');
  text(ctx, 'DRIFT', VIEW_W - 232, VIEW_H - 38, 15, 'rgba(255,255,255,0.75)');
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, VIEW_W - 172, VIEW_H - 46, 140, 15, 7); ctx.fill();
  const charge = Math.min(1, player.driftCharge / 1.1);
  if (charge > 0) {
    ctx.fillStyle = charge >= 0.45 ? '#ffd43b' : '#74c0fc';
    roundRect(ctx, VIEW_W - 172, VIEW_H - 46, 140 * charge, 15, 7); ctx.fill();
  }
  if (player.boostT > 0) text(ctx, 'BOOST!', VIEW_W - 232, VIEW_H - 112, 22, '#ffb340');

  if (player.wrongWay && Math.floor(now * 2.4) % 2 === 0) {
    text(ctx, '⚠ WRONG WAY', VIEW_W / 2, 196, 40, '#ff6b6b', 'center');
  }
  if (banner && now < banner.until) {
    const age = banner.until - now;
    ctx.globalAlpha = Math.min(1, age / 0.35);
    text(ctx, banner.text, VIEW_W / 2, 252, 58, banner.color || '#ffd23f', 'center');
    if (banner.sub) text(ctx, banner.sub, VIEW_W / 2, 300, 24, '#ffffff', 'center', 700);
    ctx.globalAlpha = 1;
  }
}

export function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countT);
  const frac = race.countT - Math.floor(race.countT);
  const scale = 1 + (1 - frac) * 0.35;
  ctx.save();
  ctx.translate(VIEW_W / 2, 300); ctx.scale(scale, scale);
  text(ctx, n > 0 ? String(n) : 'GO!', 0, 0, 130, n > 0 ? '#ffffff' : '#69db7c', 'center');
  ctx.restore();
  text(ctx, 'Hold ↑ / W to launch — drift with Shift, items with Space',
    VIEW_W / 2, 404, 23, 'rgba(255,255,255,0.92)', 'center', 700);
}

export function drawTitle(ctx, race, track) {
  // Warm scrim on the left, the whole circuit glowing behind.
  const g = ctx.createLinearGradient(0, 0, VIEW_W * 0.72, 0);
  g.addColorStop(0, 'rgba(26,16,44,0.88)');
  g.addColorStop(0.75, 'rgba(26,16,44,0.62)');
  g.addColorStop(1, 'rgba(26,16,44,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'SUNSPILL', 64, 108, 84, '#ffd23f');
  text(ctx, 'GRAND PRIX', 64, 182, 84, '#ffffff');
  text(ctx, 'Eight karts. Three laps. One dirt shortcut.', 66, 238, 25, '#ffe3b3', 'left', 700);
  const lines = [
    ['↑ ↓ ← →  /  WASD', 'drive'],
    ['Shift (hold in a bend)', 'drift — release for a boost'],
    ['Space / click', 'use the item you picked up'],
    ['P pause · M mute · R restart', ''],
  ];
  lines.forEach(([key, what], i) => {
    const y = 300 + i * 40;
    text(ctx, key, 66, y, 23, '#a5d8ff');
    if (what) text(ctx, what, 66 + ctx.measureText(key).width + 34, y, 23, '#ffffff', 'left', 600);
  });
  // Item legend with real icons.
  Object.keys(ITEMS).forEach((key, i) => {
    const x = 92 + i * 158, y = 512;
    panel(ctx, x - 62, y - 52, 140, 118, 0.5);
    drawItemIcon(ctx, key, x + 8, y - 12, 56);
    text(ctx, ITEMS[key].label, x + 8, y + 36, 16.5, '#ffffff', 'center', 700);
  });
  const pulse = 0.75 + Math.sin(performance.now() / 280) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER to race', 66, 652, 34, '#69db7c');
  ctx.globalAlpha = 1;
  drawMinimap(ctx, race, track, VIEW_W - 330, VIEW_H - 196, 312, 178);
  text(ctx, 'the Sunspill circuit — mind the hairpin', VIEW_W - 174, VIEW_H - 34, 17,
    'rgba(255,255,255,0.85)', 'center', 600);
}

export function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(22,14,38,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const w = 620, h = 512, x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2 - 8;
  panel(ctx, x, y, w, h, 0.92);
  const place = race.player.place;
  const headline = place === 1 ? 'You win the Sunspill Grand Prix!'
    : place <= 3 ? `Podium! You finished ${ordinal(place)}`
    : `You finished ${ordinal(place)} of ${race.karts.length}`;
  text(ctx, headline, VIEW_W / 2, y + 52, 36, place === 1 ? '#ffd23f' : '#ffffff', 'center');
  text(ctx, `${LAPS} laps · your best lap ${fmtTime(race.player.bestLap)}`,
    VIEW_W / 2, y + 92, 20, 'rgba(255,255,255,0.8)', 'center', 600);
  const winnerTime = race.projectedTime(race.standings[0]);
  race.standings.forEach((kart, i) => {
    const ry = y + 140 + i * 40;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.22)';
      roundRect(ctx, x + 22, ry - 17, w - 44, 36, 9); ctx.fill();
    }
    text(ctx, ordinal(i + 1), x + 52, ry, 22, i === 0 ? '#ffd23f' : '#ffffff');
    ctx.fillStyle = kart.color;
    roundRect(ctx, x + 118, ry - 11, 30, 22, 6); ctx.fill();
    text(ctx, kart.name, x + 162, ry, 23, kart.isPlayer ? '#ffd23f' : '#ffffff');
    const t = race.projectedTime(kart);
    text(ctx, i === 0 ? fmtTime(t) : `+${(t - winnerTime).toFixed(1)}s`,
      x + w - 150, ry, 21, '#cfe8ff', 'right', 700);
    text(ctx, fmtTime(kart.bestLap), x + w - 40, ry, 18, 'rgba(255,255,255,0.65)', 'right', 600);
  });
  text(ctx, 'best lap', x + w - 40, y + 116, 15, 'rgba(255,255,255,0.55)', 'right', 600);
  const pulse = 0.75 + Math.sin(performance.now() / 280) * 0.25;
  ctx.globalAlpha = pulse;
  text(ctx, 'ENTER — race again      T — title', VIEW_W / 2, y + h - 36, 24, '#69db7c', 'center');
  ctx.globalAlpha = 1;
}

export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(22,14,38,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'PAUSED', VIEW_W / 2, 320, 64, '#ffffff', 'center');
  text(ctx, 'P or Esc to resume · R to restart · M to mute',
    VIEW_W / 2, 380, 23, 'rgba(255,255,255,0.9)', 'center', 700);
}
