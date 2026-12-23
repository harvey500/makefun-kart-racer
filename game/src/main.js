// main.js — boot, input, camera and the state machine:
// title -> countdown -> race -> results, with pause in between.
// Also stages the maker's screenshots (?shot=title|race|drift|finish)
// by fast-forwarding the real simulation with an autopilot driver.

import { buildTrack, buildScenery, trackBounds } from './track.js';
import { Race, ITEMS } from './race.js';
import { SoundBank } from './audio.js';
import {
  VIEW_W, VIEW_H, makeWorldCanvas, drawWorld, drawHUD,
  drawCountdown, drawTitle, drawResults, drawPaused, ordinal,
} from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
document.getElementById('fallback').remove();

// Small seeded RNG so scenery and staged shots are reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 20261222);
const track = buildTrack();
const scenery = buildScenery(track, mulberry32(99));
const world = makeWorldCanvas(track, scenery, mulberry32(7));
const sound = new SoundBank();

let state = 'title';            // title | race | results
let paused = false;
let race = null;
let raceCount = 0;
let banner = null;
let finishShownAt = 0;
let shake = 0;
const cam = { x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0 };

function showBanner(text, sub, seconds = 2.2, color) {
  banner = { text, sub, until: performance.now() / 1000 + seconds, color };
}

function onRaceEvent(kind, data) {
  if (kind === 'go') showBanner('GO!', 'three laps — good luck', 1.4, '#69db7c');
  else if (kind === 'lap') showBanner(`Lap ${data} of 3`, '', 1.8);
  else if (kind === 'finalLap') showBanner('FINAL LAP!', 'bring it home', 2.4, '#ff922b');
  else if (kind === 'spun') { showBanner('Spun out!', data === 'oil' ? 'oil slick' : 'seeker acorn', 1.5, '#ff6b6b'); shake = 9; }
  else if (kind === 'shieldPop') showBanner('Shield saved you!', '', 1.5, '#a5d8ff');
  else if (kind === 'itemReady') showBanner(ITEMS[data].label, 'Space to use', 1.4, '#ffe066');
  else if (kind === 'bump') shake = Math.max(shake, 4);
  else if (kind === 'finish') {
    finishShownAt = performance.now() / 1000;
    showBanner('FINISH!', `you crossed ${ordinal(race.player.place)}`, 2.6, '#69db7c');
    for (let i = 0; i < 90; i++) {
      race.particles.push({
        x: race.player.x + (Math.random() - 0.5) * 260,
        y: race.player.y - 120 - Math.random() * 160,
        vx: (Math.random() - 0.5) * 90, vy: 60 + Math.random() * 130,
        life: 1.6 + Math.random(), age: 0,
        color: ['#ffd23f', '#f06595', '#4dabf7', '#69db7c'][i % 4],
        size: 4 + Math.random() * 4, kind: 'spark',
      });
    }
  }
}

function newRace() {
  race = new Race(track, mulberry32(seed + raceCount * 131), sound, onRaceEvent);
  banner = null;
  paused = false;
  finishShownAt = 0;
}

function startRace() {
  raceCount++;
  newRace();
  state = 'race';
  race.beginCountdown();
  snapCameraToPlayer();
}

function snapCameraToPlayer() {
  cam.x = race.player.x; cam.y = race.player.y; cam.zoom = 1.02;
}

// ---- input --------------------------------------------------------------
const keys = new Set();
let itemQueued = false;
const GAME_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

addEventListener('keydown', (e) => {
  if (GAME_KEYS.includes(e.code)) e.preventDefault();
  sound.wake();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Space') itemQueued = true;
  if (e.code === 'KeyM') showBanner(sound.toggleMute() ? 'Muted' : 'Sound on', '', 1.1, '#ffffff');
  if (state === 'title' && (e.code === 'Enter' || e.code === 'Space')) startRace();
  else if (state === 'results' && e.code === 'Enter') startRace();
  else if (state === 'results' && e.code === 'KeyT') { state = 'title'; newRace(); }
  else if (state === 'race' && (e.code === 'KeyP' || e.code === 'Escape')) paused = !paused;
  else if (state === 'race' && e.code === 'KeyR') startRace();
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointerdown', () => {
  sound.wake();
  if (state === 'title' || state === 'results') startRace();
  else if (state === 'race' && !paused) itemQueued = true;
});

function playerInput() {
  const input = {
    up: keys.has('ArrowUp') || keys.has('KeyW'),
    down: keys.has('ArrowDown') || keys.has('KeyS'),
    left: keys.has('ArrowLeft') || keys.has('KeyA'),
    right: keys.has('ArrowRight') || keys.has('KeyD'),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK'),
    itemPressed: itemQueued,
  };
  itemQueued = false;
  return input;
}

// ---- camera ---------------------------------------------------------------
function updateCamera(dt, now) {
  if (state === 'title') {
    const b = trackBounds(track);
    cam.x = (b.minX + b.maxX) / 2;
    cam.y = (b.minY + b.maxY) / 2 + 30;
    cam.zoom = Math.min(VIEW_W / (b.maxX - b.minX + 330),
                        VIEW_H / (b.maxY - b.minY + 330));
    return;
  }
  const p = race.player;
  const lookX = p.x + p.vx * 0.42, lookY = p.y + p.vy * 0.42;
  const ease = 1 - Math.exp(-5.2 * dt);
  cam.x += (lookX - cam.x) * ease;
  cam.y += (lookY - cam.y) * ease;
  const speed01 = Math.min(1, (p.speed || 0) / 640);
  const targetZoom = state === 'results' ? 0.82 : 1.04 - speed01 * 0.17;
  cam.zoom += (targetZoom - cam.zoom) * (1 - Math.exp(-2.4 * dt));
  shake = Math.max(0, shake - dt * 26);
  cam.shakeX = (Math.random() - 0.5) * shake;
  cam.shakeY = (Math.random() - 0.5) * shake;
  void now;
}

