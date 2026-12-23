// Canvas rendering. The circuit backdrop (meadow, pond, kerbs, crowd)
// is painted once to an offscreen canvas; each frame only the moving
// parts are drawn, so the race stays smooth on modest hardware.

import { WORLD, ROAD_HALF, pointAt } from './track.js';
import { ITEM_LABEL, LAPS } from './race.js';

const VIEW_W = 1280, VIEW_H = 720;

function paintBackdrop(track) {
  const c = document.createElement('canvas');
  c.width = WORLD.w;
  c.height = WORLD.h;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, WORLD.h);
  sky.addColorStop(0, '#7fae5a');
  sky.addColorStop(1, '#5d9448');
  g.fillStyle = sky;
  g.fillRect(0, 0, WORLD.w, WORLD.h);

  // Mown stripes and scattered wildflowers.
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 0; x < WORLD.w; x += 180) g.fillRect(x, 0, 90, WORLD.h);
  let seed = 987654321;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const petals = ['#ffd9e8', '#fff3b0', '#ffffff', '#ffb3a0'];
  for (let i = 0; i < 700; i++) {
    g.fillStyle = petals[i % petals.length];
    g.beginPath();
    g.arc(rand() * WORLD.w, rand() * WORLD.h, 2.4, 0, Math.PI * 2);
    g.fill();
  }

  // Pond inside the eastern sweep.
  g.fillStyle = '#4a90c4';
  g.beginPath();
  g.ellipse(2010, 900, 230, 150, 0.4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,230,180,0.35)';
  g.beginPath();
  g.ellipse(1950, 860, 130, 62, 0.4, 0, Math.PI * 2);
  g.fill();

  const strokePath = (width, style, dash = []) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.setLineDash(dash);
    g.beginPath();
    track.pts.forEach(([x, y], i) => {
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    });
    g.closePath();
    g.stroke();
    g.setLineDash([]);
  };

  strokePath(ROAD_HALF * 2 + 52, '#c9a86a');           // dirt shoulder
  strokePath(ROAD_HALF * 2 + 26, '#e8e4da');           // kerb base
  strokePath(ROAD_HALF * 2 + 26, '#c4453c', [46, 46]); // red kerb teeth
  strokePath(ROAD_HALF * 2, '#565b63');                // asphalt
  strokePath(ROAD_HALF * 2 - 14, '#60666f');           // worn centre
  strokePath(5, 'rgba(255,244,214,0.75)', [34, 40]);   // centre dashes

  // Start line chequers.
  const start = pointAt(track, 0);
  g.save();
  g.translate(start.x, start.y);
  g.rotate(start.angle);
  for (let r = 0; r < 3; r++) {
    for (let col = 0; col < 10; col++) {
      g.fillStyle = (r + col) % 2 ? '#22252a' : '#f4f1e8';
      g.fillRect(-14 + r * 10, -ROAD_HALF + col * (ROAD_HALF * 2 / 10),
        10, ROAD_HALF * 2 / 10);
    }
  }
  g.restore();

  // Grandstand with a sunset crowd near the chicane.
  g.fillStyle = '#8a6a4a';
  g.fillRect(1080, 470, 420, 90);
  g.fillStyle = '#a37f57';
  g.fillRect(1080, 470, 420, 16);
  for (let i = 0; i < 260; i++) {
    g.fillStyle = petals[Math.floor(rand() * petals.length)];
    g.beginPath();
    g.arc(1095 + rand() * 390, 495 + rand() * 55, 4, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#fff7e0';
  g.font = 'bold 30px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('SUNSPILL', 1290, 462);

  // Pit tents and lamps coming on for the evening.
  for (let i = 0; i < 6; i++) {
    const x = 620 + i * 130, y = 1010;
    g.fillStyle = i % 2 ? '#e8e0cc' : '#c4453c';
    g.beginPath();
    g.moveTo(x, y - 46); g.lineTo(x + 52, y); g.lineTo(x - 52, y);
    g.closePath(); g.fill();
  }
  for (let i = 0; i < track.count; i += 55) {
    const p = pointAt(track, i);
    const lx = p.x - Math.sin(p.angle) * (ROAD_HALF + 48);
    const ly = p.y + Math.cos(p.angle) * (ROAD_HALF + 48);
    g.strokeStyle = '#3c4046';
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx, ly - 34); g.stroke();
    const glow = g.createRadialGradient(lx, ly - 40, 2, lx, ly - 40, 42);
    glow.addColorStop(0, 'rgba(255,214,140,0.95)');
    glow.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = glow;
    g.beginPath(); g.arc(lx, ly - 40, 42, 0, Math.PI * 2); g.fill();
  }

  // Trees dotted away from the road.
  for (let i = 0; i < 90; i++) {
    const x = rand() * WORLD.w, y = rand() * WORLD.h;
    let clear = true;
    for (let j = 0; j < track.count; j += 12) {
      const p = track.pts[j];
      if ((p[0] - x) ** 2 + (p[1] - y) ** 2 < 190 ** 2) { clear = false; break; }
    }
    if (!clear) continue;
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath(); g.ellipse(x + 10, y + 14, 34, 16, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3e7a38';
    g.beginPath(); g.arc(x, y, 30 + rand() * 18, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#4f9448';
    g.beginPath(); g.arc(x - 10, y - 10, 20 + rand() * 10, 0, Math.PI * 2); g.fill();
  }
  return c;
}

let backdrop = null;

function drawKart(g, kart, time) {
  g.save();
  g.translate(kart.x, kart.y);
  g.rotate(kart.angle);
  if (kart.boost > 0) {
    const flame = 34 + Math.sin(time * 40) * 10;
    const grad = g.createLinearGradient(-26, 0, -26 - flame, 0);
    grad.addColorStop(0, 'rgba(255,190,70,0.95)');
    grad.addColorStop(1, 'rgba(255,90,40,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-24, -10); g.lineTo(-26 - flame, 0); g.lineTo(-24, 10);
    g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath(); g.ellipse(3, 7, 30, 19, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#22252a';
  for (const [wx, wy] of [[16, -19], [16, 19], [-17, -20], [-17, 20]]) {
    g.beginPath(); g.ellipse(wx, wy, 10, 7, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = kart.colour;
  g.beginPath();
  g.moveTo(30, 0); g.lineTo(12, -17); g.lineTo(-22, -15);
  g.lineTo(-27, 0); g.lineTo(-22, 15); g.lineTo(12, 17);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.fillRect(-4, -15, 7, 30);
  g.fillStyle = '#2c2f36';
  g.beginPath(); g.ellipse(-8, 0, 13, 11, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = kart.colour;
  g.beginPath(); g.arc(-6, 0, 8.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(20,24,32,0.85)';
  g.beginPath(); g.ellipse(-1, 0, 5, 7.5, 0, 0, Math.PI * 2); g.fill();
  g.restore();

  if (kart.shield > 0) {
    g.strokeStyle = 'rgba(140,220,255,0.85)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(kart.x, kart.y, 42 + Math.sin(time * 6) * 3, 0, Math.PI * 2);
    g.stroke();
  }
  g.font = 'bold 15px system-ui, sans-serif';
  g.textAlign = 'center';
  g.fillStyle = kart.isPlayer ? '#ffffff' : 'rgba(255,255,255,0.82)';
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.lineWidth = 3;
  const label = kart.isPlayer ? '▼ YOU' : kart.name;
  g.strokeText(label, kart.x, kart.y - 40);
  g.fillText(label, kart.x, kart.y - 40);
}

function fmtTime(seconds) {
  if (seconds === null || seconds === undefined) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function drawRace(g, race, shotMode) {
  if (!backdrop) backdrop = paintBackdrop(race.track);
  const player = race.player;
  const camX = Math.max(0, Math.min(WORLD.w - VIEW_W, player.x - VIEW_W / 2));
  const camY = Math.max(0, Math.min(WORLD.h - VIEW_H, player.y - VIEW_H / 2));

  g.save();
  g.translate(-camX, -camY);
  g.drawImage(backdrop, 0, 0);

  for (const pad of race.pads) {
    g.save();
    g.translate(pad.x, pad.y);
    g.rotate(pad.angle);
    g.fillStyle = 'rgba(255,140,40,0.85)';
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(-26 + i * 24, -34); g.lineTo(-4 + i * 24, 0);
      g.lineTo(-26 + i * 24, 34); g.lineTo(-14 + i * 24, 0);
      g.closePath(); g.fill();
    }
    g.restore();
  }

  for (const oil of race.oils) {
    g.fillStyle = 'rgba(24,22,34,0.82)';
    g.beginPath();
    g.ellipse(oil.x, oil.y, 34, 24, oil.age, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(150,170,255,0.35)';
    g.beginPath();
    g.ellipse(oil.x - 8, oil.y - 6, 14, 8, 0.4, 0, Math.PI * 2);
    g.fill();
  }

  for (const kart of race.karts) {
    g.strokeStyle = 'rgba(30,30,34,0.5)';
    g.lineWidth = 6;
    for (const mark of kart.skid) {
      g.globalAlpha = Math.max(0, 0.55 - mark.age * 0.13);
      g.beginPath();
      g.moveTo(mark.x - 8, mark.y);
      g.lineTo(mark.x + 8, mark.y);
      g.stroke();
    }
    g.globalAlpha = 1;
    if (kart.drift > 0) {
      g.fillStyle = 'rgba(240,240,245,0.5)';
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.arc(kart.x - Math.cos(kart.angle) * 26 + (Math.random() - 0.5) * 22,
          kart.y - Math.sin(kart.angle) * 26 + (Math.random() - 0.5) * 22,
          8 + Math.random() * 9, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  const spin = race.time * 2.4;
  for (const row of race.boxes) {
    for (const box of row) {
      if (box.taken > 0) continue;
      g.save();
      g.translate(box.x, box.y + Math.sin(spin + box.x) * 4);
      g.rotate(spin % (Math.PI * 2));
      g.fillStyle = 'rgba(120,220,255,0.88)';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2.5;
      g.fillRect(-17, -17, 34, 34);
      g.strokeRect(-17, -17, 34, 34);
      g.restore();
      g.fillStyle = '#ffffff';
      g.font = 'bold 24px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText('?', box.x, box.y + 8 + Math.sin(spin + box.x) * 4);
    }
  }

  for (const acorn of race.acorns) {
    g.save();
    g.translate(acorn.x, acorn.y);
    g.rotate(acorn.angle);
    g.fillStyle = '#b07a3c';
    g.beginPath(); g.ellipse(0, 0, 17, 12, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#7a5226';
    g.beginPath(); g.ellipse(-9, 0, 8, 12, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }

  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(g, kart, race.time);
  g.restore();

  // Warm sunset wash over the whole frame.
  const wash = g.createLinearGradient(0, 0, VIEW_W, VIEW_H);
  wash.addColorStop(0, 'rgba(255,150,70,0.10)');
  wash.addColorStop(1, 'rgba(90,50,140,0.12)');
  g.fillStyle = wash;
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  drawHud(g, race);
  if (race.phase === 'title' || shotMode === 'title') drawTitle(g);
  if (race.phase === 'countdown') drawCountdown(g, race);
  if (race.phase === 'finished' || shotMode === 'finish') drawResults(g, race);
  if (race.paused) {
    g.fillStyle = 'rgba(16,14,28,0.55)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = '#ffffff';
    g.font = 'bold 54px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('Paused', VIEW_W / 2, VIEW_H / 2);
    g.font = '22px system-ui, sans-serif';
    g.fillText('P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 44);
  }
}

function panel(g, x, y, w, h) {
  g.fillStyle = 'rgba(22,20,38,0.72)';
  g.beginPath();
  g.roundRect(x, y, w, h, 14);
  g.fill();
}

function drawHud(g, race) {
  const player = race.player;
  panel(g, 22, 20, 252, 118);
  g.fillStyle = '#ffd98a';
  g.font = 'bold 52px Georgia, serif';
  g.textAlign = 'left';
  g.fillText(`${player.place}`, 42, 82);
  g.font = '20px system-ui, sans-serif';
  g.fillStyle = '#ffffff';
  g.fillText(`/ 8`, 92, 82);
  g.font = 'bold 24px system-ui, sans-serif';
  g.fillText(`Lap ${Math.min(player.lap, LAPS)} / ${LAPS}`, 42, 118);
  g.font = '19px system-ui, sans-serif';
  g.fillText(fmtTime(race.time), 170, 118);

  panel(g, VIEW_W - 236, 20, 214, 196);
  g.font = 'bold 17px system-ui, sans-serif';
  g.fillStyle = '#ffd98a';
  g.fillText('STANDINGS', VIEW_W - 216, 48);
  (race.standings || race.karts).forEach((kart, i) => {
    g.font = kart.isPlayer ? 'bold 18px system-ui, sans-serif'
      : '17px system-ui, sans-serif';
    g.fillStyle = kart.isPlayer ? '#ffffff' : 'rgba(255,255,255,0.78)';
    g.fillText(`${i + 1}. ${kart.name}`, VIEW_W - 216, 76 + i * 19);
    g.fillStyle = kart.colour;
    g.beginPath();
    g.arc(VIEW_W - 48, 70 + i * 19, 6, 0, Math.PI * 2);
    g.fill();
  });

  // Minimap, bottom right.
  const mx = VIEW_W - 252, my = VIEW_H - 188, mw = 230, mh = 152;
  panel(g, mx - 10, my - 10, mw + 20, mh + 20);
  g.strokeStyle = 'rgba(255,244,214,0.85)';
  g.lineWidth = 5;
  g.beginPath();
  race.track.pts.forEach(([x, y], i) => {
    const px = mx + x / WORLD.w * mw, py = my + y / WORLD.h * mh;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  });
  g.closePath();
  g.stroke();
  for (const kart of race.karts) {
    g.fillStyle = kart.colour;
    g.strokeStyle = kart.isPlayer ? '#ffffff' : 'transparent';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(mx + kart.x / WORLD.w * mw, my + kart.y / WORLD.h * mh,
      kart.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // Item slot and drift charge, bottom left.
  panel(g, 22, VIEW_H - 128, 252, 106);
  g.fillStyle = '#ffd98a';
  g.font = 'bold 16px system-ui, sans-serif';
  g.fillText('ITEM · SPACE', 42, VIEW_H - 98);
  g.fillStyle = '#ffffff';
  g.font = 'bold 25px system-ui, sans-serif';
  g.fillText(player.item ? ITEM_LABEL[player.item] : '— empty —',
    42, VIEW_H - 64);
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.fillRect(42, VIEW_H - 48, 212, 12);
  const charge = Math.min(1, player.drift / 1.15);
  g.fillStyle = charge >= 1 ? '#ff9a3c' : '#ffd98a';
  g.fillRect(42, VIEW_H - 48, 212 * charge, 12);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.font = '15px system-ui, sans-serif';
  g.fillText(player.bestLap ? `Best lap ${fmtTime(player.bestLap)}` : 'Shift drifts — release for boost',
    42, VIEW_H - 14 + 0);
}

function drawTitle(g) {
  const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, 'rgba(58,32,84,0.42)');
  grad.addColorStop(1, 'rgba(20,16,40,0.66)');
  g.fillStyle = grad;
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.textAlign = 'center';
  g.fillStyle = '#ffd98a';
  g.font = 'bold 92px Georgia, serif';
  g.fillText('Sunspill', VIEW_W / 2, 238);
  g.fillStyle = '#ffffff';
  g.font = 'bold 54px Georgia, serif';
  g.fillText('GRAND PRIX', VIEW_W / 2, 306);
  g.font = '23px system-ui, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.fillText('Eight karts · three laps · one sunset circuit', VIEW_W / 2, 362);
  g.fillText('Arrows or WASD drive · Shift drifts · Space uses your item', VIEW_W / 2, 404);
  g.fillText('P pauses · M mutes · R restarts', VIEW_W / 2, 440);
  g.font = 'bold 30px system-ui, sans-serif';
  g.fillStyle = '#ffd98a';
  g.fillText('Press Enter to race', VIEW_W / 2, 526);
}

function drawCountdown(g, race) {
  const n = Math.ceil(race.countdown - 0.6);
  g.textAlign = 'center';
  g.font = 'bold 150px Georgia, serif';
  g.fillStyle = n > 0 ? '#ffd98a' : '#8fe388';
  g.strokeStyle = 'rgba(0,0,0,0.5)';
  g.lineWidth = 8;
  const text = n > 0 ? String(n) : 'GO!';
  g.strokeText(text, VIEW_W / 2, VIEW_H / 2 + 50);
  g.fillText(text, VIEW_W / 2, VIEW_H / 2 + 50);
}

function drawResults(g, race) {
  g.fillStyle = 'rgba(18,15,36,0.78)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  g.textAlign = 'center';
  g.fillStyle = '#ffd98a';
  g.font = 'bold 64px Georgia, serif';
  g.fillText('Results', VIEW_W / 2, 128);
  const rows = race.standings || race.karts;
  const winner = rows[0];
  rows.forEach((kart, i) => {
    const y = 196 + i * 48;
    if (kart.isPlayer) {
      g.fillStyle = 'rgba(255,217,138,0.18)';
      g.beginPath();
      g.roundRect(VIEW_W / 2 - 330, y - 34, 660, 44, 10);
      g.fill();
    }
    g.textAlign = 'left';
    g.font = kart.isPlayer ? 'bold 27px system-ui, sans-serif'
      : '25px system-ui, sans-serif';
    g.fillStyle = '#ffffff';
    g.fillText(`${i + 1}.`, VIEW_W / 2 - 300, y);
    g.fillStyle = kart.colour;
    g.beginPath();
    g.arc(VIEW_W / 2 - 238, y - 8, 11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffffff';
    g.fillText(kart.name, VIEW_W / 2 - 212, y);
    g.textAlign = 'right';
    const gap = kart.finished !== null && winner.finished !== null
      ? (i === 0 ? fmtTime(kart.finished) : `+${(kart.finished - winner.finished).toFixed(1)}s`)
      : 'racing…';
    g.fillText(gap, VIEW_W / 2 + 120, y);
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.font = '21px system-ui, sans-serif';
    g.fillText(kart.bestLap ? `best ${fmtTime(kart.bestLap)}` : '',
      VIEW_W / 2 + 300, y);
  });
  g.textAlign = 'center';
  g.fillStyle = '#ffd98a';
  g.font = 'bold 27px system-ui, sans-serif';
  g.fillText('Enter to race again', VIEW_W / 2, 640);
}
