// Where a bullet lands: what it hit, the mark it leaves, what flies off and how it sounds. One instanced mesh holds every
// mark (four pictures in one texture), so that the whole thing costs a single draw call.
import * as THREE from 'three';
import { MAT } from './combat.js';

// what was hit at p: W.col.mats knows the obstacle; shop windows are looked up in W.panes, a car is glass at window height
export function surfaceAt(W, x, y, z, id, ground) {
  if (ground) return W.softAt && W.softAt(x, z) ? MAT.DIRT : MAT.STONE;
  const m = id >= 0 ? W.col.mats[id] : MAT.STONE; if (m === MAT.CAR) return y > 0.98 ? MAT.GLASS : MAT.METAL;
  if (m === MAT.STONE && y < 12) for (const p of W.panes || []) {
    const dx = x - p.o[0], dz = z - p.o[1], d = dx * p.n[0] + dz * p.n[1]; if (d < -0.8 || d > 0.8) continue; const u = dx * p.t[0] + dz * p.t[1]; if (u < 0 || u > p.L) continue;
    if (p.r.some(q => u > q[0] && u < q[1] && y > q[2] && y < q[3])) return MAT.GLASS;
  }
  return m;
}

const HOLE = 0, DENT = 1, CRACK = 2, BLOOD = 3;
function atlas() {
  const c = document.createElement('canvas'), S = 128; c.width = c.height = S * 2; const g = c.getContext('2d'), R = Math.random, TAU = Math.PI * 2;
  const at = (i, f) => { g.save(); g.beginPath(); g.rect((i % 2) * S, S - (i >> 1) * S, S, S); g.clip(); g.translate((i % 2) * S + S / 2, S - (i >> 1) * S + S / 2); f(); g.restore(); };
  const disc = (r, stops) => { const q = g.createRadialGradient(0, 0, 0, 0, 0, r); for (const [k, v] of stops) q.addColorStop(k, v); g.fillStyle = q; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); };
  const blob = (r, n, j) => { g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * TAU, q = r * (1 - j + R() * j); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.fill(); };
  at(HOLE, () => { // chipped concrete: pale crater with a dark hole
    disc(58, [[0, 'rgba(30,27,24,.5)'], [1, 'rgba(30,27,24,0)']]); g.fillStyle = 'rgba(176,170,158,.9)'; blob(27, 15, 0.35); g.fillStyle = 'rgba(120,114,104,.9)'; blob(17, 12, 0.3); g.fillStyle = 'rgba(12,11,10,1)'; blob(9, 10, 0.2);
    g.strokeStyle = 'rgba(25,22,20,.7)'; g.lineWidth = 1.6; for (let i = 0; i < 6; i++) { const a = R() * TAU, r = 30 + R() * 20; g.beginPath(); g.moveTo(Math.cos(a) * 14, Math.sin(a) * 14); g.lineTo(Math.cos(a + 0.12) * r, Math.sin(a + 0.12) * r); g.stroke(); }
  });
  at(DENT, () => { // painted steel: bare bright rim, paint flaked off around it
    disc(40, [[0, 'rgba(10,10,10,.6)'], [1, 'rgba(10,10,10,0)']]); g.fillStyle = 'rgba(58,56,54,.95)'; blob(24, 13, 0.3); g.fillStyle = 'rgba(205,208,210,1)'; blob(15, 14, 0.18); g.fillStyle = 'rgba(8,8,9,1)'; blob(9, 12, 0.1);
  });
  at(CRACK, () => { // glass: a small hole, a milky ring and cracks running out
    disc(24, [[0, 'rgba(235,242,246,.95)'], [0.6, 'rgba(225,235,240,.55)'], [1, 'rgba(225,235,240,0)']]); g.strokeStyle = 'rgba(232,240,245,.9)';
    for (let i = 0; i < 13; i++) { let a = i / 13 * TAU + R() * 0.3, x = 0, y = 0; const L = 30 + R() * 30; g.lineWidth = 1.7; g.beginPath(); g.moveTo(0, 0); for (let s = 0; s < 4; s++) { x += Math.cos(a) * L / 4; y += Math.sin(a) * L / 4; a += (R() - 0.5) * 0.5; g.lineTo(x, y); } g.stroke(); }
    g.lineWidth = 1; for (const r of [15, 27]) { g.beginPath(); for (let i = 0; i <= 13; i++) { const a = i / 13 * TAU, q = r * (0.85 + R() * 0.3); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.stroke(); } g.fillStyle = 'rgba(6,8,10,1)'; blob(6, 9, 0.25);
  });
  at(BLOOD, () => { // splash with drops thrown outwards
    g.fillStyle = 'rgba(98,8,6,.94)'; blob(25, 26, 0.45); for (let i = 0; i < 34; i++) { const a = R() * TAU, d = 16 + R() * R() * 46, r = 1 + R() * 6 * (1 - d / 66); g.save(); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(a); g.scale(1.8, 1); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore(); }
    g.fillStyle = 'rgba(46,3,3,.85)'; blob(14, 16, 0.5);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const Z = new THREE.Vector3(0, 0, 1), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _n = new THREE.Vector3(), _p = new THREE.Vector3();
const WHITE = new THREE.Color(1, 1, 1), ROAD = new THREE.Color(0.42, 0.42, 0.44), BARK = new THREE.Color(0.62, 0.44, 0.28);
class Marks {
  constructor(scene, max) {
    const geo = new THREE.PlaneGeometry(1, 1); this.kind = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); geo.setAttribute('aKind', this.kind);
    const m = new THREE.MeshStandardMaterial({ map: atlas(), transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -2 });
    m.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; varying float vWet;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = (uv * 0.98 + 0.01 + vec2(mod(aKind, 2.0), floor(aKind * 0.5))) * 0.5; vWet = step(2.5, aKind);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWet;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, vWet);');
    };
    this.mesh = new THREE.InstancedMesh(geo, m, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.receiveShadow = true; this.mesh.count = 1; this.mesh.setMatrixAt(0, _m.makeScale(0, 0, 0)); this.mesh.setColorAt(0, WHITE); scene.add(this.mesh); this.max = max; this.i = 0; this.full = false;
  }
  add(x, y, z, nx, ny, nz, size, kind, stretch = 1, turn = Math.random() * 6.28, tone = WHITE) {
    _n.set(nx, ny, nz); _q.setFromUnitVectors(Z, _n).multiply(_r.setFromAxisAngle(Z, turn)); _m.compose(_p.set(x, y, z).addScaledVector(_n, 0.012), _q, _s.set(size, size * stretch, size)); const i = this.i;
    this.mesh.setMatrixAt(i, _m); this.mesh.setColorAt(i, tone); this.kind.setX(i, kind); this.kind.needsUpdate = this.mesh.instanceColor.needsUpdate = this.mesh.instanceMatrix.needsUpdate = true; this.i = (i + 1) % this.max; if (this.i === 0) this.full = true; this.mesh.count = this.full ? this.max : this.i;
  }
}

const rnd = () => Math.random() - 0.5;
// posts and trunks are round, their collision boxes are not: a mark on a narrow face moves to its middle and stays small.
// Returns [x, z, largest size], or null for a face at least 0.7 m wide
export function slim(E, id, x, z) {
  const ax = E[id * 4], az = E[id * 4 + 1], ux = E[id * 4 + 2] - ax, uz = E[id * 4 + 3] - az, L = Math.hypot(ux, uz); if (L >= 0.7 || L < 1e-6) return null;
  const u = 0.5 + Math.max(-0.12, Math.min(0.12, ((x - ax) * ux + (z - az) * uz) / (L * L) - 0.5)); return [ax + ux * u, az + uz * u, Math.max(0.05, L * 0.45)];
}
export class Impacts {
  constructor(scene, W, add, norm, small) { this.W = W; this.add = add; this.norm = norm; this.marks = new Marks(scene, small ? 110 : 220); }
  ground(x, z) { return this.W.height ? this.W.height(x, z) : 0; }
  /* a bullet stops at x, y, z after flying along d; id: edge of the obstacle or -1; k: size, below 1 for pellets.
     Returns what it hit, for the sound */
  hit(x, y, z, d, id, k = 1) {
    const g = this.ground(x, z), floor = id < 0 || y < g + 0.05, car = !floor && this.W.col.mats[id] === MAT.CAR, mat = surfaceAt(this.W, x, y, z, id, floor), A = this.add, N = this.norm; let nx = 0, ny = 1, nz = 0;
    if (!floor) { [nx, nz] = this.W.col.normal(id, d.x, d.z); ny = 0; }
    const dot = d.x * nx + d.y * ny + d.z * nz, rx = d.x - 2 * dot * nx, ry = d.y - 2 * dot * ny, rz = d.z - 2 * dot * nz, few = n => Math.max(1, Math.round(n * k)); // r: the way it would bounce
    if (!car && mat !== MAT.DIRT) {
      let mx = x, mz = z, size = (mat === MAT.GLASS ? 0.42 : mat === MAT.METAL ? 0.1 : 0.17) * (0.75 + Math.random() * 0.5) * (0.5 + k * 0.5);
      if (!floor) { const e = slim(this.W.col.edges, id, x, z); if (e) { mx = e[0]; mz = e[1]; size = mat === MAT.WOOD && e[2] > 0.2 ? 0 : Math.min(size, e[2]); } } // a street tree is far thinner than its box: chips fly, no mark
      if (size) this.marks.add(mx, floor ? Math.max(0.045, g + 0.03) : y, mz, nx, ny, nz, size, mat === MAT.GLASS ? CRACK : mat === MAT.METAL ? DENT : HOLE, 1, undefined, floor ? ROAD : mat === MAT.WOOD ? BARK : WHITE);
    }
    if (mat === MAT.METAL) {
      for (let i = few(11); i--;) { const v = 4 + Math.random() * 7; A.emit(x, y, z, (rx + rnd() * 1.1) * v, (ry + rnd() * 1.1) * v + 1, (rz + rnd() * 1.1) * v, 0.16 + Math.random() * 0.34, 0.022 + Math.random() * 0.02, 1, 0.78, 0.42, 1, 14, 1.5); }
      A.emit(x + nx * 0.03, y, z + nz * 0.03, 0, 0, 0, 0.06, 0.34, 1, 0.8, 0.5, 0.9, 0, 0); N.emit(x, y, z, nx * 0.4, 0.4, nz * 0.4, 0.5, 0.07, 0.42, 0.42, 0.43, 0.25, -0.3, 1, 0.4);
    } else if (mat === MAT.GLASS) {
      for (let i = few(13); i--;) { const v = 1 + Math.random() * 3; N.emit(x, y, z, (nx + rnd() * 1.3) * v, Math.random() * 2.4, (nz + rnd() * 1.3) * v, 0.5 + Math.random() * 0.5, 0.02 + Math.random() * 0.03, 0.8, 0.88, 0.92, 0.9, 11, 0.4); }
      for (let i = few(3); i--;) A.emit(x, y, z, (nx + rnd()) * 2, Math.random() * 2, (nz + rnd()) * 2, 0.3, 0.03, 0.75, 0.9, 1, 0.9, 10, 0.5);
    } else if (mat === MAT.DIRT) {
      for (let i = few(10); i--;) N.emit(x, y + 0.03, z, rnd() * 2.2 - d.x, 1.5 + Math.random() * 2.8, rnd() * 2.2 - d.z, 0.45 + Math.random() * 0.4, 0.03 + Math.random() * 0.05, 0.1, 0.075, 0.045, 1, 10, 0.4);
      for (let i = few(3); i--;) N.emit(x, y + 0.05, z, rnd() * 0.8, 0.9 + Math.random() * 0.7, rnd() * 0.8, 0.7, 0.16, 0.24, 0.2, 0.15, 0.4, 0.6, 1.6, 0.9);
    } else {
      const c = mat === MAT.WOOD ? [0.26, 0.18, 0.11] : [0.5, 0.48, 0.44]; for (let i = few(6); i--;) { const v = 1.4 + Math.random() * 3; N.emit(x, y, z, (nx + rnd() * 1.2) * v, (ny * 0.9 + Math.random() * 0.8) * v, (nz + rnd() * 1.2) * v, 0.4 + Math.random() * 0.4, 0.02 + Math.random() * 0.03, c[0], c[1], c[2], 1, 11, 0.4); }
      for (let i = few(4); i--;) N.emit(x, y, z, nx * (0.7 + Math.random()) + rnd() * 0.6, ny * 0.8 + Math.random() * 0.5, nz * (0.7 + Math.random()) + rnd() * 0.6, 0.55 + Math.random() * 0.5, 0.13, c[0], c[1], c[2], 0.42, -0.12, 2.6, 0.9);
      if (mat === MAT.STONE) for (let i = few(2); i--;) A.emit(x, y, z, (rx + rnd()) * 4, ry * 4 + Math.random() * 2, (rz + rnd()) * 4, 0.16, 0.022, 1, 0.75, 0.4, 1, 10, 1);
    }
    return mat;
  }
  /* blood at the wound: a mist and drops along the shot; big: 0 a hit, 1 a head hit, 2 a kill, 3 a head kill */
  wound(x, y, z, d, big) {
    const N = this.norm; for (let i = [6, 10, 13, 24][big]; i--;) { const v = 1 + Math.random() * (big > 1 ? 4 : 2.6), s = big > 1 ? 1.5 : 1.1; N.emit(x, y, z, (d.x + rnd() * s) * v, Math.random() * 1.6 + d.y * v, (d.z + rnd() * s) * v, 0.45 + Math.random() * 0.5, 0.025 + Math.random() * (big > 1 ? 0.07 : 0.05), 0.2, 0.014, 0.012, 0.95, 9, 0.5); }
    for (let i = [1, 2, 2, 4][big]; i--;) N.emit(x, y, z, d.x * 1.2 + rnd() * 0.5, 0.3, d.z * 1.2 + rnd() * 0.5, 0.35, 0.12 + big * 0.03, 0.24, 0.02, 0.018, 0.5, 0.4, 2, 1.2);
  }
  // what goes through marks the wall behind, if there is one within 2.6 m, or else the ground
  splash(x, y, z, d, size) {
    const h = Math.hypot(d.x, d.z) || 1e-4, C = this.W.col, t = C.ray(x, z, d.x, d.z, 2.6, y, d.y / h), id = C.hitId;
    if (id >= 0 && C.mats[id] !== MAT.CAR && C.tops[id] > y) { const [nx, nz] = C.normal(id, d.x, d.z); this.marks.add(x + d.x / h * t, y + d.y / h * t, z + d.z / h * t, nx, 0, nz, size, BLOOD, 1.25, 0); return; }
    const r = id >= 0 ? Math.min(0.9, t * 0.8) : 0.7 + Math.random() * 0.7, px = x + d.x / h * r, pz = z + d.z / h * r; this.marks.add(px, Math.max(0.045, this.ground(px, pz) + 0.03), pz, 0, 1, 0, size, BLOOD, 1.35, -Math.atan2(d.z, d.x) - Math.PI / 2);
  }
  pool(x, z, size) { this.marks.add(x, Math.max(0.045, this.ground(x, z) + 0.03), z, 0, 1, 0, size, BLOOD); }
}
