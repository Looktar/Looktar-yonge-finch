// Gun feel (src/feel.js): Saltline's recoil split and recovery, springs that settle, no NaN at low frame rates.
import { describe, it, expect } from 'vitest';
import { Feel, Stamina, TUNE } from '../../src/feel.js';

describe('recoil', () => {
  it('keeps 35 % of each shot in the aim and recovers the rest', () => {
    const f = new Feel(), pl = { pitch: 0, yaw: 0 };
    f.fire(pl, 0.02, 1, 0);
    expect(pl.pitch).toBeCloseTo(0.02 * TUNE.keep, 6);
    let off = 0; for (let i = 0; i < 300; i++) off = f.update(1 / 60, 0).pitch;
    expect(Math.abs(off)).toBeLessThan(1e-4);
  });
  it('stays finite and settles even at 5 fps with large inputs', () => {
    const f = new Feel(), pl = { pitch: 0, yaw: 0 };
    for (let i = 0; i < 30; i++) { f.fire(pl, 0.05, 3, 0); f.look(400, -300); f.landed(9); const o = f.update(0.2, 7); for (const v of Object.values(o).concat(Object.values(f.vm()))) expect(Number.isFinite(v)).toBe(true); }
    for (let i = 0; i < 600; i++) f.update(1 / 60, 0);
    for (const v of Object.values(f.vm())) expect(Math.abs(v)).toBeLessThan(1e-3);
  });
});

describe('running', () => {
  it('does not flicker when the bar runs out with the key held: long runs, long breaks', () => { // it switched every frame and shook the picture
    const s = new Stamina(); let last = null, t = 0; const spans = []; for (let i = 0; i < 60 * 30; i++, t += 1 / 60) { const on = s.update(1 / 60, true); if (on !== last) { spans.push(t); last = on; } }
    expect(spans.length).toBeLessThan(20); for (let i = 1; i < spans.length; i++) expect(spans[i] - spans[i - 1]).toBeGreaterThan(1);
  });
  it('field of view and gun follow smoothly, also at 15 fps', () => { for (const fps of [15, 30, 60, 120]) { const s = new Stamina(); let k = 0, max = 0; for (let i = 0; i < fps * 12; i++) { const n = s.ease(1 / fps, s.update(1 / fps, true)); max = Math.max(max, Math.abs(n - k) * fps); k = n; expect(n).toBeGreaterThanOrEqual(0); expect(n).toBeLessThanOrEqual(1); } expect(max).toBeLessThan(9.1); } });
  it('lets go and refills', () => { const s = new Stamina(); for (let i = 0; i < 600; i++) s.update(1 / 60, true); for (let i = 0; i < 600; i++) s.update(1 / 60, false); expect(s.v).toBe(1); expect(s.update(1 / 60, true)).toBe(true); });
});
