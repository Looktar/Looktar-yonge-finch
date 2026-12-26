// Olive Square (src/park.js): on its real plot, the lawn can be walked over, shots clear its low walls, planting keeps off the paths.
import { describe, it, expect } from 'vitest';
import { PARK, PLAZA, PARK_BENCHES, onPark, parkWorld, parkLocal, parkHeight, parkHit, parkShrubs, isParkFence } from '../../src/park.js';
import { onGasLot } from '../../src/gas.js';
import { parseBuildings } from '../../src/buildings.js';
import { parseRoads, Collision } from '../../src/world.js';

const distSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const grid = f => { for (let e = -12; e <= 34; e += 0.5) for (let s = -28; s <= 34; s += 0.5) f(e, s, ...parkWorld(e, s)); };

describe('Olive Square', () => {
  it('world and park coordinates are each other\'s inverse', () => { for (const [e, s] of PLAZA) { const q = parkLocal(...parkWorld(e, s)); expect(q[0]).toBeCloseTo(e, 9); expect(q[1]).toBeCloseTo(s, 9); } });
  it('covers no building, no gas station and not the traffic lanes of Yonge Street', () => {
    const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
    const near = parseBuildings().filter(b => Math.hypot(b.c[0] - PARK.c[0], b.c[1] - PARK.c[1]) < 90), yonge = parseRoads().filter(r => r.name === 'Yonge Street'); let bad = 0, lanes = 0;
    grid((e, s, x, z) => { if (!onPark(x, z) || e < -4 || e > 27 || Math.abs(s - 2) > 18) return; if (onGasLot(x, z) || near.some(b => inside(x, z, b.p))) bad++; });
    for (let s = -12; s <= 20; s += 2) { const [x, z] = parkWorld(-5.55, s); for (const r of yonge) for (let i = 0; i + 1 < r.p.length; i++) if (distSeg(x, z, r.p[i], r.p[i + 1]) < (r.fixW || 13.2) / 2 + 0.6) lanes++; }
    expect(bad).toBe(0); expect(lanes).toBe(0); // the row of street trees and planters stands clear of the kerb
  });
  it('the lawn is a gentle mound: no steps on its slopes, flat outside', () => {
    let top = 0, steep = 0; grid((e, s, x, z) => { const h = parkHeight(x, z); top = Math.max(top, h); expect(h).toBeGreaterThanOrEqual(0); if (!onPark(x, z)) expect(h).toBe(0); if (e > 5.6 && e < 17 && s > -6 && s < 10) { const [x2, z2] = parkWorld(e + 0.1, s); steep = Math.max(steep, Math.abs(parkHeight(x2, z2) - h) / 0.1); } });
    expect(top).toBeGreaterThan(1); expect(top).toBeLessThan(1.4); expect(steep).toBeLessThan(0.45); // what a walk over it feels like
  });
  it('a shot into the lawn stops at the grass, others are left alone', () => {
    const [x, z] = parkWorld(18, 2), o = { x, y: 1.7, z }, [tx, tz] = parkWorld(8, 2), ty = parkHeight(tx, tz), l = Math.hypot(tx - x, ty - o.y, tz - z), d = { x: (tx - x) / l, y: (ty - o.y) / l, z: (tz - z) / l }, t = parkHit(o, d, 200);
    expect(Math.abs(o.y + d.y * t - parkHeight(o.x + d.x * t, o.z + d.z * t))).toBeLessThan(0.3); expect(t).toBeLessThan(l + 0.5);
    expect(parkHit(o, { x: 0.98, y: 0.2, z: 0 }, 200)).toBe(200); expect(parkHit({ x: -200, y: 1.7, z: -200 }, d, 200)).toBe(200);
  });
  it('low walls stop low shots only', () => {
    const c = new Collision(); c.addLine([0, -5], [0, 5], 1.05); c.addLine([10, -5], [10, 5]);
    expect(c.ray(-4, 0, 1, 0, 50, 1.7, 0)).toBeCloseTo(10 + 4, 5); expect(c.ray(-4, 0, 1, 0, 50, 0.6, 0)).toBeCloseTo(4, 5); expect(c.ray(-4, 0, 1, 0, 50, 1.7, -0.2)).toBeCloseTo(4, 5); expect(c.ray(-4, 0, 1, 0, 50)).toBeCloseTo(4, 5);
  });
  it('shrubs stay in the planters and beds, tables on the paving', () => {
    for (const small of [false, true]) { const L = parkShrubs(small); expect(L.length).toBeGreaterThan(150); expect(L.length).toBeLessThan(900); for (const [x, z, , w, h] of L) { expect(onPark(x, z)).toBe(true); expect(w).toBeLessThan(2.2); expect(h).toBeLessThan(1.7); } }
    for (const b of PARK_BENCHES) { const [x, z] = parkWorld(...b); expect(onPark(x, z)).toBe(true); expect(parkHeight(x, z)).toBe(0); }
  });
  it('replaces only the fence to the gas station', () => { expect(isParkFence([28, 162.5], [58, 155])).toBe(true); expect(isParkFence([58, 155], [62, 183])).toBe(false); });
});
