// Phones: hand the GPU only what the camera can see. three.js culls whole meshes, but the cars, facade modules, trees,
// poles and litter of the district are a few InstancedMeshes that always touch the view, so every frame used to push
// millions of triangles from behind the player. This keeps a full copy of the per-instance data and packs the visible
// instances into the front of the live buffers whenever the view has changed enough (main.js cullTick()).
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Sphere(), _cam = new THREE.PerspectiveCamera();

export class InstanceCuller {
  constructor() { this.items = []; this.frustum = new THREE.Frustum(); this.ring = 0; this.eye = new THREE.Vector3(); }

  // im: instances that never move. far: left out beyond this distance (m). facing: pieces of a wall, whose local +z points
  // out of the building: they are left out when seen from behind, where their own building hides them.
  // from: nothing nearer than this (a finer model stands there); then far is a hard limit too
  add(im, { far = 1e6, facing = false, from = 0, cut = from > 0 } = {}) {
    const n = im.count, g = im.geometry, attrs = [im.instanceMatrix]; if (im.instanceColor) attrs.push(im.instanceColor);
    for (const k in g.attributes) if (g.attributes[k].isInstancedBufferAttribute) attrs.push(g.attributes[k]);
    for (const a of attrs) a.setUsage(THREE.DynamicDrawUsage);
    if (!g.boundingSphere) g.computeBoundingSphere(); im.updateWorldMatrix(true, false);
    const at = new Float32Array(n * 4), nrm = facing ? new Float32Array(n * 2) : null;
    for (let i = 0; i < n; i++) {
      im.getMatrixAt(i, _m); _m.premultiply(im.matrixWorld); _p.copy(g.boundingSphere.center).applyMatrix4(_m); at.set([_p.x, _p.y, _p.z, g.boundingSphere.radius * _m.getMaxScaleOnAxis()], i * 4);
      if (nrm) { const e = _m.elements, l = Math.hypot(e[8], e[10]) || 1; nrm[i * 2] = e[8] / l; nrm[i * 2 + 1] = e[10] / l; }
    }
    im.frustumCulled = false; im.userData.culled = true;
    const it = { im, n, attrs, full: attrs.map(a => a.array.slice()), at, nrm, far, from2: from * from, cut2: cut ? far * far : 1e12, hidden: new Uint8Array(n), sig: -1 }; this.items.push(it); return it;
  }

  // every InstancedMesh under root that is not looked after by its own module; far(name) gives the distance limit
  addAll(root, far) {
    root.traverse(o => { if (!o.isInstancedMesh || o.userData.culled || o.userData.dynamic || o.count < 4) return; let q = o, name = ''; while (q) { if (q.name) name = q.name; q = q.parent; } this.add(o, { far: far(name) }); });
  }

  // ring > 0: also keep everything within that distance, for a frame that redraws the shadow map
  look(camera, ring = 0) {
    _cam.fov = camera.fov + 14; _cam.aspect = camera.aspect * 1.08; _cam.near = camera.near; _cam.far = camera.far; _cam.updateProjectionMatrix();
    camera.updateMatrixWorld(); this.frustum.setFromProjectionMatrix(_m.multiplyMatrices(_cam.projectionMatrix, camera.matrixWorldInverse)); this.ring = ring; this.eye.setFromMatrixPosition(camera.matrixWorld);
  }
  sees(x, y, z, r) { if (this.ring && Math.hypot(x - this.eye.x, z - this.eye.z) < this.ring) return true; _s.center.set(x, y, z); _s.radius = r; return this.frustum.intersectsSphere(_s); }

  pack() {
    const ex = this.eye.x, ez = this.eye.z, ring = this.ring, runs = this.runs || (this.runs = []); let kept = 0;
    const P = this.planes || (this.planes = new Float64Array(20)); for (let k = 0; k < 5; k++) { const p = this.frustum.planes[k === 4 ? 5 : k]; P[k * 4] = p.normal.x; P[k * 4 + 1] = p.normal.y; P[k * 4 + 2] = p.normal.z; P[k * 4 + 3] = p.constant; } // four sides and the near plane
    for (const it of this.items) {
      const { im, n, at, nrm, hidden, attrs, full, far, group, from2, cut2 } = it; if (group && !group.visible) { it.sig = -1; continue; }
      let run = -1, sig = 7, m = 0;
      for (let i = 0, o = 0; i < n; i++, o += 4) {
        let on = false;
        if (!hidden[i]) {
          const x = at[o], y = at[o + 1], z = at[o + 2], r = at[o + 3], dx = x - ex, dz = z - ez, d2 = dx * dx + dz * dz;
          if (d2 < from2 || d2 >= cut2) on = false;
          else if (ring && d2 < ring * ring) on = true;
          else if (d2 < (far + r) * (far + r) && !(nrm && dx * nrm[i * 2] + dz * nrm[i * 2 + 1] > 2)) {
            on = true; for (let k = 0; k < 20; k += 4) if (P[k] * x + P[k + 1] * y + P[k + 2] * z + P[k + 3] < -r) { on = false; break; }
          }
        }
        if (on) { if (run < 0) run = i; } else if (run >= 0) { runs[m++] = run; runs[m++] = i; sig = (sig * 31 + run * 7 + i) % 1000000007; run = -1; }
      }
      if (run >= 0) { runs[m++] = run; runs[m++] = n; sig = (sig * 31 + run * 7 + n) % 1000000007; }
      if (sig !== it.sig) { // same set as before: nothing to copy or upload
        let d = 0; for (let j = 0; j < m; j += 2) d += runs[j + 1] - runs[j];
        for (let k = 0; k < attrs.length; k++) {
          const a = attrs[k], w = a.itemSize, F = full[k], T = a.array; let q = 0;
          for (let j = 0; j < m; j += 2) for (let v = runs[j] * w, e = runs[j + 1] * w; v < e; v++) T[q++] = F[v];
          a.clearUpdateRanges(); a.addUpdateRange(0, q); a.needsUpdate = true;
        }
        it.sig = sig; im.count = d; im.visible = d > 0;
      }
      kept += im.count;
    }
    return kept;
  }
}
