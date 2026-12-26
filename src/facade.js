// Real facade relief for the buildings around the intersection: every bay of every storey is an instance of a module
// modelled in Blender (tools/blender_facade.py -> data_kit.js). The building shader draws only the glass plane with
// the rooms behind it; walls, slab edges, mullions, sills and balconies are geometry in front of it.
// Two levels of detail per building (bevelled `hi` near the player, big planes `lo` further away).
import * as THREE from 'three';
import { KIT } from './data_kit.js';
import { WALL_LAYERS, WALL_OLD, WALL_SURF, wearTexture } from './pbr.js';

const b64 = s => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; };
const cache = {}, W = 3.0; // nominal bay width of the modules, m
const SILL = { punch: 0.64, grid: 0.6, brick: 0.43, ribbon: 1.42 }; // top of the wall under the window, m: where rain leaves dirt
// decoded geometry of one module: position (m), normal, aPart = (part id, ambient occlusion)
export function moduleGeometry(name, lod) {
  const key = name + lod; if (cache[key]) return cache[key];
  const m = KIT[name][lod], dv = new DataView(b64(m.v)), n = m.n, P = new Float32Array(n * 3), N = new Float32Array(n * 3), A = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const o = i * 12; for (let k = 0; k < 3; k++) { P[i * 3 + k] = dv.getInt16(o + k * 2, true) / 1000; N[i * 3 + k] = dv.getInt8(o + 6 + k) / 127; }
    A[i * 2] = dv.getUint8(o + 9); A[i * 2 + 1] = dv.getUint8(o + 10) / 255;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(A, 2));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(b64(m.i)), 1)); return (cache[key] = g);
}

// bay tokens of a look's pattern: module and nominal width (m)
export const BAYS = { W: ['punch', 2.9], P: ['pier', 1.15], G: ['glass', 2.7], B: ['balc', 3.6], S: ['balcS', 3.8], R: ['ribbon', 3.0], C: ['curtain', 3.0], H: ['band', 3.4], Q: ['grid', 3.4], K: ['brick', 2.8] };

// lays the pattern along a wall of length L, symmetric about its middle, stretched to fit: [{ t, s0, s1 }]
export function layBays(pat, L) {
  const w = t => BAYS[t][1];
  if (L < 1.5) return [{ t: 'P', s0: 0, s1: L }];
  if (L < 3.2) { const t = [...pat].find(c => c !== 'P' && c !== 'B' && c !== 'S') || 'P'; return [{ t, s0: 0, s1: L }]; }
  const half = []; let sum = 0, i = 0;
  while (sum < L / 2 - 0.2 && i < 400) { const t = pat[i % pat.length]; half.push(t); sum += w(t); i++; }
  // odd layout (one bay on the axis) when that needs less stretching
  const even = [...half, ...half.slice().reverse()], odd = [...half, ...half.slice(0, -1).reverse()], len = a => a.reduce((s, t) => s + w(t), 0);
  const pickA = Math.abs(Math.log(len(even) / L)) < Math.abs(Math.log(len(odd) / L)) ? even : odd, k = L / len(pickA);
  let s = 0; return pickA.map(t => { const s0 = s; s += w(t) * k; return { t, s0, s1: s }; });
}

export function kitMaterial(WA) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 });
  const U = { uWC: { value: WA.col }, uWN: { value: WA.nor }, uWM: { value: WA.mean } }; WA.ready.then(a => { U.uWC.value = a.col; U.uWN.value = a.nor; });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, wearTexture());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aPart; attribute vec3 iFrame; attribute vec3 iAcc; attribute vec3 iSlab; attribute vec3 iTex;
      varying vec3 vKCol; varying vec4 vKP; varying vec3 vKF; varying vec4 vKL;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { float p = aPart.x; vKCol = p < 0.5 ? instanceColor : p < 1.5 ? iFrame : p < 2.5 ? iAcc : iSlab;
        vec4 kw = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 ax = instanceMatrix[0].xyz; float sx = length(ax), sy = length(instanceMatrix[1].xyz), sz = length(instanceMatrix[2].xyz);
        vKP = vec4(p, aPart.y, iTex.x, iTex.y);
        /* metres along the wall (reveals run on into the depth), up it, and out of it */
        vKF = vec3(dot(kw.xyz, ax / sx) + (abs(normal.x) > 0.7 ? position.z * sz : 0.0), kw.y, position.z * sz);
        vKL = vec4(position.x * sx, position.y * sy, ${(W / 2).toFixed(2)} * sx, iTex.z * sy); }`)
      .replace('#include <color_vertex>', ''); /* the instance colour is applied by part, not to everything */
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vKCol; varying vec4 vKP; varying vec3 vKF; varying vec4 vKL; ${WALL_OLD} ${WALL_SURF} float gKW;`)
      .replace('#include <color_fragment>', `
      { float part = floor(vKP.x + 0.5); vec3 c = vKCol; int layer = int(vKP.z + 0.5); gKW = 0.0; gWT = vec3(0.0, 0.0, 1.0); gWR = part > 1.5 && part < 2.5 ? 0.16 : 0.42;
        if (part < 0.5 || part > 2.5) { gKW = 1.0;
          if (part > 2.5) layer = ${WALL_LAYERS.indexOf('precast')};
          /* panels are one bay wide: the joint runs between two instances (brick has none); the storey joint is modelled */
          vec2 P = layer == ${WALL_LAYERS.indexOf('brick')} ? vec2(0.0) : vec2(2.0 * vKL.z, 50.0);
          c = wallSurf(c, layer, vKF.xy, vec2(vKL.x + vKL.z, vKL.y + 20.0), P, vKP.w * 37.0);
          /* runs of dirt start at the ends of the window sill and along it */
          float led = vKL.w - vKL.y; if (vKL.w < 0.01 || abs(vKL.x) > vKL.z * 0.72) led = -1.0;
          c = wallOld(c, vKF.xy, 0.0, 0.0, wallDirt(layer), led);
        }
        c *= mix(0.62, 1.0, vKP.y); /* baked occlusion also darkens direct light in the deepest corners */
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gWR;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vKP.x > 0.5 && vKP.x < 1.5 ? 0.35 : vKP.x > 1.5 && vKP.x < 2.5 ? 0.25 : 0.0;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gKW > 0.5) { vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; if (abs(dot(up, normal)) < 0.8) { vec3 T = normalize(cross(up, normal)); normal = normalize(normal + T * gWT.x + cross(normal, T) * gWT.y); } }`)
      .replace('#include <opaque_fragment>', 'outgoingLight *= min(1.0, 4.0 / max(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), 1e-4)); /* one runaway specular pixel becomes a glow over half the frame */\n#include <opaque_fragment>')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(0.45, 1.0, vKP.y); reflectedLight.indirectSpecular *= mix(0.25, 1.0, vKP.y);');
  };
  return m;
}

