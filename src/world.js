import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { B } from './data_b.js';
import { R } from './data_r.js';
import { A, N } from './data_a.js';
import { X } from './data_x.js';
import { buildCity } from './buildings.js';
import { buildTrees, mergeTrees, lidarTrees, noTrees } from './trees.js';
import { SUN } from './fx.js';
import { MAT } from './combat.js';
import { WET, groundMaterial, ribbonMaterial, wornMaterial, WEAR } from './pbr.js';
import { CARS, pickKind, buildCars } from './cars.js';
import { buildGasStation, onGasLot, GAS, GAS_CARS, gasCar, GAS_HEDGE } from './gas.js';
import { slim } from './slim.js';
import { buildPark, PARK, onPark, parkHeight, parkHit, parkShrubs } from './park.js';
import { placeClutter } from './clutter.js';
import { InstanceCuller } from './cull.js';
import { lampKit, LAMP_LENS, signalKit, SIGNAL_LENSES } from './props.js';
import { addStreetscape, cityTrees, parseX, nearestRoad } from './street.js';

// ---------- helpers ----------
export const dec = s => { const v = s.split(',').map(Number); const p = []; let x = 0, z = 0; for (let i = 0; i < v.length; i += 2) { x += v[i]; z += v[i + 1]; p.push([x / 2, z / 2]); } return p; };
export function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const pip = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const centroid = p => { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; };

export const EXT = 470;           // half extent of the world grid (m)
export const CELL = 2;            // nav grid cell (m)
export const GN = Math.ceil(EXT * 2 / CELL);
export const ECELL = 8;           // edge grid cell (m)
export const EN = Math.ceil(EXT * 2 / ECELL);
export const PLAY_C = [0, 60], PLAY_R = 380;   // playable circle
export const START = [-6, 128];
export const XING = [-3, 92];     // Yonge & Finch intersection

// ---------- collision system ----------
const ptSeg = (px, pz, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(px - ax - dx * t, pz - az - dz * t); };
// shortest distance between two segments on the ground plane, 0 where they cross
export function segDist(ax, az, bx, bz, cx, cz, dx, dz) {
  const s = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px);
  if (s(ax, az, bx, bz, cx, cz) * s(ax, az, bx, bz, dx, dz) < 0 && s(cx, cz, dx, dz, ax, az) * s(cx, cz, dx, dz, bx, bz) < 0) return 0;
  return Math.min(ptSeg(ax, az, cx, cz, dx, dz), ptSeg(bx, bz, cx, cz, dx, dz), ptSeg(cx, cz, ax, az, bx, bz), ptSeg(dx, dz, ax, az, bx, bz));
}
export class Collision {
  constructor() { this.tops = []; this.mats = []; this.hitId = -1; this.edges = []; this.cells = new Map(); this.blocked = new Uint8Array(GN * GN); this.polys = []; }
  addPoly(p, block = true, top = 99, mat = MAT.STONE) { // top: height in metres, so that shots pass over low things; mat: what a bullet hits
    if (area(p) < 0) p = p.slice().reverse();
    this.polys.push(p);
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length]; const id = this.edges.length / 4; this.edges.push(a[0], a[1], b[0], b[1]); this.tops.push(top); this.mats.push(mat);
      const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[1], b[1]), z1 = Math.max(a[1], b[1]);
      for (let ix = Math.floor((x0 + EXT) / ECELL); ix <= Math.floor((x1 + EXT) / ECELL); ix++)
        for (let iz = Math.floor((z0 + EXT) / ECELL); iz <= Math.floor((z1 + EXT) / ECELL); iz++) {
          const k = ix + iz * EN; let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(id);
        }
    }
    if (!block) return;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
    for (let ix = Math.max(0, Math.floor((x0 + EXT) / CELL)); ix <= Math.min(GN - 1, Math.floor((x1 + EXT) / CELL)); ix++)
      for (let iz = Math.max(0, Math.floor((z0 + EXT) / CELL)); iz <= Math.min(GN - 1, Math.floor((z1 + EXT) / CELL)); iz++) {
        const cx = ix * CELL - EXT + CELL / 2, cz = iz * CELL - EXT + CELL / 2;
        if (pip(cx, cz, p)) this.blocked[ix + iz * GN] = 1;
      }
  }
  addLine(a, b, top = 99, mat = MAT.STONE) {
    const id = this.edges.length / 4; this.edges.push(a[0], a[1], b[0], b[1]); this.tops.push(top); this.mats.push(mat);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const seen = new Set();
    for (let s = 0; s <= L; s += 1) { const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L;
      const k = Math.floor((x + EXT) / ECELL) + Math.floor((z + EXT) / ECELL) * EN; if (!seen.has(k)) { seen.add(k); let c = this.cells.get(k); if (!c) this.cells.set(k, c = []); c.push(id); }
      const ix = Math.floor((x + EXT) / CELL), iz = Math.floor((z + EXT) / CELL); if (ix >= 0 && iz >= 0 && ix < GN && iz < GN) this.blocked[ix + iz * GN] = 1; }
  }
  isBlocked(x, z) { const ix = Math.floor((x + EXT) / CELL), iz = Math.floor((z + EXT) / CELL); if (ix < 0 || iz < 0 || ix >= GN || iz >= GN) return true; return this.blocked[ix + iz * GN] === 1; }
  // push a circle out of walls; returns true if collided
  resolve(p, r) {
    let hit = false; const E = this.edges;
    for (let it = 0; it < 2; it++) {
      const ix0 = Math.floor((p.x - r + EXT) / ECELL), ix1 = Math.floor((p.x + r + EXT) / ECELL), iz0 = Math.floor((p.z - r + EXT) / ECELL), iz1 = Math.floor((p.z + r + EXT) / ECELL);
      for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
        const c = this.cells.get(ix + iz * EN); if (!c) continue;
        for (const id of c) {
          const ax = E[id * 4], az = E[id * 4 + 1], bx = E[id * 4 + 2], bz = E[id * 4 + 3];
          const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
          let t = ((p.x - ax) * dx + (p.z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const qx = ax + dx * t, qz = az + dz * t; let ox = p.x - qx, oz = p.z - qz; const d2 = ox * ox + oz * oz;
          if (d2 < r * r) {
            let d = Math.sqrt(d2);
            if (d < 1e-5) { ox = dz; oz = -dx; d = Math.hypot(ox, oz); }
            p.x = qx + ox / d * r; p.z = qz + oz / d * r; hit = true;
          }
        }
      }
    }
    return hit;
  }
  // can a body of radius r walk the straight line from a to b without touching anything?
  clear(ax, az, bx, bz, r) {
    const E = this.edges, seen = new Set(), L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / (ECELL / 2)) || 1, R = r + 0.01;
    for (let i = 0; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
      for (let ix = Math.floor((x - 2.1 + EXT) / ECELL); ix <= Math.floor((x + 2.1 + EXT) / ECELL); ix++) for (let iz = Math.floor((z - 2.1 + EXT) / ECELL); iz <= Math.floor((z + 2.1 + EXT) / ECELL); iz++) {
        const k = ix + iz * EN; if (seen.has(k)) continue; seen.add(k); const c = this.cells.get(k); if (!c) continue;
        for (const id of c) if (segDist(ax, az, bx, bz, E[id * 4], E[id * 4 + 1], E[id * 4 + 2], E[id * 4 + 3]) < R) return false;
      }
    }
    return true;
  }
  // unit normal of edge id on the side a ray along dx, dz comes from
  normal(id, dx, dz) { const E = this.edges, ex = E[id * 4 + 2] - E[id * 4], ez = E[id * 4 + 3] - E[id * 4 + 1], L = Math.hypot(ex, ez) || 1, s = ez * dx - ex * dz > 0 ? -1 : 1; return [ez / L * s, -ex / L * s]; }
  // first wall hit distance along a horizontal ray (its edge is left in hitId); with a start height y and a slope it clears what is lower
  ray(ox, oz, dx, dz, maxD, y = null, slope = 0) {
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L; let best = maxD; const seen = new Set(); const E = this.edges; this.hitId = -1;
    for (let s = 0; s <= maxD + ECELL; s += ECELL / 3) {
      if (s > best + ECELL) break;
      const x = ox + dx * s, z = oz + dz * s; const k = Math.floor((x + EXT) / ECELL) + Math.floor((z + EXT) / ECELL) * EN;
      if (seen.has(k)) continue; seen.add(k); const c = this.cells.get(k); if (!c) continue;
      for (const id of c) {
        const ax = E[id * 4], az = E[id * 4 + 1], ex = E[id * 4 + 2] - ax, ez = E[id * 4 + 3] - az;
        const den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
        const t = ((ax - ox) * ez - (az - oz) * ex) / den, u = ((ax - ox) * dz - (az - oz) * dx) / den;
        if (t > 0 && u >= 0 && u <= 1 && t < best && (y === null || y + slope * t < this.tops[id])) { best = t; this.hitId = id; }
      }
    }
    return best;
  }
}

