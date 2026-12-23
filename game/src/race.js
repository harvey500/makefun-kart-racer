// Race simulation: eight karts, three laps, drift boosts and four items.
// The player drives one kart; seven rivals follow the centreline with
// individual pace, braking points and a taste for cutting corners.

import { buildTrack, gridSlot, itemBoxRows, boostPads,
  nearestOnTrack, pointAt, surfaceAt, ROAD_HALF } from './track.js';

export const LAPS = 3;
export const ITEMS = ['pepper', 'oil', 'acorn', 'bubble'];
export const ITEM_LABEL = {
  pepper: 'Turbo Pepper', oil: 'Oil Slick',
  acorn: 'Seeker Acorn', bubble: 'Bubble Shield',
};

const RIVALS = [
  ['Marigold', '#e8b13c'], ['Vesper', '#7a5fd0'], ['Cobalt', '#3c78e8'],
  ['Poppy', '#e84a6f'], ['Juniper', '#3fae6a'], ['Sable', '#4a4a55'],
  ['Tansy', '#e87f3c'],
];

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function makeKart(track, slot, name, colour, isPlayer, skill) {
  const at = gridSlot(track, slot);
  return {
    name, colour, isPlayer, skill,
    x: at.x, y: at.y, angle: at.angle, hint: at.index,
    speed: 0, lap: 1, arc: 0, progress: -slot * 10,
    place: slot + 1, item: null, shield: 0, boost: 0,
    spin: 0, drift: 0, driftDir: 0, offRoad: false,
    laneBias: (slot % 3 - 1) * 34, wobble: slot * 1.7,
    lapStart: 0, bestLap: null, finished: null, skid: [],
  };
}

export function newRace(seed = 1) {
  const track = buildTrack();
  let state = seed >>> 0 || 1;
  const rand = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const karts = [];
  const order = [...RIVALS];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  order.forEach(([name, colour], i) => {
    const slot = i < 4 ? i : i + 1;
    karts.push(makeKart(track, slot, name, colour, false, 0.96 + rand() * 0.13));
  });
  const player = makeKart(track, 4, 'You', '#e83c3c', true, 1);
  karts.splice(4, 0, player);
  return {
    track, karts, player, rand, time: 0, phase: 'title',
    countdown: 3.6, boxes: itemBoxRows(track), pads: boostPads(track),
    oils: [], acorns: [], events: [],
  };
}

function rollItem(race, kart) {
  // Comeback weighting: the back of the pack rolls stronger items.
  const back = (kart.place - 1) / 7;
  const weights = [0.22 + back * 0.3, 0.3 - back * 0.08,
    0.16 + back * 0.22, 0.32 - back * 0.2];
  let roll = race.rand();
  for (let i = 0; i < ITEMS.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return ITEMS[i];
  }
  return 'bubble';
}

function useItem(race, kart) {
  if (!kart.item || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'pepper') {
    kart.boost = Math.max(kart.boost, 1.6);
    if (kart.isPlayer) race.events.push('boost');
  } else if (item === 'bubble') {
    kart.shield = 9;
    if (kart.isPlayer) race.events.push('pickup');
  } else if (item === 'oil') {
    race.oils.push({
      x: kart.x - Math.cos(kart.angle) * 46,
      y: kart.y - Math.sin(kart.angle) * 46, age: 0, owner: kart,
    });
  } else if (item === 'acorn') {
    const ahead = race.karts
      .filter((k) => k !== kart && k.progress > kart.progress)
      .sort((a, b) => a.progress - b.progress)[0];
    race.acorns.push({
      x: kart.x + Math.cos(kart.angle) * 40,
      y: kart.y + Math.sin(kart.angle) * 40,
      angle: kart.angle, speed: 620, target: ahead || null,
      owner: kart, age: 0,
    });
  }
}

function strike(race, kart) {
  if (kart.spin > 0 || kart.finished !== null) return;
  if (kart.shield > 0) {
    kart.shield = 0;
    if (kart.isPlayer) race.events.push('shield');
    return;
  }
  kart.spin = 1.15;
  kart.speed *= 0.25;
  kart.drift = 0;
  if (kart.isPlayer) race.events.push('hit');
}

