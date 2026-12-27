// Cars: six generic models (CC-BY, see CREDITS.md) packed by tools/blender_cars.py into one GLB and one texture atlas.
// Car space: front is +z, y up, tyres on y = 0. Every car is an instance; the ones near the player get the full model
// (body with interior, lamps, plates, wheels + see-through glass), the rest a closed shell with a sixth of the triangles.
import * as THREE from 'three';
import { cluster } from './slim.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// overall size without mirrors [length, width] for collisions, and how often each kind shows up in traffic here
export const CARS = {
  sedan: { len: 4.75, wid: 1.84, ht: 1.45, share: 0.36 }, suv: { len: 4.75, wid: 1.9, ht: 1.78, share: 0.3 }, hatch: { len: 4.28, wid: 1.72, ht: 1.48, share: 0.1 },
  van: { len: 4.93, wid: 1.84, ht: 1.89, share: 0.1 }, wagon: { len: 4.73, wid: 1.84, ht: 1.5, share: 0.04 }, pickup: { len: 5.44, wid: 1.96, ht: 1.8, share: 0.1 },
};
const NAMES = Object.keys(CARS);
export function pickKind(x) { for (const k of NAMES) { x -= CARS[k].share; if (x < 0) return k; } return 'sedan'; }

/* mm integers -> float metres; the packed part / occlusion pair keeps its bytes */
export function carGeometry(g) {
  const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i) / 1000; a[i * 3 + 1] = p.getY(i) / 1000; a[i * 3 + 2] = p.getZ(i) / 1000; }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(a, 3)); for (const k of ['normal', 'uv']) o.setAttribute(k, g.attributes[k]); o.setAttribute('aPa', g.attributes._pa); o.setIndex(g.index); return o;
}

export const carU = { uBlink: { value: 0 } }; // hazard lights, flashed by main.js
const VERT = `attribute vec4 aPa; attribute vec3 aFx; flat varying float vPart; varying float vCao; flat varying vec3 vFx; varying vec3 vCp; varying vec3 vCn;`;
const FRAG = `uniform float uBlink; flat varying float vPart; varying float vCao; flat varying vec3 vFx; varying vec3 vCp; varying vec3 vCn; float cGrime, cMask, cBead; vec3 cBn;
  float ch(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float cn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(ch(i), ch(i + vec3(1, 0, 0)), f.x), mix(ch(i + vec3(0, 1, 0)), ch(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(ch(i + vec3(0, 0, 1)), ch(i + vec3(1, 0, 1)), f.x), mix(ch(i + vec3(0, 1, 1)), ch(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  /* rain beads standing on paint and glass: one round drop in some cells, gone once a cell is under two pixels */
  void beads(vec3 p, vec3 n){ vec3 q = p * 62.0; float fade = 1.0 - smoothstep(0.25, 0.6, max(length(dFdx(q)), length(dFdy(q)))); cBead = 0.0; cBn = vec3(0.0); if (fade <= 0.0) return;
    vec3 c = floor(q), f = fract(q) - 0.5; float h = ch(c + 0.5); vec3 o = (vec3(ch(c + 1.3), ch(c + 2.7), ch(c + 4.1)) - 0.5) * 0.45, d = f - o; d -= n * dot(d, n); float r = 0.1 + 0.2 * ch(c + 7.7);
    cBead = fade * step(0.62, h) * (1.0 - smoothstep(r * 0.75, r, length(d))); cBn = d / r; }`;
