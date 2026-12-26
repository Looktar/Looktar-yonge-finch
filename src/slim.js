// Phones: make the city cheap to draw. The modelling code writes three loose corners per triangle and merges whole
// districts into one mesh, so a phone used to transform 3-4 million vertices for a picture of half a million pixels, most
// of them behind the player. weld() shares equal corners, slim() cuts the big meshes into blocks the camera can skip, and
// cluster() makes a crude copy of a model for the distance.
import * as THREE from 'three';

const own = a => a && !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute;
const bits = a => (a.array.BYTES_PER_ELEMENT === 4 ? new Uint32Array(a.array.buffer, a.array.byteOffset, a.array.length) : a.array);
const pick = (a, ids) => { const w = a.itemSize, T = new a.array.constructor(ids.length * w); for (let i = 0, o = 0; i < ids.length; i++) for (let k = 0, s = ids[i] * w; k < w; k++) T[o++] = a.array[s + k]; return new THREE.BufferAttribute(T, w, a.normalized); };
const indexOf = (I, n) => new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(I) : Uint16Array.from(I), 1);

// indexed copy of a loose geometry with equal corners shared; anything unusual is handed back as it is
export function weld(g) {
  const names = Object.keys(g.attributes).filter(k => !g.attributes[k].isInstancedBufferAttribute); if (g.index || !names.length || names.some(k => !own(g.attributes[k])) || Object.keys(g.morphAttributes).length) return g;
  const n = g.attributes.position.count, A = names.map(k => ({ b: bits(g.attributes[k]), w: g.attributes[k].itemSize })), size = 1 << Math.ceil(Math.log2(n * 2 + 2)), table = new Int32Array(size).fill(-1), map = new Uint32Array(n), keep = [];
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (const { b, w } of A) for (let k = 0, s = i * w; k < w; k++) { h = Math.imul(h ^ b[s + k], 16777619); h ^= h >>> 15; }
    for (let q = h & (size - 1); ; q = (q + 1) & (size - 1)) {
      const j = table[q]; if (j < 0) { table[q] = i; map[i] = keep.length; keep.push(i); break; }
      let same = true; for (const { b, w } of A) { for (let k = 0; k < w; k++) if (b[i * w + k] !== b[j * w + k]) { same = false; break; } if (!same) break; } if (same) { map[i] = map[j]; break; }
    }
  }
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, names.includes(k) ? pick(g.attributes[k], keep) : g.attributes[k]);
  o.setIndex(indexOf(map, keep.length)); for (const q of g.groups) o.addGroup(q.start, q.count, q.materialIndex); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o;
}

// an indexed geometry cut into square blocks by where its triangles lie (m: to world space)
export function blocks(g, m, size) {
  const P = g.attributes.position, I = g.index.array, v = new THREE.Vector3(), cells = new Map();
  for (let t = 0; t < I.length; t += 3) { v.set(0, 0, 0); for (let k = 0; k < 3; k++) { const i = I[t + k]; v.x += P.getX(i) / 3; v.y += P.getY(i) / 3; v.z += P.getZ(i) / 3; } v.applyMatrix4(m); const key = Math.floor(v.x / size) + ',' + Math.floor(v.z / size); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(t); }
  const at = new Int32Array(P.count).fill(-1);
  return [...cells.values()].map(T => {
    const ids = [], J = []; for (const t of T) for (let k = 0; k < 3; k++) { const i = I[t + k]; if (at[i] < 0) { at[i] = ids.length; ids.push(i); } J.push(at[i]); } for (const i of ids) at[i] = -1;
    const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) o.setAttribute(k, pick(g.attributes[k], ids)); o.setIndex(indexOf(J, ids.length)); o.computeBoundingSphere(); return o;
  });
}

