// Trees in leaf and hedges. Every tree is a real one: position, height and crown width come from the 2023 lidar
// (data_tl.js) and the city's street-tree inventory. A handful of template trees is instanced (the video's method);
// crowns are cards of leaves whose normals point away from the crown, so they light like a volume, not like paper.
import * as THREE from 'three';
import { TL } from './data_tl.js';

export const TREE_T = { value: 0 }; // wind clock, seconds
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// lidar crowns: [{ x, z, H, r }]
export function lidarTrees() { let x = 0, z = 0; return TL.split(';').map(s => { const v = s.split(',').map(Number); x += v[0]; z += v[1]; return { x, z, H: v[2], r: v[3] / 2 }; }); }

// joins the city inventory (species group, exact trunk position) with the lidar (true size): nothing is invented
// The shop pavements of Yonge Street have no trees (Apple Look Around, 2026): what the lidar sees there are lamps, signs and banners.
export function noTrees(x, z) { const o = x + 3 - (z - 92) * 0.18; return (z > 200 && z < 420 && Math.abs(o) < 20) || (z > -92 && z < -8 && o > 4 && o < 21); }

export function mergeTrees(city, lidar) {
  const cell = new Map(), key = (x, z) => Math.floor(x / 6) + ',' + Math.floor(z / 6), out = [];
  lidar.forEach(t => { const k = key(t.x, t.z); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(t); });
  for (const c of city) {
    let best = null, bd = 4.5 ** 2; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of cell.get(key(c.x + i * 6, c.z + j * 6)) || []) { const d = (t.x - c.x) ** 2 + (t.z - c.z) ** 2; if (!t.used && d < bd) { bd = d; best = t; } }
    if (best) { best.used = true; out.push({ x: c.x, z: c.z, H: best.H, r: best.r, ev: c.ev }); } else if (!c.lidarOnly) out.push({ x: c.x, z: c.z, H: c.H, r: c.H * 0.3, ev: c.ev });
  }
  for (const t of lidar) if (!t.used) out.push({ x: t.x, z: t.z, H: t.H, r: t.r, ev: t.H > 7 && t.H / t.r > 5.4 });
  return out;
}