const common = (sh, glass) => {
  sh.uniforms.uBlink = carU.uBlink;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPa.x; vCao = aPa.y / 255.0; vFx = aFx; vCp = position; vCn = normal;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    normal = normalize(normal + normalize((viewMatrix * vec4(cBn, 0.0)).xyz + 1e-5) * length(cBn) * cBead * 0.55);`);
  if (glass) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
    beads(vCp, normalize(vCn)); float film = cn(vCp * vec3(3.0, 2.0, 3.0)) * 0.6 + cn(vCp * 13.0) * 0.4; cGrime = clamp(vFx.z * 0.5 + film * 0.5 - 0.35, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.11, 0.1), cGrime * 0.6); diffuseColor.a = clamp(diffuseColor.a + cGrime * 0.18 + vFx.y * 0.3 + cBead * 0.12, 0.0, 1.0);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = max(roughnessFactor, cGrime * 0.35);');
};

function paintMaterial(col, orm) {
  const m = new THREE.MeshPhysicalMaterial({ map: col, roughnessMap: orm, metalnessMap: orm, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.06, emissive: 0xffffff, emissiveIntensity: 1 }); m.name = 'car';
  m.onBeforeCompile = sh => {
    common(sh, false);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <map_fragment>', `
      vec3 tx = texture2D(map, vMapUv).rgb; cMask = texture2D(roughnessMap, vMapUv).r; if (vPart > 0.5) cMask = 0.0; bool pane = vPart > 2.5 && vPart < 3.5;
      { vec3 p = vCp, n = normalize(vCn); float nz = cn(p * 3.0 + vFx.z * 9.0) * 0.6 + cn(p * 11.0) * 0.4;
        cGrime = (1.0 - smoothstep(0.16, 0.5 + 0.35 * vFx.z, p.y + 0.3 * (nz - 0.5))) * (0.5 + 0.5 * nz);            /* road spray on the sills and bumpers */
        cGrime = max(cGrime, vFx.z * 0.3 * smoothstep(0.55, 0.8, nz)); if (vPart > 3.5 && vPart < 4.5) cGrime = max(cGrime, 0.35 + 0.3 * nz);  /* brake dust */
        if (pane || vPart > 4.5) cGrime *= 0.35; if (vPart < 0.5 || pane) beads(p, n); else { cBead = 0.0; cBn = vec3(0.0); } cBead *= 1.0 - cGrime; }`)
      .replace('#include <color_fragment>', `
      { vec3 paint = tx * vColor; diffuseColor.rgb = mix(tx, paint, cMask); if (pane) diffuseColor.rgb = vec3(0.012, 0.015, 0.018);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.066, 0.055), cGrime * 0.72); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.014, 0.012, 0.011), vFx.y * 0.92); }`)
      .replace('#include <roughnessmap_fragment>', `
      vec3 om = texture2D(roughnessMap, vMapUv).rgb; float roughnessFactor = pane ? 0.05 : vPart > 0.5 && vPart < 2.5 ? 0.12 : mix(om.g, 0.4, cMask); roughnessFactor = mix(roughnessFactor, 0.85, max(cGrime, vFx.y));`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pane ? 0.0 : mix(om.b, 0.28, cMask) * (1.0 - cGrime) * (1.0 - vFx.y);')
      .replace('#include <emissivemap_fragment>', `
      { totalEmissiveRadiance = vec3(0.0); if (vPart > 0.5 && vPart < 2.5 && vFx.y < 0.5) { float red = step(tx.g * 2.6, tx.r) , amber = step(tx.b * 2.5, tx.g) * step(tx.g * 1.3, tx.r) * (1.0 - red);
          totalEmissiveRadiance = tx * (red * vec3(0.9) + (1.0 - max(red, amber)) * vec3(0.12) + amber * vFx.x * uBlink * vec3(5.0)); if (vPart > 1.5) totalEmissiveRadiance += tx * red * vFx.x * uBlink * 2.0; } }`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      material.clearcoat *= pane ? 0.0 : cMask * (1.0 - cGrime * 0.9) * (1.0 - vFx.y); material.clearcoatRoughness = mix(material.clearcoatRoughness, 0.03, cBead);`)
      .replace('#include <aomap_fragment>', `
      { float a = clamp(vCao * 1.1, 0.0, 1.0); reflectedLight.indirectDiffuse *= a; reflectedLight.indirectSpecular *= mix(a, 1.0, 0.25); reflectedLight.directDiffuse *= mix(1.0, a, 0.5); clearcoatSpecularIndirect *= mix(a, 1.0, 0.25); }`);
  };
  m.customProgramCacheKey = () => 'carbody'; return m;
}
function glassMaterial() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x07090b, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 }); m.name = 'carglass';
  m.onBeforeCompile = sh => common(sh, true); m.customProgramCacheKey = () => 'carglass'; return m;
}