// ---- screenshot staging ---------------------------------------------------
// Fast-forward the real simulation with the rival AI driving the
// player kart, so every shot is an honest frame of the game.
function autopilotStep(dt, aggressiveDrift) {
  const ai = race.aiInput(race.player, dt);
  const input = { ...ai, throttleCap: 1, itemPressed: false };
  if (aggressiveDrift) {
    input.drift = Math.abs(ai.steer) > 0.42 && (race.player.speed || 0) > 255;
  }
  if (race.player.item && race.rng() < dt * 0.5) race.useItem(race.player);
  race.update(dt, input);
}

function stageShot(kind) {
  newRace();
  state = 'race';
  race.phase = 'race';
  const dt = 1 / 30;
  if (kind === 'race') {
    // Hunt for an honest cover frame: lap 2, at speed, rivals in
    // shot, item boxes ahead, nobody mid-spin.
    let staged = false;
    for (let t = 0; t < 80 && !staged; t += dt) {
      autopilotStep(dt, false);
      const p = race.player;
      const rivalsNear = race.karts.filter((k) => k !== p &&
        Math.hypot(k.x - p.x, k.y - p.y) < 580).length;
      const boxesNear = race.boxes.filter((b) => b.active &&
        Math.hypot(b.x - p.x, b.y - p.y) < 760).length;
      staged = t > 26 && p.lap >= 2 && (p.speed || 0) > 320 &&
        p.spinT <= 0 && p.surface === 'road' && rivalsNear >= 2 && boxesNear >= 1;
    }
    if (!race.player.item) { race.player.rouletteT = 0; race.player.item = 'acorn'; }
    showBanner('Lap 2 of 3', 'the pack is close — item ready', 30);
  } else if (kind === 'drift') {
    // Latch the drift key once a bend starts one, the way a player
    // holds Shift through the corner, until the charge bar is lit.
    let staged = false, latched = false;
    for (let t = 0; t < 60 && !staged; t += dt) {
      const ai = race.aiInput(race.player, dt);
      const input = { ...ai, throttleCap: 1, itemPressed: false };
      if (Math.abs(ai.steer) > 0.42 && (race.player.speed || 0) > 255) latched = true;
      input.drift = latched;
      if (race.player.driftCharge > 0.85) latched = false;
      race.update(dt, input);
      const p = race.player;
      if (p.drifting && p.driftCharge > 0.55 && p.surface === 'road' &&
          p.spinT <= 0 && t > 8) staged = true;
    }
    if (!race.player.item) { race.player.rouletteT = 0; race.player.item = 'pepper'; }
    showBanner('Drift!', 'release Shift for the boost', 30, '#74c0fc');
  } else if (kind === 'finish') {
    for (let t = 0; t < 300 && !race.player.finished; t += dt) {
      if (Math.floor(t) % 7 === 0 && race.player.boostT <= 0) race.player.boostT = 0.8;
      autopilotStep(dt, true);
    }
    for (let t = 0; t < 4; t += dt) autopilotStep(dt, false);
    race.updatePlaces();
    state = 'results';
    banner = null;
  }
  snapCameraToPlayer();
  cam.x = race.player.x + race.player.vx * 0.42;
  cam.y = race.player.y + race.player.vy * 0.42;
  cam.zoom = 0.95;
}

// ---- main loop --------------------------------------------------------------
newRace();
const shot = params.get('shot');
if (shot === 'race' || shot === 'drift' || shot === 'finish') stageShot(shot);
else if (shot === 'title') state = 'title';

let last = performance.now();
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs / 1000;
  let dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  // Staged screenshots hold their frame exactly as staged.
  if (shot && state !== 'title') { /* frozen */ }
  else if (state === 'race' && !paused) {
    const input = playerInput();
    const steps = 2;
    for (let i = 0; i < steps; i++) {
      race.update(dt / steps, i === 0 ? input : { ...input, itemPressed: false });
    }
    if (race.player.finished && finishShownAt &&
        now - finishShownAt > 2.7 && state === 'race') {
      state = 'results';
      banner = null;
    }
  } else if (state === 'results') {
    race.update(dt, { up: false, down: false, left: false, right: false, drift: false });
  }
  updateCamera(dt, now);
  drawWorld(ctx, race, world, cam, now);
  if (state === 'title') drawTitle(ctx, race, track);
  else {
    drawHUD(ctx, race, track, banner, now);
    if (race.phase === 'count' && state === 'race') drawCountdown(ctx, race);
    if (state === 'results') drawResults(ctx, race);
    if (paused) drawPaused(ctx);
  }
  const p = race.player;
  sound.update(Math.min(1, (p.speed || 0) / 640), p.drifting,
    state === 'race' && race.phase === 'race' && !paused);
  void dt;
}
requestAnimationFrame(frame);

// Tiny debug handle for the maker's headless smoke test.
window.SGP = { race: () => race, state: () => state, start: startRace };