// ---- texture atlas: broad leaves | small leaflets / needles | bark, in neutral greys so the instance colour tints them ----
function atlas() {
  const S = 1024, Q = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(91);
  const leaf = (x, y, a, L, w, v) => { g.save(); g.translate(x, y); g.rotate(a); const k = Math.round(v); g.fillStyle = `rgb(${k},${k},${Math.round(k * 0.86)})`; g.beginPath(); g.moveTo(-L / 2, 0); g.quadraticCurveTo(-L * 0.1, -w, L / 2, 0); g.quadraticCurveTo(-L * 0.1, w, -L / 2, 0); g.fill(); g.strokeStyle = `rgba(255,255,240,.22)`; g.lineWidth = 1; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(L / 2, 0); g.stroke(); g.restore(); };
  const cluster = (ox, oy, n, L, W) => {
    const lobes = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 6.28 + r(), d = 95 + r() * 75; return [Math.cos(a) * d, Math.sin(a) * d, 45 + r() * 38]; }); lobes.push([0, 0, 95]);
    g.strokeStyle = '#6a6258'; g.lineCap = 'round'; for (const l of lobes) { g.lineWidth = 3; g.beginPath(); g.moveTo(ox, oy); g.quadraticCurveTo(ox + l[0] * 0.4 + 10, oy + l[1] * 0.5, ox + l[0] * 1.3, oy + l[1] * 1.3); g.stroke(); }
    for (let i = 0; i < n; i++) { const l = lobes[Math.floor(r() * lobes.length)], a = r() * 6.28, d = Math.sqrt(r()) * l[2]; const x = l[0] + Math.cos(a) * d, y = l[1] + Math.sin(a) * d; if (Math.hypot(x, y) > Q / 2 - 22) continue; const k = i / n; leaf(ox + x, oy + y, r() * 6.28, L * (0.75 + r() * 0.5), W * (0.75 + r() * 0.5), 95 + k * 95 + r() * 55); } // later = nearer the viewer = brighter
  };
  cluster(Q / 2, Q / 2, 900, 32, 13); cluster(Q * 1.5, Q / 2, 1500, 22, 7);
  // needle branch: a drooping central twig with dense needles
  g.save(); g.translate(0, Q); for (let b = 0; b < 9; b++) { const y0 = Q * (0.12 + b * 0.095), len = Q * (0.92 - Math.abs(b - 3.5) * 0.09); for (let i = 0; i < 120; i++) { const t = i / 120, x = 14 + t * (len - 30), y = y0 + t * t * 34; const k = 85 + r() * 130; g.strokeStyle = `rgb(${k},${k},${k * 0.95})`; g.lineWidth = 2.6; const L = 26 * (1 - t * 0.6); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + L * 0.6, y + s * L * (0.5 + r() * 0.4)); g.stroke(); } } } g.restore();
  // bark: vertical fissures, opaque
  g.save(); g.translate(Q, Q); g.beginPath(); g.rect(0, 0, Q, Q); g.clip(); g.fillStyle = '#b9b3aa'; g.fillRect(0, 0, Q, Q); for (let i = 0; i < 900; i++) { const x = r() * Q, y = r() * Q, k = 90 + r() * 130; g.strokeStyle = `rgba(${k},${k * 0.96},${k * 0.9},.6)`; g.lineWidth = 1.5 + r() * 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - 0.5) * 14, y + 25, x + (r() - 0.5) * 10, y + 40 + r() * 50); g.stroke(); } g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const UVQ = { broad: [0, 0.5], fine: [0.5, 0.5], needle: [0, 0], bark: [0.5, 0] }; // lower-left corner of each quadrant

class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.t = []; this.i = []; }
  // quad centred at c spanned by half-vectors a, b; every corner shares normal n; tint = [r, g, b, weight], ao
  card(c, a, b, n, q, ao, tint = [0, 0, 0, 0]) {
    const o = this.p.length / 3, [u, v] = UVQ[q], e = 0.004, S = 0.5 - 2 * e;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(c.x + a.x * s + b.x * t, c.y + a.y * s + b.y * t, c.z + a.z * s + b.z * t); this.n.push(n.x, n.y, n.z); this.uv.push(u + e + (s + 1) / 2 * S, v + e + (t + 1) / 2 * S); this.t.push(...tint.slice(0, 3).map(k => k * ao), ao, tint[3]); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tube(a, b, ra, rb, k, ao = 1) {
    const d = b.clone().sub(a).normalize(), s = new THREE.Vector3(1, 0, 0).cross(d).lengthSq() < 0.1 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), x = s.cross(d).normalize(), y = d.clone().cross(x), o = this.p.length / 3, [u, v] = UVQ.bark, L = a.distanceTo(b);
    for (let i = 0; i <= k; i++) { const t = i / k * Math.PI * 2, n = x.clone().multiplyScalar(Math.cos(t)).addScaledVector(y, Math.sin(t)); for (const [q, r, w] of [[a, ra, 0], [b, rb, 1]]) { this.p.push(q.x + n.x * r, q.y + n.y * r, q.z + n.z * r); this.n.push(n.x, n.y, n.z); this.uv.push(u + 0.01 + i / k * 0.48, v + 0.01 + w * Math.min(0.48, L * 0.16)); this.t.push(BARK[0] * ao, BARK[1] * ao, BARK[2] * ao, ao, 1); } }
    for (let i = 0; i < k; i++) { const q = o + i * 2; this.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); const c = [], w = []; for (let i = 0; i < this.t.length; i += 5) { c.push(this.t[i], this.t[i + 1], this.t[i + 2]); w.push(this.t[i + 3], this.t[i + 4]); } g.setAttribute('aTint', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(w, 2)); g.setIndex(this.i); return g; }
}
const BARK = [0.13, 0.105, 0.085], V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

