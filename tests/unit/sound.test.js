import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { MARK, SND } from '../../src/data_snd.js';
import { variants, shiftOf, place } from '../../src/sound.js';

describe('recorded sounds', () => {
  it('every sound the game asks for is in the file', () => { const v = variants(), src = fs.readFileSync('src/fx.js', 'utf8'), asked = new Set([...src.matchAll(/rec\('(\w+)'/g)].map(m => m[1])); for (const n of ['rifle', 'shotgun', 'pistol', 'stone', 'metal', 'glass', 'dirt', 'head', 'flesh', 'kill', 'headkill', ...asked]) expect(v[n], n).toBeTruthy(); });
  it('they do not overlap and leave room for the marker', () => { const L = Object.values(SND).sort((a, b) => a[0] - b[0]); expect(L[0][0]).toBeGreaterThan(MARK + 0.04); for (let i = 1; i < L.length; i++) expect(L[i][0]).toBeGreaterThan(L[i - 1][0] + L[i - 1][1] + 0.04); });
  it('what is heard often comes in several takes', () => { const v = variants(); expect(v.rifle.length).toBeGreaterThanOrEqual(4); for (const n of ['pistol', 'flesh', 'head', 'stone', 'metal', 'glass', 'groan']) expect(v[n].length, n).toBeGreaterThanOrEqual(3); });
  it('the file stays small', () => expect(fs.statSync('dist/snd/fx.mp3').size).toBeLessThan(700 * 1024));
  it('finds how far a decoder shifted the file', () => { const mk = s => { const a = new Float32Array(48000); a[Math.round((MARK + s) * 48000)] = 0.6; a[4800 + 200] = 0.95; return shiftOf(a, 48000); }; expect(mk(0)).toBeCloseTo(0, 4); expect(mk(0.026)).toBeCloseTo(0.026, 4); expect(shiftOf(new Float32Array(48000), 48000)).toBe(0); });
  it('places sounds to the left and right of the listener', () => { expect(place(5, 0, 0).pan).toBeGreaterThan(0.5); expect(place(-5, 0, 0).pan).toBeLessThan(-0.5); expect(Math.abs(place(0, -5, 0).pan)).toBeLessThan(0.01); expect(place(0, -5, Math.PI / 2).pan).toBeGreaterThan(0.5); expect(place(30, 0, 0).vol).toBeLessThan(place(3, 0, 0).vol / 3); });
});