// ---------- textures ----------
function noiseTex(size, fn, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const v = fn(x, y); const i = (y * size + x) * 4; img.data[i] = v[0]; img.data[i + 1] = v[1]; img.data[i + 2] = v[2]; img.data[i + 3] = 255; }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; } return t;
}
function valueNoise(seed) {
  const r = rng(seed); const P = 64; const g = new Float32Array(P * P).map(() => r());
  const at = (x, y) => g[((y % P + P) % P) * P + ((x % P + P) % P)];
  return (x, y, f) => { x *= f; y *= f; const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; const s = t => t * t * (3 - 2 * t);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1); return a + (b - a) * s(xf) + (c - a) * s(yf) + (a - b - c + d) * s(xf) * s(yf); };
}
function fbm(n, x, y, size) { // tileable-ish fbm sampled with periodic noise
  let v = 0, amp = 0.5, f = 64 / size * 2; for (let o = 0; o < 4; o++) { v += n(x, y, f) * amp; f *= 2; amp *= 0.5; } return v;
}
export function makeTextures() {
  const n1 = valueNoise(7), n2 = valueNoise(13);
  const S = 256;
  // dry asphalt: rough everywhere, slightly polished in the wheel paths
  const roadRough = noiseTex(S, (x, y) => { const v = fbm(n1, x, y, S); const r = 200 + (v - 0.5) * 60 + (n2(x, y, 1) - 0.5) * 24; return [r, r, r]; });
  const roadColor = noiseTex(S, (x, y) => { const v = fbm(n2, x, y, S); const c = 60 + v * 28 + (n1(x, y, 2) - 0.5) * 16 + (n1(x, y, 9) > 0.8 ? -14 : 0); return [c, c, c + 1]; });
  const grass = noiseTex(S, (x, y) => { const v = fbm(n1, x + 31, y + 17, S); const w = n2(x, y, 3); return [38 + v * 30 + w * 10, 44 + v * 30, 30 + v * 14]; });
  const conc = noiseTex(S, (x, y) => { const v = fbm(n2, x + 5, y + 9, S); const seam = (x % 64 < 2 || y % 64 < 2) ? -25 : 0; const c = 100 + v * 40 + seam; return [c, c, c - 3]; });
  const dash = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 4, 64); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 22); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
  const pool = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  for (const t of [roadColor, grass, conc]) t.colorSpace = THREE.SRGBColorSpace;
  return { roadRough, roadColor, grass, conc, dash, pool, glow };
}

// ---------- roads ----------
const RW = { pri: 3.3, sec: 3.3, ter: 3.2 };
// northbound Yonge Street in front of Olive Square has narrower lanes than elsewhere: with 3.3 m lanes its kerb stood on the
// row of street trees (Look Around puts it 1.5 m further west)
function fixKerb(r) { if (r.name === 'Yonge Street' && r.oneway) r.p.forEach((q, i) => { if (q[0] === 14.5 && q[1] === 153.5) { r.p[i] = [13.3, 153.7]; r.fixW = 12; } }); return r; }
function roadWidth(t, lanes, oneway) {
  if (RW[t]) return (lanes || (oneway ? 2 : t === 'ter' ? 2 : 4)) * RW[t];
  if (t === 'res' || t === 'unc') return 7.4;
  return (lanes || 1) * 3.2 + 1.4;
}
export function parseRoads() {
  const list = R.split('\n').map(l => { const f = l.split('|'); const p = dec(f[5]); return fixKerb({ t: f[1], lanes: f[2] ? +f[2] : 0, name: f[3], oneway: f[4] === '1', p }); })
    .filter(r => r.p.length >= 2 && Math.hypot(r.p[r.p.length - 1][0] - r.p[0][0], r.p[r.p.length - 1][1] - r.p[0][1]) > 0.5);
  // Yonge Street's two halves join south of Olive Square. The map data brings both to one point, which bent the lanes (and
  // the cars in them) sideways and left notches in the kerbs: let each half run straight on, and fill the taper after it
  const move = (from, near, to) => { for (const r of list) if (r.oneway && r.t === 'pri') { const e = [0, r.p.length - 1].find(i => Math.hypot(r.p[i][0] - from[0], r.p[i][1] - from[1]) < 0.6), n = e === 0 ? r.p[1] : r.p[r.p.length - 2]; if (e !== undefined && Math.hypot(n[0] - near[0], n[1] - near[1]) < 0.6) r.p[e] = [...to]; } };
  move([8.5, 163.5], [13.3, 153.7], [13.9, 163.5]); move([8.5, 163.5], [2, 155], [3.9, 163.5]);
  for (const [p, w] of [[[[15.5, 187], [13.9, 163.5]], 12], [[[10.3, 188], [3.9, 163.5]], 9.9]]) list.push({ t: 'fill', lanes: 0, name: '', oneway: true, p, fixW: w });
  return list;
}
function ribbon(p, w, y, off, out, uvAlong, along0 = 0) {
  // out: {pos:[], uv:[]}; off = lateral offset of ribbon centre
  const n = p.length; const L = [], R2 = []; let s = along0; const ss = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let nx = -dz, nz = dx; let k = 1;
    if (i > 0 && i < n - 1) { const d1 = [p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]]; const l1 = Math.hypot(...d1) || 1; const n1 = [-d1[1] / l1, d1[0] / l1]; const c = n1[0] * nx + n1[1] * nz; k = Math.min(2, 1 / Math.max(0.5, c)); }
    const q = p[i]; L.push([q[0] + nx * (off - w / 2) * k, q[1] + nz * (off - w / 2) * k]); R2.push([q[0] + nx * (off + w / 2) * k, q[1] + nz * (off + w / 2) * k]);
    if (i > 0) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); ss.push(s);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = L[i], b = R2[i], c = L[i + 1], d = R2[i + 1];
    const quad = [a, c, b, b, c, d]; const qs = [ss[i], ss[i + 1], ss[i], ss[i], ss[i + 1], ss[i + 1]]; const qu = [0, 0, 1, 1, 0, 1];
    for (let j = 0; j < 6; j++) { out.pos.push(quad[j][0], y, quad[j][1]); if (uvAlong) out.uv.push(qu[j], qs[j] / uvAlong); else out.uv.push(quad[j][0] / 7, quad[j][1] / 7); }
  }
  return s;
}
// flat ground ribbons must face up whatever the direction of travel was (a downward triangle is culled from above)
function faceUp(out) { const P = out.pos, U = out.uv; for (let i = 0; i + 8 < P.length; i += 9) { const ax = P[i + 3] - P[i], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], bz = P[i + 8] - P[i + 2]; if (az * bx - ax * bz < 0) { for (let k = 0; k < 3; k++) { const t = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = t; } const j = i / 9 * 6; if (U && U.length > j + 5) for (let k = 0; k < 2; k++) { const t = U[j + 2 + k]; U[j + 2 + k] = U[j + 4 + k]; U[j + 4 + k] = t; } } } }
function geomFrom(out) { faceUp(out); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2)); const nn = new Float32Array(out.pos.length); for (let i = 1; i < nn.length; i += 3) nn[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(nn, 3)); g.computeBoundingSphere(); return g; }

