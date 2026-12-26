// Phones draw only what the camera sees (src/cull.js): nothing visible may go missing.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { InstanceCuller } from '../../src/cull.js';
import { FacadeSet } from '../../src/facade.js';

const field = () => { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 441), m = new THREE.Matrix4(); let i = 0; for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) im.setMatrixAt(i++, m.makeTranslation(x * 10, 1, z * 10)); return im; };
const cam = yaw => { const c = new THREE.PerspectiveCamera(72, 2, 0.05, 700); c.rotation.order = 'YXZ'; c.position.set(3, 1.7, 4); c.rotation.y = yaw; c.updateMatrixWorld(); return c; };
const placed = im => { const s = new Set(); for (let i = 0; i < im.count; i++) s.add(Math.round(im.instanceMatrix.array[i * 16 + 12]) + ',' + Math.round(im.instanceMatrix.array[i * 16 + 14])); return s; };

describe('instance culling', () => {
  it('keeps every instance inside the view, drops most of the rest, and brings them back after turning', () => {
    const im = field(), c = new InstanceCuller(); c.add(im); const all = placed(im), f = new THREE.Frustum(), v = new THREE.Vector3();
    for (const yaw of [0, 1, 2.5, 4, 0]) {
      const k = cam(yaw); c.look(k); c.pack(); const got = placed(im); expect(im.count).toBeLessThan(260); expect(got.size).toBe(im.count);
      f.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse)); for (const p of all) { const [x, z] = p.split(',').map(Number); if (f.containsPoint(v.set(x, 1, z))) expect(got.has(p)).toBe(true); }
    }
  });
  it('a frame that redraws the shadow map keeps everything around the player', () => { const im = field(), c = new InstanceCuller(); c.add(im); c.look(cam(0), 60); c.pack(); const got = placed(im); for (const p of ['0,50', '-40,30', '50,0']) expect(got.has(p)).toBe(true); });
  it('hidden instances stay out, distant litter goes first', () => { const im = field(), c = new InstanceCuller(), it2 = c.add(im, { far: 40 }); c.look(cam(0)); c.pack(); for (const p of placed(im)) { const [x, z] = p.split(',').map(Number); expect(Math.hypot(x - 3, z - 4)).toBeLessThan(42); } it2.hidden.fill(1); c.pack(); expect(im.count).toBe(0); expect(im.visible).toBe(false); });
  it('a tower that was shown in detail when the culler took over still has its far version', () => { // it went missing once
    const look = { wall: new THREE.Color(), frame: new THREE.Color(), acc: new THREE.Color(), slab: new THREE.Color(), layer: 3 }, F = new FacadeSet(new THREE.MeshBasicMaterial()); F.begin({ c: [0, -60], A: 100 }); for (let i = 0; i < 20; i++) F.add('ribbon', i * 3 - 30, 4, -50, 0, 1, 3, 3, look); F.build();
    F.update(0, -40, 120); const c = new InstanceCuller(); F.useCuller(c); const far = F.far[0].im; c.look(cam(0)); c.pack(); expect(far.count).toBe(0); F.update(0, 300, 40); c.pack(); expect(far.count).toBeGreaterThan(10); expect(far.instanceMatrix.array[0]).toBeGreaterThan(0.5);
  });
});
