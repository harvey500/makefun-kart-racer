// Entry point: keyboard input, the frame loop, race phases and the
// still-frame modes the hand-in screenshots are taken from.

import { newRace, stepRace } from './race.js';
import { drawRace } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261222;
const shot = params.get('shot');

let race = newRace(seed);
const sound = new SoundBank();
const keys = new Set();
let itemQueued = false;
let lastBeep = 99;

function resetRace() {
  race = newRace(seed + Math.floor(Math.random() * 100000));
  lastBeep = 99;
}

function startCountdown() {
  resetRace();
  race.phase = 'countdown';
  race.countdown = 3.6;
  sound.wake();
}

addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
    event.preventDefault();
  }
  sound.wake();
  if (key === 'enter' && (race.phase === 'title' || race.phase === 'finished')) {
    startCountdown();
    return;
  }
  if (key === 'r') { startCountdown(); return; }
  if (key === 'm') { sound.toggleMute(); return; }
  if (key === 'p' && race.phase === 'racing') {
    race.paused = !race.paused;
    return;
  }
  if (key === ' ') itemQueued = true;
  keys.add(key);
});
addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener('pointerdown', () => {
  sound.wake();
  if (race.phase === 'title' || race.phase === 'finished') startCountdown();
  else itemQueued = true;
});

function readInput() {
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: keys.has('arrowup') || keys.has('w'),
    brake: keys.has('arrowdown') || keys.has('s'),
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('shift'),
    item: itemQueued,
  };
}

function playEvents(events) {
  for (const event of events) {
    if (event === 'pickup') sound.pickup();
    else if (event === 'boost') sound.boost();
    else if (event === 'hit') sound.hit();
    else if (event === 'shield') sound.shieldPop();
    else if (event === 'lap') sound.lap();
    else if (event === 'finish') sound.fanfare();
    else if (event === 'go') sound.beep(true);
  }
}

// Screenshot staging: run the simulation headlessly to a lively moment
// so each still shows real racing rather than a posed grid.
function stageShot(mode) {
  race.phase = 'racing';
  const autopilot = { throttle: true, brake: false, steer: 0, drift: false, item: false };
  const steps = mode === 'finish' ? 60 * 150 : mode === 'drift' ? 60 * 26 : 60 * 18;
  for (let i = 0; i < steps; i++) {
    const player = race.player;
    // Steer the player's kart along the road like a rival would.
    const ahead = race.track.pts[(player.hint + 34) % race.track.count];
    const want = Math.atan2(ahead[1] - player.y, ahead[0] - player.x);
    let diff = want - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    autopilot.steer = Math.max(-1, Math.min(1, diff * 2.2));
    autopilot.drift = mode === 'drift' && i > steps - 90;
    autopilot.item = i % 900 === 450;
    stepRace(race, autopilot, 1 / 60);
    if (mode === 'finish' && race.player.finished !== null) break;
  }
  if (mode === 'drift') {
    race.player.drift = 1.3;
    race.player.speed = 330;
  }
  if (mode === 'title') race.phase = 'title';
}

if (shot) stageShot(shot);

let previous = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - previous) / 1000);
  previous = now;
  if (!shot && !race.paused) {
    if (race.phase === 'countdown') {
      const n = Math.ceil(race.countdown - 0.6);
      if (n !== lastBeep && n >= 1) { sound.beep(false); lastBeep = n; }
    }
    stepRace(race, readInput(), dt);
    itemQueued = false;
    playEvents(race.events);
    if (race.phase === 'racing') {
      sound.engine(Math.abs(race.player.speed) / 560, race.player.drift > 0);
    }
  }
  drawRace(g, race, shot);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
