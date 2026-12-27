// Olive Square, 5575 Yonge St: the small park between the corner shops and the gas station, as it stands today.
// Walls, benches, fence and tree rows are where OpenStreetMap has them; sizes, paving and planting were measured from Apple
// Look Around. The plaque and tributes there remember real people and are left out on purpose (D-42).
// Everything is described in the park's own frame: e = metres away from Yonge Street, s = metres along it to the south,
// origin on the inner row of trees. The dark paving bands run along e, one every 6.2 m.
import * as THREE from 'three';
import { Kit, chamferBox, lathe, tube } from './kit.js';
import { kitMaterial } from './surf.js';
import { ribbonMaterial, plazaMaterial } from './pbr.js';
import { sweep, outline, lid } from './gas.js';
import { SANS } from './signkit.js';
import { MAT } from './combat.js';

const O = [23.7, 134], ANG = 0.1658, C = Math.cos(ANG), S = Math.sin(ANG), UP = [Math.PI / 2, 0, 0];
export const parkWorld = (e, s) => [O[0] + e * C + s * S, O[1] - e * S + s * C]; // park metres -> world
export const parkLocal = (x, z) => [(x - O[0]) * C - (z - O[1]) * S, (x - O[0]) * S + (z - O[1]) * C];
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };

export const BANDS = { first: 4.4, step: 6.2, list: [-14.2, -8, -1.8, 4.4, 10.6, 16.8, 23] };
// from the kerb to the lane behind, from the corner shops to the gas station's fence
export const PLAZA = [[-6.0, -17.3], [1.2, -17.4], [16.8, -19.3], [23.3, -21.9], [28.6, -22.4], [28.7, 26.4], [-0.5, 28.7], [-7.4, 28.9], [-7.2, 18], [-6.6, 0]];
export const PARK = { site: PLAZA.map(p => parkWorld(...p)), c: parkWorld(11, 3) };
export const onPark = (x, z) => inside(x, z, PARK.site);
export const PARK_FENCE = [[28, 162.5], [58, 155]]; // OSM's fence to the gas station, a dark picket fence here
export const isParkFence = (a, b) => Math.hypot(a[0] - PARK_FENCE[0][0], a[1] - PARK_FENCE[0][1]) + Math.hypot(b[0] - PARK_FENCE[1][0], b[1] - PARK_FENCE[1][1]) < 1;

// raised planters: the inner row is square, the kerb-side row long, with gaps where the bands meet the road
const ROW = [-15.8, -9.6, -3.6, 2, 8.1, 14.2, 20.3], KERB = [[-13, -9], [-6, 2.8], [6.5, 14.9], [18.4, 20.7]], KE = -5.55;
const PLANTERS = [...ROW.slice(1).map(s => [0, s, 2.2, 2.3]), [0, -15.6, 2.2, 2.3], ...KERB.map(([a, b]) => [KE, (a + b) / 2, 1.7, b - a])];
// planting beds behind the benches; the edge follows the arc of benches and trees
const BEDS = [
  [[3, -14.9], [6.4, -14.8], [9.6, -14.7], [13, -13.7], [15.9, -12.5], [17.6, -10.7], [19.4, -9.2], [21.3, -7.2], [23.2, -4.4], [28.3, -3.6], [28.3, -22], [23.2, -21.4], [16.7, -18.9], [3, -17.3]],
  [[3.7, 27.9], [28.3, 26], [28.3, 11.4], [20.8, 11.4], [18.9, 13.6], [17.3, 15.6], [15, 17.9], [13.5, 19.3], [11.1, 20.7], [8.6, 21.7], [3.7, 21.8]],
];
const RING = [[6.5, -13.1], [12.5, -12.1], [16.1, -9.5], [19.6, -6.3], [21.4, -2], [22.2, 2.2], [21, 6.6], [18.3, 10.7], [16.1, 14.4], [12.5, 17.8], [8.1, 20.1]]; // trees standing in the paving
export const PARK_BENCHES = [[9.6, -13.1], [14.9, -11.2], [17.9, -8.2], [17.5, 12.5], [13.8, 16.5], [10.3, 19]]; // OSM; picnic tables in reality

