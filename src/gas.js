// The gas station at 5571 Yonge St (24 h), south-east of the intersection, on its real plot: store, canopy outline, parking
// and boundary walls come from OpenStreetMap (way 33743058 and its neighbours). The brand is made up (D-32), after the
// street it stands on. Everything is described in the canopy's own frame: x along its long side (the store is at +x,
// Yonge Street at -x), z across it, y up. The store itself is a shop front, see FRONTS in shops.js (building 60).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Kit, chamferBox, lathe, tube } from './kit.js';
import { kitMaterial } from './surf.js';
import { tex, wetPatch, wornMaterial } from './pbr.js';
import { SANS, disc } from './signkit.js';
import { MAT } from './combat.js';

export const GAS = {
  c: [42.6, 176.2], dir: [16.0, -3.0], lot: [24, 155, 63, 197],
  site: [[28.6, 163.2], [57.6, 155.8], [62.4, 184.2], [61.4, 194.4], [30.6, 194.2], [29.2, 186.5]], // asphalt from wall to pavement
};
const LEN = Math.hypot(...GAS.dir), UX = GAS.dir[0] / LEN, UZ = GAS.dir[1] / LEN, UP = [Math.PI / 2, 0, 0];
export const gasWorld = (x, z) => [GAS.c[0] + x * UX - z * UZ, GAS.c[1] + x * UZ + z * UX]; // local metres -> world
const inside = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
export const onGasLot = (x, z) => inside(x, z, GAS.site); // no trees here: the lidar took the canopy for some
const L = 18.2, W = 11.2, Y = 4.7, ISLE = 5.5, PUMPS = [-1.75, 1.75], ROWS = [-2.6, 2.6], PYLON = [-13.1, -7.2];
// two cars filling up and one parked: [x, z, angle to the canopy axis, kind]
export const GAS_CARS = [[-1.9, -4.35, 0, 'suv'], [2.1, 0.75, Math.PI, 'sedan'], [-1.3, -14.6, Math.PI / 2 + 0.03, 'hatch']];
export const gasCar = ([x, z, a, kind]) => { const [wx, wz] = gasWorld(x, z); return { x: wx, z: wz, a: Math.atan2(UX, UZ) + a, kind }; };
export const GAS_HEDGE = [[-13.1, -11.2], [-13.1, -9.9], [-13.1, -4.6], [-13.1, -3.3]].map(p => gasWorld(...p));

