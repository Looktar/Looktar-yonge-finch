import { describe, it, expect } from 'vitest';
import { Collision, segDist } from '../../src/world.js';
import { Nav, Walker, BODY } from '../../src/nav.js';

const box = (x, z, r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
// walks from a to the player at p; returns the seconds it takes, or Infinity
function walk(col, a, p, sp = 1.4, T = 90) {
  const nav = new Nav(col), w = new Walker(() => 0.5), z = { x: a[0], z: a[1] }, o = { x: 0, z: 0 }; nav.flood(p[0], p[1]);
  for (let t = 0; t < T; t += 0.033) { const d = Math.hypot(p[0] - z.x, p[1] - z.z); if (d < 1.4) return t; w.steer(nav, 0.033, z.x, z.z, p[0], p[1], d, sp, o); z.x += o.x * sp * 0.033; z.z += o.z * sp * 0.033; col.resolve(z, BODY); }
  return Infinity;
}
describe('zombies find their way', () => {
  it('measures segments', () => { expect(segDist(0, 0, 4, 0, 2, -1, 2, 1)).toBe(0); expect(segDist(0, 0, 4, 0, 5, 1, 5, 3)).toBeCloseTo(Math.SQRT2, 6); expect(segDist(0, 0, 4, 0, 1, 2, 3, 2)).toBe(2); });
  it('round a lamp post straight in the way', () => { const c = new Collision(); c.addPoly(box(0, 0, 0.15), false); expect(walk(c, [0, -8], [0, 8])).toBeLessThan(16); });
  it('round a row of posts standing closer than a body is wide', () => { const c = new Collision(); for (let i = -6; i <= 6; i++) c.addPoly(box(i * 0.8, 0, 0.15), false); expect(walk(c, [0, -8], [0, 8])).toBeLessThan(26); });
  it('round a low garden wall, and out of a dead end', () => { const c = new Collision(); c.addLine([-6, 0], [6, 0], 1.25); c.addLine([-6, 0], [-6, -6], 1.25); c.addLine([6, 0], [6, -6], 1.25); expect(walk(c, [0, -2], [0, 6])).toBeLessThan(40); });
  it('says so when there is no way', () => { const c = new Collision(); c.addPoly(box(0, 0, 5)); const n = new Nav(c); n.flood(0, 0); expect(n.reach(20, 20)).toBe(false); expect(n.reach(1, 1)).toBe(true); });
  it('measures the walk, not the straight line', () => { const c = new Collision(); c.addLine([-30, 0], [30, 0]); const n = new Nav(c); n.flood(0, 6); expect(n.way(1, 9)).toBeLessThan(8); expect(n.way(1, -5)).toBeGreaterThan(55); });
  it('comes as near as it can when the player stands in a closed yard', () => { const c = new Collision(); c.addPoly(box(0, 0, 5)); const n = new Nav(c); n.flood(40, 40); n.flood(0, 0); expect(n.reach(20, 20)).toBe(true); const o = { x: 0, z: 0 }; expect(n.next(20, 0.5, o)).toBe(true); expect(o.x).toBeLessThan(20); });
});