function buildRoads(roads, tex) {
  const asphalt = { pos: [], uv: [] }, walk = { pos: [], uv: [] }, solid = { pos: [], uv: [] }, yellow = { pos: [], uv: [] }, dashed = { pos: [], uv: [] };
  for (const r of roads) {
    const w = r.fixW || roadWidth(r.t, r.lanes, r.oneway); r.w = w;
    const sw = { pri: 1.0, sec: 1.0, ter: 1.0, res: 1.8, unc: 1.8 }[r.t] || 0;
    if (sw) ribbon(r.p, w + sw * 2, 0.012, 0, walk);
    ribbon(r.p, w, 0.03, 0, asphalt);
  }
  // ---- pavement markings (Ontario practice): no edge lines on curbed arterials; double yellow centre line on two-way
  // roads; white 3 m / 6 m lane lines; everything stops 6 m short of a crossing arterial, where a white stop bar goes
  // across the approach lanes with straight / left-turn arrows behind it
  // two rasters: arterials (pri/sec) and everything with lane markings; an arterial only stops for another arterial
  const MS = 0.5, MN = Math.ceil(EXT * 2 / MS), own = new Int16Array(MN * MN).fill(-1), ownA = new Int16Array(MN * MN).fill(-1);
  // one id per street: OSM splits a street into many ways, and its own pieces must not read as a crossing road
  const gid = new Map(); const streetId = r => { const k = r.name ? r.name.replace(/ (East|West|North|South)$/, '') : ('#' + roads.indexOf(r)); if (!gid.has(k)) gid.set(k, gid.size); return gid.get(k); };
  roads.forEach(r0 => {
    if (!RW[r0.t]) return; const r = r0, id = streetId(r0); const h = r.w / 2 + 0.4;
    for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      for (let t = 0; t <= L; t += 0.25) for (let o = -h; o <= h; o += 0.25) { const ix = Math.floor((a[0] + ux * t - uz * o + EXT) / MS), iz = Math.floor((a[1] + uz * t + ux * o + EXT) / MS); if (ix < 0 || iz < 0 || ix >= MN || iz >= MN) continue; const k = ix + iz * MN; own[k] = own[k] === -1 || own[k] === id ? id : -2; if (r.t === 'pri' || r.t === 'sec') ownA[k] = ownA[k] === -1 || ownA[k] === id ? id : -2; } }
  });
  const foreign = (x, z, id, art) => { const ix = Math.floor((x + EXT) / MS), iz = Math.floor((z + EXT) / MS); if (ix < 0 || iz < 0 || ix >= MN || iz >= MN) return false; const k = (art ? ownA : own)[ix + iz * MN]; return k === -2 || (k >= 0 && k !== id); };
  const arrows = { pos: [], uv: [] };
  const quadOut = (out, A, B, C, D, uvs, y) => { const P = [A, B, C, A, C, D]; const U = uvs ? [uvs[0], uvs[1], uvs[2], uvs[0], uvs[2], uvs[3]] : null; P.forEach((q, j) => { out.pos.push(q[0], y, q[1]); out.uv.push(...(U ? U[j] : [0, 0])); }); };
  roads.forEach(r => {
    if (!RW[r.t]) return; const id = streetId(r);
    const w = r.w, lanes = r.lanes || (r.oneway ? 2 : r.t === 'ter' ? 2 : 4), lw = w / lanes;
    // sample the centre line every 0.5 m: position, direction, distance along
    const S = []; let acc = 0;
    for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue; const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      for (let t = 0; t < L; t += 0.5) S.push({ x: a[0] + ux * t, z: a[1] + uz * t, ux, uz, s: acc + t }); acc += L; }
    if (S.length < 2) return;
    const art = r.t === 'pri' || r.t === 'sec';
    const clearAt = (q, o) => { const x = q.x - q.uz * o, z = q.z + q.ux * o; return !foreign(x, z, id, art) && !foreign(x + q.ux * 6, z + q.uz * 6, id, art) && !foreign(x - q.ux * 6, z - q.uz * 6, id, art); };
    const line = (o, width, out, dash, y) => {
      for (let i = 0; i < S.length - 1; i++) {
        const q = S[i], q2 = S[i + 1]; if (!clearAt(q, o) || !clearAt(q2, o)) continue;
        if (dash && (q.s % 9) >= 3) continue;
        const P = (p, oo) => [p.x - p.uz * oo, p.z + p.ux * oo];
        quadOut(out, P(q, o - width / 2), P(q2, o - width / 2), P(q2, o + width / 2), P(q, o + width / 2), null, y);
      }
    };
    if (r.oneway) { for (let i = 1; i < lanes; i++) line(-w / 2 + i * lw, 0.13, solid, true, 0.044); }
    else {
      line(-0.12, 0.11, yellow, false, 0.044); line(0.12, 0.11, yellow, false, 0.044);
      const half = Math.floor(lanes / 2); const lw2 = (w / 2) / Math.max(1, half);
      for (let i = 1; i < half; i++) { line(i * lw2, 0.13, solid, true, 0.044); line(-i * lw2, 0.13, solid, true, 0.044); }
    }
    // stop bars + arrows where the road meets a crossing arterial
    for (let i = 1; i < S.length; i++) {
      const was = clearAt(S[i - 1], 0), now = clearAt(S[i], 0); if (was === now) continue;
      const fwd = was && !now; // travelling +s reaches the intersection here
      const q = fwd ? S[i - 1] : S[i]; const sg = fwd ? 1 : -1; // approach direction along +u or -u
      const ux = q.ux * sg, uz = q.uz * sg; // travel direction of the approach lanes
      let o0, o1; // offsets (in the road's own n frame) covered by the approach lanes
      if (r.oneway) { if (!fwd) continue; o0 = -w / 2 + 0.3; o1 = w / 2 - 0.3; }
      else if (fwd) { o0 = 0.3; o1 = w / 2 - 0.3; } else { o0 = -w / 2 + 0.3; o1 = -0.3; }
      const at = (along, o) => [q.x - q.uz * o + ux * along, q.z + q.ux * o + uz * along];
      quadOut(solid, at(-4.4, o0), at(-4.4, o1), at(-3.95, o1), at(-3.95, o0), null, 0.046); // behind the crosswalk, which OSM puts a few metres out
      // arrows, 9 m behind the bar, one per approach lane; the lane nearest the centre turns left
      const nL = Math.max(1, Math.round((o1 - o0) / 3.3)); const lwA = (o1 - o0) / nL;
      for (let k = 0; k < nL; k++) {
        const oc = o0 + lwA * (k + 0.5); const nearCentre = r.oneway ? k === 0 : (fwd ? k === 0 : k === nL - 1);
        const cell = nearCentre && nL >= 2 ? 1 : 0; const u0 = cell * 0.5, u1 = u0 + 0.5;
        const A = at(-15.5, oc - 0.55), B = at(-15.5, oc + 0.55), C = at(-10.5, oc + 0.55), D = at(-10.5, oc - 0.55);
        // arrow texture points along +v; v runs from the far end (-11.5) to the bar end (-6.5)
        const flip = (fwd ? 1 : -1) * (r.oneway ? 1 : 1) < 0;
        quadOut(arrows, A, B, C, D, flip ? [[u1, 0], [u0, 0], [u0, 1], [u1, 1]] : [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], 0.046);
      }
    }
  });
  // ---- curbs: a pale 15 cm concrete kerb with a darker gutter along both edges of every street, broken where the
  // edge runs across another carriageway (intersections, driveways onto arterials)
  const RS = 0.5, RN = Math.ceil(EXT * 2 / RS), cover = new Int16Array(RN * RN).fill(-1); // owner road index, -2 = several
  roads.forEach((r, ri) => { if (!r.w || r.t === 'ser') return; const h = r.w / 2 + 0.05; for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const ux = (b[0] - a[0]) / (L || 1), uz = (b[1] - a[1]) / (L || 1); for (let s = -h; s <= L + h; s += 0.25) { const x = a[0] + ux * s, z = a[1] + uz * s; for (let o = -h; o <= h; o += 0.25) { const ix = Math.floor((x - uz * o + EXT) / RS), iz = Math.floor((z + ux * o + EXT) / RS); if (ix >= 0 && iz >= 0 && ix < RN && iz < RN) { const kk = ix + iz * RN; cover[kk] = cover[kk] === -1 || cover[kk] === ri ? ri : -2; } } } } });
  const drive = new Uint8Array(RN * RN); // driveways: the kerb is lowered there
  for (const r of roads) if (r.t === 'ser' && r.w) for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = r.w / 2; for (let s = 0; s <= L; s += 0.4) for (let o = -h; o <= h; o += 0.4) { const ix = Math.floor((a[0] + (b[0] - a[0]) * s / L - (b[1] - a[1]) / L * o + EXT) / RS), iz = Math.floor((a[1] + (b[1] - a[1]) * s / L + (b[0] - a[0]) / L * o + EXT) / RS); if (ix >= 0 && iz >= 0 && ix < RN && iz < RN) drive[ix + iz * RN] = 1; } }
  const covered = (x, z, self) => { const ix = Math.floor((x + EXT) / RS), iz = Math.floor((z + EXT) / RS); if (ix < 0 || iz < 0 || ix >= RN || iz >= RN) return false; if (drive[ix + iz * RN]) return true; const k = cover[ix + iz * RN]; return k === -2 || (k >= 0 && k !== self); };
  const curb = { pos: [], uv: [], nrm: [] }, gutter = { pos: [], uv: [] }, apron = { pos: [], uv: [] };
  const CH = 0.13, CW = 0.2;
  const quad = (o, A, B, C, D, n) => { // corners in the order that makes the face look along n: the other way round it was lit from below, a black-brown band
    if (n) { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]]; if ((u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] < 0) [B, D] = [D, B]; }
    for (const q of [A, B, C, A, C, D]) { o.pos.push(q[0], q[1], q[2]); o.uv.push(q[3], q[4]); if (o.nrm) o.nrm.push(n[0], n[1], n[2]); } };
  for (const r of roads) {
    if (!RW[r.t] && r.t !== 'res' && r.t !== 'unc' && r.t !== 'fill') continue;
    for (const side of [-1, 1]) for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
      const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz * side, nz = tx * side;
      const n = Math.ceil(L / 2), self = roads.indexOf(r), open = k => { const sm = L * (k + 0.5) / n, off = r.w / 2 + 0.4; return k >= 0 && k < n && !covered(a[0] + tx * sm + nx * off, a[1] + tz * sm + nz * off, self); }, off = r.w / 2;
      const P = (s, o, y, u, v) => [a[0] + tx * s + nx * o, y, a[1] + tz * s + nz * o, u, v], W7 = (s, o, y) => { const x = a[0] + tx * s + nx * o, z = a[1] + tz * s + nz * o; return [x, y, z, x / 7, z / 7]; };
      for (let k = 0; k < n; k++) { // one piece per open run; it sinks into the road where another street or a driveway takes over
        if (!open(k)) continue; const k0 = k; while (open(k + 1)) k++; const s0 = L * k0 / n, s1 = L * (k + 1) / n, d0 = k0 > 0, d1 = k < n - 1; if (s1 - s0 < 3.2 && (d0 || d1)) continue;
        const T = Math.min(0.9, (s1 - s0) / 3), cuts = [[s0, d0 ? 0.035 : CH], ...(d0 ? [[s0 + T, CH]] : []), ...(d1 ? [[s1 - T, CH]] : []), [s1, d1 ? 0.035 : CH]];
        for (let q = 0; q + 1 < cuts.length; q++) { const [p0, h0] = cuts[q], [p1, h1] = cuts[q + 1];
          quad(curb, P(p0, off, 0.02, p0, 0), P(p1, off, 0.02, p1, 0), P(p1, off, h1, p1, 0.15), P(p0, off, h0, p0, 0.15), [-nx, 0, -nz]); // kerb face
          quad(curb, P(p0, off, h0, p0, 0.15), P(p1, off, h1, p1, 0.15), P(p1, off + CW, h1, p1, 0.37), P(p0, off + CW, h0, p0, 0.37), [0, 1, 0]); // kerb top
          quad(apron, W7(p0, off + CW, h0 - 0.004), W7(p1, off + CW, h1 - 0.004), W7(p1, off + CW + 1.1, 0.013), W7(p0, off + CW + 1.1, 0.013)); // the pavement falls back to ground level behind it
        }
        quad(gutter, P(s0, off - 0.45, 0.036, 0, 0), P(s1, off - 0.45, 0.036, 0, 0), P(s1, off, 0.036, 0, 0), P(s0, off, 0.036, 0, 0), [0, 1, 0]);
      }
    }
  }
  const grp = new THREE.Group();
  if (curb.pos.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(curb.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(curb.uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(curb.nrm, 3)); g.computeBoundingSphere();
    const cm = wornMaterial({ color: 0x86837e, roughness: 0.92 });
    const me = new THREE.Mesh(g, cm); me.matrixAutoUpdate = false; me.receiveShadow = true; me.userData.far = 160; grp.add(me);
    const gm = wornMaterial({ color: 0x7c7973, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -5 });
    const gg = geomFrom(gutter); const gme = new THREE.Mesh(gg, gm); gme.matrixAutoUpdate = false; gme.receiveShadow = true; gme.userData.far = 160; grp.add(gme);
  }
  const roadMat = ribbonMaterial('road', { color: 0x9a9a9a });
  const walkMat = ribbonMaterial('walk', { color: 0xfffcf6 });
  const lineMat = wornMaterial({ color: 0xa8a8a0, roughness: 0.6, envMapIntensity: 0.6 }, true);
  const yelMat = wornMaterial({ color: 0xb08a22, roughness: 0.6, envMapIntensity: 0.6 }, true);
  const dashMat = wornMaterial({ color: 0xa8a8a0, roughness: 0.6, alphaMap: tex.dash, alphaTest: 0.5, envMapIntensity: 0.6 }, true);
  const mk = (o, m, ro) => { if (!o.pos.length) return; const me = new THREE.Mesh(geomFrom(o), m); me.renderOrder = ro; me.matrixAutoUpdate = false; grp.add(me); };
  for (const m of [roadMat, walkMat, lineMat, yelMat, dashMat]) { m.polygonOffset = true; }
  walkMat.polygonOffsetFactor = -1; roadMat.polygonOffsetFactor = -2; lineMat.polygonOffsetFactor = yelMat.polygonOffsetFactor = dashMat.polygonOffsetFactor = -4;
  mk(walk, walkMat, 1); mk(apron, walkMat, 1); mk(asphalt, roadMat, 2); mk(solid, lineMat, 3); mk(yellow, yelMat, 3); mk(dashed, dashMat, 3);
  { // arrow atlas: straight (left half) and left-turn (right half), white on transparent
    const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#fff';
    const shaft = (x) => g.fillRect(x - 7, 150, 14, 362);
    shaft(32); g.beginPath(); g.moveTo(32, 20); g.lineTo(58, 160); g.lineTo(6, 160); g.closePath(); g.fill();
    g.fillRect(89, 250, 14, 262); g.beginPath(); g.moveTo(103, 264); g.quadraticCurveTo(103, 170, 86, 150); g.lineTo(96, 140); g.quadraticCurveTo(117, 170, 117, 264); g.fill();
    g.beginPath(); g.moveTo(72, 108); g.lineTo(104, 120); g.lineTo(84, 160); g.closePath(); g.fill();
    const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
    const am = wornMaterial({ color: 0xa8a8a0, roughness: 0.6, alphaMap: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }, true);
    mk(arrows, am, 3);
  }
  return { grp, roadMat, walkMat };
}