// ---- printed faces: signs, screens, labels and the fascia panels share one picture, with a second one for what glows ----
const RED = '#c3202c', BLUE = '#14316e', INK = '#15171a';
const text = (g, s, x, y, px, c, w = 'bold', al = 'center', max) => { g.font = `${w} ${px}px ${SANS}`; g.fillStyle = c; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, x, y, max); };
function bird(g, x, y, s, c, c2) { // a finch in flight, the emblem
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = c;
  g.beginPath(); g.moveTo(1.02, -0.2); g.quadraticCurveTo(0.7, -0.5, 0.36, -0.3); g.quadraticCurveTo(0.1, -0.16, -0.2, -0.1); g.lineTo(-1.0, -0.02); g.lineTo(-0.62, 0.12); g.lineTo(-0.86, 0.36); g.quadraticCurveTo(-0.2, 0.46, 0.2, 0.26); g.quadraticCurveTo(0.62, 0.1, 0.74, -0.14); g.closePath(); g.fill();
  g.fillStyle = c2; g.beginPath(); g.moveTo(0.22, -0.16); g.quadraticCurveTo(-0.2, -0.95, -0.72, -0.86); g.quadraticCurveTo(-0.36, -0.52, -0.3, -0.02); g.closePath(); g.fill(); disc(g, 0.62, -0.24, 0.05, c2); g.restore();
}
const badge = (g, x, y, r) => { disc(g, x, y, r, '#fff'); disc(g, x, y, r * 0.9, BLUE); bird(g, x - r * 0.02, y + r * 0.06, r * 0.68, '#fff', '#ffc21a'); };
const seg = (g, s, x, y, px, c) => text(g, s, x, y, px, c, 'bold', 'right');
const ART = { // name: [w, h, glow, draw]
  brand: [860, 118, 0.42, (g, w, h) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); badge(g, 62, h / 2, 50); text(g, 'FINCH FUEL', 128, h * 0.53, 92, '#fff', '900', 'left', 560); text(g, '24 HR', w - 16, h * 0.53, 50, '#ffd34a', 'bold', 'right'); }],
  panel: [120, 118, 1, (g, w, h) => { // one 1.2 m fascia panel, bottom to top as in PROFILE; colours carry their own light
    const r = (a, b, c) => { g.fillStyle = c; g.fillRect(0, h * (1 - b), w, h * (b - a) + 1); }; r(0, 1, '#d9dad7'); r(0.06, 0.28, BLUE); r(0.38, 0.84, RED); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, 0, 1.5, h); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(2, 0, 1, h);
    for (let i = 0; i < 9; i++) { const x = 4 + (i * 47) % 112, l = 8 + (i * 31) % 26; const q = g.createLinearGradient(0, 0, 0, l); q.addColorStop(0, 'rgba(40,34,28,.34)'); q.addColorStop(1, 'rgba(40,34,28,0)'); g.fillStyle = q; g.fillRect(x, 0, 2 + i % 3, l); } }, (g, w, h) => { g.fillStyle = '#0b0b0b'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, h * 0.16, 0, h * 0.62); q.addColorStop(0, '#540a10'); q.addColorStop(0.5, '#7a1018'); q.addColorStop(1, '#4c090e'); g.fillStyle = q; g.fillRect(3, h * 0.16, w - 4, h * 0.46); g.fillStyle = '#0a1c48'; g.fillRect(3, h * 0.72, w - 4, h * 0.22); }],
  face: [420, 256, 0, (g, w, h) => { // screen, card reader, grade buttons
    g.fillStyle = '#e4e6e6'; g.fillRect(0, 0, w, h); g.fillStyle = '#23262a'; g.beginPath(); g.roundRect(10, 10, w - 20, h - 20, 14); g.fill(); g.fillStyle = '#0a1a22'; g.fillRect(24, 24, 214, 116); text(g, 'THIS SALE', 34, 38, 13, '#8fb6bf', 'bold', 'left'); seg(g, '$ 42.17', 230, 62, 34, '#dff6ff'); text(g, 'LITRES', 34, 90, 13, '#8fb6bf', 'bold', 'left'); seg(g, '27.762', 230, 112, 34, '#dff6ff');
    g.fillStyle = '#3a4046'; g.fillRect(256, 24, 74, 116); g.fillStyle = '#0c0d0f'; g.fillRect(264, 32, 58, 30); g.fillStyle = '#58d08a'; g.fillRect(268, 36, 50, 22); for (let i = 0; i < 12; i++) { g.fillStyle = i === 9 ? '#c0392b' : i === 11 ? '#3aa05a' : '#c9ced1'; g.fillRect(265 + (i % 3) * 20, 70 + Math.floor(i / 3) * 17, 16, 13); }
    g.fillStyle = '#0c0d0f'; g.fillRect(344, 24, 54, 116); g.fillStyle = '#2f6fd0'; g.fillRect(350, 32, 42, 8); text(g, 'TAP', 371, 58, 15, '#fff'); g.strokeStyle = '#fff'; g.lineWidth = 3; for (const r of [9, 16, 23]) { g.beginPath(); g.arc(360, 88, r, -0.8, 0.8); g.stroke(); } g.fillStyle = '#8a9096'; g.fillRect(350, 122, 42, 6);
    [['REGULAR', '87', '151.9', '#e9e9e6'], ['MID', '89', '165.9', '#e9e9e6'], ['PREMIUM', '94', '173.9', RED], ['DIESEL', 'D', '162.9', '#e8b21c']].forEach(([n, o, p, c], i) => { const x = 24 + i * 95; g.fillStyle = c; g.beginPath(); g.roundRect(x, 154, 88, 78, 8); g.fill(); const k = i === 2 ? '#fff' : INK; text(g, n, x + 44, 166, 12, k); text(g, o, x + 26, 194, 34, k, '900'); text(g, p, x + 64, 194, 13, k); g.fillStyle = '#111'; g.fillRect(x + 12, 214, 64, 12); g.fillStyle = '#ff5a2a'; g.fillRect(x + 16, 217, 18, 6); }); }, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); seg(g, '$ 42.17', 230, 62, 34, '#bfe9f5'); seg(g, '27.762', 230, 112, 34, '#bfe9f5'); g.fillStyle = '#12323c'; g.globalCompositeOperation = 'lighter'; g.fillRect(24, 24, 214, 116); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#2f8a55'; g.fillRect(268, 36, 50, 22); g.fillStyle = '#ff5a2a'; for (let i = 0; i < 4; i++) g.fillRect(40 + i * 95, 217, 18, 6); }],
  door: [300, 262, 0, (g, w, h) => { // lower cabinet
    g.fillStyle = '#e7e8e6'; g.fillRect(0, 0, w, h); g.fillStyle = RED; g.beginPath(); g.moveTo(0, h * 0.62); g.quadraticCurveTo(w * 0.5, h * 0.72, w, h * 0.3); g.lineTo(w, h * 0.52); g.quadraticCurveTo(w * 0.5, h * 0.9, 0, h * 0.8); g.fill(); g.fillStyle = BLUE; g.beginPath(); g.moveTo(0, h * 0.84); g.quadraticCurveTo(w * 0.5, h * 0.94, w, h * 0.57); g.lineTo(w, h); g.lineTo(0, h); g.fill(); badge(g, w * 0.24, h * 0.3, 40); text(g, 'FINCH FUEL', w * 0.66, h * 0.22, 27, BLUE, '900', 'center', 170);
    g.strokeStyle = 'rgba(20,20,20,.55)'; g.lineWidth = 2.5; g.strokeRect(7, 7, w - 14, h - 14); disc(g, w - 24, h * 0.44, 6, '#6d7174'); g.fillStyle = '#f0c419'; g.fillRect(w * 0.47, h * 0.33, 100, 24); text(g, '! FLAMMABLE  NO SMOKING', w * 0.47 + 50, h * 0.33 + 12, 11, INK, 'bold', 'center', 94); for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(w * 0.36, h - 40 + i * 6, w * 0.28, 2.5); }
    const q = g.createLinearGradient(0, h * 0.7, 0, h); q.addColorStop(0, 'rgba(50,42,32,0)'); q.addColorStop(1, 'rgba(50,42,32,.5)'); g.fillStyle = q; g.fillRect(0, h * 0.7, w, h * 0.3); }],
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map(n => ['no' + n, [150, 44, 0.3, (g, w, h) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w - 44, 0, 44, h); text(g, String(n), w - 22, h * 0.55, 36, RED, '900'); text(g, 'FINCH FUEL', 53, h * 0.54, 18, '#fff', '900', 'center', 94); }]])),
  sign: [360, 236, 0.5, (g, w, h) => { g.fillStyle = RED; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(0, h - 14, w, 5); badge(g, w / 2, 84, 74); text(g, 'FINCH FUEL', w / 2, 188, 52, '#fff', '900', 'center', w - 26); }],
  price: [360, 412, 0, (g, w, h) => { g.fillStyle = '#eceded'; g.fillRect(0, 0, w, h); [['REGULAR', '151.9'], ['PREMIUM', '173.9'], ['DIESEL', '162.9']].forEach(([n, p], i) => { const y = 10 + i * 106; g.fillStyle = '#0c0d0e'; g.fillRect(10, y, w - 20, 98); text(g, n, 22, y + 18, 20, '#e9ebeb', 'bold', 'left'); g.font = 'bold 70px "Courier New", monospace'; g.fillStyle = i === 2 ? '#5dff7a' : '#ff4b2a'; g.textAlign = 'right'; g.fillText(p, w - 20, y + 62); }); g.fillStyle = BLUE; g.fillRect(10, 330, w - 20, 72); text(g, 'MARKET  ·  ATM  ·  24 HR', w / 2, 366, 25, '#fff', 'bold', 'center', w - 40); },
    (g, w, h) => { g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, w, h); ['151.9', '173.9', '162.9'].forEach((p, i) => { const y = 10 + i * 106; g.fillStyle = '#000'; g.fillRect(10, y, w - 20, 98); g.font = 'bold 70px "Courier New", monospace'; g.fillStyle = i === 2 ? '#5dff7a' : '#ff4b2a'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(p, w - 20, y + 62); }); text(g, 'MARKET  ·  ATM  ·  24 HR', w / 2, 366, 25, '#999', 'bold', 'center', w - 40); }],
  ice: [220, 240, 0.12, (g, w, h) => { g.fillStyle = '#e9edf0'; g.fillRect(0, 0, w, h); for (const x of [6, w / 2 + 3]) { g.fillStyle = '#c4d7e4'; g.fillRect(x, 62, w / 2 - 9, h - 74); g.strokeStyle = '#8c9aa4'; g.lineWidth = 3; g.strokeRect(x, 62, w / 2 - 9, h - 74); g.fillStyle = '#7f8a92'; g.fillRect(x + (x < 50 ? w / 2 - 22 : 6), 120, 7, 44); } g.fillStyle = '#1c62b4'; g.fillRect(0, 0, w, 54); text(g, 'ICE', w / 2, 29, 48, '#fff', '900'); for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(14 + (i * 53) % (w - 34), 84 + (i * 37) % 130, 12, 10); } }],
  air: [130, 240, 0.25, (g, w, h) => { g.fillStyle = BLUE; g.fillRect(0, 0, w, h); text(g, 'AIR', w / 2, 34, 44, '#fff', '900'); text(g, 'VACUUM', w / 2, 72, 24, '#ffd34a', 'bold', 'center', w - 14); g.fillStyle = '#cfd3d5'; g.fillRect(18, 96, w - 36, 60); g.fillStyle = '#0c0d0f'; g.fillRect(26, 104, 44, 22); g.fillStyle = '#222'; g.fillRect(84, 106, 18, 5); disc(g, 94, 134, 9, '#c3202c'); text(g, '$2.00', w / 2, 184, 28, '#fff'); g.fillStyle = '#0a0f1e'; g.fillRect(24, 206, w - 48, 22); }],
  warn: [120, 150, 0, (g, w, h) => { g.fillStyle = '#f4f4f1'; g.fillRect(0, 0, w, h); for (const [x, y] of [[32, 34], [88, 34]]) { g.strokeStyle = '#c3202c'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, 21, 0, 7); g.moveTo(x - 15, y - 15); g.lineTo(x + 15, y + 15); g.stroke(); } g.fillStyle = INK; g.fillRect(20, 32, 24, 5); g.fillRect(82, 22, 12, 24); text(g, 'NO SMOKING', w / 2, 74, 15, INK); text(g, 'STOP ENGINE', w / 2, 94, 14, INK); g.fillStyle = '#c3202c'; g.fillRect(8, 110, w - 16, 30); text(g, 'EMERGENCY STOP', w / 2, 125, 12, '#fff', 'bold', 'center', w - 22); }],
  jugs: [150, 110, 0, (g, w, h) => { g.fillStyle = '#23272b'; g.fillRect(0, 0, w, h); for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = 3 + i * 24.5, y = 3 + r * 36; g.fillStyle = r === 2 ? '#d8436a' : '#2f74d0'; g.beginPath(); g.roundRect(x, y + 6, 21, 27, 4); g.fill(); g.fillStyle = '#f3f3f0'; g.fillRect(x + 2, y + 15, 17, 12); g.fillStyle = '#e9e9e4'; g.fillRect(x + 7, y, 8, 6); } }],
};
const SHEET = [1280, 896];
export function packPrints() { // name -> [x, y, w, h] in pixels, tallest first
  const out = {}; let x = 2, y = 2, row = 0; for (const [n, [w, h]] of Object.entries(ART).sort((a, b) => b[1][1] - a[1][1])) { if (x + w + 2 > SHEET[0]) { x = 2; y += row + 4; row = 0; } row = Math.max(row, h); out[n] = [x, y, w, h]; x += w + 4; }
  return { sheet: SHEET, out };
}
function prints() {
  const [SW, SH] = SHEET, c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = e.width = SW; c.height = e.height = SH; const g = c.getContext('2d'), ge = e.getContext('2d'), at = {}; ge.fillStyle = '#000'; ge.fillRect(0, 0, SW, SH);
  for (const [n, [x, y, w, h]] of Object.entries(packPrints().out)) {
    const [, , glow, draw, drawGlow] = ART[n]; at[n] = [x / SW, 1 - (y + h) / SH, w / SW, h / SH];
    for (const [k, f] of [[g, draw], [ge, drawGlow || draw]]) { if (k === ge && !drawGlow && !glow) continue; k.save(); k.translate(x, y); k.beginPath(); k.rect(0, 0, w, h); k.clip(); f(k, w, h); if (k === ge && !drawGlow) { k.fillStyle = `rgba(0,0,0,${1 - glow})`; k.fillRect(0, 0, w, h); } k.restore(); }
  }
  const t = [c, e].map(q => { const k = new THREE.CanvasTexture(q); k.colorSpace = THREE.SRGBColorSpace; k.anisotropy = 8; return k; });
  return { at, mat: new THREE.MeshStandardMaterial({ map: t[0], emissiveMap: t[1], emissive: 0xffffff, emissiveIntensity: 1.5, roughness: 0.34, metalness: 0 }) };
}

