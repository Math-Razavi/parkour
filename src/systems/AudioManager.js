import { Howl, Howler } from 'howler';

function encodeWavDataUri(samples, sampleRate = 22050) {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:audio/wav;base64,${btoa(binary)}`;
}

function synthTone(duration, fn, sampleRate = 22050) {
  const len = Math.floor(duration * sampleRate);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    out[i] = fn(i / sampleRate, i / len);
  }
  return encodeWavDataUri(out, sampleRate);
}

function buildSoundBank() {
  return {
    click: synthTone(0.05, (t, p) => {
      const env = Math.pow(1 - p, 3);
      return Math.sin(2 * Math.PI * 680 * t) * env * 0.3;
    }),
    footstep: synthTone(0.07, (t, p) => {
      const env = Math.pow(1 - p, 2.5);
      const thump = Math.sin(2 * Math.PI * (130 - 60 * p) * t);
      const grit = (Math.random() * 2 - 1) * 0.45;
      return (thump * 0.55 + grit) * env * 0.28;
    }),
    jump: synthTone(0.28, (t, p) => {
      const env = Math.sin(Math.PI * p) * (1 - p * 0.35);
      const freq = 240 + 440 * Math.pow(p, 0.8);
      return (Math.sin(2 * Math.PI * freq * t) * 0.65 + (Math.random() * 2 - 1) * 0.1) * env * 0.38;
    }),
    land: synthTone(0.15, (t, p) => {
      const env = Math.pow(1 - p, 2.2);
      const thump = Math.sin(2 * Math.PI * (145 - 85 * p) * t);
      const dirt = (Math.random() * 2 - 1) * 0.35;
      return (thump * 0.7 + dirt) * env * 0.42;
    }),
    splash: synthTone(0.45, (t, p) => {
      const env = Math.sin(Math.PI * Math.min(1, p * 4)) * Math.pow(1 - p, 1.4);
      const bubble = Math.sin(2 * Math.PI * (320 + 260 * Math.sin(t * 28)) * t) * 0.25;
      const noise = (Math.random() * 2 - 1) * 0.65;
      return (bubble + noise) * env * 0.45;
    }),
    correct: synthTone(0.48, (t, p) => {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      const idx = Math.min(notes.length - 1, Math.floor(p * notes.length));
      const localP = (p * notes.length) % 1;
      const env = Math.pow(1 - localP, 1.4) * (1 - p * 0.2);
      const freq = notes[idx];
      return (Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(4 * Math.PI * freq * t)) * env * 0.35;
    }),
    wrong: synthTone(0.36, (t, p) => {
      const freq = p < 0.45 ? 250 : 185;
      const env = Math.pow(1 - p, 1.3);
      const raw = Math.sin(2 * Math.PI * freq * t) + 0.4 * Math.sin(2 * Math.PI * freq * 1.5 * t);
      return raw * env * 0.32;
    }),
    hurt: synthTone(0.34, (t, p) => {
      const env = Math.pow(1 - p, 1.8);
      const drop = Math.sin(2 * Math.PI * (220 - 130 * p) * t);
      return drop * env * 0.45;
    }),
    gameover: synthTone(0.95, (t, p) => {
      const notes = [392.0, 349.23, 311.13, 261.63];
      const idx = Math.min(notes.length - 1, Math.floor(p * notes.length));
      const localP = (p * notes.length) % 1;
      const env = Math.pow(1 - localP, 1.1) * (1 - p * 0.25);
      return Math.sin(2 * Math.PI * notes[idx] * t) * env * 0.36;
    }),
    ambient: (() => {
      const sr = 16000;
      const dur = 3.0;
      const len = Math.floor(sr * dur);
      const out = new Float32Array(len);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        const white = Math.random() * 2 - 1;
        lp = lp * 0.94 + white * 0.06; // gentle waterfall / breeze pink-ish lowpass
        const mod = 0.75 + 0.25 * Math.sin((2 * Math.PI * t) / dur);
        out[i] = lp * mod * 0.26;
      }
      // Crossfade ends for seamless looping
      const fade = 1600;
      for (let i = 0; i < fade; i++) {
        const w = i / fade;
        out[i] = out[i] * w + out[len - fade + i] * (1 - w);
      }
      return encodeWavDataUri(out, sr);
    })(),
  };
}

export class AudioManager {
  constructor(saveManager) {
    this.saveManager = saveManager;
    this.sounds = {};
    this.ambientStarted = false;
    this.initialized = false;
    this.settings = saveManager.getSettings();
    this.applySettings(this.settings);
  }

  init() {
    if (this.initialized) return;
    this.initialized = true;
    const bank = buildSoundBank();
    for (const [key, src] of Object.entries(bank)) {
      const isAmbient = key === 'ambient';
      this.sounds[key] = new Howl({
        src: [src],
        format: ['wav'],
        loop: isAmbient,
        volume: isAmbient ? 0.22 : key === 'footstep' ? 0.25 : 0.55,
      });
    }
    this.applySettings(this.saveManager.getSettings());
  }

  unlockAndStartAmbient() {
    this.init();
    if (!this.ambientStarted && this.settings.musicEnabled && this.sounds.ambient) {
      this.ambientStarted = true;
      this.sounds.ambient.play();
    }
  }

  applySettings(settings) {
    this.settings = { ...settings };
    Howler.volume(settings.soundEnabled ? (settings.volume ?? 0.75) : 0);
    if (this.sounds.ambient) {
      if (settings.soundEnabled && settings.musicEnabled) {
        if (!this.sounds.ambient.playing() && this.ambientStarted) {
          this.sounds.ambient.play();
        }
      } else {
        this.sounds.ambient.pause();
      }
    }
  }

  play(name) {
    if (!this.settings.soundEnabled) return;
    this.init();
    const sound = this.sounds[name];
    if (!sound) return;
    if (name === 'footstep') {
      sound.rate(0.92 + Math.random() * 0.16);
    }
    sound.play();
  }
}
