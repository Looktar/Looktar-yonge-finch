// Recorded sounds (dist/snd/fx.mp3, cut and layered by tools/build_sounds.py). One file holds them all; data_snd.js says where each
// one lies. Until it has loaded, or if it cannot be decoded, play() returns false and the caller falls back to the synthesised one.
import { MARK, SND } from './data_snd.js';

// names that exist in numbered variants: rifle -> rifle0, rifle1, ...
export function variants(list = SND) { const o = {}; for (const k of Object.keys(list)) { const n = k.replace(/\d+$/, ''); (o[n] = o[n] || []).push(k); } return o; }
/* decoders disagree by up to 50 ms on where an mp3 starts: the file opens with a click at MARK that shows the difference */
export function shiftOf(data, rate) { let p = 0, at = 0; for (let i = 0, n = Math.min(data.length, Math.round(0.092 * rate)); i < n; i++) if (Math.abs(data[i]) > p) { p = Math.abs(data[i]); at = i; } return p > 0.1 ? at / rate - MARK : 0; }
// loudness and stereo place of something dx, dz metres away, heard by someone facing yaw
export function place(dx, dz, yaw, near = 7) { const d = Math.hypot(dx, dz) || 1e-6; return { vol: 1 / (1 + (d / near) ** 1.35), pan: Math.max(-0.85, Math.min(0.85, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d)) * Math.min(1, d / 3), dist: d }; }

export class Bank {
  constructor() { this.names = variants(); this.last = {}; this.buf = null; this.shift = 0; this.live = 0; this.raw = null; }
  fetch(url) { this.raw = fetch(url).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null); }
  // needs the audio context, which only exists after the first tap
  async open(ctx, out) { this.ctx = ctx; this.out = out; const a = this.raw && await this.raw; if (!a) return; try { const b = await new Promise((res, rej) => { const p = ctx.decodeAudioData(a, res, rej); if (p && p.catch) p.catch(rej); }); this.shift = shiftOf(b.getChannelData(0), b.sampleRate); this.buf = b; } catch (e) { console.warn('sounds: ' + e.message); } }
  pick(name) { const v = this.names[name]; if (!v) return null; let i = Math.floor(Math.random() * v.length); if (v.length > 1 && i === this.last[name]) i = (i + 1) % v.length; this.last[name] = i; return v[i]; }
  /* vol; pan -1..1; rate: speed and pitch, varied by +-spread; delay in s; low: low-pass in Hz for things far away */
  play(name, { vol = 1, pan = 0, rate = 1, spread = 0.04, delay = 0, low = 0 } = {}) {
    if (!this.buf || this.live > 26 || vol < 0.004) return !!this.buf; const k = this.pick(name); if (!k) return false; const c = this.ctx, [at, len] = SND[k], s = c.createBufferSource(), g = c.createGain(), t = c.currentTime + delay; let end = g;
    s.buffer = this.buf; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * spread); g.gain.value = vol; s.connect(g);
    if (low) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = low; end.connect(f); end = f; } if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; end.connect(p); end = p; }
    end.connect(this.out); this.live++; s.onended = () => { this.live--; end.disconnect(); }; s.start(t, Math.max(0, at + this.shift), len); return true;
  }
}
