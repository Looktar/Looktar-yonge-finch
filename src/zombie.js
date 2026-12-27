import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { unbend } from './combat.js';

// Rigged character: Soldier.glb from the three.js examples (Mixamo rig). Michelle was dropped in v0.6.0 (cartoon look).
// Both use the same mixamorig skeleton, so the soldier's Walk/Run/Idle clips drive both.
const B = n => 'mixamorig' + n;
const MOVED = ['Spine', 'Spine1', 'Neck', 'Head', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm', 'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg', 'LeftFoot', 'RightFoot']; // bones posed here
const BONES = [...MOVED, 'Hips', 'LeftHand', 'RightHand'];

export async function loadZombieAssets(onProgress) {
  const loader = new GLTFLoader();
  // iOS refuses blob: and data: URLs for buffers and images inside the claude.ai artifact sandbox. The models are glTF
  // JSON with the buffer inlined as base64 and images as plain files in chars/ (tools/split_char_images.py), so the
  // buffer is decoded here and handed to GLTFLoader as an in-memory GLB: no blob:/data: fetch ever happens.
  const load = async url => {
    const resp = await fetch(url); const txt = await resp.text(); if (onProgress) onProgress({ loaded: txt.length, total: txt.length });
    const json = JSON.parse(txt); const buf = json.buffers[0];
    const raw = atob(buf.uri.slice(buf.uri.indexOf(',') + 1)); const bin = new Uint8Array(raw.length); for (let k = 0; k < raw.length; k++) bin[k] = raw.charCodeAt(k);
    delete buf.uri; buf.byteLength = bin.length;
    const jb = new TextEncoder().encode(JSON.stringify(json)); const jl = (jb.length + 3) & ~3, bl = (bin.length + 3) & ~3;
    const glb = new Uint8Array(12 + 8 + jl + 8 + bl); const dv = new DataView(glb.buffer);
    dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, glb.length, true);
    dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true); glb.set(jb, 20); for (let k = 20 + jb.length; k < 20 + jl; k++) glb[k] = 0x20;
    const bo = 20 + jl; dv.setUint32(bo, bl, true); dv.setUint32(bo + 4, 0x004E4942, true); glb.set(bin, bo + 8);
    return new Promise((res, rej) => loader.parse(glb.buffer, '', res, rej));
  };
  const sol = await load('Soldier.json'); // Michelle (a cartoon dancer) no longer used: one realistic rig, varied per zombie
  const clips = {};
  for (const c of sol.animations) clips[c.name] = c;
  const strip = (clip, keepY) => {
    const c = clip.clone();
    c.tracks = c.tracks.filter(t => !(t.name.endsWith('.position') && !t.name.includes('Hips')));
    for (const t of c.tracks) if (t.name.endsWith('.position')) {
      if (!keepY) { c.tracks = c.tracks.filter(x => x !== t); continue; }
      const v = t.values; const x0 = v[0], z0 = v[2]; for (let i = 0; i < v.length; i += 3) { v[i] = x0; v[i + 2] = z0; }
    }
    return c;
  };
  // put both rigs in their T-pose so rest orientations line up
  const tpose = gltf => { const c = gltf.animations.find(a => a.name === 'TPose'); if (!c) return; const mx = new THREE.AnimationMixer(gltf.scene); mx.clipAction(c).play(); mx.update(0); gltf.scene.updateMatrixWorld(true); mx.stopAllAction(); };
  tpose(sol);
  const prep = (gltf, height, cl) => {
    const scene = gltf.scene; scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(scene); const h = box.max.y - box.min.y;
    return { scene, scale: height / h, clips: cl };
  };
  const solClips = { walk: strip(clips.Walk, true), run: strip(clips.Run, true), idle: strip(clips.Idle, true) };
  tpose(sol);
  return { soldier: prep(sol, 1.8, solClips) };
}