// templates are 10 m tall with a crown radius of 3.5 m; instances scale them to the measured size
const H0 = 10, R0 = 3.5;
// near: 1 full, 0 middle distance, -1 far away (a few large cards)
function deciduous(seed, tex, lod) {
  const near = lod > 0, dot = lod < 0;
  const r = rng(seed), B = new Builder(), fork = V((r() - 0.5) * 0.3, 2.7 + r() * 0.5, (r() - 0.5) * 0.3), C = V(0, 6.3, 0);
  // the crown is a cluster of lobes, each a rounded mass of foliage
  const lobes = [[V(0, 7.9, 0), 1.9]]; const n1 = 5 + Math.floor(r() * 2); for (let i = 0; i < n1; i++) { const a = (i + r() * 0.5) / n1 * 6.28, d = 1.5 + r() * 0.5; lobes.push([V(Math.cos(a) * d, 4.6 + r() * 1.1, Math.sin(a) * d), 1.45 + r() * 0.4]); }
  for (let i = 0; i < 4; i++) { const a = (i + 0.5 + r() * 0.4) / 4 * 6.28; lobes.push([V(Math.cos(a) * 1.25, 6.6 + r() * 0.8, Math.sin(a) * 1.25), 1.5 + r() * 0.35]); }
  B.tube(V(0, -0.1, 0), V(fork.x * 0.4, 1.2, fork.z * 0.4), 0.16, 0.12, near ? 8 : 4); B.tube(V(fork.x * 0.4, 1.2, fork.z * 0.4), fork, 0.12, 0.1, near ? 8 : 4);
  if (near) for (const [c, R] of lobes) { const m = fork.clone().lerp(c, 0.5).add(V((r() - 0.5) * 0.3, -0.15, (r() - 0.5) * 0.3)); B.tube(fork, m, 0.07, 0.045, 5, 0.75); B.tube(m, c.clone().addScaledVector(UP, R * 0.4), 0.045, 0.015, 4, 0.6); }
  // leaves: a shell on every lobe plus a loose scatter through the whole crown, so the lobes melt into one ragged mass
  const put = (p, dir, s) => {
    const out = p.clone().sub(C); out.y *= 0.85; const depth = Math.min(1, out.length() / 3.4), nrm = out.normalize().addScaledVector(dir, 0.3).addScaledVector(UP, 0.35).normalize();
    const f = dir.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.5)).normalize(), x = f.clone().cross(Math.abs(f.y) > 0.9 ? V(1, 0, 0) : UP).normalize(), yv = x.clone().cross(f), t = r() * 6.28;
    B.card(p, x.clone().multiplyScalar(Math.cos(t) * s).addScaledVector(yv, Math.sin(t) * s), yv.clone().multiplyScalar(Math.cos(t) * s).addScaledVector(x, -Math.sin(t) * s), nrm, tex, (0.5 + 0.5 * depth * depth) * (0.82 + 0.18 * nrm.y) * (0.88 + r() * 0.24));
  };
  const N = near ? 22 : dot ? 1 : 6, sz = near ? 0.72 : dot ? 1.75 : 0.98;
  for (const [c, R] of lobes) for (let k = 0; k < N; k++) { const y = 1 - (k + 0.5) / N * 1.75, a = k * 2.39996 + r(), h = Math.sqrt(Math.max(0, 1 - y * y)), dir = V(Math.cos(a) * h, y, Math.sin(a) * h); put(c.clone().addScaledVector(dir, R * (0.45 + r() * 0.6)), dir, sz * (0.7 + r() * 0.6)); }
  const M = near ? 150 : dot ? 17 : 46; for (let k = 0; k < M; k++) { const y = 1 - (k + 0.5) / M * 1.8, a = k * 2.39996, h = Math.sqrt(Math.max(0, 1 - y * y)), dir = V(Math.cos(a) * h, y, Math.sin(a) * h), q = 0.72 + r() * 0.36; put(V(dir.x * 3.1 * q, 6.4 + dir.y * (dir.y > 0 ? 3.2 : 2.5) * q, dir.z * 3.1 * q), dir, sz * (0.6 + r() * 0.55)); }
  return B.geometry();
}
function conifer(lod) {
  const near = lod > 0;
  const r = rng(808), B = new Builder(); B.tube(V(0, -0.1, 0), V(0, 9.2, 0), 0.2, 0.03, near ? 6 : 4, 0.6);
  const tiers = near ? 13 : lod < 0 ? 4 : 6; for (let t = 0; t < tiers; t++) {
    const k = t / tiers, y = 1.1 + k * 8.6, R = R0 * (1 - k) ** 0.85 + 0.25, n = near ? 9 - Math.floor(k * 4) : 5;
    for (let i = 0; i < n; i++) { const a = (i / n + r() * 0.1) * 6.28 + t * 0.7, d = V(Math.cos(a), -0.32 - r() * 0.15, Math.sin(a)).normalize(), side = V(-Math.sin(a), (r() - 0.5) * 0.7, Math.cos(a)).normalize(); B.card(V(0, y, 0).addScaledVector(d, R * 0.52), d.clone().multiplyScalar(R * 0.55), side.multiplyScalar((near ? 0.5 : 0.85) * (0.5 + R * 0.28)), V(d.x, 0.75, d.z).normalize(), 'needle', 0.5 + 0.5 * k); }
  }
  // dark core so the sky does not show through the trunk line
  for (const a of [0, 1.05, 2.1]) B.card(V(0, 4.9, 0), V(Math.cos(a) * 1.3, 0, Math.sin(a) * 1.3), V(0, 3.9, 0), UP, 'needle', 0.34);
  return B.geometry();
}
function hedge() { // 2 m of clipped hedge, 1 m tall
  const r = rng(5), B = new Builder(), G = [0.016, 0.024, 0.01, 1];
  for (const [c, a, b, n] of [[V(0, 0.45, 0.3), V(1, 0, 0), V(0, 0.45, 0), V(0, 0, 1)], [V(0, 0.45, -0.3), V(-1, 0, 0), V(0, 0.45, 0), V(0, 0, -1)], [V(0, 0.9, 0), V(1, 0, 0), V(0, 0, -0.3), UP]]) B.card(c, a, b, n, 'bark', 1, G);
  for (let i = 0; i < 26; i++) { const s = i % 3, x = -0.95 + (i + r()) / 26 * 1.9, f = s === 0 ? V(0, 0.4, 1) : s === 1 ? V(0, 1, 0) : V(0, 0.4, -1), p = s === 1 ? V(x, 0.92, (r() - 0.5) * 0.5) : V(x, 0.2 + r() * 0.6, f.z * 0.33), n = f.clone().normalize(), q = n.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.7)).normalize(), u = q.clone().cross(V(0.3, 0.2, 1)).normalize(), w = u.clone().cross(q); B.card(p, u.multiplyScalar(0.34), w.multiplyScalar(0.34), n, 'fine', 0.45 + 0.55 * p.y); }
  return B.geometry();
}

