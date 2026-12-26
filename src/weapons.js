import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// First-person weapons: rigged, animated models with gloved arms (CC-BY, see CREDITS.md; packed by tools/pack_weapons.py).
// Gun space: -Z toward the muzzle, +Y up, +X to the shooter's right, metres, bore line at y = 0.014.
// Every model carries one long clip at 30 fps; the frame ranges below are its parts, and each part starts and ends in the
// idle pose, so the rig is posed by picking a frame rather than by blending actions.
const FPS = 30, BORE = 0.014;
export const RIGS = {
  rifle: {
    file: 'w_rifle.glb', node: 'carbine', s: 0.41, bore: 0.318, z: 0,
    muzzle: 1.386, eject: [0.03, 0.02, 0.3], sight: [0.459, -0.02], hip: [0.175, -0.2, -0.34], hipRoll: 0.07, lift: [-0.05, 0.085, 0.03, 0.14, 0.12, 0.3], adsZ: -0.2, fov: 52,
    fire: [0, 8, 1.2], draw: [205, 222, 1.3], reload: [8, 68], ev: [[23, 'magOut'], [46, 'magIn'], [55, 'bolt']],
    /* parts that stay back after the last round: which nodes, a frame that shows them back, and when the clip takes over */
    lock: { nodes: ['bolt', 'boltcatch'], at: 30, from: 24 }, cycle: ['bolt'],
  },
  shotgun: {
    file: 'w_shotgun.glb', node: 'shotgun', s: 0.0085, bore: 14.55, z: 0,
    muzzle: 82.94, eject: [0.03, 0.02, 22], sight: [18.12, -24.65], hip: [0.15, -0.165, -0.25], hipRoll: 0.05, lift: [-0.03, 0.08, 0, 0.12, 0.15, -0.35], adsZ: -0.24, fov: 58,
    fire: [0, 34, 1.45], draw: [164, 180, 1.2], shell: { in: [34, 46], loop: [46, 76], out: [76, 88], ev: 58 },
  },
  pistol: {
    file: 'w_pistol.glb', node: 'BPpistol', s: 0.0085, bore: 15.35, z: 0.125,
    muzzle: 42.94, eject: [0.015, 0.02, 20], sight: [17.31, -11.3], hip: [0.12, -0.13, -0.36], hipRoll: 0, lift: [-0.02, 0.05, 0, 0.08, 0.1, 0.1], adsZ: -0.42, fov: 60,
    fire: [225, 234, 1.2], fireLast: [0, 8, 1.2], draw: [142, 131, 1], reload: [9, 64], ev: [[17, 'magOut'], [43, 'magIn'], [50, 'rack']],
    lock: { nodes: ['slide', 'slidecatch', 'bullet', 'lid'], at: 10, from: 0 },
  },
};

const lerp = (a, b, t) => a + (b - a) * t, smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/* frame of the reload clip at progress p (0..1); a shotgun repeats its loop once per shell */
export function reloadFrame(R, p, shells = 1) {
  if (!R.shell) return lerp(R.reload[0], R.reload[1], p);
  const { in: a, loop: l, out: b } = R.shell, A = a[1] - a[0], L = l[1] - l[0], B = b[1] - b[0]; let f = p * (A + L * shells + B);
  if (f < A) return a[0] + f; f -= A; if (f < L * shells) return l[0] + f % L; return b[0] + Math.min(B, f - L * shells);
}
/* seconds the reload takes; `base` is the weapon's own figure for a magazine change */
export const reloadTime = (R, base, shells = 1) => R.shell ? (24 + 30 * shells) / FPS / 1.9 : base;
/* sound events of one reload as [progress, name] */
export function reloadEvents(R, shells = 1) {
  if (!R.shell) return R.ev.map(([f, n]) => [(f - R.reload[0]) / (R.reload[1] - R.reload[0]), n]);
  const { in: a, loop: l, out: b, ev } = R.shell, T = a[1] - a[0] + (l[1] - l[0]) * shells + b[1] - b[0];
  return Array.from({ length: shells }, (_, i) => [(a[1] - a[0] + (l[1] - l[0]) * i + ev - l[0]) / T, 'shell']);
}

