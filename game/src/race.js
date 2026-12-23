// race.js — the simulation: eight karts, arcade drift physics,
// rival drivers who chase a racing line, item boxes that favour the
// back of the pack, oil slicks, seeker acorns, shields and boosts.
// Pure state + step(); rendering lives in render.js.

import { SAMPLES, ROAD_HALF, ITEM_ROWS, nearestSample, surfaceAt, wrapIndex }
  from './track.js';

export const LAPS = 3;
// Icons are drawn as shapes in render.js; here is what each one does.
export const ITEMS = {
  pepper: { label: 'Turbo Pepper', blurb: 'a fiery burst of speed' },
  oil:    { label: 'Oil Slick',    blurb: 'drop it behind you' },
  acorn:  { label: 'Seeker Acorn', blurb: 'hunts the kart ahead' },
  bubble: { label: 'Bubble Shield', blurb: 'blocks one hit' },
};
const ITEM_KEYS = Object.keys(ITEMS);

// The grid: you plus seven rivals, each a colour and a temperament.
export const RACERS = [
  { name: 'You',   color: '#e63b2e', accent: '#ffd23f', skill: 1.0 },
  { name: 'Mabel', color: '#2e7de6', accent: '#ffffff', skill: 0.985 },
  { name: 'Pip',   color: '#37b24d', accent: '#ffe066', skill: 0.965 },
  { name: 'Odette', color: '#9775fa', accent: '#ffd6ff', skill: 0.975 },
  { name: 'Bram',  color: '#f08c00', accent: '#343a40', skill: 0.95 },
  { name: 'Suki',  color: '#f06595', accent: '#ffffff', skill: 0.96 },
  { name: 'Tomas', color: '#12b5a5', accent: '#0b3b39', skill: 0.94 },
  { name: 'Wren',  color: '#fab005', accent: '#7a4a00', skill: 0.93 },
];