// ---- the lawn: a low mound held by the name wall on the street side, sloping down to the paving on the others ----
const WALL = [[3.35, -6], [5.25, 9.5]], WL = Math.hypot(1.9, 15.5), WX = [1.9 / WL, 15.5 / WL]; // OSM way, unit vector along it
const wallAt = (t, off = 0) => [WALL[0][0] + WX[0] * t + WX[1] * off, WALL[0][1] + WX[1] * t - WX[0] * off]; // t along the wall, off behind it
const MID = 8.0, HALF = 8.1, DEEP = 11.9, TOP = 1.27, EXP = 2.3;
function mound(e, s) {
  const dx = e - WALL[0][0], dz = s - WALL[0][1], t = dx * WX[0] + dz * WX[1], d = dx * WX[1] - dz * WX[0]; if (d < 0) return 0;
  const q = (Math.abs((t - MID) / HALF) ** EXP + (d / DEEP) ** EXP) ** (1 / EXP), k = Math.min(1, Math.max(0, (q - 0.1) / 0.9)); return q >= 1 ? 0 : TOP * (1 - k * k * (3 - 2 * k));
}
// height of the ground at a world position: the lawn can be walked over, planters are a step up
export function parkHeight(x, z) {
  if ((x - PARK.c[0]) ** 2 + (z - PARK.c[1]) ** 2 > 1100) return 0; const [e, s] = parkLocal(x, z), h = mound(e, s); if (h > 0) return h;
  for (const [pe, ps, w, l] of PLANTERS) if (Math.abs(e - pe) < w / 2 && Math.abs(s - ps) < l / 2) return 0.2;
  for (const b of BEDS) if (inside(e, s, b)) return 0.14;
  return 0;
}
// where a shot fired downwards meets the lawn, or maxT
export function parkHit(o, d, maxT) {
  const hl = Math.hypot(d.x, d.z), cx = PARK.c[0] - o.x, cz = PARK.c[1] - o.z, mid = hl > 1e-4 ? (cx * d.x + cz * d.z) / hl : 0; if (hl < 1e-4 || cx * cx + cz * cz - mid * mid > 400) return maxT;
  for (let l = Math.max(0, mid - 20), end = Math.min(maxT * hl, mid + 20), last = l; l < end; last = l, l += 0.4) { const t = l / hl, y = o.y + d.y * t; if (y < 1.4 && y < parkHeight(o.x + d.x * t, o.z + d.z * t)) return (last + 0.2) / hl; }
  return maxT;
}

// ---- planting, drawn by trees.js: [x, z, y, width, height, turn, colour] ----
export function parkShrubs(small) {
  let a = 77; const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; }, out = [], add = (e, s, y, w, h, c) => { const [x, z] = parkWorld(e, s); out.push([x, z, y, w, h, r() * 6.28, c[Math.floor(r() * c.length)]]); };
  const low = ['#7f9a4a', '#6d8a42', '#8aa052'], street = ['#8c9a48', '#7d9145', '#94984e'], bed = ['#7a5140', '#6b4a3c', '#865a42', '#6f7d44', '#5f7440', '#8a6a44'];
  for (const [e, s, w, l] of PLANTERS) { const big = e < -3, step = big ? 0.8 : 0.72; for (let i = -w / 2 + 0.42; i <= w / 2 - 0.36; i += step) for (let j = -l / 2 + 0.42; j <= l / 2 - 0.36; j += step) if (Math.hypot(i, j) > 0.25) add(e + i + (r() - 0.5) * 0.2, s + j + (r() - 0.5) * 0.2, 0.17, big ? 1.0 : 0.85, (big ? 0.5 : 0.34) * (0.75 + r() * 0.6), big ? street : low); }
  const g = small ? 1.5 : 1.15; for (const b of BEDS) for (let e = 3; e < 28.5; e += g) for (let s = -22; s < 28; s += g) { const x = e + (r() - 0.5) * 0.7, z = s + (r() - 0.5) * 0.7; if (!inside(x, z, b) || !inside(x + 0.6, z + 0.6, b) || !inside(x - 0.6, z - 0.6, b) || RING.some(t => Math.hypot(t[0] - x, t[1] - z) < 0.8)) continue; const edge = !inside(x, z + (z < 3 ? 1.7 : -1.7), b) || !inside(x - 1.7, z, b); add(x, z, 0.1, g * (1.05 + r() * 0.35), edge ? 0.35 + r() * 0.3 : 0.8 + r() * 0.75, edge ? low : bed); }
  for (const [e, s] of RING) for (let i = 0; i < 4; i++) { const q = i * 1.57 + r(); add(e + Math.cos(q) * 0.45, s + Math.sin(q) * 0.45, 0.02, 0.75, 0.26 + r() * 0.16, low); }
  return out;
}