// closed outline (counter-clockwise seen from above) swept by a profile of [out, up] steps; panels every `step` metres get the full picture width
export function sweep(line, prof, { step = 0, uv = null } = {}) {
  const P = [], N = [], U = [], n = line.length; const nrm = line.map((p, i) => { const a = line[(i + n - 1) % n], b = line[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return [dz / l, -dx / l]; });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = line[i], b = line[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = step && l > step * 1.5 ? Math.round(l / step) : 1, straight = l > 1;
    const fx = (b[1] - a[1]) / l, fz = -(b[0] - a[0]) / l;
    for (let s = 0; s < k; s++) for (let q = 0; q < prof.length - 1; q++) {
      const [o0, y0, v0] = prof[q], [o1, y1, v1] = prof[q + 1], dl = Math.hypot(o1 - o0, y1 - y0) || 1, no = (y1 - y0) / dl, ny = -(o1 - o0) / dl;
      const pt = (t, o, y) => { const nx = nrm[i][0] + (nrm[j][0] - nrm[i][0]) * t, nz = nrm[i][1] + (nrm[j][1] - nrm[i][1]) * t; return [a[0] + (b[0] - a[0]) * t + nx * o, y, a[1] + (b[1] - a[1]) * t + nz * o]; };
      const t0 = s / k, t1 = (s + 1) / k, q4 = [pt(t0, o0, y0), pt(t1, o0, y0), pt(t1, o1, y1), pt(t0, o1, y1)], R = uv || [0, 0, 1, 1];
      const nn = t => { const x = straight ? fx : nrm[i][0] + (nrm[j][0] - nrm[i][0]) * t, z = straight ? fz : nrm[i][1] + (nrm[j][1] - nrm[i][1]) * t; return [x * no, ny, z * no]; }, uu = [[0.01, v0], [0.99, v0], [0.99, v1], [0.01, v1]];
      for (const m of [0, 2, 1, 0, 3, 2]) { P.push(...q4[m]); N.push(...nn(m === 0 || m === 3 ? t0 : t1)); U.push(R[0] + uu[m][0] * R[2], R[1] + (uu[m][1] || 0) * R[3]); }
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
}
export const outline = (w, d, r, n = 5) => { const p = []; for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= n; i++) { const a = (a0 + i / n) * Math.PI / 2; p.push([sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r]); } return p; };
export const lid = (line, y, up = 1) => { const s = new THREE.Shape(line.map(([x, z]) => new THREE.Vector2(x, z))), g = new THREE.ShapeGeometry(s).toNonIndexed(); const p = g.attributes.position, N = []; for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i), y, p.getY(i)); N.push(0, up, 0); } g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (up > 0) for (const k of ['position', 'uv']) { const a = g.attributes[k], w = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < w; c++) { const t = a.array[(i + 1) * w + c]; a.array[(i + 1) * w + c] = a.array[(i + 2) * w + c]; a.array[(i + 2) * w + c] = t; } } return g; };