function shrub() { // loose clump, 1 m across and 1 m tall before scaling
  const r = rng(17), B = new Builder(); for (const a of [0, 1.57]) B.card(V(0, 0.3, 0), V(Math.cos(a) * 0.3, 0, Math.sin(a) * 0.3), V(0, 0.3, 0), UP, 'broad', 0.3);
  for (let i = 0; i < 17; i++) { const y = 1 - (i + 0.5) / 17 * 0.95, a = i * 2.39996, h = Math.sqrt(1 - y * y * 0.9), n = V(Math.cos(a) * h, y, Math.sin(a) * h).normalize(), p = V(n.x * 0.36, 0.14 + y * 0.6, n.z * 0.36), f = n.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5)).normalize(), u = f.clone().cross(V(0.3, 0.2, 1)).normalize(), w = u.clone().cross(f); B.card(p, u.multiplyScalar(0.27), w.multiplyScalar(0.27), n.addScaledVector(UP, 0.5).normalize(), i % 3 ? 'fine' : 'broad', 0.4 + 0.6 * y); }
  return B.geometry();
}

function foliageMaterial(sunDir) {
  const m = new THREE.MeshStandardMaterial({ map: atlas(), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78, metalness: 0, envMapIntensity: 0.55 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTreeT = TREE_T; sh.uniforms.uSunD = { value: sunDir.clone().normalize() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aTint; attribute vec2 aW; uniform float uTreeT; varying vec3 vLeaf; varying vec2 vLW;')
      .replace('#include <color_vertex>', 'vLeaf = mix(instanceColor * aW.x, aTint, aW.y); vLW = aW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 o = instanceMatrix[3].xyz; float k = (1.0 - aW.y) * smoothstep(1.0, 9.0, position.y); /* leaves stir, trunks stand */
        transformed += k * vec3(sin(uTreeT * 1.1 + o.x + position.y * 0.7), 0.35 * sin(uTreeT * 2.3 + position.x * 2.0 + o.z), cos(uTreeT * 0.9 + o.z + position.x)) * 0.07; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeaf; varying vec2 vLW; uniform vec3 uSunD;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { /* mip levels average the alpha of thin leaves away and far crowns would go bald: boost it by level */
        vec2 px = vMapUv * 1024.0; float lv = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))))); diffuseColor.a *= 1.0 + lv * 0.17; }`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vLeaf;')
      /* cards are lit by the crown's normal on both sides */
      .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= mix(0.4, 1.0, vLW.x); reflectedLight.indirectSpecular *= vLW.x * vLW.x;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { /* light shining through the leaves when looking towards the sun */
        vec3 sv = normalize((viewMatrix * vec4(uSunD, 0.0)).xyz); float bk = pow(max(0.0, dot(normalize(vViewPosition), -sv)), 3.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.82, 0.35) * bk * 0.9 * (1.0 - vLW.y) * vLW.x * vLW.x; }`);
  };
  return m;
}

