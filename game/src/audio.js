// Every sound is synthesised live with WebAudio: no audio files ship
// with the game, and the whole kit stays silent until the first key.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  wake() {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    this.engineOsc.connect(filter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  engine(speedRatio, drifting) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(70 + speedRatio * 210, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.035 + speedRatio * 0.05, t, 0.1);
    if (drifting && Math.random() < 0.25) this.noise(0.05, 2400, 0.012);
  }

  tone(freq, seconds, type = 'sine', volume = 0.16, slideTo = null, delay = 0) {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + seconds + 0.02);
  }

  noise(seconds, cutoff, volume) {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = cutoff;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
  }

  beep(final) { this.tone(final ? 880 : 440, final ? 0.45 : 0.18, 'square', 0.12); }
  pickup() { this.tone(660, 0.12, 'triangle', 0.18, 990); }
  boost() { this.noise(0.35, 1200, 0.1); this.tone(300, 0.35, 'sawtooth', 0.07, 900); }
  hit() { this.noise(0.25, 500, 0.16); this.tone(220, 0.3, 'square', 0.1, 90); }
  shieldPop() { this.tone(520, 0.2, 'sine', 0.16, 180); }
  lap() { this.tone(784, 0.14, 'triangle', 0.16); this.tone(1046, 0.2, 'triangle', 0.16, null, 0.13); }
  fanfare() {
    [523, 659, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.34, 'triangle', 0.18, null, i * 0.16));
  }
}