// crude copy for the distance: corners in the same cell that face the same way become one
export function cluster(g, cell) {
  const P = g.attributes.position, N = g.attributes.normal, I = g.index ? g.index.array : Uint32Array.from({ length: P.count }, (_, i) => i), at = new Map(), to = new Uint32Array(P.count), sum = [], first = [];
  for (let i = 0; i < P.count; i++) {
    const n = [N.getX(i), N.getY(i), N.getZ(i)], a = n.map(Math.abs), ax = a[0] > a[1] && a[0] > a[2] ? 0 : a[1] > a[2] ? 1 : 2, key = [P.getX(i), P.getY(i), P.getZ(i)].map(q => Math.round(q / cell)).join() + '|' + ax + (n[ax] > 0 ? '+' : '-');
    let j = at.get(key); if (j === undefined) { at.set(key, j = first.length); first.push(i); sum.push([0, 0, 0, 0, 0, 0, 0]); } const s = sum[j]; s[0] += P.getX(i); s[1] += P.getY(i); s[2] += P.getZ(i); s[3] += n[0]; s[4] += n[1]; s[5] += n[2]; s[6]++; to[i] = j;
  }
  const J = [], seen = new Set(); for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [to[I[t]], to[I[t + 1]], to[I[t + 2]]]; if (a === b || b === c || a === c) continue; const k = [a, b, c].sort((p, q) => p - q).join(); if (seen.has(k)) continue; seen.add(k); J.push(a, b, c); }
  const o = new THREE.BufferGeometry(); for (const k of Object.keys(g.attributes)) if (own(g.attributes[k])) o.setAttribute(k, pick(g.attributes[k], first));
  const p = new Float32Array(sum.length * 3), q = new Float32Array(sum.length * 3); sum.forEach((s, i) => { const l = Math.hypot(s[3], s[4], s[5]) || 1; for (let k = 0; k < 3; k++) { p[i * 3 + k] = s[k] / s[6]; q[i * 3 + k] = s[3 + k] / l; } });
  o.setAttribute('position', new THREE.BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.BufferAttribute(q, 3)); o.setIndex(indexOf(J, sum.length)); return o;
}

const tris = g => (g.index ? g.index.count : g.attributes.position.count) / 3;
// every still mesh under the given objects: welded, and in blocks when it is large (some 4000 triangles a block, a light mesh stays whole: a draw call costs too). mesh.userData.far: not drawn beyond that distance.
// Returns { show(x, z) } to be called when the camera has moved.
export function slim(roots, size = 80) {
  const list = [], done = new Map(), parts = []; for (const root of roots) root.updateMatrixWorld(true); for (const root of roots) root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !o.userData.dynamic && o.geometry.attributes.position) list.push(o); });
  for (const o of list) {
    let g = o.geometry; if (tris(g) < 60) continue; if (!done.has(g)) done.set(g, weld(g)); g = o.geometry = done.get(g); if (o.isInstancedMesh || Array.isArray(o.material) || g.groups.length || !g.index) continue;
    if (!g.boundingSphere) g.computeBoundingSphere(); const far = o.userData.far || 0; const T = tris(g), side = Math.max(size, Math.sqrt(3.1416 * g.boundingSphere.radius ** 2 * 4000 / T)); if (g.boundingSphere.radius * 1.4 < side || T < (far ? 1500 : 6000)) { if (far) parts.push({ m: o, far }); continue; }
    for (const b of blocks(g, o.matrixWorld, side)) { const m = new THREE.Mesh(b, o.material); m.name = o.name; m.renderOrder = o.renderOrder; m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.visible = o.visible; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.updateMatrix(); m.matrixAutoUpdate = false; o.parent.add(m); m.updateMatrixWorld(true); if (far) parts.push({ m, far }); }
    o.parent.remove(o);
  }
  for (const p of parts) { const s = p.m.geometry.boundingSphere, c = s.center.clone().applyMatrix4(p.m.matrixWorld); p.x = c.x; p.z = c.z; p.r = s.radius; }
  return { show: (x, z) => { for (const p of parts) p.m.visible = Math.hypot(p.x - x, p.z - z) - p.r < p.far; } };
}