// collects the module instances of one building and turns them into two instanced LOD groups
export class FacadeSet {
  constructor(mat) { this.mat = mat; this.list = []; }
  begin(b) { this.cur = { b, mods: new Map(), n: 0 }; this.list.push(this.cur); }
  // x, z: middle of the bay on the glass plane; (nx, nz) outward normal; sizes in metres
  add(name, x, y, z, nx, nz, w, h, look, depth = 1) {
    const M = this.cur.mods; if (!M.has(name)) M.set(name, []); M.get(name).push([x, y, z, Math.atan2(nx, nz), w / KIT[name].w, h / KIT[name].h, depth, look]); this.cur.n++;
  }
  build() {
    const root = new THREE.Group(); root.name = 'facade'; this.sets = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3();
    const mesh = (name, lod, L) => {
      const n = L.length, M = new Float32Array(n * 16), W = new Float32Array(n * 3), F = new Float32Array(n * 3), A = new Float32Array(n * 3), S = new Float32Array(n * 3), T = new Float32Array(n * 3);
      L.forEach((e, i) => {
        m4.compose(p.set(e[0], e[1], e[2]), q.setFromAxisAngle(up, e[3]), s.set(e[4], e[5], e[6])).toArray(M, i * 16);
        const k = e[7]; k.wall.toArray(W, i * 3); k.frame.toArray(F, i * 3); k.acc.toArray(A, i * 3); k.slab.toArray(S, i * 3); T[i * 3] = k.layer; T[i * 3 + 1] = (e[0] * 0.371 + e[1] * 0.713 + e[2] * 0.529) % 1; T[i * 3 + 2] = SILL[name] || 0;
      });
      const g0 = moduleGeometry(name, lod), g = new THREE.BufferGeometry(), at = (a, k) => new THREE.InstancedBufferAttribute(a, k); g.setIndex(g0.index); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
      g.setAttribute('iFrame', at(F, 3)); g.setAttribute('iAcc', at(A, 3)); g.setAttribute('iSlab', at(S, 3)); g.setAttribute('iTex', at(T, 3));
      const im = new THREE.InstancedMesh(g, this.mat, 0); im.instanceMatrix = at(M, 16); im.instanceColor = at(W, 3); im.count = n;
      im.receiveShadow = true; im.castShadow = false; im.computeBoundingSphere(); im.matrixAutoUpdate = false; return im;
    };
    // near: one group per building. far: all buildings of a map quarter share one mesh per module (few draw calls);
    // the range of a building shown in detail is collapsed there
    const far = new Map();
    for (const { b, mods } of this.list) {
      const hi = new THREE.Group(), set = { hi, x: b.c[0], z: b.c[1], r: Math.sqrt(b.A) * 0.6, lo: [] }, quarter = (b.c[0] > 0 ? 1 : 0) + (b.c[1] > 92 ? 2 : 0);
      for (const [name, L] of mods) { hi.add(mesh(name, 'hi', L)); const k = name + quarter; if (!far.has(k)) far.set(k, { name, L: [] }); const f = far.get(k); set.lo.push({ f, at: f.L.length, n: L.length }); f.L.push(...L); }
      hi.visible = false; root.add(hi); this.sets.push(set);
    }
    for (const f of far.values()) { f.im = mesh(f.name, 'lo', f.L); f.full = f.im.instanceMatrix.array.slice(); root.add(f.im); }
    this.far = [...far.values()]; return root;
  }
  // phones, see cull.js. A building already shown in detail has its far instances collapsed: start again from the full set
  useCuller(c) {
    for (const f of this.far) { f.im.instanceMatrix.array.set(f.full); f.it = c.add(f.im, { facing: true }); }
    for (const s of this.sets) if (s.hi.visible) for (const { f, at, n } of s.lo) f.it.hidden.fill(1, at, at + n);
    for (const s of this.sets) for (const im of s.hi.children) { const it = c.add(im, { facing: true }); it.group = s.hi; }
  }
  // called every ~0.5 s with the player position
  update(px, pz, near = 120) {
    for (const s of this.sets) {
      const d = Math.hypot(s.x - px, s.z - pz) - s.r, on = d < (s.hi.visible ? near + 12 : near); if (on === s.hi.visible) continue; s.hi.visible = on;
      for (const { f, at, n } of s.lo) { if (f.it) { f.it.hidden.fill(on ? 1 : 0, at, at + n); continue; } const A = f.im.instanceMatrix; if (on) A.array.fill(0, at * 16, (at + n) * 16); else A.array.set(f.full.subarray(at * 16, (at + n) * 16), at * 16); A.needsUpdate = true; }
    }
  }
}
