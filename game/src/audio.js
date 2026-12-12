// Lantern Maze — synthesised sounds. One job: every blip and chime the game
// makes, built with the WebAudio API at run time. No audio files, no
// network, nothing to load: the game stays a handful of static files.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  /** Create the audio context on the first user gesture (browsers demand one). */
  ensure() {
    if (this.ctx || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      this.ctx = new window.AudioContext();
    } catch {
      this.ctx = null;
    }
  }

  tone(freq, durationMs, type = 'sine', gain = 0.08, slideTo = null) {
    if (this.muted || !this.ctx) return;
    try {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      const now = ctx.currentTime;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, now + durationMs / 1000);
      amp.gain.setValueAtTime(gain, now);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + durationMs / 1000);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationMs / 1000 + 0.02);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  step() { this.tone(320, 45, 'triangle', 0.03); }
  bump() { this.tone(110, 70, 'square', 0.05, 70); }
  pickup() { this.tone(660, 90, 'sine', 0.07); this.tone(990, 140, 'sine', 0.06); }
  smash() { this.tone(180, 160, 'sawtooth', 0.08, 60); }
  trap() { this.tone(220, 220, 'sawtooth', 0.08, 90); }
  gate() { this.tone(392, 120, 'triangle', 0.07); this.tone(523, 200, 'triangle', 0.07); }
  click() { this.tone(520, 40, 'sine', 0.04); }
  clear() {
    [523, 659, 784, 1047].forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 180, 'triangle', 0.07), i * 110);
    });
  }
  over() {
    [392, 330, 262, 196].forEach((freq, i) => {
      setTimeout(() => this.tone(freq, 220, 'triangle', 0.06), i * 140);
    });
  }
}
