import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { N8AOPass } from 'n8ao';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { WET } from './pbr.js';
import { makeFinalPass, PhoneScenePass, LOOK } from './post.js';
import { Feel, Stamina, TUNE as FEEL } from './feel.js';
import { buildWorld, makeTextures, EXT, PLAY_C, PLAY_R, START, rng } from './world.js';
import { Particles, makeSky, photoSky, loadSky, Sfx, SUN } from './fx.js';
import { carU } from './cars.js';
import { TREE_T } from './trees.js';
import { loadZombieAssets, ZombieActor, zombiePose, placeBody } from './zombie.js';
import { Nav, Walker, BODY } from './nav.js';
import { PART, MULT, Body, Trigger, hitPart, fallOf, fallAt, unbend, SETTLED, aimSlow } from './combat.js';
import { Impacts } from './impact.js';
import { place } from './sound.js';
import { isTouch, initTouch, fitInsets } from './touch.js';
import { DynRes } from './dynres.js';
import { initSurf } from './surf.js';
import { makeWeapon, loadWeapons, reloadTime, reloadEvents, flashTextures, makeFlash, casingGeo, casingMats } from './weapons.js';

const $ = id => document.getElementById(id);
// text and styles written every frame touch the page only when they change (each write makes the browser lay the HUD out again)
const shown = new Map(); const put = (id, key, v) => { const k = id + key; if (shown.get(k) === v) return; shown.set(k, v); if (key === 'text') $(id).textContent = v; else $(id).style[key] = v; };
const QUAL = { high: { pr: 1.5, bloom: true, shadow: 4096, aa: true, ao: 'full', lights: 6, refl: 0.6, vol: 14 }, mid: { pr: 1, bloom: true, shadow: 2048, aa: true, ao: 'half', lights: 4, refl: 0.45, vol: 10 }, low: { pr: 0.75, bloom: false, shadow: 0, aa: false, ao: false, lights: 2, refl: 0, vol: 0 } };
// diagnosis switches: ?nowet or #nowet (artifact links only carry a plain #name); #safe turns all of them off
const QS = new URLSearchParams(location.search); const HS = location.hash.slice(1); const OFF = k => QS.has('no' + k) || HS === 'no' + k || HS === 'safe';
const TOUCH = isTouch(); if (TOUCH) { document.body.classList.add('touch'); fitInsets(); addEventListener('resize', fitInsets); QUAL.low.pr = 1.25; QUAL.mid.pr = 2; QUAL.high.pr = 2.5; for (const k in QUAL) QUAL[k].small = true; QUAL.high.shadow = 2048; QUAL.high.lights = 3; QUAL.mid.lights = 2; QUAL.low.lights = 1; for (const k in QUAL) QUAL[k].prDyn = Math.min(devicePixelRatio, QUAL[k].pr, 1.6); /* start light, dynRes climbs when there is room */ }
// phones now default to mid too (shadows, bloom, a little volumetric light); applyQuality trims the costly parts on
// touch devices and dynamic resolution keeps the frame rate. A saved choice from before v0.7.0 is ignored once,
// because the old default saved 'low' for every phone that had ever pressed Start.
let Q = QUAL.mid; $('q-mid').checked = true;
try { const s = localStorage.getItem('yf_q'); if (localStorage.getItem('yf_qv') === '2' && s && QUAL[s]) { Q = QUAL[s]; $('q-' + s).checked = true; } } catch (e) { }

// ---------- renderer / scene ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr));
initSurf(renderer); // procedural surface families bake on first use
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = TOUCH ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
if (TOUCH) { // phones: one bilinear comparison (4 fetches) instead of the soft filter's two dozen, and the map is only redrawn after a walk (cullTick)
  renderer.shadowMap.autoUpdate = false;
  // draw what shares a shader together: every switch sends all lights and matrices again (their GPUs sort out depth themselves)
  const prog = m => { if (m.__prog === undefined) { const p = renderer.properties.get(m).currentProgram; if (!p) return 1e6 + m.id; Object.defineProperty(m, '__prog', { value: p.id, configurable: true }); } return m.__prog; };
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || prog(a.material) - prog(b.material) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', `vec2 st = shadowCoord.xy * shadowMapSize - 0.5, sf = fract(st), sb = (floor(st) + 0.5) / shadowMapSize, sp = 1.0 / shadowMapSize;
			shadow = mix(mix(texture2DCompare(shadowMap, sb, shadowCoord.z), texture2DCompare(shadowMap, sb + vec2(sp.x, 0.0), shadowCoord.z), sf.x), mix(texture2DCompare(shadowMap, sb + vec2(0.0, sp.y), shadowCoord.z), texture2DCompare(shadowMap, sb + sp, shadowCoord.z), sf.x), sf.y);`);
}
let envOk = true;
const CHUNK0 = { fpv: THREE.ShaderChunk.fog_pars_vertex, fv: THREE.ShaderChunk.fog_vertex, fpf: THREE.ShaderChunk.fog_pars_fragment, ff: THREE.ShaderChunk.fog_fragment, op: THREE.ShaderChunk.opaque_fragment }; // stock chunks, for #diag
// dusk aerial perspective: fog turns warm toward the setting sun, cooler overhead
// volumetric sun light (Saltline marches the sun's shadow map through the air): the shadow map is an orthographic
// projection, so the shadow-space coordinate is affine along the view ray and can be interpolated between the camera
// and the fragment; VOL steps are baked from the quality at load (0 on phones)
const VOL = Math.min((Q && Q.vol) || 0, TOUCH ? 3 : 99); /* phones: fewer volumetric steps (fill rate) */
THREE.ShaderChunk.shadowmap_vertex = THREE.ShaderChunk.shadowmap_vertex + `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(USE_FOG)
  vVolCam = directionalShadowMatrix[0] * vec4(cameraPosition, 1.0);
#endif`;
THREE.ShaderChunk.shadowmap_pars_vertex = THREE.ShaderChunk.shadowmap_pars_vertex + `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(USE_FOG)
  varying vec4 vVolCam;
#endif`;
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment + `
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && defined(USE_FOG)
  varying vec4 vVolCam;
  #define VOL_OK
#endif`; /* materials without the shadow chunks (basic, custom) skip the march */
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogView;\n#endif';
THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogView = mvPosition.xyz;\n#endif';
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
  uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogView;
  #ifdef FOG_EXP2
    uniform float fogDensity;
  #else
    uniform float fogNear; uniform float fogFar;
  #endif
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  vec3 fogWD = normalize((vec4(vFogView, 0.0) * viewMatrix).xyz);
  float fogSun = max(dot(fogWD, vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})), 0.0);
  vec3 fogC = mix(fogColor, vec3(1.3, 0.85, 0.5), pow(fogSun, 8.0) * ${VOL > 0 ? '0.45' : '0.7'}) * (1.0 + 0.35 * pow(fogSun, 32.0)); /* with volumetrics on, part of the sun glow comes from the lit air instead */
  #ifdef FOG_EXP2
    /* height fog: dense near the street, thinning upward (analytic integral of d0 * exp(-h / 28 m) along the ray) */
    float fogDist = length(vFogView); float h0 = cameraPosition.y, dh = fogWD.y * fogDist;
    float Hf = 28.0; float k = abs(dh) > 0.01 ? (exp(-h0 / Hf) - exp(-(h0 + dh) / Hf)) * Hf / dh : exp(-h0 / Hf);
    float fogFactor = 1.0 - exp(-fogDensity * fogDist * (0.3 + 1.5 * k));
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogC, fogFactor);
  #if ${VOL} > 0 && defined(VOL_OK)
  {
    /* march camera -> fragment in shadow space; lit samples add sun-coloured in-scatter (Henyey-Greenstein g = 0.55) */
    vec4 sc0 = vVolCam, sc1 = vDirectionalShadowCoord[0]; float vd = min(fogDist, 140.0), lit = 0.0;
    float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < ${VOL}; i++) {
      float t = (float(i) + jit) / float(${VOL}) * (vd / max(fogDist, 1e-3));
      vec4 c = mix(sc0, sc1, t); vec3 sp = c.xyz / c.w;
      bool inside = sp.x > 0.0 && sp.x < 1.0 && sp.y > 0.0 && sp.y < 1.0 && sp.z < 1.0;
      lit += inside ? texture2DCompare(directionalShadowMap[0], sp.xy, sp.z - 0.002) : 1.0;
    }
    lit /= float(${VOL});
    float g = 0.55, ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * dot(fogWD, vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})), 1.5) * 0.08;
    float amt = (1.0 - exp(-fogDensity * vd * 1.6)) * ph;
    float va = amt * (lit - 0.5) * 5.0, vl = dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11)); /* taking the warm light away from a shaded wall left pure blue: shade it evenly instead */
    gl_FragColor.rgb = va > 0.0 ? gl_FragColor.rgb + vec3(1.25, 0.78, 0.42) * va : gl_FragColor.rgb * (vl + 0.02) / (vl + 0.02 - va * 0.87); /* shadowed air darker than the average fog, lit air brighter */
  }
  #endif
#endif`;
// lamps, fires, muzzle flash and torch reach a small part of the picture: skip their shading everywhere else. The torch
// stays in the light list with no power when off, as adding a light would rebuild every shader in the middle of a fight
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(/(getPointLightInfo[\s\S]+?)RE_Direct\(/, '$1if (directLight.visible) RE_Direct(').replace(/(getSpotLightInfo[\s\S]+?)RE_Direct\(/, '$1if (directLight.visible) RE_Direct(');
// half-float frame buffers overflow to Inf above 65504; a near-mirror surface catching the sun (puddles, wet
// glass, droplets) can exceed that on real GPUs, and bloom then smears Inf/NaN over the whole frame
THREE.ShaderChunk.opaque_fragment = 'outgoingLight = clamp(outgoingLight, vec3(0.0), vec3(3e4));\n' + THREE.ShaderChunk.opaque_fragment;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x756f7c, 0.0009);
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.05, 700);
camera.rotation.order = 'YXZ'; scene.add(camera);
const sky = makeSky(0.72); scene.add(sky);

const tex = makeTextures();
const W = buildWorld(scene, tex, Q);
const col = W.col;

// ---- after rain: a planar mirror of the whole scene at y = 0 feeds the wet road / puddle shaders ----
let frameNo = 0;
const mirror = new Reflector(new THREE.PlaneGeometry(2400, 2400), { textureWidth: 512, textureHeight: 512, clipBias: 0.02, multisample: 0 });
mirror.rotateX(-Math.PI / 2); mirror.position.y = 0.035; mirror.material.colorWrite = false; mirror.material.depthWrite = false; mirror.renderOrder = -10; mirror.castShadow = mirror.receiveShadow = false;
{
  const draw = mirror.onBeforeRender; let last = -1; const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
  mirror.onBeforeRender = (r, sc, cam, ...rest) => {
    if (cam !== camera || last === frameNo || !(Q.refl > 0)) return; last = frameNo;
    const sm = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; WET.uReflOn.value = 0; WET.tRefl.value = blank; // no feedback loop while drawing the mirror
    draw.call(mirror, r, sc, cam, ...rest);
    r.shadowMap.autoUpdate = sm; WET.tRefl.value = mirror.getRenderTarget().texture; WET.uReflOn.value = 1;
  };
  WET.uTexMat.value = mirror.material.uniforms.textureMatrix.value; WET.tRefl.value = mirror.getRenderTarget().texture;
}
scene.add(mirror);