// ---------- areas & ground ----------
// where the ground is hard-surfaced: the Yonge corridor is plazas, forecourts and parking around every
// non-house building and along the arterials; lawns stay only around houses and in OSM grass / parks
function pavedMask(roads, bl) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const k = S / (EXT * 2), P = (x, z) => [(x + EXT) * k, (z + EXT) * k];
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.fillStyle = g.strokeStyle = '#fff'; g.lineJoin = g.lineCap = 'round';
  const poly = (p, w) => { g.beginPath(); p.forEach((q, i) => { const [x, y] = P(q[0], q[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); if (w) { g.lineWidth = w * k; g.stroke(); } };
  for (const b of bl) if (!b.house && b.mh < 1) poly(b.p, b.H > 20 ? 26 : b.st === 7 ? 30 : 14);
  for (const r of roads) if (r.t === 'pri' || r.t === 'sec') { g.lineWidth = (r.w + 9) * k; g.beginPath(); r.p.forEach((q, i) => { const [x, y] = P(q[0], q[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  g.fillStyle = '#000';
  for (const line of A.split('\n')) { const f = line.split('|'); if (f[1] !== 'park' && f[1] !== 'gras' && f[1] !== 'pitc') continue; const p = dec(f[2]); if (p.length >= 3) poly(p, 0); }
  g.fillStyle = g.strokeStyle = '#fff'; poly(GAS.site, 5); poly([[18, 158], [31, 158], [32, 198], [18, 198]], 0); poly(PARK.site, 0); // no lawn around the pumps; the park lays its own
  /* what is grass, for bullets: 1 where nothing is paved (roads are asked separately) */
  const px = g.getImageData(0, 0, S, S).data, lawn = new Uint8Array(S * S); for (let i = 0; i < S * S; i++) lawn[i] = px[i * 4] < 128 ? 1 : 0;
  // soften the edges a little
  const c2 = document.createElement('canvas'); c2.width = c2.height = S; const g2 = c2.getContext('2d'); g2.filter = 'blur(1.5px)'; g2.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c2); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.flipY = false;
  return { tex: t, x0: -EXT, z0: -EXT, size: EXT * 2, lawnAt: (x, z) => { const i = Math.floor((x + EXT) * k), j = Math.floor((z + EXT) * k); return i >= 0 && j >= 0 && i < S && j < S && lawn[i + j * S] === 1; } };
}

// where wheels, water and drips have marked the ground (see WEAR in pbr.js): R wheel paths, G silt along kerbs, walls
// and parked cars, B oil dripped down the middle of each lane; about 0.4 m per pixel, softened
function wearMap(roads, bl, small) {
  const S = small ? 1024 : 2048, H = 400, cx = PLAY_C[0], cz = PLAY_C[1], k = S / (2 * H), c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.lineCap = 'butt'; g.lineJoin = 'round';
  const line = (p, off, w, col) => { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; const x = (q[0] - (b[1] - a[1]) / l * off - cx + H) * k, y = (q[1] + (b[0] - a[0]) / l * off - cz + H) * k; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); };
  for (const r of roads) {
    if (!r.w || r.t === 'ser') continue; const art = r.t === 'pri' || r.t === 'sec', n = Math.max(1, art || r.t === 'ter' ? (r.lanes || (r.oneway ? 2 : 4)) : 2), lw = r.w / n;
    for (let i = 0; i < n; i++) { const o = -r.w / 2 + (i + 0.5) * lw; for (const s of [-0.82, 0.82]) line(r.p, o + s, 0.62, art ? 'rgb(150,0,0)' : 'rgb(100,0,0)'); line(r.p, o, 0.6, art ? 'rgb(0,0,130)' : 'rgb(0,0,70)'); }
    for (const s of [-1, 1]) { line(r.p, s * (r.w / 2 - 0.3), 0.9, 'rgb(0,110,0)'); line(r.p, s * (r.w / 2 + 0.3), 1.6, 'rgb(0,60,0)'); }
  }
  g.strokeStyle = 'rgb(0,95,0)'; for (const b of bl) { if (b.mh > 1) continue; for (const w of [1.2, 3]) { g.lineWidth = w * k; g.beginPath(); b.p.forEach((q, i) => { const x = (q[0] - cx + H) * k, y = (q[1] - cz + H) * k; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.stroke(); } }
  const c2 = document.createElement('canvas'); c2.width = c2.height = S; const g2 = c2.getContext('2d'); g2.filter = 'blur(' + (small ? 0.4 : 0.8) + 'px)'; g2.drawImage(c, 0, 0);
  const t = new THREE.CanvasTexture(c2); t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4;
  WEAR.uTrk.value = t; WEAR.uTrkO.value.set(cx - H, cz - H, 2 * H);
}

// heights around the crossing for the reflections in puddles on phones (pbr.js cityRefl); same square as the wear map
function cityMap(bl, trees) {
  const S = 1024, [x0, z0, w] = WEAR.uTrkO.value.toArray(), k = S / w, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), v = h => Math.round(Math.min(1, h / 170) * 255); g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  const L = [...bl.map(b => ({ h: b.H, p: b.p, c: 70 + (b.id * 37) % 110 })), ...trees.map(t => ({ h: t.H, t }))].sort((a, b) => a.h - b.h);
  for (const o of L) { g.fillStyle = `rgb(${v(o.h)},${o.t ? 0 : o.c},${o.t ? 255 : 0})`; g.beginPath(); if (o.t) g.arc((o.t.x - x0) * k, (o.t.z - z0) * k, Math.max(1, (o.t.r || o.h * 0.25) * k), 0, 7); else o.p.forEach((q, i) => g[i ? 'lineTo' : 'moveTo']((q[0] - x0) * k, (q[1] - z0) * k)); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.NoColorSpace; WET.uCity.value = t;
}

function buildGround(tex, roadMat, mask) {
  const grp = new THREE.Group();
  const gmat = groundMaterial(mask);
  const g = new THREE.PlaneGeometry(2000, 2000); g.rotateX(-Math.PI / 2);
  const ground = new THREE.Mesh(g, gmat); ground.matrixAutoUpdate = false; grp.add(ground);
  const mats = {
    park: ribbonMaterial('grass', { color: 0xe6e6dc }),
    gras: ribbonMaterial('grass', { color: 0xf0f0e6 }),
    pitc: ribbonMaterial('grass', { color: 0xd6e6c8 }),
    lot: roadMat,
    play: new THREE.MeshStandardMaterial({ color: 0x4a3330, roughness: 0.6 }),
    wate: new THREE.MeshStandardMaterial({ color: 0x0b1014, roughness: 0.05, metalness: 0.2, envMapIntensity: 1.5 }),
    swim: new THREE.MeshStandardMaterial({ color: 0x0d2a33, roughness: 0.08, envMapIntensity: 1.4 }),
    sand: new THREE.MeshStandardMaterial({ color: 0x6b6050, roughness: 0.95 }),
  };
  const Y = { park: 0.004, gras: 0.006, pitc: 0.007, lot: 0.02, play: 0.008, wate: 0.009, swim: 0.009, sand: 0.008 };
  const byKind = {};
  for (const line of [...A.split('\n'), GAS.site]) { // the gas station's forecourt is asphalt from the pavement to the walls
    const f = line === GAS.site ? null : line.split('|'); const k = f ? f[1] : 'lot'; const p = f ? dec(f[2]) : line; if (p.length < 3 || !mats[k] || p.every(q => onPark(q[0], q[1]))) continue;
    const tri = THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), []);
    const o = byKind[k] || (byKind[k] = { pos: [], uv: [] });
    for (const t of tri) { const a = p[t[0]], b = p[t[1]], c = p[t[2]]; const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); for (const q of (cr < 0 ? [a, b, c] : [a, c, b])) { o.pos.push(q[0], Y[k], q[1]); o.uv.push(q[0] / 7, q[1] / 7); } }
  }
  for (const k in byKind) { const m = new THREE.Mesh(geomFrom(byKind[k]), mats[k]); m.matrixAutoUpdate = false; if (k === 'lot') { m.renderOrder = 1; } grp.add(m); }
  return grp;
}

// ---------- props ----------
const placeRng = rng(4242);
function placeAlong(roads, step, offsetFn, filter, cb) {
  for (const r of roads) {
    if (!filter(r)) continue; let acc = step * 0.5 * placeRng(); /* seeded: the same layout every load */
    for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1]; const dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz); if (L < 0.1) continue;
      const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
      while (acc < L) { const x = a[0] + ux * acc, z = a[1] + uz * acc; cb(x, z, nx, nz, ux, uz, r, offsetFn(r)); acc += step; }
      acc -= L;
    }
  }
}

export function buildWorld(scene, tex, quality) {
  const col = new Collision();
  const roads = parseRoads();
  const before = new Set(scene.children); // sky and lamps: not ours to cut up
  const { grp: rg, roadMat, walkMat } = buildRoads(roads, tex); scene.add(rg);
  const culler = quality.small ? new InstanceCuller() : null; // phones: only what the camera sees
  const city = buildCity(roads, col, quality.small); scene.add(city.grp); if (culler) city.facade.useCuller(culler);
  const bl = city.list, bmat = city.mat;
  wearMap(roads, bl, quality.small);
  const paved = pavedMask(roads, bl), ground = buildGround(tex, roadMat, paved); scene.add(ground);
  const r = rng(2024);

  // road proximity grid (to keep props/cars sensible)
  const roadNear = new Uint8Array(GN * GN);
  for (const rd of roads) { if (rd.t === 'ser') continue; for (let i = 0; i < rd.p.length - 1; i++) { const a = rd.p[i], b = rd.p[i + 1]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let s = 0; s <= L; s += 1) { const x = a[0] + (b[0] - a[0]) * s / L, z = a[1] + (b[1] - a[1]) * s / L; const rad = rd.w / 2 + 0.5; for (let ox = -rad; ox <= rad; ox += CELL) for (let oz = -rad; oz <= rad; oz += CELL) { const ix = Math.floor((x + ox + EXT) / CELL), iz = Math.floor((z + oz + EXT) / CELL); if (ix >= 0 && iz >= 0 && ix < GN && iz < GN && ox * ox + oz * oz <= rad * rad) roadNear[ix + iz * GN] = 1; } } } }
  const onRoad = (x, z) => { const ix = Math.floor((x + EXT) / CELL), iz = Math.floor((z + EXT) / CELL); return ix >= 0 && iz >= 0 && ix < GN && iz < GN && roadNear[ix + iz * GN] === 1; };

  // ---- street lamps ----
  const lamps = [];
  const near = (arr, x, z, d) => arr.some(l => (l.x - x) ** 2 + (l.z - z) ** 2 < d * d);
  placeAlong(roads, 30, rd => rd.w / 2 + (rd.t === 'res' ? 1.2 : 1.6), rd => ['pri', 'sec'].includes(rd.t), (x, z, nx, nz, ux, uz, rd, off) => {
    const side = lamps.length % 2 ? 1 : -1;
    const lx = x + nx * off * side, lz = z + nz * off * side;
    if (Math.hypot(lx - PLAY_C[0], lz - PLAY_C[1]) > PLAY_R + 60) return;
    if (col.isBlocked(lx, lz) || onRoad(lx, lz) || near(lamps, lx, lz, 13)) return;
    lamps.push({ x: lx, z: lz, ax: -nx * side, az: -nz * side, on: r() > 0.13, flick: r() < 0.06 });
  });
  // lamps on real utility poles (Toronto side streets light from hydro poles) + real OSM lamp posts
  const XD = parseX();
  for (const [x, z] of XD.p) {
    if (Math.hypot(x - PLAY_C[0], z - PLAY_C[1]) > PLAY_R + 60 || r() < 0.35) continue;
    const nr = nearestRoad(roads, x, z, ['res', 'ter', 'unc', 'sec', 'pri']); if (!nr.dir || nr.d > 12) continue;
    let ax = nr.foot[0] - x, az = nr.foot[1] - z; const L = Math.hypot(ax, az) || 1; ax /= L; az /= L;
    if (near(lamps, x, z, 18)) continue;
    lamps.push({ x, z, ax, az, on: r() > 0.15, flick: r() < 0.06, wood: true });
  }
  for (const [x, z] of XD.K) { const nr = nearestRoad(roads, x, z); let ax = 1, az = 0; if (nr.foot) { ax = nr.foot[0] - x; az = nr.foot[1] - z; const L = Math.hypot(ax, az) || 1; ax /= L; az /= L; } if (!near(lamps, x, z, 4)) lamps.push({ x, z, ax, az, on: r() > 0.1, flick: false }); }
  const headG = LAMP_LENS(); // the pole itself is a Kit (props.js); only the lens is lit / unlit / flickering
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9a9fa3, roughness: 0.5, metalness: 0.75 }); // galvanised steel, as on Toronto arterials
  const headOn = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xffd49a, emissiveIntensity: 3.5 });
  const headOff = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 });
  const onL = lamps.filter(l => l.on && !l.flick), offL = lamps.filter(l => !l.on), fl = lamps.filter(l => l.flick);
  const heads = new THREE.InstancedMesh(headG, headOn, onL.length), headsOff = new THREE.InstancedMesh(headG, headOff, offL.length), headsFl = new THREE.InstancedMesh(headG, headOn.clone(), Math.max(1, fl.length));
  const poolG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ map: tex.pool, color: 0xffd9a8, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8 });
  const pools = new THREE.InstancedMesh(poolG, poolMat, onL.length + fl.length);
  const poolFlMat = poolMat.clone(); const poolsFl = new THREE.InstancedMesh(poolG, poolFlMat, Math.max(1, fl.length));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s1 = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
  let ih = 0, io = 0, ifl = 0, ip = 0;
  lamps.forEach((l, i) => {
    e.set(0, Math.atan2(l.ax, l.az), 0); q.setFromEuler(e); m4.compose(v.set(l.x, 0, l.z), q, s1);
    l.hx = l.x + l.ax * 1.75; l.hz = l.z + l.az * 1.75;
    if (l.flick) { headsFl.setMatrixAt(ifl, m4); m4.compose(v.set(l.hx + l.ax * 1.5, 0.07, l.hz + l.az * 1.5), q, new THREE.Vector3(16, 1, 16)); poolsFl.setMatrixAt(ifl++, m4); }
    else if (l.on) { heads.setMatrixAt(ih++, m4); m4.compose(v.set(l.hx + l.ax * 1.5, 0.07, l.hz + l.az * 1.5), q, new THREE.Vector3(17, 1, 17)); pools.setMatrixAt(ip++, m4); }
    else headsOff.setMatrixAt(io++, m4);
  });
  pools.count = ip;
  for (const m of [heads, headsOff, headsFl, pools, poolsFl]) { m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; scene.add(m); }
  scene.add(lampKit().instanced(lamps.map(l => [l.x, l.z, Math.atan2(l.ax, l.az)]), 'lampPoles'));
  for (const l of lamps) col.addPoly([[l.x - 0.15, l.z - 0.15], [l.x + 0.15, l.z - 0.15], [l.x + 0.15, l.z + 0.15], [l.x - 0.15, l.z + 0.15]], false, 99, MAT.METAL);


  // ---- traffic signals ----
  const sigs = N.split('\n').map(l => l.split('|')).filter(f => f[0] === 'traf').map(f => [+f[1] / 2, +f[2] / 2]);
  const sigPole = [], sigLamp = [], sigNames = [];
  const streetLabel = n => n.toUpperCase().replace(/\bSTREET\b/, 'ST').replace(/\bAVENUE\b/, 'AVE').replace(/\bDRIVE\b/, 'DR').replace(/\bROAD\b/, 'RD').replace(/\bBOULEVARD\b/, 'BLVD').replace(/\bCRESCENT\b/, 'CRES').replace(/\bEAST$/, 'E').replace(/\bWEST$/, 'W');
  for (const [x, z] of sigs) {
    // nudge to roadside if on road
    let px = x, pz = z; for (let k = 0; k < 12 && onRoad(px, pz); k++) { px += (r() - 0.5) * 6; pz += (r() - 0.5) * 6; }
    const ang = Math.atan2(x - px || 0.01, z - pz || 0.01);
    sigPole.push([px, pz, ang]); // pole, arm and heads are a Kit (props.js), instanced below
    for (const g of SIGNAL_LENSES()) { g.rotateY(ang); g.translate(px, 0, pz); sigLamp.push(g.toNonIndexed()); }
    col.addPoly([[px - 0.2, pz - 0.2], [px + 0.2, pz - 0.2], [px + 0.2, pz + 0.2], [px - 0.2, pz + 0.2]], false, 99, MAT.METAL);
    // Toronto street-name blade on the mast arm, naming the street the arm reaches over
    const tip = [px + Math.sin(ang) * 4.5, pz + Math.cos(ang) * 4.5];
    const nr = nearestRoad(roads, tip[0], tip[1], ['pri', 'sec', 'ter', 'res']);
    if (nr.road && nr.road.name && nr.d < 14) sigNames.push({ px, pz, ang, name: streetLabel(nr.road.name) });
  }
  if (sigNames.length) {
    const names = [...new Set(sigNames.map(sn => sn.name))].slice(0, 16); const RH = 64, CW = 512;
    const cv = document.createElement('canvas'); cv.width = CW; cv.height = RH * 16; const g = cv.getContext('2d');
    names.forEach((nm, i) => {
      const y = i * RH; g.fillStyle = '#1d4f9e'; g.fillRect(0, y, CW, RH); g.strokeStyle = '#f4f4f4'; g.lineWidth = 4; g.strokeRect(5, y + 5, CW - 10, RH - 10);
      g.fillStyle = '#ffffff'; g.font = 'bold 38px "Helvetica Neue", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, CW / 2, y + RH / 2 + 1, CW - 40);
    });
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
    const parts = [];
    for (const sn of sigNames) {
      const i = names.indexOf(sn.name); if (i < 0) continue; const v0 = 1 - (i + 1) / 16, v1 = 1 - i / 16;
      for (const side of [1, -1]) {
        const pg = new THREE.PlaneGeometry(1.55, 0.3); const uv = pg.attributes.uv; for (let k = 0; k < 4; k++) uv.setY(k, uv.getY(k) > 0.5 ? v1 : v0);
        pg.rotateY(side * Math.PI / 2).translate(side * 0.07, 6.25, 1.6).rotateY(sn.ang).translate(sn.px, 0, sn.pz); parts.push(pg.toNonIndexed());
      }
    }
    if (parts.length) { const m = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.5, emissive: 0xffffff, emissiveMap: tx, emissiveIntensity: 0.12 })); scene.add(m); }
  }
  const signalMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2010, emissiveIntensity: 5 });
  if (sigPole.length) { scene.add(signalKit().instanced(sigPole, 'signals')); scene.add(new THREE.Mesh(mergeGeometries(sigLamp), signalMat)); } /* Toronto's yellow 3-section heads; only the red lens is lit */

  // ---- landmarks seen in Street View at the corner: the lit billboard over the south-east corner shops, and the
  // keep-right sign + yellow/black hazard marker on the noses of the Yonge medians ----
  {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 360; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 1024, 0); gr.addColorStop(0, '#0f2a4a'); gr.addColorStop(1, '#1b5d8c'); g.fillStyle = gr; g.fillRect(0, 0, 1024, 360);
    g.fillStyle = '#f6d36b'; g.fillRect(0, 290, 1024, 70); g.fillStyle = '#ffffff'; g.font = 'bold 92px "Helvetica Neue", Arial, sans-serif'; g.fillText('NORTH YORK', 40, 120);
    g.font = '58px "Helvetica Neue", Arial, sans-serif'; g.fillText('Condos at Yonge & Finch', 44, 210); g.fillStyle = '#12324f'; g.font = 'bold 44px Arial, sans-serif'; g.fillText('FROM THE LOW $400s  ·  핀치 분양', 40, 342);
    const bt = new THREE.CanvasTexture(cv); bt.colorSpace = THREE.SRGBColorSpace; bt.anisotropy = 4;
    const bx = 34, bz = 104, face = Math.atan2(XING[0] - bx, XING[1] - bz);
    const frame = mergeGeometries([new THREE.BoxGeometry(0.3, 13, 0.3).translate(-3, 6.5, -0.4), new THREE.BoxGeometry(0.3, 13, 0.3).translate(3, 6.5, -0.4), new THREE.BoxGeometry(10.6, 4.0, 0.25).translate(0, 11.2, -0.25), new THREE.BoxGeometry(10.6, 0.12, 0.9).translate(0, 9.1, 0.3)].map(q => q.toNonIndexed()));
    frame.rotateY(face).translate(bx, 0, bz); scene.add(new THREE.Mesh(frame, poleMat));
    const board = new THREE.PlaneGeometry(10, 3.5).translate(0, 11.2, -0.1).rotateY(face).translate(bx, 0, bz);
    scene.add(new THREE.Mesh(board, new THREE.MeshStandardMaterial({ map: bt, emissiveMap: bt, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.6 })));
    col.addPoly([[bx - 0.5, bz - 0.5], [bx + 0.5, bz - 0.5], [bx + 0.5, bz + 0.5], [bx - 0.5, bz + 0.5]], false, 99, MAT.METAL);
    const kc = document.createElement('canvas'); kc.width = 128; kc.height = 256; const k = kc.getContext('2d');
    k.fillStyle = '#d2d2cc'; k.fillRect(0, 0, 128, 150); k.strokeStyle = '#111'; k.lineWidth = 5; k.strokeRect(6, 6, 116, 138);
    k.fillStyle = '#111'; k.beginPath(); k.moveTo(48, 120); k.bezierCurveTo(48, 80, 82, 82, 82, 48); k.lineTo(70, 48); k.lineTo(90, 22); k.lineTo(108, 48); k.lineTo(96, 48); k.bezierCurveTo(96, 92, 62, 92, 62, 120); k.closePath(); k.fill();
    k.fillRect(20, 60, 22, 60); // the median island symbol
    for (let i = 0; i < 6; i++) { k.fillStyle = i % 2 ? '#111' : '#f2c400'; k.beginPath(); k.moveTo(0, 156 + i * 18); k.lineTo(128, 156 + i * 18 - 40); k.lineTo(128, 174 + i * 18 - 40); k.lineTo(0, 174 + i * 18); k.fill(); }
    k.clearRect(0, 150, 128, 6);
    const kt = new THREE.CanvasTexture(kc); kt.colorSpace = THREE.SRGBColorSpace;
    const kparts = [], kpost = [];
    for (const [x, z, a] of [[-3.4, 85, Math.PI], [3.2, 101, 0]]) {
      kpost.push(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6).translate(x, 1.2, z).toNonIndexed());
      const pg = new THREE.PlaneGeometry(0.62, 1.24).translate(0, 1.55, 0.06).rotateY(a).translate(x, 0, z); kparts.push(pg.toNonIndexed());
      col.addPoly([[x - 0.15, z - 0.15], [x + 0.15, z - 0.15], [x + 0.15, z + 0.15], [x - 0.15, z + 0.15]], false, 99, MAT.METAL);
    }
    scene.add(new THREE.Mesh(mergeGeometries(kpost), poleMat));
    scene.add(new THREE.Mesh(mergeGeometries(kparts), new THREE.MeshStandardMaterial({ map: kt, roughness: 0.55, side: THREE.DoubleSide })));
  }

  // ---- cars ----
  const cars = []; // the GTA's real mix: mostly white, silver, grey and black, a few blue and red
  const carColors = ['#e8e8e6', '#dcdcda', '#f2f2f0', '#b8bcc0', '#a7abb0', '#8a8f96', '#6b6e72', '#4a4d52', '#1b1c1e', '#141516', '#1d2a44', '#7a1515', '#2e3d55', '#c9c2b2'];
  const tryCar = (x, z, ang) => { if (Math.hypot(x - PLAY_C[0], z - PLAY_C[1]) > PLAY_R - 10) return; if (cars.some(c => Math.hypot(c.x - x, c.z - z) < 6.5)) return; if (col.isBlocked(x, z) || Math.hypot(x - START[0], z - START[1]) < 9) return; cars.push({ x, z, a: ang, c: carColors[Math.floor(r() * carColors.length)], burn: false, haz: r() < 0.22 }); };
  placeAlong(roads, 22, rd => rd.w, rd => ['pri', 'sec', 'ter', 'res'].includes(rd.t), (x, z, nx, nz, ux, uz, rd) => {
    const dens = rd.t === 'pri' ? 0.55 : rd.t === 'sec' ? 0.45 : 0.18; if (r() > dens) return;
    const lanes = rd.lanes || 2; const lw = rd.w / lanes; const li = Math.floor(r() * lanes); const off = -rd.w / 2 + lw * (li + 0.5);
    let ang = Math.atan2(ux, uz) + (r() < 0.5 ? 0 : Math.PI); if (r() < 0.25) ang += (r() - 0.5) * 2.2; else ang += (r() - 0.5) * 0.25;
    tryCar(x + nx * off, z + nz * off, ang);
  });
  // surface parking lots (OSM amenity=parking) filled like the Apple Maps imagery: double-loaded rows of
  // 2.7 m x 5.4 m stalls facing each other across 7 m aisles, about two thirds occupied
  {
    let parked = 0;
    for (const line of A.split('\n')) {
      const f = line.split('|'); if (f[1] !== 'lot') continue; const p = dec(f[2]); if (p.length < 3) continue;
      if (!p.some(q => Math.hypot(q[0] - PLAY_C[0], q[1] - PLAY_C[1]) < PLAY_R)) continue;
      let best = 0, ux = 1, uz = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; ux = (b[0] - a[0]) / L; uz = (b[1] - a[1]) / L; } }
      const vx = -uz, vz = ux; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const q of p) { const u = q[0] * ux + q[1] * uz, w = q[0] * vx + q[1] * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, w); v1 = Math.max(v1, w); }
      for (let w = v0 + 3.2; w < v1 - 2.7; w += 17.8) for (const row of [0, 1]) {
        const wc = w + row * 5.4; const ang0 = Math.atan2(vx, vz) + (row ? 0 : Math.PI);
        for (let u = u0 + 2; u < u1 - 1.5; u += 2.7) {
          const x = ux * u + vx * wc, z = uz * u + vz * wc;
          if (!pip(x, z, p) || r() > 0.66 || parked > 420) continue;
          if (Math.hypot(x - PLAY_C[0], z - PLAY_C[1]) > PLAY_R - 10 || col.isBlocked(x, z) || onRoad(x, z)) continue;
          cars.push({ x, z, a: ang0 + (r() - 0.5) * 0.06, c: carColors[Math.floor(r() * carColors.length)], burn: false, haz: false }); parked++;
        }
      }
    }
  }
  // a pile-up at the intersection
  for (let i = 0; i < 6; i++) tryCar(XING[0] + (r() - 0.5) * 26, XING[1] + (r() - 0.5) * 26, r() * Math.PI * 2);
  const bysd = cars.slice().sort((a, b) => Math.hypot(a.x - XING[0], a.z - XING[1]) - Math.hypot(b.x - XING[0], b.z - XING[1]));
  for (let i = 0; i < Math.min(4, bysd.length); i += 1) if (i !== 1) bysd[i].burn = true;
  const solid = c => { const K = CARS[c.kind], ca = Math.cos(c.a), sa = Math.sin(c.a), hw = K.wid / 2 + 0.05, hl = K.len / 2, corner = (dx, dz) => [c.x + dx * ca + dz * sa, c.z - dx * sa + dz * ca]; col.addPoly([corner(-hw, -hl), corner(hw, -hl), corner(hw, hl), corner(-hw, hl)], true, K.ht, MAT.CAR); };
  for (const c of cars) {
    c.kind = pickKind(r()); c.dirt = r(); if (c.burn) c.tilt = [(r() - 0.5) * 0.04, (r() - 0.5) * 0.06]; // wrecks sit a little crooked
    solid(c);
  }
  GAS_CARS.forEach((g, i) => { const c = { ...gasCar(g), c: carColors[(i * 3 + 1) % carColors.length], burn: false, haz: false, dirt: 0.3 + i * 0.2 }; cars.push(c); solid(c); });
  const fleet = buildCars(scene, cars, '', quality.small); fleet.update(START[0], START[1]);
  const sees = culler ? (x, y, z, d) => culler.sees(x, y, z, d) : null, follow = (px, pz) => { fleet.update(px, pz, culler ? 24 : 45, sees); wood.update(px, pz); };
  const updateLOD = (px, pz, near) => { city.facade.update(px, pz, near); follow(px, pz); };
  const fires = cars.filter(c => c.burn).map(c => ({ x: c.x, z: c.z }));

  // ---- trees: city inventory + OSM for trunks and species, lidar for the true size and for every private tree ----
  const cityT = [], inPlay = t => Math.hypot(t.x - PLAY_C[0], t.z - PLAY_C[1]) < PLAY_R + 80;
  for (const t of cityTrees(col, onRoad, r)) if (!onRoad(t[0], t[1])) cityT.push({ x: t[0], z: t[1], H: 4 + Math.min(12, t[2] / 4), ev: !!t[3] });
  for (const f of N.split('\n').map(l => l.split('|')).filter(f => f[0] === 'tree')) { const x = +f[1] / 2, z = +f[2] / 2; if (!cityT.some(t => (t.x - x) ** 2 + (t.z - z) ** 2 < 4)) cityT.push({ x, z, H: 8, ev: false }); }
  const trees = mergeTrees(cityT, lidarTrees()).filter(t => onPark(t.x, t.z) || (!noTrees(t.x, t.z) && !onGasLot(t.x, t.z) && !onRoad(t.x, t.z) && !col.isBlocked(t.x, t.z)));
  for (const t of trees) if (onPark(t.x, t.z)) { t.r = Math.min(2.7, Math.max(2.1, t.r)); t.H = Math.min(9.4, Math.max(7.6, t.H)); t.ev = false; t.slim = 0.55; } /* honey locusts and birches on thin trunks; the lidar merged their crowns */
  cityMap(bl, trees);
  const wood = buildTrees(scene, trees, [...city.hedges, ...GAS_HEDGE.map(([x, z]) => [x, z, Math.atan2(GAS.dir[0], GAS.dir[1]), 1.25])].filter(h => !onRoad(h[0], h[1]) && !col.isBlocked(h[0], h[1])), SUN, quality.tree || (culler ? 34 : 48), culler, parkShrubs(quality.small));
  for (const t of trees) if (inPlay(t)) col.addPoly([[t.x - 0.25, t.z - 0.25], [t.x + 0.25, t.z - 0.25], [t.x + 0.25, t.z + 0.25], [t.x - 0.25, t.z + 0.25]], false, 99, MAT.WOOD);

  // ---- street furniture from OSM: sidewalks, crossings, fences, canopies, poles & wires, hydro towers, hydrants, signs ----
  addStreetscape(scene, { small: quality.small, col, roads, onRoad, rng: r, X: XD, walkMat, PLAY_C, PLAY_R });
  buildPark(scene, col, quality.small); // Olive Square, between the corner shops and the gas station
  scene.add(buildGasStation(col, quality.small)); // 5571 Yonge St (OSM), south-east of the intersection
  const clutter = placeClutter(scene, { col, onRoad, rng: r, near: [XING[0], XING[1] + 10, 140] }); // Poly Haven scans (CC0) against walls / at the curb

  // ---- boundary: concrete barriers + tape on roads crossing the ring ----
  const barr = [];
  for (const rd of roads) { if (rd.t === 'ser') continue; for (let i = 0; i < rd.p.length - 1; i++) { const a = rd.p[i], b = rd.p[i + 1]; const da = Math.hypot(a[0] - PLAY_C[0], a[1] - PLAY_C[1]) - PLAY_R, db = Math.hypot(b[0] - PLAY_C[0], b[1] - PLAY_C[1]) - PLAY_R; if (da * db < 0) { const t = da / (da - db); const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; const ang = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2; const n = Math.ceil((rd.w + 4) / 2.2); for (let k = 0; k < n; k++) { const o = -((n - 1) * 2.2) / 2 + k * 2.2; barr.push([x + Math.sin(ang) * o, z + Math.cos(ang) * o, ang + (r() - 0.5) * 0.3]); } } } }
  const barG = mergeGeometries([new THREE.BoxGeometry(2.0, 0.35, 0.7).translate(0, 0.17, 0), new THREE.BoxGeometry(2.0, 0.55, 0.3).translate(0, 0.62, 0)].map(g => g.toNonIndexed()));
  const barMat = new THREE.MeshStandardMaterial({ color: 0x8a877e, roughness: 0.9 });
  const barI = new THREE.InstancedMesh(barG, barMat, Math.max(1, barr.length));
  barr.forEach((b, i) => { e.set(0, b[2], 0); q.setFromEuler(e); m4.compose(v.set(b[0], 0, b[1]), q, s1); barI.setMatrixAt(i, m4); });
  barI.instanceMatrix.needsUpdate = true; scene.add(barI);
  const flareG = new THREE.SphereGeometry(0.06, 6, 4); const flareMat = new THREE.MeshBasicMaterial({ color: 0xff2a10 });
  const flares = new THREE.InstancedMesh(flareG, flareMat, Math.max(1, barr.length)); barr.forEach((b, i) => { m4.makeTranslation(b[0], 0.95, b[1]); flares.setMatrixAt(i, m4); }); flares.instanceMatrix.needsUpdate = true; scene.add(flares);

  // ---- minimap image ----
  const MM = 1024, mmS = MM / (EXT * 2); const mm = document.createElement('canvas'); mm.width = mm.height = MM; const g = mm.getContext('2d');
  g.fillStyle = '#0d1012'; g.fillRect(0, 0, MM, MM); const T = (x, z) => [(x + EXT) * mmS, (z + EXT) * mmS];
  for (const line of A.split('\n')) { const f = line.split('|'); const p = dec(f[2]); g.fillStyle = { park: '#1a2a1c', gras: '#16231a', pitc: '#1d311f', lot: '#1d2024' }[f[1]] || '#14181b'; g.beginPath(); p.forEach((q2, i) => { const [a, b] = T(q2[0], q2[1]); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.fill(); }
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (const rd of roads) { g.strokeStyle = rd.t === 'pri' ? '#9a9a90' : rd.t === 'sec' ? '#808078' : rd.t === 'ser' ? '#3a3d40' : '#5d5f60'; g.lineWidth = Math.max(1, rd.w * mmS); g.beginPath(); rd.p.forEach((q2, i) => { const [a, b] = T(q2[0], q2[1]); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); }
  for (const b of bl) { g.fillStyle = b.H > 20 ? '#4a4f56' : '#383c42'; g.beginPath(); b.p.forEach((q2, i) => { const [a, bb] = T(q2[0], q2[1]); i ? g.lineTo(a, bb) : g.moveTo(a, bb); }); g.fill(); }
  g.strokeStyle = 'rgba(255,60,40,0.7)'; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath(); const [cx, cz] = T(PLAY_C[0], PLAY_C[1]); g.arc(cx, cz, PLAY_R * mmS, 0, Math.PI * 2); g.stroke();

  // named segments for location HUD
  const named = []; for (const rd of roads) if (rd.name && rd.name !== 'Finch Bus Terminal') for (let i = 0; i < rd.p.length - 1; i++) named.push([rd.p[i][0], rd.p[i][1], rd.p[i + 1][0], rd.p[i + 1][1], rd.name]);

  const stats = { clutter: clutter.count, buildings: bl.length, heights: bl.stats, trees: wood.count, detail: city.detail };
  // everything instanced that is left: small things disappear in the distance, poles and slabs do not
  const FAR = { clutter: 60, hydrants: 90, furniture: 90, storefronts: 160, utilityPoles: 150, lampPoles: 170, shelters: 130, signals: 170, barriers: 130, balcRail: 130 }, far = n => FAR[n] || 1e6, W = { loads: 0, cullView: null, sees, culler };
  if (culler) {
    const parts = slim(scene.children.filter(o => !before.has(o)));
    culler.addAll(scene, far); clutter.ready.then(() => { culler.addAll(scene, far); W.loads++; }); fleet.ready.then(() => { W.loads++; });
    W.cullView = (camera, ring) => { parts.show(camera.position.x, camera.position.z); culler.look(camera, ring); follow(camera.position.x, camera.position.z); return culler.pack(); };
  }
  return Object.assign(W, { height: parkHeight, groundHit: parkHit, stats, col, lamps, fires, bmat, signalMat, carsReady: fleet.ready, headsFl, poolFlMat, minimap: mm, mmS, named, cars, roads, onRoad, updateLOD, panes: city.panes,
    softAt: (x, z) => (onPark(x, z) ? parkHeight(x, z) > 0.01 : !onRoad(x, z) && !onGasLot(x, z) && paved.lawnAt(x, z)) }); // softAt: soil or grass underfoot
}

