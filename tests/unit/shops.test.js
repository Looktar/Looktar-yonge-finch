// The corner shops (src/shops.js): every part fits its frontage, openings do not overlap, every sign exists and fits the atlas.
import { describe, it, expect } from 'vitest';
import { FRONTS, SHOP_SIGNS, packSigns } from '../../src/shops.js';
import { parseBuildings } from '../../src/buildings.js';

const list = parseBuildings(), edge = f => { const b = list.find(q => +q.id === f.b), a = b.p[f.edge], q = b.p[(f.edge + 1) % b.p.length]; return { b, L: Math.hypot(q[0] - a[0], q[1] - a[1]), nx: (q[1] - a[1]), nz: -(q[0] - a[0]), m: [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2] }; };
describe.each(FRONTS.map(f => ['building ' + f.b + ' side ' + f.edge, f]))('%s', (_, f) => {
  const w = edge(f), e = f.at ? { ...w, L: Math.min(f.at[1], w.L) - f.at[0] } : w, top = Math.max(f.h || 0, e.b.H), holes = [...(f.glass || []), ...(f.win || []), ...(f.door || []), ...(f.open || [])];
  it('is on a real wall that looks onto Yonge or Finch or the lane beside it', () => { expect(w.L).toBeGreaterThan(2.8); expect(e.L).toBeGreaterThan(1.4); });
  it('openings stay inside the wall and never overlap', () => {
    for (const q of holes) { expect(q[0]).toBeGreaterThanOrEqual(0); expect(q[1]).toBeLessThanOrEqual(e.L + 0.02); expect(q[1]).toBeGreaterThan(q[0]); expect(q[3]).toBeLessThan(top); }
    holes.forEach((p, i) => holes.slice(i + 1).forEach(q => expect(p[0] < q[1] && q[0] < p[1] && p[2] < q[3] && q[2] < p[3]).toBe(false)));
  });
  it('signs exist and hang on the building', () => { for (const s of f.sign || []) { expect(SHOP_SIGNS[s[0]]).toBeDefined(); expect(s[1]).toBeGreaterThanOrEqual(0); expect(s[2]).toBeLessThanOrEqual(e.L + 0.05); expect(s[4]).toBeGreaterThan(s[3]); } for (const u of f.units || []) for (const n of [u[0], u[1]]) if (n) expect(SHOP_SIGNS[n]).toBeDefined(); });
});
it('shops sharing a wall fill it from end to end', () => {
  const by = {}; for (const f of FRONTS) if (f.at) (by[f.b + ':' + f.edge] ||= []).push(f); expect(Object.keys(by).length).toBeGreaterThan(4);
  for (const l of Object.values(by)) { l.sort((a, b) => a.at[0] - b.at[0]); expect(l[0].at[0]).toBe(0); l.slice(1).forEach((f, i) => expect(f.at[0]).toBeCloseTo(l[i].at[1], 3)); expect(Math.abs(l[l.length - 1].at[1] - edge(l[0]).L)).toBeLessThan(0.15); }
});
it('the podium of 5490-5518 has its own height, not that of its towers', () => { const h = id => list.find(q => +q.id === id).H; expect(h(337)).toBeLessThan(9); expect(h(42)).toBeGreaterThan(70); expect(h(81)).toBeGreaterThan(70); });
it('all signs fit the atlas without touching each other', () => {
  const size = {}; for (const f of FRONTS) for (const [n, x0, x1, y0, y1] of f.sign || []) size[n] = [x1 - x0, y1 - y0]; for (const n of Object.keys(SHOP_SIGNS)) size[n] ||= [5.5, 1.2];
  const W = 3072, L = packSigns(size, W, 2048); expect(L.length).toBe(Object.keys(SHOP_SIGNS).length); for (const [, w, h, x, y] of L) { expect(w).toBeGreaterThan(20); expect(x + w).toBeLessThanOrEqual(W); expect(y + h).toBeLessThanOrEqual(2048); }
  L.forEach((p, i) => L.slice(i + 1).forEach(q => expect(p[3] < q[3] + q[1] && q[3] < p[3] + p[1] && p[4] < q[4] + q[2] && q[4] < p[4] + p[2]).toBe(false)));
});
it('no real chain or shop names', () => { const all = JSON.stringify(SHOP_SIGNS).toLowerCase(); for (const n of ['drug mart', 'h mart', 'circle k', 'pizza nova', 'tim horton', 'kims optical', 'dear saigon', 'princess', 'claw me baby', 'diplomat', 'tp tea', 'chatime', 'han tai', 'limgane', 'nopo', 'puff 9', 'wild wing', 'cola pet', 'space coffee', 'sang-ji', 'ibake', 'relx', 'savage', 'magic noodle', 'gong cha', 'softron', 'wing machine', 'pine house', 'yonsei', 'bmo', 'montreal', 'nyx', 'h&r', 'kayagum', 'misato', 'daisy', 'dynasty', 'zui beer', 'hakim']) expect(all).not.toContain(n); });