let envRT = null;
// environment = the dusk sky itself (glass towers mirror the sunset), dark ground below the horizon
function buildEnv(s2) {
  const es = new THREE.Scene(); s2.scale.setScalar(0.2); es.add(s2);
  const gnd = new THREE.Mesh(new THREE.CircleGeometry(80, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x4a4542 })); gnd.position.y = -3; es.add(gnd);
  const r = rng(5); const bg = new THREE.BoxGeometry(1, 1, 1);
  for (let i = 0; i < 26; i++) { const a = r() * Math.PI * 2, d = 45 + r() * 25, h = 4 + r() * 10; const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.16 + r() * 0.12, 0.15 + r() * 0.1, 0.15 + r() * 0.1) })); m.position.set(Math.cos(a) * d, h / 2 - 3, Math.sin(a) * d); m.scale.set(8 + r() * 10, h, 8 + r() * 10); m.lookAt(0, m.position.y, 0); es.add(m); }
  const pm = new THREE.PMREMGenerator(renderer), old = envRT; envRT = pm.fromScene(es, 0.015, 0.1, 400); pm.dispose(); if (old) old.dispose(); scene.environment = envRT.texture; scene.environmentIntensity = 0.8;
  // self-test: a chrome ball lit only by the environment must not come out black. Some GPUs (Apple) have produced
  // NaN texels in the map, which turns every PBR surface black; drop the map rather than ship a black city
  const ts = new THREE.Scene(); ts.environment = scene.environment;
  ts.add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.45 })));
  const tc = new THREE.PerspectiveCamera(30, 1, 0.1, 10); tc.position.set(0, 0, 4.2);
  const trt = new THREE.WebGLRenderTarget(16, 16, { type: THREE.UnsignedByteType }), tp = new Uint8Array(16 * 16 * 4);
  renderer.setRenderTarget(trt); renderer.setClearColor(0xffffff, 1); renderer.clear(); renderer.render(ts, tc); renderer.readRenderTargetPixels(trt, 0, 0, 16, 16, tp); renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1);
  let black = 0, n = 0; for (let y = 5; y < 11; y++) for (let x = 5; x < 11; x++) { const i = (y * 16 + x) * 4; n++; if (tp[i] + tp[i + 1] + tp[i + 2] < 3) black++; }
  trt.dispose(); envOk = black / n < 0.1;
  if (!envOk) { console.warn('environment map self-test failed (' + black + '/' + n + ' black), environment lighting off'); scene.environment = null; }
}
buildEnv(makeSky());
// the photographed sky replaces the drawn one, on the dome and in every reflection, as soon as it has loaded
const skyReady = loadSky().then(t => { if (!t) return; sky.material.dispose(); sky.material = photoSky(t, 0.62, 1.5); buildEnv(new THREE.Mesh(new THREE.SphereGeometry(450, 48, 24), photoSky(t, 1.25, 1.15))); vmScene.environment = scene.environment; });

const hemi = new THREE.HemisphereLight(0x93a3bc, 0x3d3833, 2.2); /* with the sky map this is about what an open dusk sky really gives a shaded wall: a quarter of the sky's own brightness */ scene.add(hemi);
// low sun in the WSW, as on an early-autumn evening over Yonge & Finch
const sun = new THREE.DirectionalLight(0xffb070, 9.3); scene.add(sun); scene.add(sun.target);
sun.castShadow = Q.shadow > 0; sun.shadow.mapSize.set(Q.shadow || 1024, Q.shadow || 1024);
{ const c = sun.shadow.camera; c.left = -130; c.right = 130; c.top = 70; c.bottom = -70; c.near = 1; c.far = 1200; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; }
function placeSun(x, z) { // follow the player, snapped to shadow texels to avoid shimmering
  const step = 260 / (Q.shadow || 1024); x = Math.round(x / step) * step; z = Math.round(z / step) * step;
  sun.target.position.set(x, 0, z); sun.position.set(x + SUN.x * 600, SUN.y * 600, z + SUN.z * 600);
}
placeSun(0, 60);
// shadows: everything solid receives; things with height cast
scene.traverse(o => { if (!o.isMesh || !o.material || o.material.transparent || o.material.blending === THREE.AdditiveBlending) return; o.receiveShadow = true; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; if (bb && bb.max.y - bb.min.y > 0.25) o.castShadow = true; });

// dynamic lamp lights (nearest lamps get real lights)
const lampLights = []; for (let i = 0; i < 6; i++) { const l = new THREE.PointLight(0xffc98a, 0, 24, 2); scene.add(l); lampLights.push(l); }
// fire lights
const fireLights = (TOUCH ? W.fires.slice(0, 1) : W.fires).map(f => { // phones: one light that moves to the nearest fire
  const l = new THREE.PointLight(0xff7a2a, 40, 30, 1.6); l.position.set(f.x, 1.8, f.z); scene.add(l); return l; });
// flashlight
const flash = new THREE.SpotLight(0xfff1dc, 0, 60, 0.45, 0.7, 1.5); flash.position.set(0.12, -0.12, 0); camera.add(flash); camera.add(flash.target); flash.target.position.set(0.05, -0.2, -6);
const muzzleLight = new THREE.PointLight(0xffb060, 0, 18, 2); camera.add(muzzleLight); muzzleLight.position.set(0.15, -0.1, -0.8);

const pAdd = new Particles(scene, 1500, true, tex.glow);
const pNorm = new Particles(scene, 1500, false, tex.glow);

// viewmodel lives in its own scene/pass: own lighting, never clips into walls
const vmScene = new THREE.Scene(); vmScene.environment = scene.environment; vmScene.environmentIntensity = 1.1;
const vmCam = new THREE.PerspectiveCamera(56, innerWidth / innerHeight, 0.01, 10); vmScene.add(vmCam); // Saltline-style narrow viewmodel FOV: a bigger, less distorted gun
const vmRoot = new THREE.Group(); vmCam.add(vmRoot);
const vmHemi = new THREE.HemisphereLight(0xaab6c8, 0x3a3029, 1.3); vmScene.add(vmHemi);
const vmKey = new THREE.DirectionalLight(0xffb27a, 2.3); vmScene.add(vmKey);
const vmRim = new THREE.DirectionalLight(0xb9c6e6, 1.9); vmRim.position.set(-1.5, 0.5, -1); vmScene.add(vmRim);
const vmMuzzle = new THREE.PointLight(0xffb060, 0, 2.5, 2); vmScene.add(vmMuzzle);