class Rig {
  constructor(R) { this.R = R; this.fireT = 9; this.drawT = 9; this.last = null; this.ready = false; this.clip = R.fire; }
  mount(vm, gltf, arms, flash) {
    const R = this.R, root = new THREE.Group(), sc = gltf.scene; root.add(sc);
    root.rotation.y = Math.PI; root.scale.setScalar(R.s); root.position.set(0, BORE - R.bore * R.s, R.z); vm.add(root);
    this.mixer = new THREE.AnimationMixer(sc); this.act = this.mixer.clipAction(gltf.animations[0]); this.act.play(); this.nodes = {};
    vm.updateMatrixWorld(true); const scl = o => o.getWorldScale(new THREE.Vector3()).x; /* metres per model unit */
    sc.traverse(o => {
      this.nodes[o.name] = o; if (!o.isMesh) return; o.frustumCulled = false; const m = o.material;
      if (m.name === 'arms') { o.material = arms.mat || (arms.mat = wetGun(m, 110 * scl(o))); m.envMapIntensity = 0.7; }
      else if (m.name === 'lens') Object.assign(m, { emissive: new THREE.Color(0xff1000), emissiveIntensity: 2.2, color: new THREE.Color(0), roughness: 1, envMapIntensity: 0, depthWrite: false });
      else if (!m.userData.tuned) { m.userData.tuned = true; m.envMapIntensity = 1.25; m.normalScale.set(1, 1); wetGun(m, 160 * scl(o)); }
    });
    const grab = f => { this.pose(f); return (R.lock ? R.lock.nodes : []).map(n => { const o = this.nodes[n]; return [o, o.position.clone(), o.quaternion.clone()]; }); };
    this.open = grab(R.lock ? R.lock.at : 0); this.closed = grab(0);
    if (flash) { const hold = new THREE.Group(); hold.position.copy(flash.position); vm.add(hold); vm.updateMatrixWorld(true); this.nodes[R.node].attach(hold); flash.position.set(0, 0, 0); hold.add(flash); } /* the flash follows the recoiling gun */
    this.ready = true; this.last = null;
  }
  pose(f) { this.act.time = Math.max(0, Math.min(this.act.getClip().duration - 1e-3, f / FPS)); this.mixer.update(0); }
  /* raise and turn the gun while its magazine is being changed, so the hands stay in the picture: x, y, z, pitch, yaw, roll */
  lift(rl) { const e = rl < 0 ? 0 : smooth(rl / 0.16) * (1 - smooth((rl - 0.8) / 0.2)); return this.R.lift.map(v => v * e); }
  fire(last) { this.fireT = 0; this.drawT = 9; this.clip = last && this.R.fireLast || this.R.fire; }
  draw() { this.drawT = 0; this.fireT = 9; }
  /* rl: reload progress 0..1 or -1; shells: how many this reload loads; empty: the magazine ran dry */
  update(dt, rl, shells, empty) {
    if (!this.ready) return; const R = this.R; this.fireT += dt; this.drawT += dt; let f; const run = (c, t) => { const n = Math.abs(c[1] - c[0]), k = t * FPS * c[2]; return k >= n ? -1 : c[0] + Math.sign(c[1] - c[0]) * k; };
    if (rl >= 0) f = reloadFrame(R, rl, shells); else { const a = run(this.clip, this.fireT), b = run(R.draw, this.drawT); f = a >= 0 ? a : Math.max(0, b); }
    const kick = Math.max(0, 1 - this.fireT * 16), key = f + (empty ? 1000 : 0) + kick; if (key === this.last) return; this.last = key;
    this.pose(f);
    if (R.lock) {
      const own = rl >= 0 ? empty && f >= R.lock.from : !empty && f > 0; /* the clip itself moves these parts */
      if (!own) for (const [o, p, q] of empty ? this.open : this.closed) { o.position.copy(p); o.quaternion.copy(q); }
      if (R.cycle && rl < 0 && !empty && kick > 0) this.open.forEach(([o, p], i) => { if (R.cycle.includes(o.name)) o.position.lerpVectors(this.closed[i][1], p, kick); });
    }
  }
}