const MAX_SPEED = 438;        // px/s on asphalt
const BOOST_SPEED = 640;
const ACCEL = 330;
const REVERSE_MAX = 130;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angleWrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Race {
  constructor(track, rng, sound, onEvent) {
    this.track = track;
    this.rng = rng;
    this.sound = sound;
    this.onEvent = onEvent || (() => {});
    this.phase = 'grid';        // grid -> count -> race -> done
    this.countT = 0;
    this.time = 0;
    this.particles = [];
    this.skids = [];
    this.slicks = [];
    this.seekers = [];
    this.boxes = [];
    for (const row of ITEM_ROWS) {
      const p = track.pts[row.at];
      for (const off of row.offsets) {
        this.boxes.push({ x: p.x + p.nx * off, y: p.y + p.ny * off,
                          active: true, respawnT: 0, spin: rng() * 6.28 });
      }
    }
    // Boost pads on the straights, for the racing line that finds them.
    this.pads = [[64, -30], [516, 34], [706, -34]].map(([at, off]) => {
      const p = track.pts[at];
      return { x: p.x + p.nx * off, y: p.y + p.ny * off, angle: Math.atan2(p.ty, p.tx) };
    });
    this.karts = RACERS.map((r, i) => this.makeKart(r, i));
    this.player = this.karts[0];
    this.updatePlaces();
  }

  makeKart(r, i) {
    // Two-column grid behind the start line, player in P5: work to do.
    const order = [4, 0, 2, 1, 3, 5, 6, 7][i];
    const row = Math.floor(order / 2), col = order % 2;
    const at = wrapIndex(-16 - row * 15);
    const p = this.track.pts[at];
    const side = col === 0 ? -40 : 40;
    return {
      ...r, id: i, isPlayer: i === 0,
      x: p.x + p.nx * side, y: p.y + p.ny * side,
      angle: Math.atan2(p.ty, p.tx), vx: 0, vy: 0,
      sample: at, progress: -16 - row * 15, lap: 1, place: order + 1,
      item: null, rouletteT: 0, boostT: 0, spinT: 0, shieldT: 0,
      drifting: false, driftDir: 0, driftCharge: 0, surface: 'road',
      finished: false, finishTime: 0, lapStart: 0, lastLap: 0, bestLap: 0,
      lanePhase: this.rng() * 6.28, itemTimer: 2 + this.rng() * 4,
      skidT: 0, wrongWay: false, padCool: 0,
    };
  }

  beginCountdown() {
    this.phase = 'count';
    this.countT = 3.999;
    this.lastCount = 4;
  }

  // Item odds lean hard toward the back: comebacks are the point.
  rollItem(place) {
    const back = (place - 1) / (this.karts.length - 1);   // 0 leader, 1 last
    const weights = {
      pepper: 0.18 + back * 0.42,
      oil: 0.42 - back * 0.3,
      acorn: 0.08 + back * 0.3,
      bubble: 0.32 - back * 0.18,
    };
    let roll = this.rng(), picked = 'pepper';
    for (const k of ITEM_KEYS) { roll -= weights[k]; if (roll <= 0) { picked = k; break; } }
    return picked;
  }

  useItem(kart) {
    if (!kart.item || kart.spinT > 0) return;
    const item = kart.item;
    kart.item = null;
    if (item === 'pepper') {
      kart.boostT = Math.max(kart.boostT, 1.7);
      if (kart.isPlayer) this.sound.boost();
    } else if (item === 'bubble') {
      kart.shieldT = 9;
      if (kart.isPlayer) this.sound.pickup();
    } else if (item === 'oil') {
      this.slicks.push({ x: kart.x - Math.cos(kart.angle) * 44,
                         y: kart.y - Math.sin(kart.angle) * 44,
                         owner: kart.id, age: 0 });
      if (kart.isPlayer) this.sound.launch();
    } else if (item === 'acorn') {
      const ahead = this.karts.filter((k) => k !== kart && !k.finished)
        .sort((a, b) => a.place - b.place)
        .find((k) => k.place < kart.place) || null;
      this.seekers.push({ x: kart.x + Math.cos(kart.angle) * 40,
                          y: kart.y + Math.sin(kart.angle) * 40,
                          angle: kart.angle, owner: kart.id,
                          target: ahead, life: 7 });
      if (kart.isPlayer) this.sound.launch();
    }
    if (kart.isPlayer) this.onEvent('itemUsed', item);
  }

  hitKart(kart, cause) {
    if (kart.finished || kart.spinT > 0) return;
    if (kart.shieldT > 0) {
      kart.shieldT = 0;
      this.burst(kart.x, kart.y, '#a5d8ff', 16, 160);
      if (kart.isPlayer) { this.sound.shieldPop(); this.onEvent('shieldPop'); }
      return;
    }
    kart.spinT = 1.15;                    // exactly one spin, then go
    kart.boostT = 0; kart.drifting = false; kart.driftCharge = 0;
    this.burst(kart.x, kart.y, '#ffe066', 14, 190);
    if (kart.isPlayer) { this.sound.spinOut(); this.onEvent('spun', cause); }
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * 6.283, s = speed * (0.3 + this.rng() * 0.7);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
                            life: 0.5 + this.rng() * 0.5, age: 0,
                            color, size: 3 + this.rng() * 5, kind: 'spark' });
    }
  }

  // Rival steering: chase a lookahead point on a wandering lane,
  // brake for curvature, drift the tight ones, use items on a timer.
  aiInput(kart, dt) {
    const pts = this.track.pts;
    const speed = Math.hypot(kart.vx, kart.vy);
    const look = Math.round(16 + speed * 0.055);
    const lane = Math.sin(this.time * 0.35 + kart.lanePhase) * 42;
    const tp = pts[wrapIndex(kart.sample + look)];
    let tx = tp.x + tp.nx * lane, ty = tp.y + tp.ny * lane;
    for (const s of this.slicks) {        // swerve around fresh oil
      const d = Math.hypot(s.x - kart.x, s.y - kart.y);
      if (d < 130 && s.owner !== kart.id) { tx += (kart.x - s.x) * 0.9; ty += (kart.y - s.y) * 0.9; }
    }
    const want = Math.atan2(ty - kart.y, tx - kart.x);
    const diff = angleWrap(want - kart.angle);
    const curve = pts[wrapIndex(kart.sample + 34)].curve;
    // Gentle rubber-banding keeps the pack honest but beatable.
    const gap = this.player.progress - kart.progress;
    const band = clamp(1 + gap * 0.00022, 0.94, 1.07);
    const targetSpeed = MAX_SPEED * kart.skill * band *
      (1 - clamp(curve * 1.15, 0, 0.52));
    // Recovery: a rival beached on the grass for a while points back
    // at the racing line and gets a shove, so nobody parks for a lap.
    kart.stuckT = speed < 45 && kart.spinT <= 0 ? (kart.stuckT || 0) + dt : 0;
    if (kart.stuckT > 1.4) {
      kart.stuckT = 0;
      kart.angle = want;
      kart.boostT = Math.max(kart.boostT, 0.7);
    }
    kart.itemTimer -= dt;
    if (kart.item && kart.itemTimer <= 0) {
      this.useItem(kart);
      kart.itemTimer = 3 + this.rng() * 5;
    }
    return {
      up: speed < targetSpeed + 30,
      down: speed > targetSpeed + 70,
      left: diff < -0.06, right: diff > 0.06,
      drift: Math.abs(diff) > 0.62 && speed > 250,
      steer: clamp(diff * 2.4, -1, 1),
      throttleCap: targetSpeed / MAX_SPEED,
    };
  }

  stepKart(kart, input, dt) {
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    let fwd = kart.vx * fx + kart.vy * fy;
    let lat = -kart.vx * fy + kart.vy * fx;
    const surf = surfaceAt(this.track, kart.x, kart.y, kart.sample);
    kart.surface = surf.kind;
    const offroad = surf.kind === 'grass' || surf.kind === 'dirt';
    const capBase = kart.boostT > 0 ? BOOST_SPEED : MAX_SPEED;
    let cap = capBase * (input.throttleCap ?? 1);
    if (surf.kind === 'grass') cap = Math.min(cap, 205);
    if (surf.kind === 'dirt') cap = Math.min(cap, 300);
    if (surf.kind === 'kerb') cap = Math.min(cap, 400);

    if (kart.spinT > 0) {
      kart.spinT -= dt;
      kart.angle += 10.5 * dt * Math.min(1, kart.spinT);
      fwd *= Math.exp(-2.6 * dt); lat *= Math.exp(-2.6 * dt);
    } else {
      // Steering bites harder with speed, and drifting widens the arc.
      const steer = input.steer ?? ((input.right ? 1 : 0) - (input.left ? 1 : 0));
      const bite = clamp(Math.abs(fwd) / 190, 0, 1) * (fwd < 0 ? -1 : 1);
      const wantDrift = input.drift && Math.abs(fwd) > 235 && steer !== 0;
      if (wantDrift && !kart.drifting) {
        kart.drifting = true; kart.driftDir = Math.sign(steer); kart.driftCharge = 0;
      }
      if (kart.drifting) {
        if (!input.drift || Math.abs(fwd) < 150) {
          // Release the drift: stored charge becomes a boost.
          if (kart.driftCharge > 0.45) {
            kart.boostT = Math.max(kart.boostT, 0.5 + kart.driftCharge * 0.75);
            if (kart.isPlayer) { this.sound.boost(); this.onEvent('driftBoost', kart.driftCharge); }
          }
          kart.drifting = false; kart.driftCharge = 0;
        } else {
          kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
          kart.angle += kart.driftDir * (1.55 + steer * kart.driftDir * 0.75) * dt * bite;
        }
      } else {
        kart.angle += steer * 2.75 * dt * bite;
      }
      if (input.up && fwd < cap) fwd += ACCEL * dt * (kart.boostT > 0 ? 1.5 : 1);
      if (input.down) fwd -= (fwd > 30 ? 520 : ACCEL * 0.7) * dt;
      // Above the cap (boost just ended, grass just hit) speed bleeds
      // off fast; it never grows past the cap on its own.
      fwd = clamp(fwd, -REVERSE_MAX, Math.max(cap, fwd - 720 * dt));
      if (!input.up && kart.boostT <= 0) fwd *= Math.exp(-0.55 * dt);
      if (offroad) fwd *= Math.exp(-0.9 * dt);
    }
    // Grip: sideways velocity bleeds off fast, unless drifting.
    const grip = kart.drifting ? 1.7 : 8.5;
    lat *= Math.exp(-grip * dt);
    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    kart.vx = nfx * fwd - nfy * lat;
    kart.vy = nfy * fwd + nfx * lat;
    kart.x += kart.vx * dt;
    kart.y += kart.vy * dt;
    kart.speed = Math.hypot(kart.vx, kart.vy);
    kart.boostT = Math.max(0, kart.boostT - dt);
    kart.shieldT = Math.max(0, kart.shieldT - dt);
    kart.padCool = Math.max(0, kart.padCool - dt);

    // Progress along the centreline, unwrapped across laps.
    const idx = nearestSample(this.track, kart.x, kart.y, kart.sample);
    let delta = idx - kart.sample;
    if (delta > SAMPLES / 2) delta -= SAMPLES;
    if (delta < -SAMPLES / 2) delta += SAMPLES;
    kart.sample = idx;
    if (!kart.finished) kart.progress += delta;
    const lap = clamp(Math.floor(kart.progress / SAMPLES) + 1, 1, LAPS);
    if (lap > kart.lap && !kart.finished) {
      kart.lastLap = this.time - kart.lapStart;
      kart.lapStart = this.time;
      if (!kart.bestLap || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
      kart.lap = lap;
      if (kart.isPlayer) {
        this.sound.lapJingle(lap === LAPS);
        this.onEvent(lap === LAPS ? 'finalLap' : 'lap', lap);
      }
    }
    if (!kart.finished && kart.progress >= LAPS * SAMPLES) {
      kart.finished = true;
      kart.finishTime = this.time;
      kart.lastLap = this.time - kart.lapStart;
      if (!kart.bestLap || kart.lastLap < kart.bestLap) kart.bestLap = kart.lastLap;
      if (kart.isPlayer) { this.sound.finishFanfare(); this.onEvent('finish'); }
    }
    const p = this.track.pts[idx];
    kart.wrongWay = kart.isPlayer && kart.speed > 90 &&
      (kart.vx * p.tx + kart.vy * p.ty) < -60;

    // Drift smoke, offroad dust, boost flames, skid marks.
    if (kart.drifting && kart.surface === 'road') {
      kart.skidT -= dt;
      if (kart.skidT <= 0) {
        kart.skidT = 0.028;
        this.skids.push({ x: kart.x, y: kart.y, angle: kart.angle, age: 0 });
        if (this.skids.length > 1100) this.skids.splice(0, 200);
      }
      this.particles.push({ x: kart.x - nfx * 18, y: kart.y - nfy * 18,
        vx: -kart.vx * 0.15, vy: -kart.vy * 0.15, life: 0.65, age: 0,
        color: 'rgba(240,240,245,0.55)', size: 9 + this.rng() * 8, kind: 'smoke' });
    }
    if (offroad && kart.speed > 120 && this.rng() < 0.6) {
      this.particles.push({ x: kart.x, y: kart.y + 8,
        vx: -kart.vx * 0.2, vy: -kart.vy * 0.2, life: 0.55, age: 0,
        color: surf.kind === 'dirt' ? 'rgba(176,132,82,0.6)' : 'rgba(120,160,80,0.55)',
        size: 8 + this.rng() * 7, kind: 'smoke' });
    }
    if (kart.boostT > 0) {
      this.particles.push({ x: kart.x - nfx * 30, y: kart.y - nfy * 30,
        vx: -nfx * 160, vy: -nfy * 160, life: 0.3, age: 0,
        color: this.rng() < 0.5 ? '#ff922b' : '#ffd43b',
        size: 10 + this.rng() * 9, kind: 'flame' });
    }
  }

  collideKarts() {
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i], b = this.karts[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 52) {
          const push = (52 - d) / 2, ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          if (rel < 0) {
            a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
            b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
            if ((a.isPlayer || b.isPlayer) && rel < -70) {
              this.sound.bump(); this.onEvent('bump');
            }
          }
        }
      }
    }
  }

  updatePlaces() {
    const sorted = [...this.karts].sort((a, b) =>
      (b.finished - a.finished) ||
      (a.finished && b.finished ? a.finishTime - b.finishTime
                                 : b.progress - a.progress));
    sorted.forEach((k, i) => { k.place = i + 1; });
    this.standings = sorted;
  }

  stepHazards(dt) {
    for (const box of this.boxes) {
      box.spin += dt * 2.4;
      if (!box.active) {
        box.respawnT -= dt;
        if (box.respawnT <= 0) box.active = true;
        continue;
      }
      for (const kart of this.karts) {
        if (kart.item || kart.rouletteT > 0 || kart.finished) continue;
        if (Math.hypot(kart.x - box.x, kart.y - box.y) < 46) {
          box.active = false; box.respawnT = 6;
          kart.rouletteT = 0.85;
          this.burst(box.x, box.y, '#ffd43b', 10, 150);
          if (kart.isPlayer) { this.sound.pickup(); this.onEvent('pickup'); }
          break;
        }
      }
    }
    for (const kart of this.karts) {
      if (kart.rouletteT > 0) {
        kart.rouletteT -= dt;
        if (kart.isPlayer && Math.floor(kart.rouletteT * 14) !==
            Math.floor((kart.rouletteT + dt) * 14)) this.sound.rouletteTick();
        if (kart.rouletteT <= 0) {
          kart.item = this.rollItem(kart.place);
          if (kart.isPlayer) this.onEvent('itemReady', kart.item);
        }
      }
      for (const pad of this.pads) {
        if (kart.padCool <= 0 && Math.hypot(kart.x - pad.x, kart.y - pad.y) < 58) {
          kart.boostT = Math.max(kart.boostT, 0.95);
          kart.padCool = 2.5;
          if (kart.isPlayer) { this.sound.boost(); this.onEvent('pad'); }
        }
      }
    }
    for (const slick of this.slicks) {
      slick.age += dt;
      for (const kart of this.karts) {
        if (kart.id === slick.owner && slick.age < 2.5) continue;
        if (kart.spinT > 0) continue;
        if (Math.hypot(kart.x - slick.x, kart.y - slick.y) < 40) {
          this.hitKart(kart, 'oil');
          slick.age = 999;      // one slick, one spin: it is spent
          break;
        }
      }
    }
    this.slicks = this.slicks.filter((s) => s.age < 26);
    for (const seeker of this.seekers) {
      seeker.life -= dt;
      const target = seeker.target && !seeker.target.finished ? seeker.target : null;
      if (target) {
        const want = Math.atan2(target.y - seeker.y, target.x - seeker.x);
        seeker.angle += clamp(angleWrap(want - seeker.angle), -3.4 * dt, 3.4 * dt);
      }
      seeker.x += Math.cos(seeker.angle) * 575 * dt;
      seeker.y += Math.sin(seeker.angle) * 575 * dt;
      if (this.rng() < 0.8) {
        this.particles.push({ x: seeker.x, y: seeker.y, vx: 0, vy: -14,
          life: 0.4, age: 0, color: 'rgba(255,212,59,0.7)', size: 6, kind: 'spark' });
      }
      for (const kart of this.karts) {
        if (kart.id === seeker.owner) continue;
        if (Math.hypot(kart.x - seeker.x, kart.y - seeker.y) < 38) {
          this.hitKart(kart, 'acorn');
          seeker.life = 0;
          break;
        }
      }
    }
    this.seekers = this.seekers.filter((s) => s.life > 0);
  }

  update(dt, playerInput) {
    if (this.phase === 'count') {
      this.countT -= dt;
      const shown = Math.ceil(this.countT);
      if (shown !== this.lastCount && shown >= 0) {
        this.lastCount = shown;
        this.sound.countBeep(shown === 0);
        this.onEvent('count', shown);
      }
      if (this.countT <= 0) {
        this.phase = 'race';
        this.time = 0;
        for (const k of this.karts) k.lapStart = 0;
        this.onEvent('go');
      }
    }
    if (this.phase === 'race') {
      this.time += dt;
      if (playerInput.itemPressed) this.useItem(this.player);
      for (const kart of this.karts) {
        const input = kart.isPlayer && !kart.finished
          ? playerInput
          : this.aiInput(kart, dt);
        this.stepKart(kart, input, dt);
      }
      this.collideKarts();
      this.stepHazards(dt);
      this.updatePlaces();
      // Freeze the results projection the moment you cross, so the
      // table matches the race you just drove while rivals roll on
      // behind the panel.
      if (this.player.finished && !this.resultsSnapshot) {
        this.resultsSnapshot = new Map(
          this.karts.map((k) => [k.id, this.projectedTime(k)]));
      }
      if (this.karts.every((k) => k.finished)) this.phase = 'done';
    }
    for (const p of this.particles) {
      p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'smoke') p.size += 26 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const s of this.skids) s.age += dt;
    this.skids = this.skids.filter((s) => s.age < 14);
  }

  // Projected finish time for karts still running when you cross.
  projectedTime(kart) {
    if (this.resultsSnapshot && this.resultsSnapshot.has(kart.id)) {
      return this.resultsSnapshot.get(kart.id);
    }
    if (kart.finished) return kart.finishTime;
    const remaining = (LAPS * SAMPLES - kart.progress) *
      (this.track.length / SAMPLES);
    // One shared pace for everyone still running, so projected gaps
    // stay in standings order.
    return this.time + remaining / 365;
  }
}

export { ROAD_HALF };