/* cars: [{ x, z, a, kind, c: '#rrggbb', burn, haz, dirt }]. Returns { ready, update(px, pz, near) }; the meshes join the scene once loaded. */
export function buildCars(scene, cars, base = '', small = false) {
  const s = small ? '_s' : '', tl = new THREE.TextureLoader().setPath(base + 'models/'), tex = (f, srgb) => tl.loadAsync(f).then(t => { t.flipY = false; t.anisotropy = small ? 2 : 6; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; });
  const sets = []; let last = null;
  const update = (px, pz, near = 45, sees = null) => { // sees(x, y, z, r): phones leave out the cars behind the camera
    last = [px, pz, near, sees]; const n2 = near * near;
    for (const S of sets) {
      let p = 0, q = 0, z = 0;
      S.mine.forEach((c, i) => { if (sees && !sees(c.x, 0.8, c.z, 3.2)) return; const d2 = (c.x - px) ** 2 + (c.z - pz) ** 2, isN = d2 < n2, dot = S.dot && d2 > 4200, k = isN ? p++ : dot ? z++ : q++; for (const im of isN ? S.near : dot ? S.dot : S.far) { im.setMatrixAt(k, S.M[i]); if (im.instanceColor) im.setColorAt(k, S.C[i]); im.geometry.attributes.aFx.setXYZ(k, c.haz && !c.burn ? 1 : 0, c.burn ? 1 : 0, c.dirt); } });
      for (const [set, n] of [[S.near, p], [S.far, q], [S.dot || [], z]]) for (const im of set) { im.count = n; im.instanceMatrix.needsUpdate = true; im.geometry.attributes.aFx.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
  };
  const ready = Promise.all([new GLTFLoader().setPath(base + 'models/').loadAsync('cars.glb'), tex('cars_col' + s + '.webp', true), tex('cars_orm' + s + '.webp')]).then(([gltf, col, orm]) => {
    const G = {}; gltf.scene.traverse(o => { if (o.isMesh) G[o.name] = carGeometry(o.geometry); });
    const body = paintMaterial(col, orm), glass = glassMaterial(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), e = new THREE.Euler();
    for (const k of NAMES) {
      const mine = cars.filter(c => c.kind === k), n = mine.length; if (!n) continue;
      const make = (g, mat, paint) => { const q = g.clone(); q.setAttribute('aFx', new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)); const im = new THREE.InstancedMesh(q, mat, n); if (paint) im.setColorAt(0, new THREE.Color()); im.name = 'car_' + k; im.userData.dynamic = true; im.frustumCulled = false; im.castShadow = paint; im.receiveShadow = true; scene.add(im); return im; };
      sets.push({ mine, near: [make(G[k], body, true), make(G[k + '_glass'], glass, false)], far: [make(G[k + '_far'], body, true)], dot: small ? [make(cluster(G[k + '_far'], 0.3), body, true)] : null, // phones: a rough shell beyond 65 m
        C: mine.map(c => new THREE.Color(c.burn ? '#0d0b0a' : c.c)),
        M: mine.map(c => new THREE.Matrix4().compose(new THREE.Vector3(c.x, 0, c.z), c.tilt ? new THREE.Quaternion().setFromEuler(e.set(c.tilt[0], c.a, c.tilt[1])) : new THREE.Quaternion().setFromAxisAngle(up, c.a), one)) });
    }
    if (last) update(...last);
  });
  return { ready, update };
}