/* an empty viewmodel with its numbers in place; loadWeapons() fills in the model */
export function makeWeapon(kind) {
  const R = RIGS[kind], g = new THREE.Group(), z = u => R.z - u * R.s;
  g.userData = { rig: new Rig(R), muzzle: new THREE.Vector3(0, BORE, z(R.muzzle)), eject: new THREE.Vector3(R.eject[0], R.eject[1], z(R.eject[2])), sight: new THREE.Vector3(0, BORE + (R.sight[0] - R.bore) * R.s, z(-R.sight[1])),
    hip: new THREE.Vector3(...R.hip), hipRoll: R.hipRoll, adsZ: R.adsZ, fov: R.fov };
  return g;
}
export function loadWeapons(list, base = '', small = false) {
  const loader = new GLTFLoader().setPath(base + 'models/'), arms = {};
  return Promise.all(list.map(w => loader.loadAsync(w.vm.userData.rig.R.file).then(gltf => { if (small) gltf.scene.traverse(o => { if (o.isMesh) for (const k of ['map', 'normalMap', 'roughnessMap']) if (o.material[k]) o.material[k].anisotropy = 2; }); w.vm.userData.rig.mount(w.vm, gltf, arms, w.flash); })));
}

// rain droplets beaded on the gun after the shower: cellular dots in object space, glossy and slightly domed
function wetGun(mat, size = 140) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vOp; float gDrop; vec3 gDn;
      float dh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { vec3 q = vOp * ${size.toFixed(3)}; vec3 c = floor(q); vec3 f = fract(q) - 0.5; float h = dh(c); vec3 o = vec3(dh(c + 1.3), dh(c + 2.7), dh(c + 4.1)) - 0.5;
        vec3 d = f - o * 0.5; float r = 0.08 + 0.14 * dh(c + 7.7); float dist = length(d); gDrop = step(0.72, h) * (1.0 - smoothstep(r * 0.7, r, dist)); gDn = d / max(r, 1e-3);
        roughnessFactor = mix(roughnessFactor, 0.28, gDrop); diffuseColor.rgb *= mix(1.0, 0.8, gDrop); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(normal + (viewMatrix * vec4(gDn, 0.0)).xyz * gDrop * 0.6);`);
  };
  mat.customProgramCacheKey = () => 'wetgun' + size;
  return mat;
}

// ---------- muzzle flash & casings ----------
export function flashTextures() {
  const star = document.createElement('canvas'); star.width = star.height = 128; const g = star.getContext('2d'); g.translate(64, 64);
  for (let i = 0; i < 9; i++) { g.rotate(Math.PI * 2 / 9); const L = 40 + Math.random() * 24; const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, 'rgba(255,240,200,1)'); gr.addColorStop(0.5, 'rgba(255,170,60,0.7)'); gr.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -4); g.lineTo(L, 0); g.lineTo(0, 4); g.fill(); }
  const rg = g.createRadialGradient(0, 0, 0, 0, 0, 24); rg.addColorStop(0, 'rgba(255,255,230,1)'); rg.addColorStop(1, 'rgba(255,160,60,0)'); g.fillStyle = rg; g.fillRect(-64, -64, 128, 128);
  const side = document.createElement('canvas'); side.width = 128; side.height = 32; const s = side.getContext('2d'); const sg = s.createLinearGradient(0, 0, 128, 0); sg.addColorStop(0, 'rgba(255,240,200,1)'); sg.addColorStop(0.4, 'rgba(255,160,50,0.8)'); sg.addColorStop(1, 'rgba(255,80,10,0)'); s.fillStyle = sg; s.beginPath(); s.moveTo(0, 8); s.quadraticCurveTo(64, 0, 128, 16); s.quadraticCurveTo(64, 32, 0, 24); s.fill();
  return { star: new THREE.CanvasTexture(star), side: new THREE.CanvasTexture(side) };
}
export function makeFlash(tex) {
  const g = new THREE.Group(); const mk = (t) => new THREE.MeshBasicMaterial({ map: t, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const star = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), mk(tex.star)); g.add(star);
  for (const r of [0, Math.PI / 2]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.06).translate(0.11, 0, 0), mk(tex.side)); p.rotation.set(r, -Math.PI / 2, 0); p.rotateY(0); g.add(p); }
  g.children[1].rotation.set(0, Math.PI / 2, 0); g.children[2].rotation.set(Math.PI / 2, Math.PI / 2, 0);
  g.traverse(o => o.frustumCulled = false); g.visible = false; return g;
}
export function casingGeo(kind) { return kind === 1 ? new THREE.CylinderGeometry(0.0105, 0.0105, 0.065, 10) : new THREE.CylinderGeometry(0.0048, 0.0048, kind === 2 ? 0.019 : 0.045, 8); }
export const casingMats = () => [new THREE.MeshStandardMaterial({ color: 0xb08a3c, roughness: 0.3, metalness: 1.0 }), new THREE.MeshStandardMaterial({ color: 0x8a1a14, roughness: 0.5, metalness: 0.1 })];
