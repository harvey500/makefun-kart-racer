// audio.js — every sound is synthesised with WebAudio: engine hum,
// drift screech, item chimes, countdown beeps and a little victory
// arpeggio. No audio files, no network. Starts on first key press,
// as browsers require a gesture before sound.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.driftGain = null;
  }

  // Create the context lazily on the first user gesture.
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startDriftNoise();
  }

  startEngine() {
    const c = this.ctx;
    this.engineOsc = c.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 70;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    this.engineGain = c.createGain(); this.engineGain.gain.value = 0;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  startDriftNoise() {
    const c = this.ctx;
    const len = c.sampleRate * 1.5;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf; src.loop = true;
    const band = c.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 1500; band.Q.value = 2.2;
    this.driftGain = c.createGain(); this.driftGain.gain.value = 0;
    src.connect(band).connect(this.driftGain).connect(this.master);
    src.start();
  }

  // Called every frame: pitch follows speed, screech follows drifting.
  update(speed01, drifting, racing) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(65 + speed01 * 235, t, 0.06);
    this.engineGain.gain.setTargetAtTime(racing ? 0.028 + speed01 * 0.035 : 0, t, 0.09);
    this.driftGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
  }

  tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const c = this.ctx, t0 = c.currentTime + delay;
    const osc = c.createOscillator(), gain = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  countBeep(final) { this.tone(final ? 880 : 440, final ? 0.5 : 0.18, 'square', 0.12); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.18, 990); this.tone(1320, 0.16, 'triangle', 0.12, null, 0.07); }
  rouletteTick() { this.tone(1180, 0.04, 'square', 0.05); }
  boost() { this.tone(300, 0.55, 'sawtooth', 0.1, 1150); }
  launch() { this.tone(900, 0.35, 'triangle', 0.14, 300); }
  spinOut() { this.tone(700, 0.7, 'square', 0.1, 140); }
  shieldPop() { this.tone(520, 0.25, 'sine', 0.2, 180); }
  bump() { this.tone(120, 0.14, 'sine', 0.22, 60); }
  lapJingle(finalLap) {
    const notes = finalLap ? [523, 659, 784, 1047] : [523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.15, null, i * 0.11));
  }
  finishFanfare() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.34, 'triangle', 0.17, null, i * 0.16));
  }
  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }
}