// early October: mostly still green, some already turning
const GREENS = ['#7d9150', '#6f8547', '#88984f', '#667f45', '#919a4c'], TURN = ['#c0a040', '#c98a3c', '#b8663a'];
export function buildTrees(scene, trees, hedges, sunDir, nearR = 48, cull = null, shrubs = []) {
  const r = rng(61), mat = foliageMaterial(sunDir), grp = new THREE.Group(); grp.name = 'trees'; scene.add(grp);
  const T = [[511, 'broad'], [622, 'fine'], [733, 'broad'], null], geo = lod => T.map(t => t ? deciduous(t[0], t[1], lod) : conifer(lod)), gNear = geo(1), gFar = geo(0), gDot = cull ? geo(-1) : null, DOT = 62;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = V(0, 0, 0), s = V(0, 0, 0), col = new THREE.Color(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const chunks = new Map(), all = [];
  for (const t of trees) {
    const k = t.ev ? 3 : t.slim ? (r(), 1) : Math.floor(r() * 3), w = Math.max(t.r * 1.18, t.H * 0.2) / R0 * (0.95 + r() * 0.1), h = t.H / H0;
    m4.compose(p.set(t.x, 0, t.z), q.setFromAxisAngle(UP, r() * 6.28), s.set(w, h, w)); col.set(t.ev ? '#4a6148' : r() < 0.17 ? TURN[Math.floor(r() * 3)] : GREENS[Math.floor(r() * 5)]).multiplyScalar(0.85 + r() * 0.3);
    const o = { x: t.x, z: t.z, k, m: m4.clone(), c: col.clone(), near: false }; all.push(o); const id = cull ? k : k + '|' + Math.floor(t.x / 260) + '|' + Math.floor(t.z / 260); if (!chunks.has(id)) chunks.set(id, []); chunks.get(id).push(o);
  }
  // far trees in 260 m chunks so the camera can cull them; phones cull tree by tree instead (cull.js), in 4 draw calls
  for (const L of chunks.values()) { const im = new THREE.InstancedMesh(gFar[L[0].k], mat, L.length); L.forEach((o, i) => { o.im = im; o.i = i; im.setMatrixAt(i, o.m); im.setColorAt(i, o.c); }); im.computeBoundingSphere(); im.receiveShadow = true; im.matrixAutoUpdate = false; grp.add(im); if (cull) { L.it = cull.add(im, { far: DOT + 0.6, cut: true }); const dot = im.clone(); dot.geometry = gDot[L[0].k]; dot.name = 'treeDots'; grp.add(dot); cull.add(dot, { from: DOT, far: 400 }); } L.forEach(o => { o.it = L.it; }); }
  const MOST = 20, CAP = 90, near = gNear.map(g => { const im = new THREE.InstancedMesh(g, mat, CAP); im.setColorAt(0, col); im.count = 0; im.frustumCulled = false; im.userData.dynamic = true; im.castShadow = im.receiveShadow = true; im.matrixAutoUpdate = false; grp.add(im); return im; });
  if (hedges.length) { const im = new THREE.InstancedMesh(hedge(), mat, hedges.length); hedges.forEach((h, i) => { im.setMatrixAt(i, m4.compose(p.set(h[0], 0, h[1]), q.setFromAxisAngle(UP, h[2]), s.set(h[3] / 2, 0.85 + r() * 0.15, 1))); im.setColorAt(i, col.set('#5d7446').multiplyScalar(0.85 + r() * 0.25)); }); im.computeBoundingSphere(); im.receiveShadow = true; im.matrixAutoUpdate = false; grp.add(im); }
  if (shrubs.length) { const im = new THREE.InstancedMesh(shrub(), mat, shrubs.length); im.name = 'shrubs'; shrubs.forEach(([x, z, y, w, h, a, c], i) => { im.setMatrixAt(i, m4.compose(p.set(x, y, z), q.setFromAxisAngle(UP, a), s.set(w, h, w))); im.setColorAt(i, col.set(c).multiplyScalar(0.85 + r() * 0.3)); }); im.computeBoundingSphere(); im.receiveShadow = true; im.matrixAutoUpdate = false; grp.add(im); if (cull) cull.add(im, { far: 75 }); }
  const update = (px, pz) => {
    const n = [0, 0, 0, 0], dirty = new Set(); let r2 = nearR * nearR;
    if (cull) { const d = all.map(o => (o.x - px) ** 2 + (o.z - pz) ** 2).filter(v => v < r2).sort((a, b) => a - b); if (d.length > MOST) r2 = d[MOST]; } // phones: only the nearest trees in full, or a park costs too much
    for (const o of all) { const on = (o.x - px) ** 2 + (o.z - pz) ** 2 < r2 && n[o.k] < CAP; if (on && (!cull || cull.sees(o.x, 6, o.z, 9))) { near[o.k].setMatrixAt(n[o.k], o.m); near[o.k].setColorAt(n[o.k]++, o.c); } if (on !== o.near) { o.near = on; if (o.it) { o.it.hidden[o.i] = on ? 1 : 0; continue; } o.im.setMatrixAt(o.i, on ? ZERO : o.m); dirty.add(o.im); } }
    near.forEach((im, k) => { im.count = n[k]; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }); dirty.forEach(im => { im.instanceMatrix.needsUpdate = true; });
  };
  return { update, count: all.length };
}