// ---- stone: coursed grey-buff limestone, 4 m x 1.05 m, with its own relief ----
function ashlar(small) {
  const w = small ? 512 : 1024, h = w / 4, c = document.createElement('canvas'), n = document.createElement('canvas'); c.width = n.width = w; c.height = n.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h), nim = g.createImageData(w, h), H = new Float32Array(w * h); let q = 5; const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const courses = [0.19, 0.14, 0.22, 0.16, 0.19, 0.15].map(v => v / 1.05), blocks = []; let y0 = 0; for (const ch of courses) { let x = r() * 0.1; const x00 = x; while (x < 1 + x00 - 0.03) { let l = 0.075 + r() * 0.13; if (x + l > 1 + x00 - 0.06) l = 1 + x00 - x; blocks.push([x, y0, l, ch, r(), r(), r()]); x += l; } y0 += ch; }
  const G = 64, N = Float32Array.from({ length: G * G }, r), vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, k = (a, b) => N[((a % G) + G) % G + (((b % G) + G) % G) * G], s = t => t * t * (3 - 2 * t); return (k(i, j) * (1 - s(u)) + k(i + 1, j) * s(u)) * (1 - s(v)) + (k(i, j + 1) * (1 - s(u)) + k(i + 1, j + 1) * s(u)) * s(v); };
  for (const [bx, by, bw, bh, a, b, d] of blocks) for (let py = Math.floor(by * h); py < Math.min(h, (by + bh) * h); py++) for (let px = Math.floor(bx * w); px < (bx + bw) * w; px++) {
    const ex = Math.min(px - bx * w, (bx + bw) * w - px) / w * 4, ey = Math.min(py - by * h, (by + bh) * h - py) / h * 1.05, m = Math.min(ex, ey), X = px % w, i = py * w + X, f = vn(px / w * 64 * 3, py / h * 16 * 3 + a * 40) * 0.6 + vn(px / w * 64 * 8, py / h * 16 * 8) * 0.4, joint = Math.max(0, 1 - m / 0.011);
    H[i] = joint > 0 ? -0.4 * joint : Math.min(1, m / 0.03) * (0.5 + 0.5 * b) + f * 0.55; const yy = 1 - py / h, soot = 0.24 * Math.max(0, 1 - yy / 0.16) + 0.2 * Math.max(0, (yy - 0.8) / 0.2) * vn(px / w * 64 * 2, 3), k = (128 + a * 34 + (f - 0.5) * 38) * (1 - soot) * (1 - 0.5 * joint), o = i * 4; img.data[o] = k * (1.02 + d * 0.05); img.data[o + 1] = k * (0.985 + d * 0.015); img.data[o + 2] = k * (0.93 - d * 0.05); img.data[o + 3] = 255;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, dx = H[y * w + (x + 1) % w] - H[y * w + (x + w - 1) % w], dy = H[Math.min(h - 1, y + 1) * w + x] - H[Math.max(0, y - 1) * w + x], k = small ? 0.9 : 1.3, l = Math.hypot(dx * k, dy * k, 1), o = i * 4; nim.data[o] = (-dx * k / l * 0.5 + 0.5) * 255; nim.data[o + 1] = (dy * k / l * 0.5 + 0.5) * 255; nim.data[o + 2] = (0.5 / l + 0.5) * 255; nim.data[o + 3] = 255; }
  g.putImageData(img, 0, 0); n.getContext('2d').putImageData(nim, 0, 0); const T = [c, n].map((k, i) => { const t = new THREE.CanvasTexture(k); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; if (!i) t.colorSpace = THREE.SRGBColorSpace; return t; });
  return new THREE.MeshStandardMaterial({ map: T[0], normalMap: T[1], roughness: 0.9, metalness: 0, envMapIntensity: 0.6 });
}
// flat cut-outs: the park's name in bronze letters, Virginia creeper on the wall, faces of the bins and the street sign
const DRAW = {
  name: [1024, 96, (g, w, h) => { g.font = `900 84px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3b3128'; g.letterSpacing = '9px'; g.fillText('OLIVE SQUARE', w / 2, h * 0.54, w - 20); }],
  vine: [512, 170, (g, w, h) => { let q = 21; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; g.lineCap = 'round'; g.strokeStyle = '#3d3026'; // creeper: one ragged sheet from the ground up to the coping
    const reach = x => Math.min(1, (0.62 + 0.24 * Math.sin(x / 41 + 1) + 0.16 * Math.sin(x / 17) + 0.1 * Math.sin(x / 7.3)) * Math.min(1, 0.25 + x / 40) * Math.min(1, 0.25 + (w - x) / 40)); for (let i = 0; i < 26; i++) { const x = 14 + r() * (w - 28); g.lineWidth = 1.5 + r() * 2; g.beginPath(); g.moveTo(x, h); g.quadraticCurveTo(x + (r() - 0.5) * 30, h * 0.6, x + (r() - 0.5) * 50, h * (1 - reach(x) * 0.95)); g.stroke(); }
    const col = ['#36421f', '#3f4c24', '#4a5227', '#55582a', '#414f25', '#5b3a1f', '#642e1b', '#4e261b']; for (let i = 0; i < 2300; i++) { const x = 4 + r() * (w - 8), v = r() ** 0.85, y = h - v * reach(x) * h, s = 3.2 + r() * 3.6, a = r() * 6.28, red = Math.sin(x / 23 + y / 31) > 0.55; g.fillStyle = col[red ? 4 + Math.floor(r() * 4) : Math.floor(r() * 5)]; g.beginPath(); for (let k = 0; k < 10; k++) { const R = k % 2 ? s * 0.55 : s; g.lineTo(x + Math.cos(a + k * 0.628) * R, y + Math.sin(a + k * 0.628) * R); } g.fill(); } }],
  litter: [240, 60, (g, w, h) => { g.fillStyle = '#7c8088'; g.fillRect(0, 0, w, h); g.font = `bold 30px ${SANS}`; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText('Litter', 12, h / 2); g.fillText('Recycle', 124, h / 2); }],
  slow: [150, 200, (g, w, h) => { g.fillStyle = '#f2c511'; g.fillRect(0, 0, w, h); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#111'; g.fillRect(5, 5, w - 10, 50); g.fillRect(5, h - 34, w - 10, 29); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f2c511'; g.font = `bold 21px ${SANS}`; g.fillText('SENIORS', w / 2, 20); g.fillText('SAFETY ZONE', w / 2, 42, w - 18); g.fillText('DRIVE SLOWLY', w / 2, h - 19, w - 18);
    g.strokeStyle = g.fillStyle = '#111'; g.lineCap = 'round'; g.lineWidth = 11; g.beginPath(); g.arc(78, 74, 9, 0, 7); g.fill(); const l = p => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }; l([[76, 92], [72, 122]]); l([[72, 122], [88, 140], [90, 156]]); l([[72, 122], [62, 156]]); g.lineWidth = 7; l([[76, 94], [94, 110]]); l([[76, 94], [58, 112]]); }],
};
function printed() {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), at = {}; let x = 0, y = 0, row = 0;
  for (const [n, [w, h, f]] of Object.entries(DRAW)) { if (x + w > W) { x = 0; y += row + 6; row = 0; } g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip(); f(g, w, h); g.restore(); at[n] = [x / W, 1 - (y + h) / H, w / W, h / H]; x += w + 6; row = Math.max(row, h); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { at, mat: new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.45, roughness: 0.6, metalness: 0 }) };
}

export function buildPark(scene, col, small = false) {
  const paint = kitMaterial('satin', { color: 0xffffff, scale: 2, wear: 0.4, wearColor: 0x8f8c86, wearRough: 0.6, wearMetal: 0.2, ground: 0.18 }); paint.vertexColors = true;
  const M = { paint, conc: kitMaterial('concrete', { scale: 0.9, wear: 0.7, wearColor: 0xb8b2a6, wearRough: 0.95, wearMetal: 0, ground: 0.12 }), wood: kitMaterial('wood', { scale: 1.1, wear: 0, normal: 0.7 }), stone: ashlar(small), soil: ribbonMaterial('grass', { color: 0x4a2f1e }), lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe2b8, emissiveIntensity: 4.2, roughness: 0.5 }) };
  const { at, mat: ink } = printed(), k = new Kit(), T = { dark: 0x1b1d20, steel: 0x9aa0a4, bronze: 0x33291f, blue: 0x1c55a8, cream: 0xd9cfba, box: 0x5a4648, picket: 0x3a2d24, slat: 0x8a6a4a };
  const box = (w, h, d, e, y, s, tint, o = {}) => k.add(chamferBox(w, h, d, o.c || 0.012), o.mat || paint, { at: [e, y, s], tint, ...o });
  const face = (n, w, h, e, y, s, ry, lift = 0) => { const g = new THREE.PlaneGeometry(w, h).toNonIndexed(), u = g.attributes.uv, R = at[n]; for (let i = 0; i < u.count; i++) u.setXY(i, R[0] + u.getX(i) * R[2], R[1] + u.getY(i) * R[3]); g.translate(0, 0, lift); g.rotateY(ry); g.translate(e, y, s); k.add(g, ink, { edge: 0 }); };
  const solid = (e, s, hw, hd, h, a = 0) => col.addPoly([[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([x, z]) => parkWorld(e + x * Math.cos(a) + z * Math.sin(a), s - x * Math.sin(a) + z * Math.cos(a))), h > 0.6, h);

  // ---- name wall and the two walls that close the beds ----
  const turn = Math.atan2(WX[0], WX[1]); // rotation that lays a box's z axis along the name wall
  const stoneWall = (p, ry, len, h, th, cap = 0.11) => { // p = middle at ground level
    const g = new THREE.BoxGeometry(th, h, len).toNonIndexed(), u = g.attributes.uv, q = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < u.count; i++) u.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? q.getZ(i) * -Math.sign(n.getX(i)) : q.getX(i)) / 4 + p[1] * 0.13, (q.getY(i) + h / 2) / 1.05 * 0.999);
    k.add(g, M.stone, { at: [p[0], h / 2, p[1]], rot: [0, ry, 0], edge: 0 }); const n1 = Math.max(1, Math.round(len / 1.55)); for (let i = 0; i < n1; i++) { const t = (i + 0.5) / n1 * len - len / 2; k.add(chamferBox(th + 0.09, cap, len / n1 - 0.008, 0.014), M.conc, { at: [p[0] + Math.sin(ry) * t, h + cap / 2, p[1] + Math.cos(ry) * t], rot: [0, ry, 0] }); }
  };
  const part = (t0, t1, h, th) => stoneWall(wallAt((t0 + t1) / 2, th / 2 - 0.2), turn, t1 - t0, h, th); part(0, 3.6, 0.95, 0.42); part(3.6, 9.8, 1.2, 0.5); part(9.8, WL, 0.95, 0.42);
  { const [a, b] = [wallAt(7.55, -0.2), Math.PI * 1.5 + turn]; for (let i = 0; i < (small ? 3 : 5); i++) face('name', 3.9, 0.366, a[0], 0.8, a[1], b, 0.012 + i * (small ? 0.012 : 0.007)); for (const [t, w, h] of [[1.75, 3, 0.95], [12.4, 3.3, 0.95], [14.6, 1.9, 0.85]]) { const p = wallAt(t, -0.2); for (const l of small ? [0.03] : [0.02, 0.055]) face('vine', w * (l > 0.03 ? 0.94 : 1), h * (l > 0.03 ? 0.95 : 1), p[0], h / 2, p[1], b, l); } }
  for (const t of [WL + 0.12]) { const p = wallAt(t); box(0.13, 1.28, 0.16, p[0], 0.64, p[1], T.bronze); }
  stoneWall([2.8, -16.1], 0, 2.6, 0.95, 0.42); stoneWall([3.6, 24.5], 0, 5.6, 0.95, 0.42); face('vine', 2.3, 0.95, 2.58, 0.475, -16, -Math.PI / 2, 0.03);
  col.addPoly([wallAt(0, -0.22), wallAt(WL, -0.22), wallAt(WL, 0.3), wallAt(0, 0.3)].map(p => parkWorld(...p)), true, 1.05); solid(2.8, -16.1, 0.24, 1.3, 1.05); solid(3.6, 24.5, 0.24, 2.8, 1.05);

  // ---- planters, beds, tree wells ----
  const ccw = p => { let a = 0; p.forEach((q, i) => { const n = p[(i + 1) % p.length]; a += q[0] * n[1] - n[0] * q[1]; }); return a > 0 ? p : p.slice().reverse(); }, uvWorld = g => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 7, p.getZ(i) / 7); return g; };
  const kerbed = (line, h, w, soil) => { k.add(sweep(ccw(line), [[0, 0], [0, h - 0.015], [-0.015, h], [-w, h], [-w, soil - 0.03]]), M.conc, { edge: 0.4 }); k.add(uvWorld(lid(ccw(line), soil, 1)), M.soil, { edge: 0 }); };
  for (const [e, s, w, l] of PLANTERS) kerbed(outline(w, l, 0.03, 1).map(([a, b]) => [a + e, b + s]), 0.22, 0.16, 0.17);
  for (const b of BEDS) kerbed(b, 0.2, 0.18, 0.13);
  for (const [e, s] of RING) k.add(uvWorld(lid(ccw(outline(1.5, 1.5, 0.05, 1).map(([a, b]) => [a + e, b + s])), 0.036, 1)), M.soil, { edge: 0 });

  // ---- picnic tables, slim light columns, bins, bicycle rings, cabinet ----
  const table = (e, s, ry) => { const c = Math.cos(ry), n = Math.sin(ry), P = (x, z) => [e + x * c + z * n, s - x * n + z * c], b = (w, h, d, x, y, z, m, tint, rx = 0) => { const p = P(x, z); k.add(chamferBox(w, h, d, 0.008), m, { at: [p[0], y, p[1]], rot: [rx, ry, 0], tint }); };
    for (let i = 0; i < 5; i++) b(1.85, 0.04, 0.135, 0, 0.745, -0.29 + i * 0.145, M.wood); for (const q of [-1, 1]) { for (let i = 0; i < 2; i++) b(1.85, 0.04, 0.13, 0, 0.45, q * (0.63 + i * 0.14), M.wood); for (const x of [-0.62, 0.62]) { const [a0, a1] = [P(x, q * 0.62), P(x, q * 0.2)]; k.add(tube([[a0[0], 0.02, a0[1]], [(a0[0] + a1[0]) / 2, 0.37, (a0[1] + a1[1]) / 2], [a1[0], 0.72, a1[1]]], 0.026, 6, 4), paint, { tint: T.dark }); } }
    for (const x of [-0.62, 0.62]) { b(0.05, 0.05, 1.62, x, 0.41, 0, paint, T.dark); b(0.05, 0.05, 0.7, x, 0.7, 0, paint, T.dark); } solid(e, s, 0.92, 0.75, 0.8, ry); };
  PARK_BENCHES.forEach(([e, s]) => table(e, s, Math.atan2(e - 9.6, s - 1.8)));
  for (const s of BANDS.list.slice(0, 6)) { box(0.17, 2.1, 0.17, 0.75, 1.05, s, T.steel, { c: 0.02 }); k.add(chamferBox(0.15, 0.5, 0.15, 0.012), M.lamp, { at: [0.75, 2.35, s], edge: 0 }); box(0.19, 0.05, 0.19, 0.75, 2.625, s, T.steel); box(0.3, 0.015, 0.3, 0.75, 0.04, s, T.steel); solid(0.75, s, 0.09, 0.09, 2.6); }
  const bin = (e, s, ry) => { const c = Math.cos(ry), n = Math.sin(ry), b = (w, h, d, x, y, z, tint, rx = 0) => k.add(chamferBox(w, h, d, 0.02), paint, { at: [e + x * c + z * n, y, s - x * n + z * c], rot: [rx, ry, 0], tint }); // +z is the front
    b(1.3, 0.95, 0.7, 0, 0.55, 0, T.dark); b(1.24, 0.08, 0.64, 0, 0.06, 0, 0x0c0d0e); b(1.32, 0.2, 0.72, 0, 1.12, 0, 0x7c8088); b(1.3, 0.16, 0.7, 0, 1.28, 0, T.dark); b(1.38, 0.05, 0.84, 0, 1.4, 0, T.dark, 0.16); for (const x of [-0.32, 0.32]) b(0.42, 0.08, 0.02, x, 1.28, 0.35, 0x050505); face('litter', 1.1, 0.17, e + 0.366 * n, 1.12, s + 0.366 * c, ry); solid(e, s, 0.66, 0.36, 1.4, ry); };
  bin(-5.4, -14.1, -Math.PI / 2); bin(-5.4, 21.9, -Math.PI / 2); bin(1.9, 19.3, -Math.PI / 2 + 0.3);
  for (const [s, tint] of [[22.2, T.blue], [23, T.dark]]) { box(0.62, 0.92, 0.6, 2.95, 0.56, s, tint, { c: 0.05 }); box(0.72, 0.09, 0.66, 2.92, 1.06, s, tint, { c: 0.035 }); for (const z of [-0.24, 0.24]) k.add(lathe([[0, -0.04], [0.12, -0.04], [0.12, 0.04], [0, 0.04]], 12), paint, { at: [3.2, 0.12, s + z], tint: 0x0c0d0e }); solid(2.95, s, 0.34, 0.32, 1.1); }
  box(0.6, 0.98, 1.35, 2.95, 0.52, 25.7, T.box, { c: 0.03 }); box(0.66, 0.05, 1.42, 2.95, 1.03, 25.7, T.box); box(0.02, 0.8, 0.01, 2.645, 0.52, 25.7, T.dark); solid(2.95, 25.7, 0.33, 0.7, 1.05);
  for (const s of [-8.9, -7.2, 3.6, 5.3, 16, 17.6]) { k.add(tube([[-5.5, 0, s], [-5.5, 0.45, s], [-5.5, 0.9, s]], 0.03, 8, 4), paint, { tint: T.steel }); k.add(new THREE.TorusGeometry(0.2, 0.022, 7, 24), paint, { at: [-5.5, 0.62, s], rot: [0, Math.PI / 2, 0], tint: T.steel }); solid(-5.5, s, 0.05, 0.2, 0.9); }
  { k.add(tube([[-4.4, 0, 21], [-4.4, 1.6, 21], [-4.4, 3.2, 21]], 0.03, 8, 4), paint, { tint: T.steel }); box(0.6, 0.8, 0.006, -4.4, 2.75, 21.034, T.steel); face('slow', 0.6, 0.8, -4.4, 2.75, 21.04, 0); solid(-4.4, 21, 0.05, 0.05, 3); }

  // ---- picket fence to the gas station, pergola at the condo garden's gate behind the lane ----
  { const a = parkLocal(...PARK_FENCE[0]), b = parkLocal(...PARK_FENCE[1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = -Math.atan2(b[1] - a[1], b[0] - a[0]), P = t => [a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]; for (const y of [0.35, 1.45]) { const m = P(l / 2); k.add(new THREE.BoxGeometry(l, 0.09, 0.05), paint, { at: [m[0], y, m[1]], rot: [0, ry, 0], tint: T.picket, edge: 0 }); }
    for (let t = 0, i = 0; t < l; t += small ? 0.2 : 0.155, i++) { const p = P(t); k.add(new THREE.BoxGeometry(i % 16 ? 0.095 : 0.12, 1.72 + (i * 7 % 5) * 0.012, i % 16 ? 0.02 : 0.12), paint, { at: [p[0], 0.87, p[1] - (i % 16 ? 0.035 : 0)], rot: [0, ry, 0], tint: i % 3 ? T.picket : 0x443428, edge: 0 }); } col.addLine(PARK_FENCE[0], PARK_FENCE[1], 1.75, MAT.METAL); }
  for (const e of [37.6, 40.4]) for (const s of [5.6, 11.6]) { box(0.5, 0.9, 0.5, e, 0.45, s, T.cream, { c: 0.03 }); box(0.32, 1.9, 0.32, e, 1.85, s, T.cream, { c: 0.02 }); solid(e, s, 0.26, 0.26, 2.8); }
  for (const e of [37.6, 40.4]) box(0.16, 0.26, 7.4, e, 2.93, 8.6, T.cream, { c: 0.02 }); for (let s = 5.3; s <= 11.95; s += 0.82) box(4.1, 0.18, 0.1, 39, 3.14, s, T.cream, { c: 0.01 });

  // ---- lawn ----
  const N = small ? 18 : 30, V = [], I = [], U = []; for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const t = MID + (i / N * 2 - 1) * HALF, lim = DEEP * Math.max(0, 1 - Math.abs((t - MID) / HALF) ** EXP) ** (1 / EXP), [e, s] = wallAt(t, lim * j / N); V.push(e, Math.max(0.03, mound(e, s)), s); U.push(e / 7, s / 7); if (i < N && j < N) { const a = i * (N + 1) + j; I.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); } }
  const lawn = new THREE.BufferGeometry(); lawn.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); lawn.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); lawn.setIndex(I); lawn.computeVertexNormals(); if (lawn.attributes.normal.getY(Math.floor(V.length / 6)) < 0) { lawn.setIndex(I.map((_, i) => I[i - i % 3 + [0, 2, 1][i % 3]])); lawn.computeVertexNormals(); }

  // ---- put together ----
  const g = k.build('park'); g.add(new THREE.Mesh(lawn, ribbonMaterial('grass', { color: 0x9db67a })));
  const floor = new THREE.Mesh(uvWorld(lid(ccw(PLAZA), 0.03, 1)), plazaMaterial(O, ANG, BANDS)); floor.renderOrder = 2; g.add(floor);
  g.position.set(O[0], 0, O[1]); g.rotation.y = ANG; g.traverse(o => { if (o.isMesh) { o.castShadow = o !== floor && o.material !== M.soil; o.receiveShadow = true; o.frustumCulled = true; } });
  g.userData = { tris: g.children.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0) }; scene.add(g); return g;
}
