// Phones: the city as fewer, shared corners in blocks (src/slim.js); the picture must stay the same.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { weld, blocks, cluster, slim } from '../../src/slim.js';
import { InstanceCuller } from '../../src/cull.js';
import { clearOfNotch } from '../../src/touch.js';
import { DynRes } from '../../src/dynres.js';
import { parseRoads } from '../../src/world.js';

const loose = (n = 40, step = 10) => { const g = new THREE.PlaneGeometry(n * step, n * step, n, n).rotateX(-Math.PI / 2).toNonIndexed(); g.setAttribute('extra', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(0.5), 1)); return g; };
const corners = g => { const P = g.attributes.position, I = g.index ? g.index.array : Array.from({ length: P.count }, (_, i) => i), o = []; for (let t = 0; t < I.length; t += 3) o.push([0, 1, 2].map(k => [P.getX(I[t + k]), P.getY(I[t + k]), P.getZ(I[t + k])].map(q => q.toFixed(3)).join()).join(' ')); return o.sort(); };

describe('welding and blocks', () => {
  it('shares equal corners and keeps every triangle, its order of corners included', () => { const g = loose(), w = weld(g); expect(w.attributes.position.count).toBe(41 * 41); expect(corners(w)).toEqual(corners(g)); expect(w.attributes.extra.count).toBe(41 * 41); });
  it('does not join corners that differ in colour or normal', () => { const g = loose(2); g.attributes.extra.setX(1, 0.9); expect(weld(g).attributes.position.count).toBe(10); });
  it('blocks hold all triangles between them, each within its square', () => { const w = weld(loose()), B = blocks(w, new THREE.Matrix4(), 80); expect(B.length).toBeGreaterThan(20); expect(B.flatMap(corners).sort()).toEqual(corners(w)); for (const b of B) expect(b.boundingSphere.radius).toBeLessThan(75); });
  it('slim() replaces a large mesh by blocks with the same look, leaves what moves alone, and hides what is beyond its limit', () => {
    const scene = new THREE.Group(), mat = new THREE.MeshBasicMaterial(), big = new THREE.Mesh(loose(100, 6), mat), car = new THREE.Mesh(loose(), mat); big.receiveShadow = true; big.renderOrder = 3; big.userData.far = 100; car.userData.dynamic = true; scene.add(big, car);
    const S = slim([scene]); expect(scene.children).toContain(car); expect(scene.children).not.toContain(big); const parts = scene.children.filter(m => m !== car); expect(parts.length).toBeGreaterThan(3); for (const m of parts) { expect(m.material).toBe(mat); expect(m.receiveShadow).toBe(true); expect(m.renderOrder).toBe(3); }
    expect(parts.flatMap(m => corners(m.geometry)).length).toBe(20000); S.show(-280, -280); expect(parts.some(m => m.visible)).toBe(true); expect(parts.some(m => !m.visible)).toBe(true); S.show(0, 0); expect(parts.filter(m => m.visible).length).toBeGreaterThan(0);
  });
  it('the rough copy for the distance keeps the size with far fewer triangles', () => { const g = new THREE.SphereGeometry(2, 48, 32), c = cluster(g, 0.5); g.computeBoundingBox(); c.computeBoundingBox(); expect(c.index.count).toBeLessThan(g.index.count / 4); expect(c.boundingBox.max.x).toBeGreaterThan(1.7); expect(c.boundingBox.max.x).toBeLessThan(2.05); });
});

describe('near, middle and far versions', () => {
  it('every tree is drawn once, whatever its distance', () => {
    const make = () => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 100), m = new THREE.Matrix4(); for (let i = 0; i < 100; i++) im.setMatrixAt(i, m.makeTranslation(0, 1, -3 * i)); return im; }, a = make(), b = make(), c = new InstanceCuller(); c.add(a, { far: 62.6, cut: true }); c.add(b, { from: 62 });
    const k = new THREE.PerspectiveCamera(72, 2, 0.05, 700); k.position.set(0, 1, 8); k.updateMatrixWorld(); for (const ring of [0, 140]) { c.look(k, ring); c.pack(); const n = a.count + b.count; expect(n).toBeGreaterThanOrEqual(100); expect(n).toBeLessThanOrEqual(101); }
  });
});

describe('phone page', () => {
  it('knows when the browser already keeps clear of the notch', () => { expect(clearOfNotch(744, 62, 0, 874)).toBe(true); expect(clearOfNotch(750, 62, 62, 874)).toBe(true); expect(clearOfNotch(874, 62, 62, 874)).toBe(false); expect(clearOfNotch(844, 0, 0, 844)).toBe(false); });
  it('Yonge Street runs straight past Olive Square: no lane jumps sideways where its halves join', () => {
    for (const r of parseRoads()) if (r.oneway && r.t === 'pri') for (let i = 1; i + 1 < r.p.length; i++) { const [a, b, c] = [r.p[i - 1], r.p[i], r.p[i + 1]]; if (Math.hypot(b[0] - 8, b[1] - 158) > 14) continue; const u = Math.atan2(b[0] - a[0], b[1] - a[1]), v = Math.atan2(c[0] - b[0], c[1] - b[1]); expect(Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u)))).toBeLessThan(0.12); }
  });
});

describe('dynamic resolution', () => {
  const run = (D, st, frameMs, seconds) => { const log = []; for (const end = st.t + seconds * 1000; st.t < end;) { const ms = frameMs(st.r); st.t += ms; const r = D.step(ms, st.t, st.r, 1.25, 2); if (r !== st.r) log.push(+(st.r = r).toFixed(2)); } return log; };
  it('climbs to the full resolution when there is room', () => { const st = { t: 0, r: 1.6 }; run(new DynRes(), st, () => 16.7, 15); expect(st.r).toBe(2); });
  it('goes back up when fewer pixels do not help, and then leaves the picture alone', () => { const st = { t: 0, r: 2 }, D = new DynRes(), log = run(D, st, () => 30, 25); expect(st.r).toBe(2); expect(log.length).toBe(2); });
  it('also reacts right after a climb', () => { const st = { t: 0, r: 1.6 }, D = new DynRes(); run(D, st, () => 16.7, 8); expect(st.r).toBe(2); run(D, st, r => 14 * r, 3); expect(st.r).toBeLessThan(1.6); });
  it('stays down for half a minute when it did help, never under the floor', () => { const st = { t: 0, r: 2 }, D = new DynRes(), log = run(D, st, r => Math.max(16.7, 14 * r), 28); expect(st.r).toBeGreaterThanOrEqual(1.25); expect(log.length).toBeLessThanOrEqual(2); });
});
