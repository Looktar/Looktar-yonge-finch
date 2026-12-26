// Measured heights, per-building looks, the Blender facade kit, tree data and the car LOD.
import { describe, it, expect } from 'vitest';
import { parseBuildings, lidarTable, LOOKS } from '../../src/buildings.js';
import { layBays, moduleGeometry, BAYS } from '../../src/facade.js';
import { KIT } from '../../src/data_kit.js';
import { lidarTrees, mergeTrees } from '../../src/trees.js';
import { carGeoms, clusterLOD } from '../../src/cars.js';

const list = parseBuildings(), tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;

describe('building heights', () => {
  it('uses the measured roof wherever the lidar has one', () => { const T = lidarTable(); let n = 0; for (const b of list) if (T[b.id] && !b.house) { expect(Math.abs(b.H - T[b.id].H)).toBeLessThan(2.6); n++; } expect(n).toBeGreaterThan(140); });
  it('9 Finch Ave E is the ~76 m tower it is in reality (it used to be 48 m)', () => { const b = list.filter(q => !q.house && Math.hypot(q.c[0] - 77, q.c[1] - 106) < 14).sort((p, q) => q.H - p.H)[0]; expect(b.H).toBeGreaterThan(72); expect(b.H).toBeLessThan(80); });
  it('no part starts above its own roof', () => { for (const b of list) expect(b.H).toBeGreaterThan(b.mh); });
});

describe('per-building looks', () => {
  it.each(LOOKS.map(L => [L.name, L]))('%s matches a building and uses known bays', (_, L) => {
    expect(list.some(b => !b.house && b.H > 5.5 && L.at.some(a => Math.hypot(a[0] - b.c[0], a[1] - b.c[1]) < L.rad))).toBe(true);
    for (const k of [L.kit, L.pod ? L.pod.kit : 'P']) for (const t of k) expect(BAYS[t]).toBeDefined();
  });
});

describe('facade kit', () => {
  it.each([0.8, 2.4, 7, 13.3, 41.7])('bays fill a %f m wall without gaps, symmetric', L => {
    for (const pat of LOOKS.map(k => k.kit)) { const B = layBays(pat, L); expect(B[0].s0).toBe(0); expect(B[B.length - 1].s1).toBeCloseTo(L, 5); B.forEach((b, i) => { if (i) expect(b.s0).toBeCloseTo(B[i - 1].s1, 5); }); expect(B.map(b => b.t).join('')).toBe(B.map(b => b.t).reverse().join('')); }
  });
  it.each(Object.keys(KIT))('%s decodes to valid geometry with a cheaper far version', n => {
    const hi = moduleGeometry(n, 'hi'), lo = moduleGeometry(n, 'lo');
    for (const g of [hi, lo]) { const N = g.attributes.normal, I = g.index.array; expect(Math.max(...I)).toBeLessThan(N.count); for (let i = 0; i < N.count; i++) expect(Math.hypot(N.getX(i), N.getY(i), N.getZ(i))).toBeCloseTo(1, 1); }
    expect(tris(lo)).toBeLessThan(tris(hi));
  });
  it('every wall module is lit from outside: front faces point along +z', () => { for (const n of Object.values(BAYS).map(b => b[0])) { const N = moduleGeometry(n, 'lo').attributes.normal; let z = 0; for (let i = 0; i < N.count; i++) z += N.getZ(i); expect(z).toBeGreaterThan(0); } });
});

describe('trees', () => {
  const L = lidarTrees();
  it('are all inside the mapped area with plausible sizes', () => { expect(L.length).toBeGreaterThan(2000); for (const t of L) { expect(Math.hypot(t.x, t.z - 60)).toBeLessThan(540); expect(t.H).toBeGreaterThan(2); expect(t.H).toBeLessThan(35); expect(t.r).toBeGreaterThan(0); } });
  it('a city tree next to a measured crown takes its size and is not planted twice', () => { const out = mergeTrees([{ x: 1, z: 1, H: 5, ev: false }, { x: 50, z: 50, H: 5, ev: true }], [{ x: 2, z: 2, H: 12, r: 3 }]); expect(out).toHaveLength(2); expect(out[0]).toMatchObject({ x: 1, z: 1, H: 12, r: 3 }); expect(out[1]).toMatchObject({ H: 5, ev: true }); });
});

it('far car bodies keep their outline with far fewer triangles', () => {
  for (const k of ['sedan', 'suv', 'hatch']) { const g = carGeoms(k).body, f = clusterLOD(g, 0.2); expect(tris(f)).toBeLessThan(tris(g) * 0.45); const span = q => { const s = new Set(q.index ? q.index.array : [...Array(q.attributes.position.count).keys()]); let lo = 1e9, hi = -1e9; for (const i of s) { const z = q.attributes.position.getZ(i); lo = Math.min(lo, z); hi = Math.max(hi, z); } return hi - lo; }; expect(Math.abs(span(f) - span(g))).toBeLessThan(0.25); }
});