function driveKart(race, kart, input, dt) {
  const near = nearestOnTrack(race.track, kart.x, kart.y, kart.hint);
  kart.hint = near.index;
  const surface = surfaceAt(near);
  kart.offRoad = surface === 'grass' || surface === 'meadow';
  const grip = surface === 'road' ? 1 : surface === 'kerb' ? 0.82 : 0.45;
  const topSpeed = (kart.boost > 0 ? 560 : 415) * grip *
    (kart.isPlayer ? 1 : kart.skill);

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += dt * 9;
    kart.speed = Math.max(0, kart.speed - 260 * dt);
  } else {
    if (input.throttle) kart.speed += 300 * dt * grip;
    if (input.brake) kart.speed -= (kart.speed > 30 ? 420 : 160) * dt;
    kart.speed -= kart.speed * (input.throttle ? 0.22 : 0.85) * dt;
    kart.speed = Math.max(-110, Math.min(topSpeed, kart.speed));

    const steerAuthority = Math.min(1, Math.abs(kart.speed) / 150);
    const drifting = input.drift && Math.abs(input.steer) > 0.2 &&
      kart.speed > 190 && surface !== 'meadow';
    if (drifting) {
      if (kart.drift === 0) kart.driftDir = Math.sign(input.steer);
      kart.drift = Math.min(1.6, kart.drift + dt);
      kart.angle += kart.driftDir * 2.5 * dt * steerAuthority;
      kart.skid.push({ x: kart.x, y: kart.y, age: 0 });
      if (kart.skid.length > 90) kart.skid.shift();
    } else {
      if (kart.drift > 0.55) {
        kart.boost = Math.max(kart.boost, kart.drift > 1.15 ? 1.25 : 0.7);
        if (kart.isPlayer) race.events.push('boost');
      }
      kart.drift = 0;
      kart.angle += input.steer * 2.15 * dt * steerAuthority *
        (kart.speed < 0 ? -1 : 1);
    }
  }

  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;
  kart.x = Math.max(40, Math.min(2560, kart.x));
  kart.y = Math.max(40, Math.min(1660, kart.y));
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.skid.forEach((s) => { s.age += dt; });
  kart.skid = kart.skid.filter((s) => s.age < 4);

  const after = nearestOnTrack(race.track, kart.x, kart.y, kart.hint);
  kart.hint = after.index;
  let delta = after.arc - kart.arc;
  if (delta < -race.track.length / 2) delta += race.track.length;
  if (delta > race.track.length / 2) delta -= race.track.length;
  if (Math.abs(delta) < 400) kart.progress += delta;
  kart.arc = after.arc;

  const lapNow = Math.floor(kart.progress / race.track.length) + 1;
  if (lapNow > kart.lap && kart.finished === null) {
    const lapTime = race.time - kart.lapStart;
    if (kart.lap >= 1 && lapTime > 5) {
      kart.bestLap = kart.bestLap === null ? lapTime
        : Math.min(kart.bestLap, lapTime);
    }
    kart.lapStart = race.time;
    kart.lap = lapNow;
    if (kart.isPlayer && lapNow <= LAPS) race.events.push('lap');
    if (lapNow > LAPS) {
      kart.finished = race.time;
      if (kart.isPlayer) race.events.push('finish');
    }
  }
}

function rivalInput(race, kart, dt) {
  const look = 90 + Math.abs(kart.speed) * 0.55;
  const steps = Math.round(look / 9);
  const target = pointAt(race.track, kart.hint + steps);
  const sway = Math.sin(race.time * 0.6 + kart.wobble) * 26;
  const lane = kart.laneBias + sway;
  const tx = target.x - Math.sin(target.angle) * lane;
  const ty = target.y + Math.cos(target.angle) * lane;
  const desired = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = wrapAngle(desired - kart.angle);
  const bend = Math.abs(wrapAngle(
    pointAt(race.track, kart.hint + 46).angle -
    pointAt(race.track, kart.hint + 8).angle));
  const careful = bend > 0.85 ? 0.58 : bend > 0.5 ? 0.76 : 1;
  // Gentle rubber-banding keeps the pack honest without feeling rigged:
  // tail-enders find a little pace, runaway leaders ease off a touch.
  const rubber = kart.place >= 6 ? 1.05 : kart.place <= 2 ? 0.97 : 1;
  const wantSpeed = 405 * kart.skill * careful * rubber;
  if (kart.item && race.rand() < dt * 0.35) useItem(race, kart);
  return {
    throttle: kart.speed < wantSpeed,
    brake: kart.speed > wantSpeed + 70,
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    drift: bend > 0.95 && kart.speed > 260,
  };
}