function zombify(mat, uni) {
  const m = mat.clone();
  m.onBeforeCompile = sh => {
    sh.uniforms.uFlash = uni.uFlash; sh.uniforms.uSeed = uni.uSeed; sh.uniforms.uTint = uni.uTint; sh.uniforms.uNS = uni.uNS;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vZP;').replace('#include <skinning_vertex>', '#include <skinning_vertex>\nvZP = transformed;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vZP; uniform float uFlash; uniform float uSeed; uniform vec3 uTint; uniform float uNS; float zBlood;
      float zh(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
      float zn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
        return mix(mix(mix(zh(i),zh(i+vec3(1,0,0)),f.x),mix(zh(i+vec3(0,1,0)),zh(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(zh(i+vec3(0,0,1)),zh(i+vec3(1,0,1)),f.x),mix(zh(i+vec3(0,1,1)),zh(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.299,0.587,0.114));
        float skin = smoothstep(0.03, 0.12, c.r - c.b) * smoothstep(0.0, 0.05, c.r - c.g) * step(0.06, l);
        vec3 dead = vec3(l*0.95, l*1.05, l*0.82) * vec3(0.8, 0.9, 0.72);
        c = mix(c, dead, skin * 0.9);
        c = mix(c, vec3(l) * vec3(0.92, 0.95, 0.9), 0.35);
        vec3 sp = vZP * uNS + uSeed;  /* ~15 cm blobs */
        float grime = zn(sp * 1.0) * 0.7 + zn(sp * 4.0) * 0.3; float blood = smoothstep(0.72, 0.86, zn(sp * 0.6 + 7.0));
        float drip = smoothstep(0.76, 0.9, zn(vec3(sp.x * 2.0, sp.y * 0.25, sp.z * 2.0) + 3.0)); zBlood = max(blood, drip * 0.8);
        c *= (0.42 + 0.4 * grime) * 0.8; /* filthy, sun-faded: the bare white armour read as clean plastic */
        c = mix(c, vec3(0.05, 0.008, 0.006), zBlood * 0.85); /* dried, dark blood */
        c *= uTint; c = mix(c, vec3(0.9, 0.85, 0.85), uFlash);
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(roughnessFactor, 0.6), 0.35, zBlood);');
  };
  m.customProgramCacheKey = () => 'zomb-' + (mat.map ? 1 : 0) + (mat.normalMap ? 1 : 0) + mat.type;
  return m;
}


const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffa060 });
const eyeGeo = new THREE.SphereGeometry(1, 6, 4);

export class ZombieActor {
  constructor(assets, kind) {
    const src = kind === 'woman' ? assets.woman : assets.soldier; this.kind = kind;
    this.root = new THREE.Group(); this.body = SkeletonUtils.clone(src.scene); this.root.add(this.body);
    this.baseScale = src.scale; this.body.scale.setScalar(src.scale); this.body.rotation.y = Math.PI;
    this.uni = { uFlash: { value: 0 }, uSeed: { value: Math.random() * 50 }, uTint: { value: new THREE.Color(1, 1, 1) }, uNS: { value: 6 } };
    { let ms = 1; this.body.traverse(o => { if (o.isSkinnedMesh) { const w = new THREE.Vector3(); o.updateWorldMatrix(true, false); o.getWorldScale(w); ms = w.x; } }); this.uni.uNS.value = 6 * ms; }
    this.body.traverse(o => { if (o.isMesh) { o.material = zombify(o.material, this.uni); o.frustumCulled = false; } });
    this.bones = {}; for (const n of BONES) this.bones[n] = this.body.getObjectByName(B(n)); this.moved = MOVED.map(n => this.bones[n]).filter(Boolean); this.base = this.moved.map(o => o.quaternion.clone());
    this.mixer = new THREE.AnimationMixer(this.body);
    this.actions = {}; for (const k in src.clips) { this.actions[k] = this.mixer.clipAction(src.clips[k]); }
    this.cur = null;
    // glowing eyes on the head bone
    this.root.updateMatrixWorld(true); const hb = this.bones.Head; const hp = hb.getWorldPosition(new THREE.Vector3());
    const ws = new THREE.Vector3(); hb.getWorldScale(ws);
    for (const sx of [-1, 1]) { const e = new THREE.Mesh(eyeGeo, eyeMat); const wp = hp.clone().add(new THREE.Vector3(sx * 0.032, 0.075, 0.095)); hb.worldToLocal(wp); e.position.copy(wp); e.scale.setScalar(0.012 / ws.x); hb.add(e); }
    this.headWorld = new THREE.Vector3();
  }
  /* advance the clip. The mixer only writes a bone when its value has changed, so the poses added on top of the last frame are
     taken off first; otherwise they would pile up on every bone the clip holds still */
  animate(dt) { this.moved.forEach((o, i) => o.quaternion.copy(this.base[i])); this.mixer.update(dt); this.moved.forEach((o, i) => this.base[i].copy(o.quaternion)); }
  // world position of a bone, for hit testing
  at(name) { const o = this.bones[name]; if (!o) return null; const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; }
  play(name, timeScale) {
    const a = this.actions[name]; a.timeScale = timeScale;
    if (this.cur === a) return; if (this.cur) this.cur.fadeOut(0.25); a.reset().fadeIn(0.25).play(); a.time = Math.random() * a.getClip().duration; this.cur = a;
  }
}

// procedural zombie layer on top of the clip
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _ax = new THREE.Vector3();
function rotateWorld(bone, axis, angle) { // apply a world-space rotation to a bone
  bone.parent.getWorldQuaternion(_q2); _q.setFromAxisAngle(axis, angle);
  const w = _q2.clone().multiply(bone.quaternion); w.premultiply(_q); bone.quaternion.copy(_q2.invert().multiply(w)); bone.updateMatrixWorld(true);
}
function aimBone(bone, dirWorld, amount) { // point bone's +Y toward dirWorld (blend)
  bone.getWorldQuaternion(_q); _v.copy(_up).applyQuaternion(_q); const target = _q2.setFromUnitVectors(_v, _v2.copy(dirWorld).normalize()).multiply(_q);
  const w = _q.clone().slerp(target, amount); bone.parent.getWorldQuaternion(_q2); bone.quaternion.copy(_q2.invert().multiply(w)); bone.updateMatrixWorld(true);
}
const N = new THREE.Vector3(), P = new THREE.Vector3(), U = new THREE.Vector3(), _d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const mixDir = (n, p, u, down = 0) => _d.copy(N).multiplyScalar(n).addScaledVector(P, p).addScaledVector(U, u).addScaledVector(Y, -down); // front, left, headwards, down
export const DROP = 0.47; // how far the hips come down when kneeling (m)

/* everything that is added to the clip. z.body: reactions to hits (combat.js); f: fallAt() of a dying one, else null.
   N, P, U: the body's front, left and up, which tip over together with it */
export function zombiePose(a, z, t, f = null) {
  const b = a.bones, run = z.type === 'run' && !(z.body && z.body.limp), R = z.body, limp = f ? f.limp : 0, live = 1 - limp, q = a.root.quaternion; N.set(0, 0, 1).applyQuaternion(q); P.set(1, 0, 0).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q); _ax.copy(P);
  a.root.updateMatrixWorld(true);
  const kn = f ? Math.max(f.knees, (z.knelt || 0) * (1 - unbend(f.tilt))) : R ? R.kneel : 0, seed = z.seed, sw = z.swing > 0 ? Math.sin(z.swing / 0.35 * Math.PI) : 0;
  // torso: stoop, sway, and the push of the last hit
  if (R && b.Spine && Math.abs(R.yaw.x) + Math.abs(R.pitch.x) > 0.01) { rotateWorld(b.Spine, U, R.yaw.x); rotateWorld(b.Spine, P, R.pitch.x * 0.55); }
  if (b.Spine1) rotateWorld(b.Spine1, P, (run ? 0.35 : 0.22) * live + Math.sin(z.phase * 2) * 0.04 * live + (z.swing > 0 ? 0.2 : 0) + (R ? R.pitch.x * 0.6 : 0) + kn * 0.18 * live);
  if (b.Neck) rotateWorld(b.Neck, N, (Math.sin(t * 0.7 + seed) * 0.25 + z.lean) * live + (R ? R.turn.x * 0.25 : 0));
  if (b.Head) { rotateWorld(b.Head, P, (-0.25 + Math.sin(t * 1.3 + seed) * 0.12) * live + (R ? R.nod.x : 0) + limp * 0.15); const turn = (R ? R.turn.x : 0) + limp * Math.sin(seed * 5) * 0.8; if (Math.abs(turn) > 0.01) rotateWorld(b.Head, U, turn); }
  // legs: one knee on the ground (the leg that was hit); in death both give way
  if (kn > 0.01) {
    const s = R ? R.side : 1; for (const side of [-1, 1]) {
      const up = side > 0 ? b.LeftUpLeg : b.RightUpLeg, leg = side > 0 ? b.LeftLeg : b.RightLeg, foot = side > 0 ? b.LeftFoot : b.RightFoot, knee = side === s || (f && f.knees > 0.3); if (!up || !leg) continue;
      aimBone(up, knee ? mixDir(0.22, side * 0.12, -1) : mixDir(1, side * 0.28, -0.08), kn); aimBone(leg, knee ? mixDir(-1, side * 0.05, -0.1) : mixDir(-0.12, 0, -1), kn); if (foot) aimBone(foot, knee ? mixDir(-0.5, 0, -1) : mixDir(1, 0, -0.55), kn);
    }
  }
  // arms: reaching out (walkers), flailing (runners), striking; a hit arm hangs, a dead one falls where it likes
  for (const side of [-1, 1]) {
    const arm = side > 0 ? b.LeftArm : b.RightArm, fore = side > 0 ? b.LeftForeArm : b.RightForeArm; if (!arm) continue; const hurt = R ? R.arm[side > 0 ? 0 : 1] : 0, k = live * (1 - Math.min(1, hurt * 1.4));
    aimBone(arm, mixDir(1, side * (0.18 + z.armOff), -0.25 - sw * 0.9 + Math.sin(z.phase + side) * 0.12), (run ? 0.35 : 0.85) * k); if (fore && !run) aimBone(fore, mixDir(1, 0, -0.15 - sw * 0.6), 0.6 * k);
    if (hurt > 0.01 && !f) { aimBone(arm, mixDir(-0.35, side * 0.3, -1), Math.min(1, hurt * 1.4) * 0.8); if (fore) aimBone(fore, mixDir(0.1, side * 0.2, -1), Math.min(1, hurt * 1.4) * 0.6); }
    if (limp > 0) {
      const w = f.tilt * f.tilt, r1 = Math.sin(seed * 3 + side * 2), r2 = Math.sin(seed * 7 + side); aimBone(arm, mixDir(0.05 * (1 - w), side * (0.2 + w * 0.75), -1 + w * (1 + r1 * 0.8), w * 0.22), limp); if (fore) aimBone(fore, mixDir(0.25 * (1 - w), side * w * (0.5 + 0.5 * r2), -1 + w * (1.2 + r2 * 0.9), w * 0.12), limp);
      const up = side > 0 ? b.LeftUpLeg : b.RightUpLeg, leg = side > 0 ? b.LeftLeg : b.RightLeg, bent = Math.sin(seed * 11) * side > 0 ? 0.55 : 0.1, lk = limp * w * (1 - Math.min(1, kn)); if (up && leg && lk > 0.01) { aimBone(up, mixDir(0, side * (0.12 + bent), -1, 0.03), lk); aimBone(leg, mixDir(0, side * (0.1 - bent), -1, 0.05), lk); }
    }
  }
  if (b.Head) b.Head.getWorldPosition(a.headWorld);
}

const _qa = new THREE.Quaternion();
/* stands the body up, or tips it over: x, z feet; gy ground; yaw; F, f: fallOf() and fallAt() of a dying one; kn: kneeling 0..1 */
export function placeBody(a, x, gy, z, yaw, sc, kn = 0, F = null, f = null) {
  const r = a.root; r.quaternion.setFromAxisAngle(Y, yaw + (f ? F.twist * f.twist : 0)); let y = gy;
  if (f) { const s = Math.sin(yaw), c = Math.cos(yaw), L = Math.hypot(F.dir[0], F.dir[1]) || 1, dx = (s * F.dir[0] + c * F.dir[1]) / L, dz = (c * F.dir[0] - s * F.dir[1]) / L; r.quaternion.premultiply(_qa.setFromAxisAngle(_d.set(dz, 0, -dx), f.tilt * Math.PI / 2)); y += f.y + 0.13 * sc * Math.max(0, f.tilt); }
  r.position.set(x, y, z); if (kn > 0) r.position.addScaledVector(U.set(0, 1, 0).applyQuaternion(r.quaternion), -DROP * sc * kn);
}
