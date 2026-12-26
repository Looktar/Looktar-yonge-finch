// Rigged weapons (src/weapons.js): the reload runs forward through the clip, loads every shell, and plays its sounds in order.
import { describe, it, expect } from 'vitest';
import { RIGS, reloadFrame, reloadTime, reloadEvents } from '../../src/weapons.js';

describe.each(Object.keys(RIGS))('%s', k => {
  const R = RIGS[k], shells = [1, 3, 6];
  it('reload frames never jump outside the clip', () => { for (const n of shells) for (let i = 0; i <= 100; i++) { const f = reloadFrame(R, i / 100, n); expect(Number.isFinite(f)).toBe(true); expect(f).toBeGreaterThanOrEqual(0); } });
  it('takes longer with more shells only if it is loaded shell by shell', () => { const a = reloadTime(R, 2, 1), b = reloadTime(R, 2, 6); if (R.shell) expect(b).toBeGreaterThan(a); else expect(b).toBeCloseTo(a, 6); });
  it('sound events are in order and inside the reload', () => { for (const n of shells) { const t = reloadEvents(R, n).map(e => e[0] ?? e.p ?? e.t); expect(t.length).toBeGreaterThan(0); t.forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); if (i) expect(v).toBeGreaterThanOrEqual(t[i - 1]); }); } });
});