export function stepRace(race, playerInput, dt) {
  race.events = [];
  if (race.phase === 'countdown') {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.time = 0;
      race.karts.forEach((k) => { k.lapStart = 0; });
      race.events.push('go');
    }
    return;
  }
  if (race.phase !== 'racing') return;
  race.time += dt;

  for (const kart of race.karts) {
    if (kart.finished !== null) {
      driveKart(race, kart, { throttle: true, brake: false, steer: 0, drift: false }, dt);
      continue;
    }
    const input = kart.isPlayer ? playerInput : rivalInput(race, kart, dt);
    if (kart.isPlayer && playerInput.item) useItem(race, kart);
    driveKart(race, kart, input, dt);
  }

  // Kart-to-kart bumps: soft push apart, speed shared a little.
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const a = race.karts[i], b = race.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 52) {
        const push = (52 - d) / 2;
        a.x -= dx / d * push; a.y -= dy / d * push;
        b.x += dx / d * push; b.y += dy / d * push;
        const shared = (a.speed + b.speed) / 2;
        a.speed = a.speed * 0.7 + shared * 0.3;
        b.speed = b.speed * 0.7 + shared * 0.3;
      }
    }
  }

  for (const row of race.boxes) {
    for (const box of row) {
      box.taken = Math.max(0, box.taken - dt);
      if (box.taken > 0) continue;
      for (const kart of race.karts) {
        if (!kart.item && Math.hypot(kart.x - box.x, kart.y - box.y) < 44) {
          kart.item = rollItem(race, kart);
          box.taken = 6;
          if (kart.isPlayer) race.events.push('pickup');
          break;
        }
      }
    }
  }

  for (const pad of race.pads) {
    for (const kart of race.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 56 &&
          Math.abs(wrapAngle(kart.angle - pad.angle)) < 0.7) {
        if (kart.boost < 0.9) {
          kart.boost = 0.9;
          if (kart.isPlayer) race.events.push('boost');
        }
      }
    }
  }

  race.oils = race.oils.filter((oil) => {
    oil.age += dt;
    if (oil.age > 22) return false;
    if (oil.age > 0.6) {
      for (const kart of race.karts) {
        if (kart !== oil.owner &&
            Math.hypot(kart.x - oil.x, kart.y - oil.y) < 40) {
          strike(race, kart);
          return false;
        }
      }
    }
    return true;
  });

  race.acorns = race.acorns.filter((acorn) => {
    acorn.age += dt;
    if (acorn.age > 6) return false;
    if (acorn.target && acorn.target.finished === null) {
      const want = Math.atan2(acorn.target.y - acorn.y, acorn.target.x - acorn.x);
      acorn.angle += Math.max(-3.2 * dt, Math.min(3.2 * dt,
        wrapAngle(want - acorn.angle)));
    }
    acorn.x += Math.cos(acorn.angle) * acorn.speed * dt;
    acorn.y += Math.sin(acorn.angle) * acorn.speed * dt;
    for (const kart of race.karts) {
      if (kart !== acorn.owner &&
          Math.hypot(kart.x - acorn.x, kart.y - acorn.y) < 42) {
        strike(race, kart);
        return false;
      }
    }
    return true;
  });

  const ranked = [...race.karts].sort((a, b) => {
    if (a.finished !== null && b.finished !== null) return a.finished - b.finished;
    if (a.finished !== null) return -1;
    if (b.finished !== null) return 1;
    return b.progress - a.progress;
  });
  ranked.forEach((kart, i) => { kart.place = i + 1; });
  race.standings = ranked;
  if (race.player.finished !== null && race.phase === 'racing') {
    race.phase = 'finished';
  }
}

export { ROAD_HALF };