// ---------- post ----------
const composer = new EffectComposer(renderer);
// scene pass with screen-space ambient occlusion (N8AO): contact shadows where walls meet the ground, in corners,
// under balconies, awnings and cars; tinted cool like the dusk skylight it occludes
const basePass = new RenderPass(scene, camera); composer.addPass(basePass);
const aoPass = new N8AOPass(scene, camera, innerWidth, innerHeight);
Object.assign(aoPass.configuration, { aoRadius: 2.2, distanceFalloff: 1.0, intensity: 2.6, color: new THREE.Color(0x0b0d16), gammaCorrection: false, halfRes: true, screenSpaceRadius: false });
aoPass.setQualityMode('Medium'); composer.addPass(aoPass);
// a stray NaN / Inf from any shader on some GPUs would be smeared over the whole frame by bloom (black screen):
// scrub them right after the scene render (and cap fireflies: one pixel of 29,000 used to white out half the frame)
const sanitize = new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; float fin(float x){ return ((floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u) ? 0.0 : clamp(x, 0.0, 60.0); } void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; gl_FragColor = vec4(fin(c.r), fin(c.g), fin(c.b), 1.0); }' });
composer.addPass(sanitize);
let vmPass = null; // added once vmScene exists
vmPass = new RenderPass(vmScene, vmCam); vmPass.clear = false; vmPass.clearDepth = true; composer.addPass(vmPass);
const phonePass = TOUCH ? new PhoneScenePass(scene, camera, vmScene, vmCam, () => vmRoot.visible, sanitize.material, OFF('msaa') ? 0 : 4) : null; if (phonePass) composer.addPass(phonePass);
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.5, 0.95); composer.addPass(bloom);
const finalPass = makeFinalPass(TOUCH); composer.addPass(finalPass); const outPass = new OutputPass(); outPass.enabled = false; composer.addPass(outPass); // Saltline-style camera pass (tone map, look, shafts, grain) instead of OutputPass
{ const r0 = finalPass.render.bind(finalPass); let tPrev = performance.now(); finalPass.render = (r, wb, rb, dt, mask) => { const t = performance.now(); finalPass.update(r, rb.texture, Math.min(0.1, (t - tPrev) / 1000), camera, SUN); tPrev = t; r0(r, wb, rb, dt, mask); }; }
const smaa = new SMAAPass(innerWidth, innerHeight); composer.addPass(smaa);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uDmg: { value: 0 }, uLow: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime; uniform float uDmg; uniform float uLow; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233))+uTime*7.0)*43758.5453); }
    void main(){ vec2 d=vUv-0.5; float r=length(d);
      vec3 c; float ca = uDmg*0.006; /* base aberration, vignette and grain now live in the final camera pass */ c.r=texture2D(tDiffuse, vUv+d*ca).r; c.g=texture2D(tDiffuse, vUv).g; c.b=texture2D(tDiffuse, vUv-d*ca).b;
      float l=dot(c,vec3(0.299,0.587,0.114)); c=mix(vec3(l),c,1.0 - uLow*0.55);
      c=mix(c, vec3(0.5,0.0,0.0), smoothstep(0.25,0.75,r)*uDmg*0.9);
      gl_FragColor=vec4(c,1.0);} `,
});
composer.addPass(grade);

function applyQuality() {
  if (TOUCH) { Q.refl = 0; Q.aa = false; } /* phones: no mirror pass or SMAA (multisampling instead); the scene's size follows dynRes, the canvas keeps the screen's and the last pass enlarges */
  { const pr = Math.min(devicePixelRatio, TOUCH ? Math.max(2, Q.pr) : Q.prDyn || Q.pr); if (renderer.getPixelRatio() !== pr || canvas.width !== Math.floor(innerWidth * pr) || canvas.height !== Math.floor(innerHeight * pr)) { renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight); } }
  composer.setPixelRatio(Math.min(devicePixelRatio, Q.prDyn || Q.pr)); composer.setSize(innerWidth, innerHeight); if (!TOUCH) { const pr = Math.min(devicePixelRatio, Q.pr); finalPass.setSize(innerWidth * pr, innerHeight * pr); }
  bloom.enabled = Q.bloom; if (typeof finalPass !== 'undefined') finalPass.enabled = !OFF('post'); if (typeof outPass !== 'undefined') outPass.enabled = OFF('post'); lampLights.forEach((l, i) => l.visible = i < Q.lights);
  if (OFF('ao') || (TOUCH && !window.__aoForce)) Q.ao = false; if (OFF('wet')) Q.refl = 0; if (OFF('bloom')) Q.bloom = false;
  aoPass.enabled = !!Q.ao; basePass.enabled = !Q.ao; if (phonePass) { phonePass.enabled = !Q.ao; basePass.enabled = false; sanitize.enabled = !!Q.ao; } aoPass.configuration.halfRes = Q.ao !== 'full'; smaa.enabled = Q.aa;
  if (typeof mirror !== 'undefined') { mirror.visible = Q.refl > 0; WET.uReflOn.value = Q.refl > 0 ? 1 : 0; WET.uCityOn.value = Q.refl > 0 || !(Q.shadow > 0) ? 0 : 1; if (!(Q.refl > 0)) WET.tRefl.value = WET.BLACK; const pr = Math.min(devicePixelRatio, Q.pr); mirror.getRenderTarget().setSize(Math.max(64, Math.round(innerWidth * pr * Q.refl)), Math.max(64, Math.round(innerHeight * pr * Q.refl))); }
  if (typeof sun !== 'undefined') { const on = Q.shadow > 0; if (sun.castShadow !== on || (on && sun.shadow.mapSize.x !== Q.shadow)) { sun.castShadow = on; if (on) { sun.shadow.mapSize.set(Q.shadow, Q.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } } scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } }
}
applyQuality();
addEventListener('resize', () => { camera.aspect = vmCam.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmCam.updateProjectionMatrix(); applyQuality(); });

// ---------- weapons (viewmodels) ----------
const WEAP = [
  { name: '突击步枪', mag: 30, res: 150, rate: 0.088, dmg: 34, pel: 1, spread: 0.012, reload: 2.1, auto: true, kick: 0.012, snd: 0, vm: makeWeapon('rifle'), cas: 0 },
  { name: '霰弹枪', mag: 6, res: 30, rate: 0.85, dmg: 17, pel: 9, spread: 0.065, reload: 2.6, auto: false, kick: 0.05, snd: 1, vm: makeWeapon('shotgun'), cas: 1 },
  { name: '手枪', mag: 12, res: Infinity, rate: 0.17, dmg: 40, pel: 1, spread: 0.009, reload: 1.4, auto: false, kick: 0.025, snd: 2, vm: makeWeapon('pistol'), cas: 2 },
];

const FT = flashTextures();
for (const w of WEAP) { w.vm.visible = false; vmRoot.add(w.vm); w.flash = makeFlash(FT); w.flash.position.copy(w.vm.userData.muzzle); w.vm.add(w.flash); }
// tracers
const tracers = []; for (let i = 0; i < 8; i++) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3)); const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xffd090, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); l.frustumCulled = false; scene.add(l); tracers.push({ l, t: 0 }); }
// ejected casings
const CASN = 48; const casMat = casingMats(); const casMesh = [casingGeo(0), casingGeo(1), casingGeo(2)].map((g, k) => { const m = new THREE.InstancedMesh(g, casMat[k === 1 ? 1 : 0], CASN); m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(m); return m; });
const casings = [];
const impacts = new Impacts(scene, W, pAdd, pNorm, TOUCH); // bullet marks, blood, sparks and chips (impact.js)

// ---------- zombies (rigged, animated characters) ----------
const ZMAX = TOUCH ? 18 : 36;
// phones: a soft contact shadow under each zombie instead of re-drawing the whole shadow map every frame
const blobs = TOUCH ? (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 3, 32, 32, 32); r.addColorStop(0, 'rgba(0,0,0,.85)'); r.addColorStop(0.45, 'rgba(0,0,0,.45)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 1.1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), ZMAX);
  m.count = 0; m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return m;
})() : null;
let ZA = null; const actors = [];
const zombies = [];
const TYPES = { walk: { hp: 100, sp: [1.0, 1.6], dmg: 12, sc: 1 }, run: { hp: 70, sp: [3.6, 4.4], dmg: 9, sc: 0.97 }, brute: { hp: 480, sp: [1.4, 1.7], dmg: 28, sc: 1.4 } };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _c = new THREE.Color();
// build every shader and upload every texture behind the menu, so that turning around never has to wait for one
async function warmUp() {
  if (TOUCH) scene.traverse(o => { for (const mt of [].concat(o.material || [])) if (mt.alphaTest > 0) mt.alphaToCoverage = true; }); // leaves, fences and letters: edges smoothed by the multisampling
  const rt = renderer.getRenderTarget(), seen = new Set(); renderer.setRenderTarget(composer.renderTarget1); // the target decides the colour output, which is part of the shader
  const jobs = [renderer.compileAsync(scene, camera), renderer.compileAsync(vmScene, vmCam)]; renderer.setRenderTarget(rt);
  for (const sc of [scene, vmScene]) sc.traverse(o => { for (const mt of [].concat(o.material || [])) for (const k in mt) { const t = mt[k]; if (t && t.isTexture && t.image && !t.isRenderTargetTexture && !seen.has(t)) { seen.add(t); renderer.initTexture(t); } } });
  await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 15000))]);
  if (TOUCH && !navigator.webdriver) for (let i = 0; i < 4; i++) { camera.position.set(START[0], 1.7, START[1]); camera.rotation.set(0, i * Math.PI / 2, 0); CULL.dirty = true; cullTick(); composer.render(); await new Promise(r => setTimeout(r, 0)); } // the GPU finishes a shader at its first use: look around once behind the menu
}
const assetsReady = Promise.all([loadZombieAssets(ev => { if (ev && ev.total) $('start').textContent = '加载角色 ' + Math.round(ev.loaded / ev.total * 100) + '%'; }), loadWeapons(WEAP, '', TOUCH), W.carsReady, skyReady]).then(async ([a]) => {
  ZA = a; for (let i = 0; i < ZMAX; i++) { const ac = new ZombieActor(a, 'soldier'); ac.root.traverse(o => { if (o.isMesh) o.castShadow = !TOUCH; }); ac.root.visible = false; ac.free = true; scene.add(ac.root); actors.push(ac); }
  $('start').textContent = '准备画面…'; await warmUp(); $('start').disabled = false; $('start').textContent = '进入路口';
  if (S.state === 'menu') { for (let i = 0; i < 10; i++) { const px = player.x, pz = player.z; player.x = -3; player.z = 92; spawnZombie('walk'); player.x = px; player.z = pz; } }
}).catch(err => { $('start').disabled = false; $('start').textContent = '进入路口（角色加载失败）'; console.error(err); });

// ---------- way finding (nav.js) ----------
const nav = new Nav(col); let ffCell = -1, ffT = 0;

// ---------- game state ----------
const S = {
  state: 'menu', hp: 100, stamina: 1, kills: 0, heads: 0, score: 0, wave: 0, toSpawn: 0, alive: 0, waveT: 0, intermission: 4, time: 0,
  wi: 0, ammo: WEAP.map(w => ({ mag: w.mag, res: w.res })), fireT: 0, reloadT: 0, kick: 0, flashT: 0, dmgT: 0, flashOn: false, best: 0,
  ready: [0, 0, 0], magIn: false, bashT: 0, bashHit: true, slow: 1, onT: 0, auto: false, popT: 0, popN: 0, popS: 0,
};
try { S.best = +localStorage.getItem('yf_best') || 0; $('af').checked = localStorage.getItem('yf_af') === '1'; } catch (e) { }
let run = new Stamina(); const groundAt = (x, z) => (W.height ? W.height(x, z) : 0);
const player = { gy: 0, x: START[0], z: START[1], vx: 0, vz: 0, y: 1.7, vy: 0, yaw: 0.22, pitch: 0.02, bob: 0 };
const feel = new Feel();
const trig = new Trigger(); // the fire button, with a short memory for early presses
const keys = {}; let locked = false, dragLook = false;
const sfx = new Sfx(); if (!OFF('snd')) sfx.bank.fetch('snd/fx.mp3');
const heard = (x, z, near) => place(x - player.x, z - player.z, player.yaw, near);
const pickups = [];
const pickGeo = new THREE.BoxGeometry(0.4, 0.28, 0.3); const pickMats = { ammo: new THREE.MeshStandardMaterial({ color: 0x1d3a1f, emissive: 0x3cff6a, emissiveIntensity: 0.9 }), med: new THREE.MeshStandardMaterial({ color: 0x3a1010, emissive: 0xff3a3a, emissiveIntensity: 1.2 }) };

/* changing weapons breaks off a reload; the rounds count once the magazine is in. Each gun keeps its own cooldown */
function setWeapon(i, fresh) {
  if (!fresh) {
    if (i === S.wi) return; if (S.reloadT > 0 && S.magIn) topUp(); S.reloadT = 0;
    S.ready[S.wi] = S.time + Math.max(0, S.fireT); S.fireT = Math.max(0.2, S.ready[i] - S.time); trig.q = 0;
  }
  S.wi = i; WEAP[i].vm.userData.rig.draw(); WEAP.forEach((w, k) => w.vm.visible = k === i); hud();
}

// ---------- input ----------
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (S.state !== 'play') return;
  if (e.code === 'Digit1') setWeapon(0); if (e.code === 'Digit2') setWeapon(1); if (e.code === 'Digit3') setWeapon(2);
  if (e.code === 'KeyR') reload(); if (e.code === 'KeyV' && !e.repeat) bash(); if (e.code === 'KeyF') { S.flashOn = !S.flashOn; flash.intensity = S.flashOn ? 60 : 0; sfx.click(); }
  if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; if (e.code === 'Escape' && S.noLock && S.state === 'play') pause(); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (S.state === 'play') setWeapon((S.wi + (e.deltaY > 0 ? 1 : 2)) % 3); }, { passive: true });
canvas.addEventListener('mousedown', e => { if (S.state !== 'play' || TOUCH) return; if (!locked) tryLock(); if (e.button === 0) trig.press(); if (e.button === 2) S.adsHeld = true; dragLook = true; });
addEventListener('mouseup', e => { if (e.button === 0) trig.release(); if (e.button === 2) S.adsHeld = false; dragLook = false; });
addEventListener('mousemove', e => {
  if (S.state !== 'play') return; if (!locked && !dragLook) return;
  const sens = 0.0022 * (+$('sens').value || 1) * (camera.fov / 72);
  player.yaw -= e.movementX * sens; player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - e.movementY * sens)); feel.look(e.movementX, e.movementY);
});
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; if (!locked && S.state === 'play' && !S.noLock) pause(); });
document.addEventListener('pointerlockerror', () => { S.noLock = true; $('nolock').style.display = 'block'; });
let TC = null;
const touchApi = {
  state: () => S.state,
  look: (dx, dy) => { const k = 0.0042 * (+$('sens').value || 1) * (camera.fov / 72) * S.slow; player.yaw -= dx * k; player.pitch = Math.max(-1.45, Math.min(1.45, player.pitch - dy * k)); feel.look(dx * 1.5, dy * 1.5); },
  fire: on => { if (on) trig.press(); else trig.release(); }, bash: () => bash(), toggleAds: () => { S.adsHeld = !S.adsHeld; }, ads: () => !!S.adsHeld,
  reload: () => reload(), jump: d => { keys.Space = d; }, swap: () => setWeapon((S.wi + 1) % 3),
  light: () => { S.flashOn = !S.flashOn; flash.intensity = S.flashOn ? 60 : 0; sfx.click(); }, pause: () => pause(),
};
document.addEventListener('visibilitychange', () => { if (document.hidden && S.state === 'play') pause(); });
function goFull() { if (!TOUCH) return; try { const el = document.documentElement; const p = (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el, { navigationUI: 'hide' }); if (p && p.then) p.then(() => screen.orientation?.lock?.('landscape').catch(() => { })).catch(() => { }); } catch (e) { } }
function tryLock() { if (TOUCH) return; try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => { S.noLock = true; $('nolock').style.display = 'block'; }); } catch (e) { S.noLock = true; $('nolock').style.display = 'block'; } }
function pause() { S.state = 'pause'; $('pause').style.display = 'flex'; trig.reset(); if (TC) TC.reset(); }
function resume() { $('pause').style.display = 'none'; S.state = 'play'; sfx.resume(); tryLock(); last = performance.now(); }
$('resume').onclick = resume;
$('start').disabled = true; $('start').textContent = '加载角色…';
$('start').onclick = () => {
  const qs = document.querySelector('input[name=q]:checked').value; Q = QUAL[qs]; try { localStorage.setItem('yf_q', qs); localStorage.setItem('yf_qv', '2'); localStorage.setItem('yf_af', $('af').checked ? '1' : ''); } catch (e) { }
  S.auto = TOUCH && $('af').checked; applyQuality(); sfx.init(); sfx.resume(); $('menu').style.display = 'none'; $('hud').style.display = 'block'; goFull(); if (TOUCH && !TC) TC = initTouch(touchApi); document.body.classList.add('playing'); newGame(); tryLock();
};
$('again').onclick = () => { $('over').style.display = 'none'; $('hud').style.display = 'block'; goFull(); newGame(); tryLock(); };

function newGame() {
  for (const z of zombies) freeActor(z); zombies.length = 0; for (const p of pickups) scene.remove(p.m); pickups.length = 0;
  run = new Stamina(); Object.assign(S, { state: 'play', hp: 100, stamina: 1, kills: 0, heads: 0, score: 0, wave: 0, toSpawn: 0, alive: 0, waveT: 0, intermission: 5, time: 0, fireT: 0, reloadT: 0, lastHurt: 0, dmgT: 0, hitStop: 0, ads: 0, adsHeld: false, ready: [0, 0, 0], magIn: false, bashT: 0, bashHit: true, slow: 1, onT: 0, popT: 0, popN: 0, popS: 0, ammo: WEAP.map(w => ({ mag: w.mag, res: w.res })) });
  Object.assign(player, { x: START[0], z: START[1], vx: 0, vz: 0, y: 1.7, vy: 0, yaw: 0.22, pitch: 0.02 });
  trig.reset(); nav.flood(player.x, player.z); ffCell = -1; $('tAds').classList.remove('lit'); setWeapon(0, true); banner('央街 × 芬治大道', '守住路口。第一波即将到来'); hud(); last = performance.now();
}

// ---------- weapons logic ----------
function reload() { const w = WEAP[S.wi], a = S.ammo[S.wi]; if (S.reloadT > 0 || a.mag >= w.mag || a.res <= 0) return; const R = w.vm.userData.rig.R; S.shells = R.shell ? Math.min(w.mag - a.mag, a.res) : 1; S.dry = a.mag === 0; S.reloadT = S.reloadD = reloadTime(R, w.reload, S.shells); S.revs = reloadEvents(R, S.shells); S.revI = 0; S.magIn = false; }
function topUp() { const w = WEAP[S.wi], a = S.ammo[S.wi]; if (w.vm.userData.rig.R.shell) return; const got = Math.min(w.mag - a.mag, a.res); a.mag += got; if (a.res !== Infinity) a.res -= got; }
const ray = new THREE.Vector3(), org = new THREE.Vector3();
/* the first zombie on a ray: { z, t, part, side } or null */
function zombieOn(o, d, maxT) {
  let best = null; const A = d.x * d.x + d.z * d.z || 1e-6;
  for (const z of zombies) {
    if (z.dead >= 0 || z.doomed) continue; const dx = z.x - o.x, dz = z.z - o.z, k = (dx * d.x + dz * d.z) / A; if (k < -1 || (dx - d.x * k) ** 2 + (dz - d.z * k) ** 2 > 1.7 * z.sc * z.sc) continue;
    const h = hitPart(z, z.posed ? n => z.actor.at(n) : () => null, o, d, best ? best.t : maxT); if (h) { h.z = z; best = h; }
  }
  return best;
}
// how far a ray gets before a wall or the ground stops it; the wall's edge id is left in wallId (-1: ground or nothing)
let wallId = -1;
function wallOn(o, d, maxT) {
  const hl = Math.hypot(d.x, d.z); wallId = -1;
  if (hl > 1e-4) { const t = col.ray(o.x, o.z, d.x, d.z, maxT * hl, o.y, d.y / hl) / hl; if (col.hitId >= 0 && t < maxT) { maxT = t; wallId = col.hitId; } }
  if (d.y < -1e-4 && -o.y / d.y < maxT) { maxT = -o.y / d.y; wallId = -1; } if (W.groundHit) { const t = W.groundHit(o, d, maxT); if (t < maxT) { maxT = t; wallId = -1; } }
  return maxT;
}
// pulls the trigger; true: the press has been used up (a shot, or a click on an empty chamber)
function fire() {
  const w = WEAP[S.wi], a = S.ammo[S.wi];
  if (S.reloadT > 0 && w.pel > 1 && a.mag > 0) S.reloadT = 0; /* a shell in the tube is enough to shoot */
  if (S.reloadT > 0 || S.fireT > 0) return false;
  if (a.mag <= 0) { sfx.click(); S.fireT = 0.25; reload(); return true; }
  a.mag--; S.fireT = w.rate + (w.auto ? Math.max(-0.03, S.fireT) : 0); /* the rest of the last frame counts: same rate of fire at any frame rate */
  feel.fire(player, w.kick, Math.min(3, w.kick / 0.012), S.ads || 0); S.flashT = 0.05; sfx.shot(w.snd);
  camera.getWorldPosition(org); const hurt = new Map(); let sounds = 0;
  vmCam.updateMatrixWorld(true); const muzzleW = camera.localToWorld(w.vm.localToWorld(w.vm.userData.muzzle.clone()));
  ejectCasing(w); w.flash.visible = true; w.flash.rotation.z = Math.random() * 6; w.flash.scale.setScalar(0.8 + Math.random() * 0.5); w.vm.userData.rig.fire(a.mag === 0);
  for (let p = 0; p < w.pel; p++) {
    ray.set(0, 0, -1); const sp = w.spread * (keys.ShiftLeft ? 1.6 : 1) * (Math.hypot(player.vx, player.vz) > 0.5 ? 1.5 : 1) * (1 - 0.75 * (S.ads || 0) * (w.pel > 1 ? 0.4 : 1));
    ray.x += (Math.random() - 0.5) * sp * 2; ray.y += (Math.random() - 0.5) * sp * 2; ray.normalize().applyQuaternion(camera.quaternion);
    if (TOUCH) { // light aim assist for thumbs: bend toward the closest target inside a small cone
      let bestA = 0.09, tgt = null;
      for (const z of zombies) { if (z.dead >= 0) continue; for (const [px, py, pz, k] of [[z.hx, z.hy, z.hz, 0.6], [z.x, chestY(z), z.z, 1]]) { _v.set(px - org.x, py - org.y, pz - org.z); const d = _v.length(); if (d > 60) continue; const a = Math.acos(Math.min(1, _v.dot(ray) / d)) * k; if (a < bestA) { bestA = a; tgt = _v.clone().normalize(); } } }
      if (tgt) ray.lerp(tgt, 0.75).normalize();
    }
    let bt = wallOn(org, ray, 220); const id = wallId, h = zombieOn(org, ray, bt); if (h) bt = h.t;
    const hx = org.x + ray.x * bt, hy = org.y + ray.y * bt, hz = org.z + ray.z * bt;
    if (h) {
      const z = h.z, dmg = w.dmg * MULT[h.part] * (0.9 + Math.random() * 0.2); z.hp -= dmg; if (z.hp <= 0) z.doomed = true;
      let q = hurt.get(z); if (!q) hurt.set(z, q = { n: 0, dmg: 0, leg: 0, part: h.part, side: h.side, x: hx, y: hy, z: hz, d: ray.clone() }); q.n++; if (h.part === PART.LEG) q.leg += dmg; if (h.part < q.part || z.doomed && h.part === PART.HEAD) Object.assign(q, { part: h.part, side: h.side, x: hx, y: hy, z: hz });
      if (q.n < 4) impacts.wound(hx, hy, hz, ray, h.part === PART.HEAD ? 1 : 0);
    } else if (bt < 219) { const mat = impacts.hit(hx, hy, hz, ray, id, w.pel > 1 ? 0.5 : 1); if (sounds++ < 2) sfx.impact(mat, heard(hx, hz, 9), w.pel > 1 ? 0.7 : 1); }
    if (p < 3) { const tr = tracers.find(t => t.t <= 0) || tracers[0]; const a2 = tr.l.geometry.attributes.position; a2.setXYZ(0, muzzleW.x, muzzleW.y, muzzleW.z); a2.setXYZ(1, hx, hy, hz); a2.needsUpdate = true; tr.t = 0.06; }
  }
  for (const [z, q] of hurt) struck(z, q, S.wi, w.pel > 1 ? 0.45 * q.n : w.cas === 2 ? 1.25 : 1);
  // smoke from muzzle
  pNorm.emit(muzzleW.x, muzzleW.y, muzzleW.z, ray.x * 0.5, 0.3, ray.z * 0.5, 0.6, 0.08, 0.5, 0.5, 0.5, 0.18, -0.2, 2, 0.6);
  hud(); return true;
}
const chestY = z => (1.15 - 0.42 * z.body.kneel) * z.sc + (z.gy || 0);
/* one zombie was hit by a shot or a shove. q: { part, side, n, leg (damage to the legs), x, y, z (where), d (direction) } */
function struck(z, q, w, power) {
  const s = Math.sin(z.yaw), c = Math.cos(z.yaw), h = Math.hypot(q.d.x, q.d.z) || 1, dx = q.d.x / h, dz = q.d.z / h, f = dx * s + dz * c, l = dx * c - dz * s, off = ((q.x - z.x) * c - (q.z - z.z) * s) / z.sc, head = q.part === PART.HEAD;
  z.flash = 0.07;
  if (z.hp <= 0) return killZombie(z, q, { w, part: q.part, side: q.side, dist: Math.hypot(z.x - player.x, z.z - player.z), f, l, type: z.type, speed: z.pace || 0, kneeling: z.body.kneel > 0.4 }, dx, dz);
  if (q.leg && q.part !== PART.LEG) z.body.hit(PART.LEG, q.side, f, l, off, 0.3, q.leg);
  const fell = z.body.hit(q.part, q.side, f, l, off, Math.min(3, power), q.leg); if (w === 1) z.body.push(dx, dz, Math.min(3.6, q.n * 0.5)); else if (w !== 3) { z.x += dx * 0.12 / z.sc; z.z += dz * 0.12 / z.sc; }
  if (w === 3) return; hitMark(head); if (head) sfx.head(); else sfx.hit(); if (fell) S.hitStop = Math.max(S.hitStop || 0, 0.03);
}
// ---------- shoving (V, or the button that shows up on phones when one is close) ----------
const BASH = { time: 0.55, at: 0.1, reach: 2.25, dmg: 18, cost: 0.12 };
function bash() { if (S.state !== 'play' || S.bashT > 0) return; S.bashT = BASH.time; S.bashHit = false; S.fireT = Math.max(S.fireT, 0.34); run.v = Math.max(0, run.v - BASH.cost); sfx.swing(); }
function closeOnes() { const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), o = []; for (const z of zombies) { if (z.dead >= 0) continue; const dx = z.x - player.x, dz = z.z - player.z, d = Math.hypot(dx, dz); if (d < BASH.reach + 0.3 * (z.sc - 1) && (d < 0.7 || (dx * fx + dz * fz) / d > 0.55)) o.push([d, z]); } return o.sort((a, b) => a[0] - b[0]).slice(0, 4).map(a => a[1]); }
function shove() {
  const L = closeOnes(); if (!L.length) return; sfx.bash(); feel.shake(0.32); S.hitStop = Math.max(S.hitStop || 0, 0.05);
  for (const z of L) {
    const d = new THREE.Vector3(z.x - player.x, 0, z.z - player.z).normalize(), finish = z.body.down && z.type !== 'brute', q = { part: PART.TORSO, side: 0, n: 1, leg: 0, x: z.x - d.x * 0.2, y: chestY(z), z: z.z - d.z * 0.2, d };
    z.hp -= finish ? z.hp : BASH.dmg; struck(z, q, 3, 1.6); if (z.hp <= 0) continue; z.body.push(d.x, d.z, 5.4); z.atkT = Math.max(z.atkT, 0.9); if (z.type === 'run') { z.body.kneelT = Math.max(z.body.kneelT, 1.1); }
  }
}
function ejectCasing(w) {
  vmCam.updateMatrixWorld(true); const ud = w.vm.userData; const p = camera.localToWorld(w.vm.localToWorld(ud.eject.clone())); const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion); const up = new THREE.Vector3(0, 1, 0);
  const v = right.multiplyScalar(1.8 + Math.random()).add(up.multiplyScalar(1.6 + Math.random())).add(new THREE.Vector3(player.vx, 0, player.vz));
  if (w.cas === 1) return setTimeout(() => casings.push({ k: 1, p: camera.localToWorld(w.vm.localToWorld(ud.eject.clone())), v: new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).multiplyScalar(1.4).add(new THREE.Vector3(0, 1.2, 0)), r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: new THREE.Vector3(9, 4, 2), t: 5 }), 280);
  casings.push({ k: w.cas, p, v, r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: new THREE.Vector3((Math.random() - 0.5) * 30, 12, (Math.random() - 0.5) * 30), t: 5 });
  if (casings.length > CASN * 2) casings.shift();
}
function updateCasings(dt) {
  const cnt = [0, 0, 0];
  for (let i = casings.length - 1; i >= 0; i--) { const c = casings[i]; c.t -= dt; if (c.t <= 0) { casings.splice(i, 1); continue; }
    c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); if (c.p.y < 0.01) { c.p.y = 0.01; c.v.y *= -0.35; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.6); }
    c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
    const m = casMesh[c.k]; if (cnt[c.k] >= CASN) continue; _q.setFromEuler(c.r); _m.compose(c.p, _q, _v.set(1, 1, 1)); m.setMatrixAt(cnt[c.k]++, _m); }
  casMesh.forEach((m, k) => { m.count = cnt[k]; m.instanceMatrix.needsUpdate = true; });
}
let hmT = 0; function hitMark(head, kill) { const h = $('hm'); h.className = 'on' + (head ? ' head' : '') + (kill ? ' kill' : ''); hmT = kill ? 0.32 : 0.14;
  try { const sc = kill ? 1.7 : head ? 1.35 : 1.15; h.animate([{ transform: `translate(-50%,-50%) rotate(45deg) scale(${sc})`, opacity: 1 }, { transform: 'translate(-50%,-50%) rotate(45deg) scale(1)', opacity: 1, offset: 0.35 }, { transform: 'translate(-50%,-50%) rotate(45deg) scale(0.9)', opacity: 0 }], { duration: hmT * 1000, easing: 'ease-out' }); } catch (e) { } }

/* points float up beside the crosshair; kills in quick succession add up */
function pop(points, text) { if (S.popT > 0) { S.popN++; S.popS += points; } else { S.popN = 1; S.popS = points; } S.popT = 1.3; const e = $('pop'); e.innerHTML = `<b>+${S.popS}</b> ${text}` + (S.popN > 1 ? ` <i>×${S.popN}</i>` : ''); try { e.getAnimations().forEach(a => a.cancel()); e.animate([{ transform: 'translateY(8px) scale(1.25)', opacity: 0 }, { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.12 }, { transform: 'translateY(0)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-10px)', opacity: 0 }], { duration: 1300, easing: 'ease-out' }); } catch (e) { } }
function killZombie(z, q, how, dx, dz) {
  const head = q.part === PART.HEAD, brute = z.type === 'brute', F = z.fall = fallOf(how), s = Math.sin(z.yaw), c = Math.cos(z.yaw), L = Math.hypot(F.dir[0], F.dir[1]) || 1, wx = (s * F.dir[0] + c * F.dir[1]) / L, wz = (c * F.dir[0] - s * F.dir[1]) / L;
  z.dead = 0; z.knelt = z.body.kneel; z.landed = false; z.vx = wx * F.v; z.vz = wz * F.v; z.back = Math.max(0, 1.75 * z.sc - col.ray(z.x, z.z, wx, wz, 1.75 * z.sc)); z.fx = wx; z.fz = wz; /* back: no room to fall over, so the feet slide out instead */
  S.kills++; S.alive--; if (head) S.heads++; const big = F.mode === 'blast' && how.w === 1, points = (brute ? 500 : 100) + (head ? 50 : 0) + (how.w === 3 ? 25 : 0); S.score += points;
  S.hitStop = Math.max(S.hitStop || 0, big ? 0.09 : head ? 0.075 : 0.045); feel.shake(big ? 0.26 : head ? 0.17 : 0.12); hitMark(head, true); pop(points, brute ? '巨尸' : head ? '爆头' : how.w === 3 ? '撞倒' : big ? '轰飞' : '击杀');
  sfx.kill(head); sfx.die(heard(z.x, z.z, 10), brute); impacts.wound(q.x, q.y, q.z, q.d, head ? 3 : 2); if (how.w !== 3) { impacts.splash(q.x, q.y, q.z, q.d, (head ? 0.85 : big ? 0.95 : 0.55) * (0.8 + Math.random() * 0.4)); if (big) impacts.splash(q.x, q.y - 0.3, q.z, _v.copy(q.d).addScaledVector(camera.up, -0.2), 0.6); }
  const r = Math.random(); if (r < 0.14) dropPickup(z.x, z.z, 'ammo'); else if (r < 0.2 || brute) dropPickup(z.x, z.z, 'med');
  hud();
}
function dropPickup(x, z, type) { const m = new THREE.Mesh(pickGeo, pickMats[type]); m.position.set(x, 0.4, z); scene.add(m); pickups.push({ m, type, x, z, t: 0 }); }

// ---------- spawning ----------
// a free place d0 .. d1 metres from the player that has a way to them, out of sight if possible; null: none found
function spawnSpot(d0 = 32, d1 = 80) {
  const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), q = {};
  for (let tries = 0; tries < 40; tries++) {
    const a = Math.random() * Math.PI * 2, d = d0 + Math.random() * (d1 - d0), x = player.x + Math.sin(a) * d, z = player.z + Math.cos(a) * d;
    if (Math.hypot(x - PLAY_C[0], z - PLAY_C[1]) > PLAY_R - 4 || col.isBlocked(x, z)) continue; const way = nav.way(x, z); if (way > (tries < 30 ? d1 * 1.7 : 1e9)) continue; /* 60 m away can be a walk of 250 m round a row of buildings */ q.x = x; q.z = z; if (col.resolve(q, BODY + 0.05)) continue;
    if (((x - player.x) * fx + (z - player.z) * fz) / d > 0.55 && tries < 25) continue; return [x, z];
  }
  return null;
}
// true if the player cannot see it: behind them, behind something, or a long way off
function unseen(z, d) { const fx = -Math.sin(player.yaw), fz = -Math.cos(player.yaw), dx = z.x - player.x, dz = z.z - player.z; return d > 110 || (dx * fx + dz * fz) / d < 0.35 || col.ray(player.x, player.z, dx, dz, d, 1.7, 0) < d - 0.35; }
function spawnZombie(type) {
  const at = spawnSpot(); if (!at) return false; const [x, z] = at; let ac = actors.find(a => a.free);
  if (!ac) { let old = null; for (const o of zombies) if (o.dead > SETTLED && (!old || o.dead > old.dead)) old = o; if (!old) return false; ac = old.actor; freeActor(old); zombies.splice(zombies.indexOf(old), 1); } // the oldest body makes room
  const T = TYPES[type]; const zz = { x, z, yaw: 0, type, hp: T.hp, sp: T.sp[0] + Math.random() * (T.sp[1] - T.sp[0]), dmg: T.dmg, sc: T.sc * (0.92 + Math.random() * 0.16), phase: Math.random() * 10, dead: -1, atkT: 0, flash: 0, groanT: 2 + Math.random() * 6, hx: x, hy: 1.6, hz: z, lean: (Math.random() - 0.5) * 0.3, armOff: Math.random() * 0.25, seed: Math.random() * 9, body: new Body(type), walker: new Walker(), posed: false, doomed: false };
  ac.free = false; ac.root.visible = true; zz.actor = ac; const sc = zz.sc;
  ac.root.scale.setScalar(sc); const g0 = 0.75 + Math.random() * 0.3; const tint = type === 'brute' ? [0.55, 0.42, 0.4] : [g0 * (0.95 + Math.random() * 0.1), g0 * (0.95 + Math.random() * 0.1), g0 * (0.85 + Math.random() * 0.12)]; /* muted greys / khakis, not pastel */ ac.uni.uTint.value.setRGB(...tint);
  ac.mixer.timeScale = 1; if (type === 'run') ac.play('run', zz.sp / 4.2); else ac.play('walk', 0.45 + zz.sp * 0.22);
  zombies.push(zz); return true;
}
function freeActor(z) { if (z.actor) { z.actor.free = true; z.actor.root.visible = false; z.actor = null; } }
function startWave() {
  S.wave++; const n = S.wave; S.toSpawn = 6 + n * 5; S.waveT = 0; S.spawnT = 0; sfx.wave();
  banner('第 ' + n + ' 波', n === 1 ? '它们从四面八方的街道涌来' : n % 3 === 0 ? '有大家伙出现了' : '剩余子弹要省着用');
  if (n > 1) { S.ammo[0].res += 30; S.ammo[1].res += 6; }
  hud();
}

// ---------- HUD ----------
let bannerT = 0; function banner(a, b) { $('bn1').textContent = a; $('bn2').textContent = b; $('banner').style.opacity = 1; bannerT = 3.2; }
const NAMES = { 'Yonge Street': '央街 Yonge St', 'Finch Avenue East': '芬治大道东 Finch Ave E', 'Finch Avenue West': '芬治大道西 Finch Ave W', 'Finch Avenue': '芬治大道 Finch Ave' };
function locName() {
  let best = [], bd = [1e9, 1e9];
  for (const s of W.named) { const dx = s[2] - s[0], dz = s[3] - s[1]; const L2 = dx * dx + dz * dz || 1; let t = ((player.x - s[0]) * dx + (player.z - s[1]) * dz) / L2; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(player.x - s[0] - dx * t, player.z - s[1] - dz * t);
    const nm = s[4].replace(/ (East|West)$/, m => m); if (d < bd[0] && best[0] !== nm) { if (best[0]) { bd[1] = bd[0]; best[1] = best[0]; } bd[0] = d; best[0] = nm; } else if (nm !== best[0] && d < bd[1]) { bd[1] = d; best[1] = nm; } }
  const nm = n => NAMES[n] || n; const base = n => n.replace(/ (East|West)$/, '');
  if (bd[0] > 40) return '居民区 · 北约克 Willowdale';
  if (best[1] && bd[1] < 26 && base(best[1]) !== base(best[0])) return nm(best[0]) + '  ×  ' + nm(best[1]);
  return nm(best[0]);
}
function hud() {
  const w = WEAP[S.wi], a = S.ammo[S.wi];
  $('hp').style.width = Math.max(0, S.hp) + '%'; $('hpn').textContent = Math.max(0, Math.ceil(S.hp));
  $('st').style.width = S.stamina * 100 + '%';
  $('wn').textContent = w.name; $('am').textContent = S.reloadT > 0 ? '装弹中' : a.mag; $('rs').textContent = a.res === Infinity ? '∞' : a.res;
  $('wv').textContent = S.wave ? '第 ' + S.wave + ' 波' : '准备'; $('zl').textContent = S.wave ? (S.alive + S.toSpawn) + ' 只丧尸' : '';
  $('kl').textContent = S.kills; $('sc').textContent = S.score;
}
{ // compass strip: 3px per degree
  const c = document.createElement('canvas'); c.width = 1080; c.height = 26; const g = c.getContext('2d'); g.fillStyle = 'rgba(233,237,240,.6)'; g.textAlign = 'center'; g.font = '600 13px Oswald, sans-serif';
  const lab = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = 0; d < 360; d += 5) { const x = d * 3; if (lab[d] !== undefined) { g.fillStyle = d % 90 ? 'rgba(233,237,240,.75)' : '#ffb35c'; g.fillText(lab[d], x, 14); } else g.fillRect(x, d % 15 ? 18 : 14, 1, d % 15 ? 5 : 9); g.fillStyle = 'rgba(233,237,240,.6)'; }
  $('cmp').style.backgroundImage = `url(${c.toDataURL()})`;
}
const mm = $('mm'), mmc = mm.getContext('2d');
function drawMinimap() {
  const R = 90, sc = 1.5; mmc.clearRect(0, 0, 180, 180); mmc.save(); mmc.beginPath(); mmc.arc(R, R, R, 0, Math.PI * 2); mmc.clip(); mmc.fillStyle = '#0d1012'; mmc.fillRect(0, 0, 180, 180);
  mmc.translate(R, R); mmc.rotate(player.yaw); const k = sc / W.mmS; mmc.scale(k, k);
  mmc.drawImage(W.minimap, -(player.x + EXT) * W.mmS, -(player.z + EXT) * W.mmS);
  mmc.setTransform(1, 0, 0, 1, 0, 0); mmc.translate(R, R); mmc.rotate(player.yaw);
  for (const z of zombies) { if (z.dead >= 0) continue; const dx = (z.x - player.x) * sc, dz = (z.z - player.z) * sc; if (dx * dx + dz * dz > R * R) continue; mmc.fillStyle = z.type === 'brute' ? '#ff9a2a' : '#ff3a2a'; mmc.beginPath(); mmc.arc(dx, dz, z.type === 'brute' ? 4 : 2.6, 0, Math.PI * 2); mmc.fill(); }
  for (const p of pickups) { mmc.fillStyle = p.type === 'ammo' ? '#4cff7a' : '#ff6a6a'; mmc.fillRect((p.x - player.x) * sc - 2, (p.z - player.z) * sc - 2, 4, 4); }
  mmc.restore();
  mmc.fillStyle = '#fff'; mmc.beginPath(); mmc.moveTo(R, R - 7); mmc.lineTo(R + 5, R + 5); mmc.lineTo(R, R + 2); mmc.lineTo(R - 5, R + 5); mmc.closePath(); mmc.fill();
  const hd = ((-player.yaw * 180 / Math.PI) % 360 + 360) % 360; put('cmp', 'backgroundPositionX', Math.round(-hd * 3 + 150) + 'px'); put('hdg', 'text', Math.round(hd) + '°');
}

// ---------- main loop ----------
let last = performance.now(), lampT = 0, locT = 0, sirenT = 14, stepT = 0;
const fwd = new THREE.Vector3(), tmp = { x: 0, z: 0 };
/* foley of a reload; a shotgun gains one round with every shell pushed in, so it can be cut short by firing */
function reloadSounds(p) {
  while (S.revI < S.revs.length && p >= S.revs[S.revI][0]) { const n = S.revs[S.revI++][1]; if (sfx[n]) sfx[n](); if (n === 'magIn') S.magIn = true; if (n === 'shell') { const a = S.ammo[S.wi]; a.mag++; if (a.res !== Infinity) a.res--; hud(); } }
}
function update(dt) {
  if (S.hitStop > 0) { S.hitStop -= dt; dt *= 0.15; } // a few frames of hit-stop on kills
  S.time += dt;
  S.lodT = (S.lodT || 0) - dt; if (S.lodT <= 0 && W.updateLOD) { S.lodT = 0.5; W.updateLOD(player.x, player.z, TOUCH ? 40 : 130); CULL.dirty = true; } /* cars and facades near the player get their detailed meshes */
  // --- player movement ---
  let mx = 0, mz = 0; if (keys.KeyW || keys.ArrowUp) mz -= 1; if (keys.KeyS || keys.ArrowDown) mz += 1; if (keys.KeyA) mx -= 1; if (keys.KeyD) mx += 1;
  if (keys.ArrowLeft || keys.KeyQ) player.yaw += 2.2 * dt; if (keys.ArrowRight || keys.KeyE) player.yaw -= 2.2 * dt;
  if (TC) { mx += TC.move.x; mz += TC.move.y; } let ml = Math.hypot(mx, mz); const analog = Math.min(1, ml); const sprint = run.update(dt, !!(keys.ShiftLeft || keys.ShiftRight || (TC && TC.move.sprint)) && mz < 0); S.stamina = run.v; const spd = (sprint ? 7.6 : 4.3) * (TC ? Math.max(0.35, analog) : 1);
  let tx = 0, tz = 0; if (ml > 0) { mx /= ml; mz /= ml; const c = Math.cos(player.yaw), s = Math.sin(player.yaw); tx = (mx * c + mz * s) * spd; tz = (-mx * s + mz * c) * spd; }
  const acc = 1 - Math.exp(-dt * 12); player.vx += (tx - player.vx) * acc; player.vz += (tz - player.vz) * acc;
  const p = { x: player.x + player.vx * dt, z: player.z + player.vz * dt };
  col.resolve(p, 0.42);
  const dc = Math.hypot(p.x - PLAY_C[0], p.z - PLAY_C[1]); if (dc > PLAY_R) { p.x = PLAY_C[0] + (p.x - PLAY_C[0]) / dc * PLAY_R; p.z = PLAY_C[1] + (p.z - PLAY_C[1]) / dc * PLAY_R; }
  put('edge', 'opacity', dc > PLAY_R - 25 ? 1 : 0);
  player.x = p.x; player.z = p.z;
  const wasAir = player.y > 1.701, vy0 = player.vy;
  if (keys.Space && player.y <= 1.701) player.vy = 4.6; player.vy -= 13 * dt; player.y = Math.max(1.7, player.y + player.vy * dt); if (player.y <= 1.7) player.vy = 0;
  if (wasAir && player.y <= 1.7) feel.landed(-vy0);
  const moving = Math.hypot(player.vx, player.vz); player.bob += moving * dt * 1.9;
  stepT -= moving * dt; if (stepT < 0 && player.y <= 1.71) { stepT = 1.6; sfx.step(); }
  // --- camera ---
  player.gy += (groundAt(player.x, player.z) - player.gy) * (1 - Math.exp(-dt * 10)); // kerbs and the park's lawn
  camera.position.set(player.x, player.y + player.gy + Math.sin(player.bob * 2) * 0.04 * Math.min(1, moving / 4), player.z);
  const strafe = player.vx * Math.cos(player.yaw) - player.vz * Math.sin(player.yaw);
  const fo = feel.update(dt, strafe);
  camera.rotation.set(player.pitch + fo.pitch, player.yaw + fo.yaw, fo.roll + strafe * -0.0025);
  // --- weapon ---
  const w = WEAP[S.wi], a = S.ammo[S.wi];
  S.fireT -= dt;
  if (S.reloadT > 0) { S.reloadT -= dt; reloadSounds(1 - S.reloadT / S.reloadD); if (S.reloadT <= 0) { topUp(); hud(); } }
  trig.update(dt, w.auto, fire); if (TOUCH) thumbs(dt, w);
  if (S.bashT > 0) { S.bashT -= dt; if (!S.bashHit && S.bashT < BASH.time - BASH.at) { S.bashHit = true; shove(); } }
  const ud = w.vm.userData; ud.rig.update(dt, S.reloadT > 0 ? 1 - S.reloadT / S.reloadD : -1, S.shells, S.reloadT > 0 ? S.dry : a.mag === 0);
  const wantAds = S.adsHeld && S.reloadT <= 0 && !(sprint && moving > 5) ? 1 : 0; S.ads = (S.ads || 0) + (wantAds - (S.ads || 0)) * Math.min(1, dt * 12); const ads = S.ads;
  const bobK = Math.min(1, moving / 4) * (1 - ads * 0.85); const sprintK = run.ease(dt, sprint && moving > 5);
  const vk = Math.tan(28 * Math.PI / 180) / Math.tan(33 * Math.PI / 180); const hx = ud.hip.x * vk, hy = ud.hip.y * vk, hz = ud.hip.z, ax = -ud.sight.x, ay = -ud.sight.y, az = ud.adsZ - ud.sight.z; const vo = feel.vm();
  w.vm.position.set(hx + (ax - hx) * ads + Math.sin(player.bob) * 0.012 * bobK + sprintK * 0.03, hy + (ay - hy) * ads - Math.abs(Math.cos(player.bob)) * 0.01 * bobK - sprintK * 0.03, hz + (az - hz) * ads + vo.z * (1 - ads * 0.5)); w.vm.position.x += vo.x * (1 - ads * 0.6); w.vm.position.y += vo.y * (1 - ads * 0.6);
  // the barrel converges on the crosshair: aim the bore line from the muzzle's place on screen at a point 18 m down
  // the view axis (a hip yaw that only showed off the gun's side sent the barrel well left of the crosshair)
  /* converge just past the muzzle, as measured on Saltline's carbine (sight and muzzle positions in its screenshots):
     ~7 deg inward and a slight lift, so the muzzle ends just right of and below the crosshair and the gun shows its side */
  const convD = (-hz - ud.muzzle.z) * 1.28;
  const convYaw = Math.atan2(hx, convD), convPitch = Math.atan2(-(hy + ud.muzzle.y), convD * 1.4);
  w.vm.rotation.set(vo.rx * (1 - ads * 0.6) - sprintK * 0.35 + (1 - ads) * convPitch, (1 - ads) * convYaw + sprintK * 0.55 + vo.ry * (1 - ads * 0.6), (1 - ads) * (ud.hipRoll || 0) + sprintK * 0.25 + vo.rz * (1 - ads * 0.5));
  const lf = ud.rig.lift(S.reloadT > 0 ? 1 - S.reloadT / S.reloadD : -1); w.vm.position.x += lf[0]; w.vm.position.y += lf[1]; w.vm.position.z += lf[2]; w.vm.rotation.x += lf[3]; w.vm.rotation.y += lf[4]; w.vm.rotation.z += lf[5];
  if (S.bashT > 0) { const u = 1 - S.bashT / BASH.time, e = x => x * x * (3 - 2 * x), k = u < 0.2 ? e(u / 0.2) : 1 - e((u - 0.2) / 0.8), v = w.vm; v.position.x -= 0.13 * k; v.position.y += 0.05 * k; v.position.z -= 0.2 * k; v.rotation.x += 0.12 * k; v.rotation.y += 0.62 * k; v.rotation.z += 0.75 * k; } // the gun is thrust forward across the body
  const fovT = 72 + (ud.fov - 72) * ads + sprintK * FEEL.sprintFov * (1 - ads); if (Math.abs(camera.fov - fovT) > 0.01) { camera.fov += (fovT - camera.fov) * Math.min(1, dt * 10); camera.updateProjectionMatrix(); vmCam.fov = 56 + (ud.fov - 56) * ads; vmCam.updateProjectionMatrix(); }
  put('xh', 'opacity', Math.round((1 - ads) * 50) / 50);
  w.flash.visible = S.flashT > 0; muzzleLight.intensity = S.flashT > 0 ? 40 : 0; vmMuzzle.intensity = S.flashT > 0 ? 3 : 0; if (S.flashT > 0) { muzzleLight.position.copy(ud.muzzle).applyMatrix4(w.vm.matrix); vmMuzzle.position.copy(muzzleLight.position); } S.flashT -= dt;
  updateCasings(dt);
  for (const t of tracers) { t.t -= dt; t.l.material.opacity = Math.max(0, t.t / 0.06) * 0.8; }
  S.popT -= dt; hmT -= dt; if (hmT <= 0 && $('hm').className) $('hm').className = '';
  // --- waves ---
  if (S.wave === 0 || (S.toSpawn === 0 && S.alive === 0)) { S.intermission -= dt; put('next', 'text', S.intermission > 0 ? '下一波 ' + Math.ceil(S.intermission) + ' 秒' : ''); if (S.intermission <= 0) { startWave(); S.intermission = 12; } } else put('next', 'text', '');
  const n = S.wave; const maxAlive = Math.min(ZMAX - 4, 10 + n * 4);
  if (S.toSpawn > 0) { S.spawnT -= dt; if (S.spawnT <= 0 && S.alive < maxAlive) { const r = Math.random(); const brute = n >= 3 && r < 0.04 + n * 0.006; const run = !brute && n >= 2 && r < 0.15 + n * 0.05; if (spawnZombie(brute ? 'brute' : run ? 'run' : 'walk')) { S.toSpawn--; S.alive++; hud(); } S.spawnT = Math.max(0.25, 1.4 - n * 0.1); } }
  // --- way to the player ---
  ffT -= dt; const pc = nav.cell(player.x, player.z); if (pc !== ffCell && ffT <= 0) { nav.flood(player.x, player.z); ffCell = pc; ffT = 0.3; }
  // --- zombies ---
  updateZombies(dt);
  // --- pickups ---
  for (let i = pickups.length - 1; i >= 0; i--) { const pk = pickups[i]; pk.t += dt; pk.m.position.y = 0.45 + groundAt(pk.x, pk.z) + Math.sin(pk.t * 3) * 0.1; pk.m.rotation.y += dt * 1.5; if (Math.hypot(pk.x - player.x, pk.z - player.z) < 1.6) { if (pk.type === 'ammo') { S.ammo[0].res += 30; S.ammo[1].res += 6; } else S.hp = Math.min(100, S.hp + 35); sfx.pickup(); scene.remove(pk.m); pickups.splice(i, 1); hud(); } else if (pk.t > 60) { scene.remove(pk.m); pickups.splice(i, 1); } }
  // --- regen ---
  if (S.time - (S.lastHurt || 0) > 6) S.hp = Math.min(100, S.hp + dt * 2);
  S.dmgT = Math.max(0, S.dmgT - dt * 1.5);
  if (S.hp <= 0) gameOver();
  put('hp', 'width', Math.max(0, Math.ceil(S.hp * 2) / 2) + '%'); put('hpn', 'text', Math.max(0, Math.ceil(S.hp))); put('st', 'width', Math.round(S.stamina * 100) + '%');
  bannerT -= dt; if (bannerT < 0) $('banner').style.opacity = 0;
  locT -= dt; if (locT <= 0) { $('loc').textContent = locName(); locT = 0.5; }
  cullTick();
}

/* phones: the crosshair turns slower over a target, and, if switched on in the menu, the gun fires by itself once a zombie has
   been under the crosshair for a moment */
const _f = new THREE.Vector3();
function thumbs(dt, w) {
  _f.set(0, 0, -1).applyQuaternion(camera.quaternion); let slow = 1, best = null; const o = camera.position;
  for (const z of zombies) { if (z.dead >= 0) continue; for (const [x, y, zz] of [[z.x, chestY(z), z.z], [z.hx, z.hy, z.hz]]) { _v.set(x - o.x, y - o.y, zz - o.z); const d = _v.length(); if (d > 55) continue; const k = aimSlow(Math.acos(Math.min(1, _v.dot(_f) / d)), d); if (k < slow) { slow = k; best = [x, zz, d]; } } }
  if (best && col.ray(o.x, o.z, best[0] - o.x, best[1] - o.z, best[2], o.y, _f.y) < best[2] - 1) slow = 1; S.slow += (slow - S.slow) * Math.min(1, dt * 14);
  put('tBash', 'display', closeOnes().length ? 'flex' : 'none');
  if (!S.auto) return; const h = slow < 1 && S.reloadT <= 0 ? zombieOn(o, _f, wallOn(o, _f, w.pel > 1 ? 13 : 45)) : null; S.onT = h ? S.onT + dt : 0; if (S.onT > 0.1 && S.fireT <= (w.auto ? 0 : -0.05)) fire();
}

const KEEP = TOUCH ? 8 : 18; // seconds a body stays
function updateZombies(dt) {
  let drawn = 0, alive = 0; const sep = new Map();
  for (const z of zombies) { if (z.dead >= 0) continue; alive++; const k = Math.floor(z.x / 2) + Math.floor(z.z / 2) * 1000; let c = sep.get(k); if (!c) sep.set(k, c = []); c.push(z); }
  S.alive = alive; // counted, not kept in step by hand: a new game once started with the last one's zombies on the books
  let groaned = false;
  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i], ac = z.actor, body = z.body; let f = null; z.flash -= dt;
    if (z.dead >= 0) {
      const was = z.dead; z.dead += dt; if (z.dead > KEEP) { freeActor(z); zombies.splice(i, 1); continue; }
      if (was < SETTLED) {
        f = fallAt(z.fall, z.dead); const drag = f.y > 0 ? 0.5 : 7; z.vx *= Math.exp(-drag * dt); z.vz *= Math.exp(-drag * dt); z.x += z.vx * dt; z.z += z.vz * dt; col.resolve(z, BODY); body.update(dt);
        if (!z.landed && f.tilt > 0.94 && f.y <= 0) { z.landed = true; const at = heard(z.x, z.z, 8); sfx.fall(at); if (at.dist < 4) feel.shake(0.1); impacts.pool(z.x + z.fx * (1.1 - z.back / z.sc) * z.sc, z.z + z.fz * (1.1 - z.back / z.sc) * z.sc, (z.type === 'brute' ? 1.1 : 0.7) * (0.8 + Math.random() * 0.4)); }
      }
    } else {
      const dx = player.x - z.x, dz = player.z - z.z, d = Math.hypot(dx, dz) || 1e-4, reach = 1.05 * z.sc + 0.35, run = z.type === 'run' && !body.limp; body.update(dt); let sp = z.sp * body.pace;
      z.walker.steer(nav, dt, z.x, z.z, player.x, player.z, d, sp, tmp);
      // hopelessly stuck, or one of the last few still far away: it turns up somewhere else, as long as nobody is looking
      z.farT = S.toSpawn === 0 && S.alive <= 3 && nav.way(z.x, z.z) > 90 ? (z.farT || 0) + dt : 0; if ((z.walker.lost > 4 || z.farT > 7) && S.state === 'play' && d > 9 && unseen(z, d)) { const at = spawnSpot(28, 50); if (at) { [z.x, z.z] = at; z.walker = new Walker(); z.farT = 0; } }
      if (d < reach) { sp = 0; if (body.down) z.atkT = 0.5; else if (body.stag > 0) z.atkT = Math.max(z.atkT, 0.3); z.atkT -= dt; if (z.atkT <= 0) { z.atkT = z.type === 'run' ? 0.8 : 1.1; z.swing = 0.35; if (S.state === 'play') { S.hp -= z.dmg; S.dmgT = Math.min(1, S.dmgT + 0.6); feel.shake(0.55); S.lastHurt = S.time; sfx.hurt(); } } }
      else z.atkT = Math.min(z.atkT, 0.35);
      z.swing = Math.max(0, (z.swing || 0) - dt); z.pace = sp;
      const tyaw = d < 3 ? Math.atan2(dx, dz) : Math.atan2(tmp.x, tmp.z); let dy = tyaw - z.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); if (!body.down) z.yaw += dy * Math.min(1, dt * 6);
      const x0 = z.x, z0 = z.z; z.x += (tmp.x * sp + body.vx) * dt; z.z += (tmp.z * sp + body.vz) * dt;
      // separation
      const k0x = Math.floor(z.x / 2), k0z = Math.floor(z.z / 2);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) { const c = sep.get(k0x + ox + (k0z + oz) * 1000); if (!c) continue; for (const o of c) { if (o === z) continue; const ex = z.x - o.x, ez = z.z - o.z, e2 = ex * ex + ez * ez, mind = 0.32 * (z.sc + o.sc); if (e2 < mind * mind && e2 > 1e-6) { const e = Math.sqrt(e2); const push = (mind - e) * 0.5; z.x += ex / e * push; z.z += ez / e * push; } } }
      if (d < 0.5 + 0.3 * z.sc) { z.x -= dx / d * (0.5 + 0.3 * z.sc - d); z.z -= dz / d * (0.5 + 0.3 * z.sc - d); }
      col.resolve(z, BODY); /* one size for all: the way finding counts on it */ if (!col.clear(x0, z0, z.x, z.z, 0.02)) { z.x = x0; z.z = z0; } // a crowd must not squeeze anyone through a wall at a sharp corner
      if (body.kneel > 0.3 || sp < 0.05) ac.play('idle', 1); else if (run) ac.play('run', sp / 4.2); else ac.play('walk', 0.3 + sp * 0.3);
      z.phase += dt * (sp > 0 ? (run ? 9 : 4.2) : 1.2);
      z.groanT -= dt; if (z.groanT <= 0 && d < 30 && !groaned) { z.groanT = 4 + Math.random() * 7; groaned = true; const at = heard(z.x, z.z); sfx.groan(at.pan, 0.35 * (1 - d / 32), z.type === 'brute'); }
    }
    // ---- pose (skinned character + procedural zombie layer) ----
    z.gy = (z.gy || 0) + (groundAt(z.x, z.z) - (z.gy || 0)) * (1 - Math.exp(-dt * 10)); const b = (f || z.dead >= 0 ? 1 : 0) * (z.back || 0), dd = Math.hypot(z.x - camera.position.x, z.z - camera.position.z), far = TOUCH ? 35 : 110;
    if (z.dead < 0) placeBody(ac, z.x, z.gy, z.z, z.yaw, z.sc, body.kneel);
    else if (f) placeBody(ac, z.x - z.fx * b * Math.max(0, f.tilt), z.gy, z.z - z.fz * b * Math.max(0, f.tilt), z.yaw, z.sc, Math.max(f.knees, z.knelt * (1 - unbend(f.tilt))), z.fall, f);
    else if (z.dead > KEEP - 1.5) ac.root.position.y -= 0.28 * dt; // at last it sinks away
    z.posed = false; const inView = !W.sees || dd <= 3 || W.sees(z.x, 1, z.z, 2); ac.root.visible = inView;
    if (z.dead >= 0) { if (f) { ac.animate(dt); zombiePose(ac, z, S.time + i, f); } } // a body at rest keeps its pose
    else if (!inView) ac.headWorld.set(z.x, (1.62 - 0.47 * body.kneel) * z.sc + z.gy, z.z); /* phones: behind the player, no pose needed */
    else { z.posed = true; if (dd < far || ((S.frameN + i) & 1)) { ac.animate(dd < far ? dt : dt * 2); if (dd < 70) zombiePose(ac, z, S.time + i); else ac.root.updateMatrixWorld(true); ac.bones.Head.getWorldPosition(ac.headWorld); } }
    ac.uni.uFlash.value = z.flash > 0 ? 0.045 : 0;
    if (z.dead < 0) { z.hx = ac.headWorld.x; z.hy = ac.headWorld.y + 0.09 * z.sc; z.hz = ac.headWorld.z; }
    if (blobs) { const lie = z.dead >= 0 ? Math.min(1, z.dead / z.fall.time) : 0; blobs.setMatrixAt(drawn, _m.makeRotationY(lie > 0 ? Math.atan2(z.fx, z.fz) : z.yaw).scale(_v.set(1, 1, 1 + lie * 0.8)).setPosition(z.x + (lie ? z.fx * (0.9 * z.sc - z.back) * lie : 0), 0.04 + z.gy, z.z + (lie ? z.fz * (0.9 * z.sc - z.back) * lie : 0))); }
    drawn++;
  }
  if (blobs) { blobs.count = drawn; blobs.instanceMatrix.needsUpdate = true; }
  S.frameN = (S.frameN || 0) + 1;
}

function gameOver() {
  S.state = 'over'; document.exitPointerLock?.(); trig.reset(); if (TC) TC.reset();
  const best = Math.max(S.best, S.score); try { localStorage.setItem('yf_best', best); } catch (e) { } S.best = best;
  $('ov-stats').innerHTML = `<div><b>${S.wave}</b><span>坚持到第几波</span></div><div><b>${S.kills}</b><span>击杀</span></div><div><b>${S.heads}</b><span>爆头</span></div><div><b>${S.score}</b><span>得分 · 最高 ${best}</span></div>`;
  $('hud').style.display = 'none'; $('over').style.display = 'flex';
}

function ambient(dt, t) {
  // lamp lights follow the player
  lampT -= dt; if (lampT <= 0) { lampT = 0.25; const on = W.lamps.filter(l => l.on); on.sort((a, b) => ((a.hx - player.x) ** 2 + (a.hz - player.z) ** 2) - ((b.hx - player.x) ** 2 + (b.hz - player.z) ** 2)); lampLights.forEach((l, i) => { const lp = on[i]; if (lp && i < Q.lights) { l.position.set(lp.hx + lp.ax * 0.5, 7.0, lp.hz + lp.az * 0.5); l.intensity = 16; l.userData.f = lp.flick; } else l.intensity = 0; }); }
  for (const l of lampLights) if (l.userData.f) l.intensity = Math.random() < 0.15 ? 0 : 16;
  const fk = Math.random() < 0.12 ? 0.05 : 1; W.headsFl.material.emissiveIntensity = 3.5 * fk; W.poolFlMat.opacity = 0.22 * fk;
  W.signalMat.emissiveIntensity = (Math.floor(t * 1.1) % 2) ? 5 : 0.2;
  carU.uBlink.value = Math.floor(t * 1.6) % 2; TREE_T.value = t;
  // fires
  W.fires.forEach((f, i) => {
    if (fireLights[i]) fireLights[i].intensity = 30 + Math.sin(t * 17 + i) * 8 + Math.random() * 14;
    if (Math.hypot(f.x - player.x, f.z - player.z) < 140) {
      for (let k = 0; k < 6; k++) pAdd.emit(f.x + (Math.random() - 0.5) * 1.6, 0.9 + Math.random() * 0.5, f.z + (Math.random() - 0.5) * 3.4, (Math.random() - 0.5) * 0.5, 1.4 + Math.random() * 1.8, (Math.random() - 0.5) * 0.5, 0.35 + Math.random() * 0.45, 0.22 + Math.random() * 0.3, 1, 0.3 + Math.random() * 0.25, 0.06, 0.5, -0.8, 0.6, -0.35);
      if (Math.random() < 0.3) pAdd.emit(f.x + (Math.random() - 0.5) * 1.5, 1.2, f.z + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, 3 + Math.random() * 3, (Math.random() - 0.5) * 2, 1.2, 0.035, 1, 0.55, 0.2, 1, 1.5, 0.3);
      if (Math.random() < 0.5) pNorm.emit(f.x + (Math.random() - 0.5), 2.4, f.z + (Math.random() - 0.5), 0.4 + (Math.random() - 0.5) * 0.4, 1.4, (Math.random() - 0.5) * 0.4, 3.5, 0.9, 0.06, 0.06, 0.06, 0.35, -0.15, 0.2, 0.9);
    }
  });
  // distant sirens over the city
  sirenT -= dt; if (sirenT <= 0) { sirenT = 28 + Math.random() * 40; sfx.siren(Math.random() * 2 - 1); }
  if (TOUCH) { const near = W.fires.reduce((a, f) => !a || (f.x - player.x) ** 2 + (f.z - player.z) ** 2 < (a.x - player.x) ** 2 + (a.z - player.z) ** 2 ? f : a, null); if (near && fireLights[0]) fireLights[0].position.set(near.x, 1.8, near.z); }
  else placeSun(camera.position.x, camera.position.z);
  vmKey.position.copy(SUN).applyAxisAngle(new THREE.Vector3(0, 1, 0), -camera.rotation.y).add(new THREE.Vector3(0, 0.6, 0));
  sky.position.copy(camera.position);
}

// phones: pack the visible instances (cull.js) when the view has changed, and redraw the shadow map only after walking a
// dozen metres (the sun and the city stand still; zombies get a soft contact shadow instead, see blobs)
const CULL = { x: 1e9, z: 1e9, yaw: 9, pitch: 9, sx: 1e9, sz: 1e9, loads: -1, all: false, dirty: true };
function cullTick() {
  if (!W.cullView) return; const m = CULL, p = camera.position, e = camera.rotation;
  const sh = Q.shadow > 0 && (Math.hypot(p.x - m.sx, p.z - m.sz) > 12 || m.loads !== W.loads || !sun.shadow.map);
  if (!sh && !m.all && !m.dirty && Math.hypot(p.x - m.x, p.z - m.z) < 0.8 && Math.abs(e.y - m.yaw) < 0.08 && Math.abs(e.x - m.pitch) < 0.06) return;
  W.cullView(camera, sh ? 140 : 0); Object.assign(m, { x: p.x, z: p.z, yaw: e.y, pitch: e.x, all: sh, dirty: false });
  if (sh) { placeSun(p.x, p.z); renderer.shadowMap.needsUpdate = true; m.sx = p.x; m.sz = p.z; m.loads = W.loads; }
}

// dynamic resolution (dynres.js). Phones never go below 1.25: under that the street turns to blocks, and it hardly ever
// was the pixels that held them up. Skipped under automation so test screenshots stay comparable.
const DYN = new DynRes();
function dynRes(ms) {
  if (S.state !== 'play' || navigator.webdriver || OFF('dynres') || !(ms > 0) || ms > 500) return;
  const top = Math.min(devicePixelRatio, Q.pr), low = TOUCH ? Math.min(top, 1.25) : top * 0.55, cur = Math.min(top, Q.prDyn || top), next = DYN.step(ms, performance.now(), cur, low, top);
  if (next !== cur) { Q.prDyn = next; applyQuality(); }
}
function frame(now) {
  requestAnimationFrame(frame); frameNo++;
  const fms = now - last; let dt = Math.min(0.05, fms / 1000); last = now;
  dynRes(fms);
  const t = now / 1000;
  if (S.state === 'play') update(dt);
  else if (S.state === 'menu') { // slow attract camera around the intersection
    const a = t * 0.04; camera.position.set(-3 + Math.sin(a) * 60, 14 + Math.sin(t * 0.1) * 2, 92 + Math.cos(a) * 60); camera.lookAt(-3, 6, 92); cullTick();
  }
  if (S.state === 'play' || S.state === 'menu') { pAdd.update(dt); pNorm.update(dt); }
  if (S.state !== 'pause') ambient(dt, t);
  if (S.state === 'play' && (!TOUCH || frameNo % 3 === 0)) drawMinimap();
  grade.uniforms.uTime.value = t;  grade.uniforms.uDmg.value = S.state === 'play' ? Math.max(S.dmgT, S.hp < 30 ? 0.35 + Math.sin(t * 6) * 0.1 : 0) : 0; grade.uniforms.uLow.value = S.state === 'play' ? Math.max(0, (40 - S.hp) / 40) : 0;
  if (TOUCH) { finalPass.uniforms.uDmg.value = grade.uniforms.uDmg.value; finalPass.uniforms.uLow.value = grade.uniforms.uLow.value; grade.enabled = false; } else grade.enabled = grade.uniforms.uDmg.value > 0 || grade.uniforms.uLow.value > 0;
  if (S.state === 'menu') updateZombies(dt * 0.6);
  vmRoot.visible = (S.state === 'play' || S.state === 'pause') && !window.__noVm; vmPass.enabled = vmRoot.visible && !(phonePass && phonePass.enabled); // phones draw the gun together with the street
 
  try { composer.render(); } catch (err) {
    console.error(err); renderFails = (renderFails || 0) + 1;
    if (renderFails === 3) { Q.refl = 0; Q.ao = false; finalPass.enabled = false; outPass.enabled = true; applyQuality(); const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:99;color:#fb8;font:12px monospace;background:#000a;padding:4px 8px'; d.textContent = '渲染出错，已切换到简化画面：' + String(err && err.message || err).slice(0, 120); document.body.appendChild(d); }
  }
  fpsN++; if (now - fpsT > 1000) { $('fps').textContent = fpsN + ' FPS' + (TOUCH ? ' · ' + composer._pixelRatio.toFixed(2) + 'x' : ''); fpsN = 0; fpsT = now; }
}
let fpsN = 0, fpsT = 0, renderFails = 0;
nav.flood(START[0], START[1]);

requestAnimationFrame(frame);
// ---- #debug: on-device diagnosis panel (GPU name + feature toggles) ----
if (HS === 'debug' || HS === 'diag' || QS.has('debug')) {
  const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:99;background:#000c;color:#eee;font:13px/1.5 sans-serif;padding:8px 10px;border-radius:8px;max-width:92vw;pointer-events:auto';
  const errs = []; const note = t => { t = String(t).replace(/\s+/g, ' ').slice(0, 220); if (!errs.includes(t)) { errs.push(t); info(); } };
  const oe = console.error, ow = console.warn; console.error = (...a) => { note('E ' + a.map(String).join(' ')); oe(...a); }; console.warn = (...a) => { const t = a.map(String).join(' '); if (!/toNonIndexed|stall/.test(t)) note('W ' + t); ow(...a); };
  addEventListener('error', e => note('X ' + e.message)); addEventListener('unhandledrejection', e => note('P ' + (e.reason && e.reason.message || e.reason)));
  const tog = {}; const T = (k, label, on, off) => { tog[k] = true; const bt = document.createElement('button'); bt.style.cssText = 'margin:3px;padding:6px 10px;font:13px sans-serif;border-radius:6px;border:0'; const paint = () => { bt.textContent = label + (tog[k] ? ' 开' : ' 关'); bt.style.background = tog[k] ? '#ffb35c' : '#555'; }; bt.onclick = e => { e.stopPropagation(); tog[k] = !tog[k]; (tog[k] ? on : off)(); paint(); }; ['touchstart', 'pointerdown', 'mousedown'].forEach(ev => bt.addEventListener(ev, e => e.stopPropagation())); paint(); return bt; };
  const info = () => { head.textContent = 'GPU: ' + gpu + ' | 画质 ' + (TOUCH ? '手机 ' : '') + JSON.stringify(Q) + ' | 报错 ' + errs.length + ' 条'; list.textContent = errs.slice(0, 8).join('\n'); };
  const list = document.createElement('pre'); list.style.cssText = 'margin:4px 0;max-height:34vh;overflow:auto;white-space:pre-wrap;font:11px/1.35 monospace;color:#fb8';
  const head = document.createElement('div'); box.appendChild(head); box.appendChild(list); info();
  const fog0 = scene.fog;
  const allMats = f => scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(f); });
  box.append(
    T('wet', '湿路面', () => { WET.uWet.value = 1; }, () => { WET.uWet.value = 0; WET.uReflOn.value = 0; WET.tRefl.value = WET.BLACK; }),
    T('post', '新后处理', () => { finalPass.enabled = true; outPass.enabled = false; }, () => { finalPass.enabled = false; outPass.enabled = true; }),
    T('env', '环境光', () => { scene.environment = envRT.texture; allMats(m => m.needsUpdate = true); }, () => { scene.environment = null; allMats(m => m.needsUpdate = true); }),
    T('fog', '雾', () => { scene.fog = fog0; allMats(m => m.needsUpdate = true); }, () => { scene.fog = null; allMats(m => m.needsUpdate = true); }),
    T('lights', '点光源', () => { lampLights.forEach(l => l.visible = true); muzzleLight.visible = true; }, () => { lampLights.forEach(l => l.visible = false); muzzleLight.visible = false; fireLights.forEach(l => l.visible = false); }),
    T('clean', '清理通道', () => { sanitize.enabled = true; }, () => { sanitize.enabled = false; }),
    T('grade', '受伤调色', () => { grade.enabled = true; }, () => { grade.enabled = false; }),
    T('vm', '枪模', () => { window.__noVm = false; }, () => { window.__noVm = true; }),
    T('shadow', '阴影', () => { sun.castShadow = Q.shadow > 0; allMats(m => m.needsUpdate = true); }, () => { sun.castShadow = false; allMats(m => m.needsUpdate = true); }),
    T('mirror', '地面反射', () => { Q.refl = 0.45; applyQuality(); }, () => { Q.refl = 0; applyQuality(); }),
    T('ao', '环境光遮蔽AO', () => { window.__aoForce = true; Q.ao = Q.ao0 || 'half'; applyQuality(); }, () => { Q.ao0 = Q.ao || Q.ao0; Q.ao = false; applyQuality(); }),
    T('facade', '楼面细节', () => { allMats(m => { if (m.userData.shader) m.userData.shader.uniforms.uWinI.value = 1; }); }, () => { allMats(m => { if (m.userData.shader) m.userData.shader.uniforms.uWinI.value = 0; }); }),
  );
  { const all = document.createElement('button'); all.textContent = '全部最简'; all.style.cssText = 'margin:3px;padding:6px 10px;font:13px sans-serif;border-radius:6px;border:0;background:#e9edf0';
    ['touchstart', 'pointerdown', 'mousedown'].forEach(ev => all.addEventListener(ev, e => e.stopPropagation()));
    all.onclick = e => { e.stopPropagation(); box.querySelectorAll('button').forEach(bt => { if (bt !== all && /开$/.test(bt.textContent)) bt.click(); }); }; box.appendChild(all); }
  const live = document.createElement('div'); live.style.cssText = 'font:12px monospace;color:#9fd'; box.insertBefore(live, list);
  setInterval(() => { live.textContent = '曝光 ' + finalPass.uniforms.toneMappingExposure.value.toFixed(2) + ' | 平均亮度 ' + (finalPass.avg || 0).toFixed(3) + ' | 环境图 ' + (envOk ? '正常' : '自检失败已关') + ' | AO ' + (aoPass.enabled ? '开' : '关') + ' | 像素比 ' + renderer.getPixelRatio().toFixed(2) + ' | ' + renderer.info.render.calls + ' 次绘制'; }, 500);
  document.body.appendChild(box);
  // #diag: render the scene under a dozen variants into a small 8-bit target and report the brightness of each,
  // so one screenshot from a device shows which stage goes dark
  const diag = () => {
    const w = 48, h = 27, rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType }), px = new Uint8Array(w * h * 4), rows = [];
    const meas = () => { renderer.readRenderTargetPixels(rt, 0, 0, w, h, px); let s = 0, z = 0; for (let i = 0; i < px.length; i += 4) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; s += l; if (l < 2) z++; } const i = ((h >> 1) * w + (w >> 1)) * 4, c = px[i] + ',' + px[i + 1] + ',' + px[i + 2]; return '均值 ' + (s / (w * h)).toFixed(1) + ' 黑 ' + Math.round(z / (w * h) * 100) + '% 中心 ' + c; };
    const grey = (M, o) => new M(Object.assign({ color: 0x808080 }, o));
    const shot = (label, prep, undo) => { let r; try { if (prep) prep(); renderer.setRenderTarget(rt); renderer.setClearColor(0xff00ff, 1); renderer.clear(); renderer.render(scene, camera); r = meas(); } catch (e) { r = '出错 ' + e.message; } renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 1); scene.overrideMaterial = null; if (undo) undo(); rows.push(label + ': ' + r); };
    const pts = []; scene.traverse(o => { if ((o.isPointLight || o.isSpotLight) && o.visible) pts.push(o); });
    shot('1 原场景', null);
    shot('2 无光照灰', () => { scene.overrideMaterial = grey(THREE.MeshBasicMaterial); });
    shot('3 Lambert灰', () => { scene.overrideMaterial = grey(THREE.MeshLambertMaterial); });
    shot('4 Standard灰', () => { scene.overrideMaterial = grey(THREE.MeshStandardMaterial, { roughness: 1 }); });
    shot('5 Standard无环境图', () => { scene.overrideMaterial = grey(THREE.MeshStandardMaterial, { roughness: 1, defines: { D5: 1 } }); scene.environment = null; }, () => { scene.environment = envRT.texture; });
    shot('6 Standard只半球光', () => { scene.overrideMaterial = grey(THREE.MeshStandardMaterial, { roughness: 1, defines: { D6: 1 } }); sun.visible = false; pts.forEach(l => l.visible = false); }, () => { sun.visible = true; pts.forEach(l => l.visible = true); });
    shot('7 Standard只太阳', () => { scene.overrideMaterial = grey(THREE.MeshStandardMaterial, { roughness: 1, defines: { D7: 1 } }); hemi.visible = false; scene.environment = null; pts.forEach(l => l.visible = false); }, () => { hemi.visible = true; scene.environment = envRT.texture; pts.forEach(l => l.visible = true); });
    shot('8 Standard无点光源', () => { scene.overrideMaterial = grey(THREE.MeshStandardMaterial, { roughness: 1, defines: { D8: 1 } }); pts.forEach(l => l.visible = false); }, () => { pts.forEach(l => l.visible = true); });
    const patched = { fpv: THREE.ShaderChunk.fog_pars_vertex, fv: THREE.ShaderChunk.fog_vertex, fpf: THREE.ShaderChunk.fog_pars_fragment, ff: THREE.ShaderChunk.fog_fragment, op: THREE.ShaderChunk.opaque_fragment };
    const setCh = c => { THREE.ShaderChunk.fog_pars_vertex = c.fpv; THREE.ShaderChunk.fog_vertex = c.fv; THREE.ShaderChunk.fog_pars_fragment = c.fpf; THREE.ShaderChunk.fog_fragment = c.ff; THREE.ShaderChunk.opaque_fragment = c.op; };
    shot('9 Standard原版片段', () => { setCh(CHUNK0); scene.overrideMaterial = grey(THREE.MeshStandardMaterial, { roughness: 1, defines: { D9: 1 } }); }, () => setCh(patched));
    shot('10 Standard无雾', () => { scene.overrideMaterial = grey(THREE.MeshStandardMaterial, { roughness: 1, defines: { D10: 1 } }); scene.fog = null; }, () => { scene.fog = fog0; });
    shot('11 原场景无雾', () => { scene.fog = null; allMats(m => m.needsUpdate = true); }, () => { scene.fog = fog0; allMats(m => m.needsUpdate = true); });
    shot('12 原场景无环境图', () => { scene.environment = null; allMats(m => m.needsUpdate = true); }, () => { scene.environment = envRT.texture; allMats(m => m.needsUpdate = true); });
    // the full post chain as shown on screen
    composer.render(); const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(renderer.domElement, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3;
    rows.push('13 屏幕最终: 均值 ' + (s / (w * h)).toFixed(1) + ' | 曝光 ' + finalPass.uniforms.toneMappingExposure.value.toFixed(2) + ' 平均亮度 ' + (finalPass.avg || 0).toFixed(3));
    const pf = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT), C = renderer.capabilities;
    rows.push('精度 highp ' + pf.precision + ' | 片元uniform ' + C.maxFragmentUniforms + ' | 纹理 ' + C.maxTextures + ' | 点/聚光灯 ' + pts.length + ' | 相机 ' + camera.position.toArray().map(v => v.toFixed(0)).join(','));
    rt.dispose(); return rows;
  };
  const dbt = document.createElement('button'); dbt.textContent = '运行诊断'; dbt.style.cssText = 'margin:3px;padding:6px 10px;font:13px sans-serif;border-radius:6px;border:0;background:#8fd3ff';
  ['touchstart', 'pointerdown', 'mousedown'].forEach(ev => dbt.addEventListener(ev, e => e.stopPropagation()));
  const dout = document.createElement('pre'); dout.style.cssText = 'margin:4px 0;white-space:pre-wrap;font:11px/1.35 monospace;color:#cfe';
  const runD = () => { dout.textContent = '诊断中…'; setTimeout(() => { try { dout.textContent = diag().join('\n'); } catch (e) { dout.textContent = '诊断出错 ' + e.message; } }, 50); };
  dbt.onclick = e => { e.stopPropagation(); runD(); }; box.append(dbt, dout);
  window.__diag = diag;
  if (HS === 'diag') setTimeout(runD, 4000);
}
window.__yf = { Raycaster: THREE.Raycaster, WEAP, setWeapon, reload, spawnZombie, input: touchApi, S, player, zombies, camera, W, fire, update, bash, trig, nav, impacts, sfx, pAdd, pNorm, renderer, scene, sun, bloom, composer, placeSun, tick: () => frameNo++, mirror, WET, finalPass, LOOK, vmScene, vmCam, vmRoot };
