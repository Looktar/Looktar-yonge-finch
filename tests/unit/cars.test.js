// The packed car models (dist/models/cars.glb, tools/blender_cars.py): real-world size, tyres on the road, faces the
// right way out, cheap far versions, and a sensible mix in traffic.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { CARS, pickKind } from '../../src/cars.js';

const T = { 5120: [Int8Array, 1], 5121: [Uint8Array, 1], 5122: [Int16Array, 2], 5123: [Uint16Array, 2] }, N = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const buf = fs.readFileSync(new URL('../../dist/models/cars.glb', import.meta.url)), jl = buf.readUInt32LE(12), J = JSON.parse(buf.subarray(20, 20 + jl).toString()), bin = buf.subarray(28 + jl);
const read = i => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], [K, s] = T[a.componentType], n = N[a.type], st = v.byteStride || n * s, o = []; for (let k = 0; k < a.count; k++) { const at = (v.byteOffset || 0) + (a.byteOffset || 0) + k * st; o.push(...new K(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * s))); } return o; };
const mesh = n => { const p = J.meshes.find(m => m.name === n).primitives[0]; return { P: read(p.attributes.POSITION).map(v => v / 1000), N: read(p.attributes.NORMAL), S: J.accessors[p.attributes.POSITION].type === 'VEC3' ? 3 : 4, A: read(p.attributes._PA), I: read(p.indices) }; };
const span = (m, a, part) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < m.P.length / 3; i++) { if (part !== undefined && m.A[i * 4] !== part) continue; lo = Math.min(lo, m.P[i * 3 + a]); hi = Math.max(hi, m.P[i * 3 + a]); } return [lo, hi]; };

describe.each(Object.keys(CARS))('%s', k => {
  const m = mesh(k), far = mesh(k + '_far');
  it('has the size of a real car and matches its collision box', () => {
    const [z0, z1] = span(m, 2), [, y1] = span(m, 1), [x0, x1] = span(m, 0);
    expect(z1 - z0).toBeGreaterThan(3.9); expect(z1 - z0).toBeLessThan(5.6); expect(Math.abs(z1 - z0 - CARS[k].len)).toBeLessThan(0.06);
    expect(y1).toBeGreaterThan(1.35); expect(y1).toBeLessThan(2); expect(x1 - x0).toBeGreaterThan(CARS[k].wid - 0.02); /* mirrors stick out */ expect(x1 - x0).toBeLessThan(CARS[k].wid + 0.36);
    expect(Math.abs(y1 - CARS[k].ht), 'height ' + y1.toFixed(2)).toBeLessThan(0.06); // bullets pass over the roof, not through it
  });
  it('stands on its tyres: they touch the road, the body does not', () => { const w = span(m, 1, 4); expect(Math.abs(w[0])).toBeLessThan(0.012); expect(w[1]).toBeGreaterThan(0.55); expect(span(m, 1, 0)[0]).toBeGreaterThan(0.08); });
  it('drives forwards: head lamps at the front, tail lamps at the back', () => { expect(span(m, 2, 1)[0]).toBeGreaterThan(CARS[k].len * 0.25); expect(span(m, 2, 2)[1]).toBeLessThan(-CARS[k].len * 0.2); });
  it('has outward normals that agree with the winding of the faces', () => {
    let ok = 0, all = 0; for (let i = 0; i < m.I.length; i += 3) { const [a, b, c] = [0, 1, 2].map(q => m.I[i + q]), p = q => [0, 1, 2].map(s => m.P[q * 3 + s]), A = p(a), B = p(b), C = p(c), u = B.map((v, s) => v - A[s]), v = C.map((w, s) => w - A[s]), f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.hypot(...f) < 1e-7) continue; all++; if (f[0] * m.N[a * m.S] + f[1] * m.N[a * m.S + 1] + f[2] * m.N[a * m.S + 2] > 0) ok++; }
    expect(ok / all).toBeGreaterThan(0.97);
  });
  it('has a far version with under a fifth of the triangles and the same outline', () => { expect(far.I.length).toBeLessThan(m.I.length * 0.2); for (const a of [1, 2]) { const p = span(m, a), q = span(far, a); expect(Math.abs(p[0] - q[0])).toBeLessThan(0.12); expect(Math.abs(p[1] - q[1])).toBeLessThan(0.12); } });
});

it('traffic is a mix of all kinds', () => { const n = {}; for (let i = 0; i < 1000; i++) { const k = pickKind(i / 1000); n[k] = (n[k] || 0) + 1; } for (const k in CARS) expect(Math.abs(n[k] / 1000 - CARS[k].share)).toBeLessThan(0.01); });
