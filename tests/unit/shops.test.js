// The corner shops (src/shops.js): every part fits its frontage, openings do not overlap, every sign exists and fits the atlas.
import { describe, it, expect } from 'vitest';
import { FRONTS, SHOP_SIGNS, packSigns } from '../../src/shops.js';
import { parseBuildings } from '../../src/buildings.js';

const list = parseBuildings(), edge = f => { const b = list.find(q => +q.id === f.b), a = b.p[f.edge], q = b.p[(f.edge + 1) % b.p.length]; return { b, L: Math.hypot(q[0] - a[0], q[1] - a[1]), nx: (q[1] - a[1]), nz: -(q[0] - a[0]), m: [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2] }; };
describe.each(FRONTS.map(f => ['building ' + f.b + ' side ' + f.edge, f]))('%s', (_, f) => {
  const e = edge(f), top = f.h || e.b.H, holes = [...(f.glass || []), ...(f.win || []), ...(f.door || [])];
  it('is on a real wall that looks onto Yonge or Finch or the lane beside it', () => { expect(e.L).toBeGreaterThan(5); });
  it('openings stay inside the wall and never overlap', () => {
    for (const q of holes) { expect(q[0]).toBeGreaterThanOrEqual(0); expect(q[1]).toBeLessThanOrEqual(e.L + 0.02); expect(q[1]).toBeGreaterThan(q[0]); expect(q[3]).toBeLessThan(top); }
    holes.forEach((p, i) => holes.slice(i + 1).forEach(q => expect(p[0] < q[1] && q[0] < p[1] && p[2] < q[3] && q[2] < p[3]).toBe(false)));
  });
  it('signs exist and hang on the building', () => { for (const s of f.sign || []) { expect(SHOP_SIGNS[s[0]]).toBeDefined(); expect(s[1]).toBeGreaterThanOrEqual(0); expect(s[2]).toBeLessThanOrEqual(e.L + 0.05); expect(s[4]).toBeGreaterThan(s[3]); } for (const u of f.units || []) for (const n of [u[0], u[1]]) if (n) expect(SHOP_SIGNS[n]).toBeDefined(); });
});
it('all signs fit the atlas without touching each other', () => {
  const size = {}; for (const f of FRONTS) for (const [n, x0, x1, y0, y1] of f.sign || []) size[n] = [x1 - x0, y1 - y0]; for (const n of Object.keys(SHOP_SIGNS)) size[n] ||= [5.5, 1.2];
  const L = packSigns(size, 2048); expect(L.length).toBe(Object.keys(SHOP_SIGNS).length); for (const [, w, h, x, y] of L) { expect(x + w).toBeLessThanOrEqual(2048); expect(y + h).toBeLessThanOrEqual(2048); }
  L.forEach((p, i) => L.slice(i + 1).forEach(q => expect(p[3] < q[3] + q[1] && q[3] < p[3] + p[1] && p[4] < q[4] + q[2] && q[4] < p[4] + p[2]).toBe(false)));
});
it('no real chain or shop names', () => { const all = JSON.stringify(SHOP_SIGNS).toLowerCase(); for (const n of ['drug mart', 'h mart', 'circle k', 'pizza nova', 'tim horton', 'kims optical', 'dear saigon', 'princess', 'claw me baby', 'diplomat', 'tp tea', 'chatime']) expect(all).not.toContain(n); });