// lit aluminium soffit: 30 cm pans, square LED fixtures and the light they throw on it
const LEDS = [-7.2, -3.6, 0, 3.6, 7.2].flatMap(x => [-4, 0, 4].map(z => [x, z]));
function soffitMaterial() {
  const w = 1024, h = 632, k = w / L, make = f => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const map = make(g => { g.fillStyle = '#dadbd8'; g.fillRect(0, 0, w, h); let i = 0; for (let z = 0; z < h; z += 0.3 * k, i++) { g.fillStyle = `rgba(0,0,0,${0.015 + (i * 7 % 5) * 0.008})`; g.fillRect(0, z, w, 0.3 * k); g.fillStyle = 'rgba(30,30,30,.5)'; g.fillRect(0, z, w, 1.6); g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(0, z + 1.8, w, 1); } for (let x = 0; x < w; x += 4.5 * k) { g.fillStyle = 'rgba(30,30,30,.35)'; g.fillRect(x, 0, 1.5, h); }
    for (let j = 0; j < 30; j++) { const x = (j * 389) % w, z = (j * 211) % h, r = 10 + (j * 13) % 34, q = g.createRadialGradient(x, z, 0, x, z, r); q.addColorStop(0, 'rgba(96,84,64,.2)'); q.addColorStop(1, 'rgba(96,84,64,0)'); g.fillStyle = q; g.fillRect(x - r, z - r, 2 * r, 2 * r); } });
  const glow = make(g => { g.fillStyle = '#1d1c1a'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; for (const [x, z] of LEDS) { const px = (x + L / 2) * k, pz = (z + W / 2) * k, q = g.createRadialGradient(px, pz, 6, px, pz, 2.3 * k); q.addColorStop(0, 'rgba(150,144,132,.9)'); q.addColorStop(0.3, 'rgba(80,77,70,.7)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(px - 3 * k, pz - 3 * k, 6 * k, 6 * k); } });
  return new THREE.MeshStandardMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.92, metalness: 0, envMapIntensity: 0.35 });
}

// the concrete slab under the canopy: 3 m bays, drain channel, tyre marks and drips where cars stop
const SLAB = [21.6, 14.6];
function slabMaterial(small) {
  const w = small ? 1024 : 2048, k = w / SLAB[0], h = Math.round(SLAB[1] * k), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); let s = 9; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, X = x => (x + SLAB[0] / 2) * k, Z = z => (z + SLAB[1] / 2) * k;
  g.fillStyle = '#76736d'; g.fillRect(0, 0, w, h);
  const blot = (x, z, R, col, a) => { const q = g.createRadialGradient(X(x), Z(z), 0, X(x), Z(z), R * k); q.addColorStop(0, `rgba(${col},${a})`); q.addColorStop(0.6, `rgba(${col},${a * 0.55})`); q.addColorStop(1, `rgba(${col},0)`); g.fillStyle = q; g.fillRect(X(x - R), Z(z - R), 2 * R * k, 2 * R * k); };
  for (let x = -SLAB[0] / 2; x < SLAB[0] / 2; x += 3.6) for (let z = -SLAB[1] / 2; z < SLAB[1] / 2; z += 3.65) { g.fillStyle = r() < 0.5 ? `rgba(255,250,240,${r() * 0.12})` : `rgba(30,28,26,${r() * 0.16})`; g.fillRect(X(x), Z(z), 3.6 * k, 3.65 * k); } // bays poured at different times
  for (let i = 0; i < 90; i++) blot((r() - 0.5) * SLAB[0], (r() - 0.5) * SLAB[1], 0.5 + r() * 1.6, r() < 0.65 ? '44,40,36' : '190,184,172', 0.1 + r() * 0.2);
  for (const z of ROWS) for (const s2 of [-1, 1]) { for (const o of [0.95, 2.45]) { const zz = z + s2 * (0.62 + o); const q = g.createLinearGradient(0, Z(zz - 0.16), 0, Z(zz + 0.16)); q.addColorStop(0, 'rgba(24,22,21,0)'); q.addColorStop(0.5, 'rgba(24,22,21,.5)'); q.addColorStop(1, 'rgba(24,22,21,0)'); g.fillStyle = q; g.fillRect(0, Z(zz - 0.16), w, 0.32 * k); } // wheel paths beside each island
    for (const x of PUMPS) for (let i = 0; i < 9; i++) blot(x + (r() - 0.5) * 2.4, z + s2 * (1.05 + r() * 1.3), 0.1 + r() * 0.42, '16,14,13', 0.4 + r() * 0.45); } // drips by the nozzles and under engines
  for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '20,18,16' : '210,205,195'},${0.12 + r() * 0.2})`; const q = 0.6 + r() * 2.2; g.fillRect(r() * w, r() * h, q, q); }
  g.strokeStyle = 'rgba(22,20,18,.75)'; g.lineWidth = Math.max(1.5, 0.018 * k); for (let x = -SLAB[0] / 2 + 3.6; x < SLAB[0] / 2 - 1; x += 3.6) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), h); g.stroke(); } for (let z = -SLAB[1] / 2 + 3.65; z < SLAB[1] / 2 - 1; z += 3.65) { g.beginPath(); g.moveTo(0, Z(z)); g.lineTo(w, Z(z)); g.stroke(); }
  g.lineWidth = 1.3; g.strokeStyle = 'rgba(25,22,20,.55)'; for (let i = 0; i < 7; i++) { let x = r() * w, z = r() * h, a = r() * 6.28; g.beginPath(); g.moveTo(x, z); for (let j = 0; j < 14; j++) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 0.2 * k; z += Math.sin(a) * 0.2 * k; g.lineTo(x, z); } g.stroke(); } // hairline cracks
  g.fillStyle = '#2b2c2d'; const d = 0.2 * k, i0 = 0.35 * k; g.fillRect(i0, i0, w - 2 * i0, d); g.fillRect(i0, h - i0 - d, w - 2 * i0, d); g.fillStyle = '#6d7072'; for (let x = i0; x < w - i0; x += 0.045 * k) { g.fillRect(x, i0 + d * 0.15, 0.022 * k, d * 0.7); g.fillRect(x, h - i0 - d * 0.85, 0.022 * k, d * 0.7); } // grated drain
  g.fillStyle = '#c9a227'; g.fillRect(0, 0, w, 0.1 * k); g.fillRect(0, h - 0.1 * k, w, 0.1 * k); for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(110,104,96,.8)'; const q = 1 + r() * 5; g.fillRect(r() * w, r() < 0.5 ? r() * 0.1 * k : h - r() * 0.1 * k, q, q * 0.6); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; const nm = tex('walk_nor', false).clone(); nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.repeat.set(11, 7.4); nm.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ map, normalMap: nm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.86, metalness: 0, envMapIntensity: 0.25, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -2 }); // the asphalt below is pulled forward too
  m.onBeforeCompile = sh => wetPatch(sh, '0.55', '0.45'); m.customProgramCacheKey = () => 'wetslab'; return m;
}

export function buildGasStation(col, small = false) {
  const paint = kitMaterial('satin', { color: 0xffffff, scale: 2, wear: 0.35, wearColor: 0x8f8c86, wearRough: 0.6, wearMetal: 0.2, ground: 0.22 }); paint.vertexColors = true; // one material, a tint per part
  const M = { paint, steel: kitMaterial('park', { scale: 6, wear: 0.4, normal: 0.3 }), rubber: kitMaterial('rubber', { scale: 6, wear: 0 }), concrete: kitMaterial('concrete', { scale: 0.5, wear: 0.6, wearColor: 0xa8a39a, wearRough: 0.95, wearMetal: 0 }),
    led: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6ea, emissiveIntensity: 5, roughness: 0.4 }) };
  const { at, mat: ink } = prints(), k = new Kit(), printed = [], blocks = [], T = { white: 0xe6e7e4, red: 0xc3202c, blue: 0x14316e, dark: 0x202225, grey: 0x9da1a3, yellow: 0xf0b60c, green: 0x2c7a48, pink: 0xd8436a };
  const box = (w, h, d, x, y, z, tint, c = 0.012, o = {}) => k.add(chamferBox(w, h, d, c), paint, { at: [x, y, z], tint, ...o });
  // a printed face, w x h metres, turned by ry (0 = towards +z)
  const face = (n, w, h, x, y, z, ry = 0) => { const g = new THREE.PlaneGeometry(w, h).toNonIndexed(), u = g.attributes.uv, R = at[n]; for (let i = 0; i < u.count; i++) u.setXY(i, R[0] + u.getX(i) * R[2], R[1] + u.getY(i) * R[3]); g.rotateY(ry); g.translate(x, y, z); printed.push(g); };

  // ---- canopy: illuminated fascia, soffit with recessed lights, clad columns ----
  const ring = outline(L, W, 0.45, small ? 3 : 6), PROFILE = [[-0.02, -0.07, 0], [0.05, -0.07, 0.04], [0.05, 0.17, 0.3], [0.0, 0.19, 0.31], [0.0, 0.26, 0.36], [0.07, 0.29, 0.38], [0.07, 0.8, 0.84], [0.01, 0.83, 0.86], [0.01, 0.99, 0.99], [-0.3, 1.0, 1]].map(([o, y, v]) => [o, Y + y, v]);
  printed.push(sweep(ring, PROFILE, { step: 1.2, uv: at.panel }));
  k.add(lid(ring, Y + 0.93, 1), M.concrete, { edge: 0 });
  for (const s of [-1, 1]) face('brand', 5.0, 0.5, -2.6, Y + 0.545, s * (W / 2 + 0.076), s > 0 ? 0 : Math.PI); face('brand', 5.0, 0.5, -L / 2 - 0.076, Y + 0.545, 0, -Math.PI / 2);
  for (const [x, z] of LEDS) { box(0.62, 0.05, 0.62, x, Y - 0.012, z, T.white, 0.01, { edge: 0 }); k.add(chamferBox(0.5, 0.02, 0.5, 0.004), M.led, { at: [x, Y - 0.042, z], edge: 0 }); }
  for (const z of ROWS) for (const x of [-4.1, 4.1]) {
    box(0.42, Y - 0.15, 0.42, x, Y / 2 + 0.07, z, T.white, 0.03); box(0.46, 0.95, 0.46, x, 0.66, z, T.blue, 0.03); box(0.47, 0.06, 0.47, x, 1.17, z, T.red, 0.01); box(0.54, 0.1, 0.54, x, Y - 0.06, z, T.white, 0.03);
    for (let y = 1.9; y < Y - 0.4; y += 1.15) box(0.425, 0.008, 0.425, x, y, z, T.dark, 0.002, { edge: 0 }); for (const s of [-1, 1]) face('warn', 0.32, 0.4, x, 1.62, z + s * 0.213, s > 0 ? 0 : Math.PI); blocks.push([x, z, 0.24, 0.24]);
    box(0.1, 0.1, 0.1, x - 0.26, 2.5, z, T.dark); if (x > 0) { k.add(lathe([[0, 0], [0.075, 0], [0.08, 0.05], [0.08, 0.4], [0.05, 0.47], [0.02, 0.48], [0.02, 0.54], [0, 0.54]], 12), paint, { at: [x - 0.31, 0.95, z], rot: UP, tint: T.red }); }
  }
  // ---- pump islands ----
  const isle = outline(ISLE * 2, 1.24, 0.6, 7); let pump = 0;
  // one dispenser at (x, 0, z): cabinet, nozzle bay, head with screen, side sails, lit topper; both faces are the same
  const nozzle = (x, y, z, s, tint) => { // hanging in its boot, spout down
    box(0.15, 0.26, 0.09, x, y + 0.02, z - s * 0.03, T.dark, 0.02); k.add(tube([[x, y + 0.06, z + s * 0.03], [x, y - 0.02, z + s * 0.045], [x, y - 0.12, z + s * 0.01], [x, y - 0.17, z - s * 0.03]], 0.013, 6, 6), M.steel);
    k.add(chamferBox(0.055, 0.19, 0.06, 0.018), paint, { at: [x, y + 0.13, z + s * 0.055], rot: [s * 0.35, 0, 0], tint }); k.add(tube([[x, y + 0.2, z + s * 0.1], [x, y + 0.17, z + s * 0.16], [x, y + 0.05, z + s * 0.14], [x, y + 0.04, z + s * 0.07]], 0.009, 5, 8), M.steel);
  };
  for (const z of ROWS) {
    k.add(lid(isle, 0.17, 1), M.concrete, { at: [0, 0, z], edge: 0 }); k.add(sweep(isle, [[0.02, 0], [0.02, 0.15], [0.0, 0.172], [-0.09, 0.172]]), paint, { at: [0, 0, z], edge: 0.5, tint: 0x8b8f92 }); blocks.push([0, z, ISLE, 0.62, 0.17], [-0.3, z, 0.24, 0.24, 1.15]); for (const x of PUMPS) blocks.push([x, z, 0.6, 0.3, 2.6]);
    for (const s of [-1, 1]) { const x = s * (ISLE - 0.42), r = 0.045; k.add(tube([[x, 0.1, z - 0.36], [x, 0.75, z - 0.36], [x, 0.98, z - 0.26], [x, 1.04, z], [x, 0.98, z + 0.26], [x, 0.75, z + 0.36], [x, 0.1, z + 0.36]], r, 10, 28), paint, { tint: T.yellow }); for (const q of [-0.36, 0.36]) k.add(lathe([[0.1, 0], [0.1, 0.02], [0.05, 0.03]], 10), M.steel, { at: [x, 0.172, z + q], rot: UP }); }
    for (const x of PUMPS) {
      const n = pump++ * 2; box(1.0, 0.1, 0.44, x, 0.22, z, T.dark); box(1.0, 0.86, 0.46, x, 0.7, z, T.white, 0.02); box(0.96, 0.4, 0.27, x, 1.32, z, T.dark); box(1.0, 0.03, 0.5, x, 1.14, z, T.grey, 0.008); box(1.0, 0.64, 0.48, x, 1.83, z, T.grey, 0.045);
      for (const s of [-1, 1]) { box(0.075, 2.08, 0.6, x + s * 0.54, 1.21, z, T.red, 0.028); box(0.02, 1.7, 0.42, x + s * 0.582, 1.2, z, T.white, 0.006); }
      box(1.17, 0.36, 0.36, x, 2.42, z, T.dark, 0.03);
      for (const s of [-1, 1]) {
        const ry = s > 0 ? 0 : Math.PI; face('door', 0.94, 0.8, x, 0.7, z + s * 0.2315, ry); face('face', 0.92, 0.56, x, 1.83, z + s * 0.2415, ry); face('no' + (n + (s > 0 ? 1 : 2)), 1.12, 0.31, x, 2.42, z + s * 0.1815, ry);
        for (const [dx, tint] of [[-0.2, T.dark], [0.2, T.yellow]]) { const hx = x + dx, side = Math.sign(dx); nozzle(hx, 1.3, z + s * 0.19, s, tint);
          k.add(tube([[x + side * 0.47, 2.18, z + s * 0.24], [x + side * 0.5, 2.05, z + s * 0.42], [x + side * 0.52, 1.3, z + s * 0.52], [x + side * 0.46, 0.62, z + s * 0.52], [x + side * 0.33, 0.46, z + s * 0.5], [hx + side * 0.02, 0.72, z + s * 0.44], [hx, 1.2, z + s * 0.33], [hx, 1.5, z + s * 0.27]], 0.0145, small ? 5 : 7, small ? 22 : 34), M.rubber); }
      }
    }
    // between the pumps: bin, windscreen washing station
    box(0.44, 0.9, 0.44, -0.3, 0.62, z, T.blue, 0.03); box(0.48, 0.09, 0.48, -0.3, 1.1, z, T.dark, 0.03); box(0.3, 0.14, 0.45, -0.3, 0.93, z, T.dark, 0.01); box(0.3, 0.3, 0.3, 0.32, 0.32, z, T.dark, 0.03); box(0.06, 0.95, 0.06, 0.32, 0.8, z, T.grey); box(0.34, 0.26, 0.26, 0.32, 1.35, z, T.white, 0.03); for (const q of [-0.07, 0.07]) k.add(tube([[0.32 + q, 0.4, z + 0.03], [0.32 + q * 1.4, 0.8, z + 0.1], [0.32 + q * 1.7, 1.12, z + 0.14]], 0.011, 5, 6), M.steel);
  }
  // ---- street sign: two posts, brand box, price board ----
  { const [x, z] = PYLON, h = 6.7; const bed = outline(1.5, 10.6, 0.7, 6).map(([a, b]) => [a + x, b + z + 0]); k.add(sweep(bed, [[0.0, 0], [0.0, 0.13], [-0.03, 0.16], [-0.16, 0.16], [-0.16, 0.08]]), M.concrete, { edge: 0 }); k.add(lid(bed.map(([a, b]) => [x + (a - x) * 0.8, z + (b - z) * 0.975]), 0.12, 1), paint, { edge: 0, tint: 0x2a231b });
    k.add(chamferBox(2.3, 0.55, 0.8, 0.05), M.concrete, { at: [x, 0.3, z] }); box(2.06, 1.0, 0.34, x, 1.02, z, T.blue, 0.02); box(2.2, h - 1.5, 0.42, x, (h + 1.5) / 2, z, T.white, 0.05); box(2.26, 0.07, 0.48, x, h - 1.62, z, T.dark, 0.01); blocks.push([x, z, 1.15, 0.4]);
    for (const s of [-1, 1]) { const ry = s > 0 ? 0 : Math.PI; face('sign', 2.04, 1.34, x, h - 0.8, z + s * 0.2125, ry); face('price', 2.04, 2.33, x, h - 2.95, z + s * 0.2125, ry); } }
  // ---- around the store (its front is at x = 8.8) ----
  { const X = 8.38, zi = 5.3; box(0.8, 1.86, 1.72, X, 0.95, zi, T.white, 0.03); face('ice', 1.66, 1.8, X - 0.402, 0.96, zi, -Math.PI / 2); blocks.push([X, zi, 0.42, 0.88, 1.88]);
    box(0.62, 0.14, 1.3, X, 0.1, 2.6, 0x8a6a44, 0.01); for (let i = 0; i < 3; i++) box(0.56 - i * 0.02, 0.29, 1.2, X, 0.33 + i * 0.3, 2.6, i === 2 ? T.pink : 0x2f74d0, 0.05); face('jugs', 1.18, 0.88, X - 0.285, 0.63, 2.6, -Math.PI / 2); blocks.push([X, 2.6, 0.32, 0.66, 1.1]);
    for (const z of [-3.6, -1.1, 1.5, 4.0]) { k.add(lathe([[0.085, 0], [0.085, 0.98], [0.06, 1.05], [0, 1.07]], 14), paint, { at: [7.55, 0.05, z], rot: UP, tint: T.yellow }); k.add(lathe([[0.087, 0], [0.087, 0.08]], 14), paint, { at: [7.55, 0.8, z], rot: UP, tint: T.dark }); blocks.push([7.55, z, 0.1, 0.1, 1.07]); }
    // propane cage against the south wall
    const px = 10.8, pz = 7.05; for (const dy of [0.08, 0.92, 1.76]) box(1.7, 0.04, 0.72, px, dy, pz, T.grey, 0.006); for (let i = 0; i <= 17; i++) for (const s of i % 17 ? [1] : [1, -1]) box(0.014, 1.68, 0.014, px - 0.85 + i * 0.1, 0.92, pz + s * 0.35, T.grey, 0.002, { edge: 0 }); for (let i = 0; i < 8; i++) k.add(lathe([[0.14, 0], [0.155, 0.04], [0.155, 0.36], [0.09, 0.45], [0.09, 0.56], [0, 0.56]], 12), paint, { at: [px - 0.62 + (i % 4) * 0.41, 0.1 + Math.floor(i / 4) * 0.84, pz], rot: UP, tint: T.white }); blocks.push([px, pz, 0.86, 0.4, 1.8]); }
  // ---- north side: air and vacuum, vent pipes, tank covers ----
  { const x = -7.6, z = -15.2; box(0.62, 0.12, 0.5, x, 0.08, z, T.dark); box(0.56, 1.5, 0.42, x, 0.88, z, T.blue, 0.04); face('air', 0.5, 1.4, x, 0.9, z + 0.212); k.add(tube([[x + 0.3, 1.3, z], [x + 0.5, 1.1, z + 0.1], [x + 0.52, 0.3, z + 0.12], [x + 0.75, 0.12, z + 0.2], [x + 0.95, 0.5, z + 0.05], [x + 0.62, 1.0, z], [x + 0.3, 1.0, z]], 0.026, 7, 40), M.rubber); blocks.push([x, z, 0.32, 0.26, 1.65]);
    for (let i = 0; i < 3; i++) { const vx = -10.6 + i * 0.32; k.add(lathe([[0.03, 0], [0.03, 3.6 + i * 0.12], [0.055, 3.62 + i * 0.12], [0.055, 3.75 + i * 0.12], [0, 3.8 + i * 0.12]], 10), paint, { at: [vx, 0, -15.5], rot: UP, tint: T.grey }); } box(0.9, 0.05, 0.05, -10.28, 1.6, -15.44, T.grey); blocks.push([-10.28, -15.5, 0.5, 0.1]);
    [[-9.4, T.red], [-8.2, T.white], [-7.0, T.blue], [-5.8, T.yellow]].forEach(([lx, tint]) => { k.add(lathe([[0.48, 0], [0.48, 0.012], [0.38, 0.016]], 24), paint, { at: [lx, 0.022, -9.3], rot: UP, tint }); k.add(lathe([[0.38, 0], [0.38, 0.018], [0, 0.02]], 24), M.steel, { at: [lx, 0.022, -9.3], rot: UP }); }); }

  // ---- put together ----
  const g = k.build('gasStation'), ang = Math.atan2(GAS.dir[1], GAS.dir[0]); g.add(new THREE.Mesh(mergeGeometries(printed.map(p => { for (const n of Object.keys(p.attributes)) if (!['position', 'normal', 'uv'].includes(n)) p.deleteAttribute(n); return p; })), ink));
  const sg = lid(outline(L - 0.02, W - 0.02, 0.44, 3), Y, -1), su = sg.attributes.uv, sp = sg.attributes.position; for (let i = 0; i < su.count; i++) su.setXY(i, (sp.getX(i) + L / 2) / L, 1 - (sp.getZ(i) + W / 2) / W); g.add(new THREE.Mesh(sg, soffitMaterial()));
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(SLAB[0], SLAB[1]).rotateX(-Math.PI / 2), slabMaterial(small)); slab.position.set(-0.7, 0.045, 0); slab.renderOrder = 2; g.add(slab);
  { // painted lines on the asphalt: parking bays along the north wall, arrows in and out
    const q = [], bar = (w, d, x, z, a = 0) => q.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).rotateY(a).translate(x, 0.047, z)), arrow = (x, z, a) => { const s = new THREE.Shape([[-0.09, -1.1], [0.09, -1.1], [0.09, 0.2], [0.34, 0.2], [0, 1.1], [-0.34, 0.2], [-0.09, 0.2]].map(p => new THREE.Vector2(...p))); q.push(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).rotateY(a).translate(x, 0.047, z)); };
    for (let i = 0; i <= 6; i++) bar(0.11, 4.9, -5.4 + i * 2.75, -14.4); arrow(-11.9, 0.6, -Math.PI / 2); arrow(-11.9, 5.2, Math.PI / 2); arrow(-3, -9.4, -Math.PI / 2); arrow(4, 10.6, Math.PI / 2);
    const m = new THREE.Mesh(mergeGeometries(q.map(p => (p.index ? p.toNonIndexed() : p))), wornMaterial({ color: 0xc9c9c2, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -6 }, true)); m.renderOrder = 4; g.add(m); }
  g.position.set(GAS.c[0], 0, GAS.c[1]); g.rotation.y = -ang; g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = true; } }); slab.castShadow = false;
  // the canopy lights the forecourt, the cars and whoever walks under it
  for (const x of small ? [0] : [-4.4, 4.4]) { const l = new THREE.PointLight(0xfff1e0, small ? 26 : 17, small ? 19 : 15, 1.7); l.position.set(x, Y - 1.0, 0); /* lower than the lamps, or the ceiling right above it burns out */ g.add(l); }
  for (const [x, z, hx, hz, top] of blocks) col.addPoly([[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([a, b]) => gasWorld(x + a, z + b)), false, top, MAT.METAL); // shots clear what is low
  g.userData = { tris: g.children.reduce((s, m) => s + (m.isMesh ? (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 : 0), 0) };
  return g;
}
