// Photo-scanned CC0 PBR textures (Poly Haven, see CREDITS in README) served next to index.html in tex/.
// Ground sets are 1k colour / OpenGL normal / ARM (AO, roughness, metalness); wall sets are 512 colour + normal
// packed into texture arrays so the single facade shader can pick a material per building.
import * as THREE from 'three';

const loader = new THREE.TextureLoader();
loader.setPath('tex/');
const cache = {};
export function tex(name, srgb, repeat = 1) {
  const key = name + repeat;
  if (cache[key]) return cache[key];
  const t = loader.load(name + '.jpg');
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(repeat, repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return (cache[key] = t);
}
// real-world tile sizes of the scans (metres)
export const TILE = { road: 3.0, walk: 2.0, grass: 2.0, brick: 1.0, stucco: 2.0, precast: 1.5, granite: 0.6 };

// wall layers, in the order the facade shader indexes them
export const WALL_LAYERS = ['brick', 'stucco', 'precast', 'granite'];
function blank() { const t = new THREE.DataArrayTexture(new Uint8Array(4 * WALL_LAYERS.length).fill(128), 1, 1, WALL_LAYERS.length); t.needsUpdate = true; return t; }

// returns { col, nor, mean: Vector3[], ready: Promise }, one set for the whole game; textures start as flat grey and fill in
// when loaded. nor: R, G = normal, B = roughness (tools/build_walls.py). Phones get 512 px tiles, desktops 1024.
let walls = null;
export function wallArrays(small = false) {
  if (walls) return walls; const WS = small ? 512 : 1024;
  const out = { col: blank(), nor: blank(), mean: WALL_LAYERS.map(() => new THREE.Vector3(0.5, 0.5, 0.5)) };
  const load = n => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = 'tex/' + n + (small ? '' : '_1k') + '.jpg'; });
  const pack = (imgs, srgb) => {
    const c = document.createElement('canvas'); c.width = c.height = WS; const g = c.getContext('2d', { willReadFrequently: true });
    const data = new Uint8Array(WS * WS * 4 * imgs.length); const means = [];
    imgs.forEach((im, i) => {
      g.clearRect(0, 0, WS, WS); g.drawImage(im, 0, 0, WS, WS); const d = g.getImageData(0, 0, WS, WS).data; data.set(d, i * WS * WS * 4);
      let r = 0, gg = 0, b = 0; for (let k = 0; k < d.length; k += 4) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; } const n = d.length / 4;
      means.push([r / n / 255, gg / n / 255, b / n / 255]);
    });
    const t = new THREE.DataArrayTexture(data, WS, WS, imgs.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
    // no sRGB on the array: some iOS GPUs cannot build mipmaps for sRGB texture arrays (texture reads black); the facade shader decodes it
    t.needsUpdate = true; return { t, means };
  };
  out.ready = Promise.all([Promise.all(WALL_LAYERS.map(n => load(n + '_col'))), Promise.all(WALL_LAYERS.map(n => load(n + '_nor')))]).then(([cs, ns]) => {
    const c = pack(cs, true), n = pack(ns, false);
    // the shader divides by the (linear) mean so the scan only adds detail and the building keeps its own colour
    c.means.forEach((m, i) => out.mean[i].set(...m.map(v => (v < 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))));
    out.col = c.t; out.nor = n.t; return out;
  }).catch(e => { console.warn('wall textures failed', e); return out; });
  return (walls = out);
}

// ---- after-rain wet ground: shared by roads, sidewalks and the ground plane ----
// WET.tRefl / uTexMat come from a half-resolution planar mirror of the scene (main.js); puddles are pools of
// near-mirror water placed by world-space noise; everything else is damp (darker, smoother, sheen of the sky)
// Phones have no mirror pass: there uCity (world.js cityMap: R height / 170 m, G how light the walls are, B trees) is
// marched along the reflected ray, so a puddle in front of a tower shows the tower, not the sky behind it
const BLACK = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); BLACK.needsUpdate = true;
export const WET = { tRefl: { value: BLACK }, uTexMat: { value: new THREE.Matrix4() }, uWet: { value: 1 }, uReflOn: { value: 0 }, uCity: { value: BLACK }, uCityOn: { value: 0 }, BLACK };

// ---- weathering: wear.webp (tools/build_wear.py: R old asphalt from above, G worn paint / blotches, B rain streaks)
// and a map of the district drawn from the road and building data (world.js wearMap: R wheel paths, G silt along
// kerbs and walls, B oil dripped along the lane centres)
export const WEAR = { uWear: { value: null }, uTrk: { value: BLACK }, uTrkO: { value: new THREE.Vector3(0, 0, 1) }, uOld: { value: 1 } };
export function wearTexture() {
  if (!WEAR.uWear.value) { const t = new THREE.TextureLoader().load('tex/wear.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; WEAR.uWear.value = t; }
  return WEAR;
}
// walls: long runs of dirt down from the parapet, shorter ones below window sills and ledges, faint blotches, and
// splashed soil at the foot; the open wall in between stays clean enough to read as stone, brick or concrete.
// F = metres along the wall and up it, top = height of this wall's upper edge (0 = unknown), led = metres below the
// nearest sill or ledge (negative = none), k = how readily this material holds dirt; returns colour * dirt
export const WALL_OLD = `uniform sampler2D uWear; uniform float uOld;
  vec3 wallOld(vec3 c, vec2 F, float top, float seed, float k, float led){ vec2 so = vec2(seed * 0.37, seed * 0.11);
    float run = texture2D(uWear, vec2(F.x / 7.0, F.y / 9.0) + so).b, bl = texture2D(uWear, F / 6.3 + so.yx).g;
    float d = top - F.y, len = texture2D(uWear, vec2(F.x / 11.0 + so.y, 0.31)).b, thin = texture2D(uWear, vec2(F.x / 4.3 + so.x, 0.62 + F.y * 0.006)).b;
    float par = top > 0.5 && d > -0.1 ? thin * exp(-max(d, 0.0) / (0.35 + 7.0 * len)) + 0.22 * exp(-max(d, 0.0) / 0.25) : 0.0;
    float sill = led >= 0.0 ? thin * exp(-led / (0.2 + 1.5 * len)) + 0.12 * exp(-led / 0.08) : 0.0;
    float foot = (1.0 - smoothstep(0.05, 0.45 + 1.1 * bl, F.y)) * step(-0.2, F.y);
    float dirt = clamp(run * 0.22 + par * 1.25 + sill * 1.1 + smoothstep(0.45, 0.85, bl) * 0.16, 0.0, 0.72) * k * uOld;
    c *= mix(vec3(1.0), vec3(0.36, 0.33, 0.29), dirt); return mix(c, c * vec3(0.46, 0.41, 0.35), foot * 0.75 * k * uOld); }`;
// the wall material itself: scan (detail only: divided by its mean, so the building keeps its own colour), panel joints,
// a slightly different tone and tilt for every panel. layer = WALL_LAYERS index; J = position in the panel grid (m),
// P = panel size (m, x <= 0: no panels). Leaves the tangent-space normal in gWT and the roughness in gWR.
const byLayer = f => WALL_LAYERS.slice(0, -1).map((n, i) => `L == ${i} ? ${f(n, i)} : `).join('') + f(WALL_LAYERS[WALL_LAYERS.length - 1], WALL_LAYERS.length - 1);
const DIRT = { brick: 0.8, stucco: 1.0, precast: 0.9, granite: 0.5 };
export const WALL_SURF = `uniform highp sampler2DArray uWC; uniform highp sampler2DArray uWN; uniform vec3 uWM[${WALL_LAYERS.length}];
  vec3 gWT; float gWR;
  float wsh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  float wallDirt(int L){ return ${byLayer(n => DIRT[n].toFixed(2))}; }
  vec3 wallSurf(vec3 c, int L, vec2 F, vec2 J, vec2 P, float seed){
    float tl = ${byLayer(n => TILE[n].toFixed(2))}; vec3 uvw = vec3(F.x / tl, -F.y / tl, float(L));
    vec3 nr = texture(uWN, uvw).xyz; gWT = vec3(nr.xy * 2.0 - 1.0, 1.0); gWR = nr.z;
    c *= pow(texture(uWC, uvw).rgb, vec3(2.2)) / max(uWM[L], vec3(0.02)); /* the array is stored raw, not sRGB */
    c *= 0.93 + 0.14 * texture2D(uWear, F / 19.0 + seed * 0.13).g;
    if (P.x > 0.0) { vec2 q = J / P, id = floor(q), f = q - id, e = min(f, 1.0 - f) * P, px = fwidth(J) + 1e-4;
      float hw = L == ${WALL_LAYERS.indexOf('granite')} ? 0.007 : 0.011, a = wsh(id + seed), b = wsh(id.yx * 1.7 + seed + 3.1), near = 1.0 - smoothstep(0.006, 0.03, max(px.x, px.y));
      vec2 ln = clamp((hw + 0.5 * px - e) / px, 0.0, 1.0) * min(vec2(1.0), 2.0 * hw / px); float j = max(ln.x, ln.y);
      c *= (1.0 + (a - 0.5) * (L == ${WALL_LAYERS.indexOf('granite')} ? 0.17 : 0.1)) * mix(vec3(0.985, 1.0, 1.02), vec3(1.02, 1.0, 0.965), b) * (1.0 - 0.8 * j);
      gWT.xy += (1.0 - smoothstep(vec2(hw), vec2(hw + 0.014), e)) * sign(f - 0.5) * 0.55 * near + (vec2(a, b) - 0.5) * 0.014; gWR = mix(gWR, 0.9, j); }
    return c; }`;
// walls that are not part of a building (garden walls, balcony slabs): the same material, laid out in world space
export function masonryMaterial(layer, small, opts = {}) {
  const { panel = [0, 0], ...o } = opts, m = new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }), WA = wallArrays(small);
  const U = { uWC: { value: WA.col }, uWN: { value: WA.nor }, uWM: { value: WA.mean } }; WA.ready.then(a => { U.uWC.value = a.col; U.uWN.value = a.nor; });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U, wearTexture());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMP; varying vec3 vMN;').replace('#include <begin_vertex>', `#include <begin_vertex>
      { mat4 im = modelMatrix;
        #ifdef USE_INSTANCING
          im = modelMatrix * instanceMatrix;
        #endif
        vMP = (im * vec4(position, 1.0)).xyz; vMN = mat3(im) * normal; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMP; varying vec3 vMN; ${WALL_OLD} ${WALL_SURF} float gUp;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vMN); gUp = step(0.7, abs(n.y)); vec2 F = gUp > 0.5 ? vMP.xz : vec2(dot(vMP.xz, normalize(vec2(-n.z, n.x) + 1e-5)), vMP.y);
        diffuseColor.rgb = wallSurf(diffuseColor.rgb, ${WALL_LAYERS.indexOf(layer)}, F, F, gUp > 0.5 ? vec2(0.0) : vec2(${panel.map(v => v.toFixed(2)).join(', ')}), 3.0);
        if (gUp < 0.5) diffuseColor.rgb = wallOld(diffuseColor.rgb, F, 0.0, 3.0, wallDirt(${WALL_LAYERS.indexOf(layer)}), -1.0); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gWR;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gUp < 0.5) { vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, T = normalize(cross(normal, up)); normal = normalize(normal + T * gWT.x + up * gWT.y); }`);
  };
  m.customProgramCacheKey = () => 'masonry' + layer + panel; return m;
}
const WEAR_GLSL = `uniform sampler2D uWear, uTrk; uniform vec3 uTrkO; uniform float uOld; vec3 gTrk;
  vec3 wearTrk(vec2 p){ return texture2D(uTrk, (p - uTrkO.xy) / uTrkO.z).rgb * uOld; }`;
// lane paint, kerbs and other simple flat-coloured surfaces: scuffed through to the ground (cut = true) or just stained
export function wornMaterial(opts, cut) {
  const m = new THREE.MeshStandardMaterial(opts);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, wearTexture(), { uWet: WET.uWet });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWr;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWr = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWr; uniform float uWet; ' + WEAR_GLSL + WET_NOISE).replace('#include <map_fragment>', `#include <map_fragment>
      { vec2 p = vWr.xz; gTrk = wearTrk(p); float w = texture2D(uWear, p / 2.7).g, w2 = texture2D(uWear, p.yx / 7.3 + 0.37).g, old = texture2D(uWear, p / 30.0).r;
        float gone = w * 0.65 + w2 * 0.35 + gTrk.r * 0.16;
        ${cut ? 'if (gone > 0.62 || wetDepth(p, gTrk, 1.0) * uWet > 0.1) discard; diffuseColor.rgb *= mix(1.0, 0.5 + 0.9 * old, uOld) * (1.0 - uOld * 0.55 * smoothstep(0.38, 0.62, gone)) * (1.0 - 0.3 * gTrk.r);'
              : 'diffuseColor.rgb *= mix(1.0, 0.45 + 1.0 * old, uOld) * (1.0 - uOld * 0.45 * smoothstep(0.4, 0.8, w)) * mix(1.0, 0.72, uOld * (1.0 - smoothstep(0.03, 0.12, vWr.y)));'} }`);
  };
  m.customProgramCacheKey = () => 'worn' + (cut ? 1 : 0); return m;
}
const WET_NOISE = `
  float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }
  /* depth of standing water, about -1..1: it gathers in the gutters and wheel ruts of low stretches, hardly at all on
     open slabs, and the grain of the surface breaks up its edge. hold = how much water this surface keeps */
  float wetDepth(vec2 p, vec3 k, float hold){ float n = wn(p * 0.21) * 0.5 + wn(p * 0.63 + 7.3) * 0.3 + wn(p * 1.9 + 3.1) * 0.2, zone = wn(p * 0.07 + 4.0);
    float px = length(fwidth(p)), g = (texture2D(uWear, p / 1.9).g * 0.6 + texture2D(uWear, p.yx / 0.7).r * 0.4 - 0.45) * (1.0 - smoothstep(0.03, 0.25, px));
    return (n - 0.5) * 2.2 + (zone - 0.5) * 1.1 + k.g * 1.3 + k.r * 0.45 + g * 0.5 - 0.62 - (1.0 - hold) * 0.6; }
  float wetDamp(vec2 p){ return 0.65 + 0.35 * wn(p * 0.045 + 1.7); }`;
export function wetPatch(sh, damp = '1.0', pud = '1.0') { // GLSL expressions: how much this surface holds water
  Object.assign(sh.uniforms, WET, wearTexture());
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uTexMat; varying vec4 vRuv; varying vec3 vWw;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n{ vec4 wq = modelMatrix * vec4(transformed, 1.0); vWw = wq.xyz; vRuv = uTexMat * wq; }');
  // everything is injected just before the emissive chunk: after the material's own colour, roughness and normal
  // code (including custom overrides) and before lighting uses them
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    uniform sampler2D tRefl, uCity; uniform float uWet, uReflOn, uCityOn; varying vec4 vRuv; varying vec3 vWw; float wPud, wDamp; ${WEAR_GLSL} ${WET_NOISE}
    vec4 cityRefl(vec3 o, vec3 R){ float t = 1.0, t0 = 0.0;
      for (int i = 0; i < 20; i++) { vec2 uv = (o.xz + R.xz * t - uTrkO.xy) / uTrkO.z; if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
        if (textureLod(uCity, uv, 0.0).r * 170.0 > R.y * t + 0.4) { float a = t0, b = t; /* found something: close in on its near face */
          for (int k = 0; k < 4; k++) { float m = (a + b) * 0.5; if (textureLod(uCity, (o.xz + R.xz * m - uTrkO.xy) / uTrkO.z, 0.0).r * 170.0 > R.y * m + 0.4) b = m; else a = m; }
          vec2 q = o.xz + R.xz * b; float y = R.y * b, top = textureLod(uCity, (q + R.xz * 0.8 - uTrkO.xy) / uTrkO.z, 0.0).r * 170.0; vec3 s = textureLod(uCity, (q + normalize(R.xz + 1e-4) * 2.0 - uTrkO.xy) / uTrkO.z, 0.0).rgb;
          return vec4(mix(vec3(0.075, 0.07, 0.085) * (0.5 + s.g) + vec3(0.34, 0.23, 0.14) * s.g * smoothstep(12.0, 45.0, y), vec3(0.02, 0.03, 0.014), smoothstep(0.3, 0.7, s.b)), smoothstep(-0.5, 3.5, top - y)); } /* roof lines fade out over a few metres: no steps from the coarse map */
        t0 = t; t *= 1.28; }
      return vec4(0.0); }`)
    .replace('#include <map_fragment>', '#include <map_fragment>\ngTrk = wearTrk(vWw.xz);')
    .replace('#include <emissivemap_fragment>', `{
      float wd = ${pud} > 0.0 ? wetDepth(vWw.xz, gTrk, ${pud}) : -9.0; wPud = smoothstep(0.0, 0.13, wd) * uWet; float film = smoothstep(-0.5, 0.06, wd) * uWet; wDamp = wetDamp(vWw.xz) * uWet * (${damp});
      diffuseColor.rgb *= mix(1.0, 0.5, wDamp) * mix(1.0, 0.62, film) * mix(1.0, 0.6, wPud);
      roughnessFactor = mix(roughnessFactor, 0.44, wDamp); roughnessFactor = mix(roughnessFactor, 0.27, film); roughnessFactor = mix(roughnessFactor, 0.1, wPud);
      normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), max(film * 0.6, wPud)));
    }
    #include <emissivemap_fragment>`)
    .replace('#include <opaque_fragment>', `{
      vec3 Vw = normalize(cameraPosition - vWw); float fres = 0.03 + 0.97 * pow(1.0 - clamp(Vw.y, 0.0, 1.0), 5.0);
      vec2 off = (normal - normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)).xy * 0.035 * (1.0 - wPud); /* only the bump perturbation: the view-space up vector itself pushed the lookup into the mirrored sky */
      vec3 refl = vec3(0.0);
      if (uReflOn > 0.5) { /* rough wet asphalt stretches reflections vertically (Saltline's long streaks of light) */
        float st = (1.0 - wPud) * 0.03 * vRuv.w; /* streak centred on the true reflection: a one-sided smear picked up the bright sky */
        for (int i = 0; i < 6; i++) { float o = (float(i) - 2.5) * st * 0.3; refl += texture2DProj(tRefl, vRuv + vec4(off * vRuv.w, o, 0.0)).rgb; }
        refl /= 6.0;
      }
      #if defined(USE_ENVMAP) && defined(ENVMAP_TYPE_CUBE_UV)
      else if (uCityOn > 0.5 && wPud * fres > 0.01) {
        vec3 R = vec3(-Vw.x, max(Vw.y, 0.004), -Vw.z); R.xz += (vec2(wn(vWw.xz * 2.3), wn(vWw.zx * 2.3 + 5.0)) - 0.5) * 0.05; /* the water is never quite still */ vec4 h = cityRefl(vWw, R);
        refl = mix(textureCubeUV(envMap, envMapRotation * R, 0.06).rgb * 0.5, h.rgb, h.a);
      }
      #endif
      { vec3 g = reflectedLight.directSpecular; outgoingLight -= g; outgoingLight += g * 0.55 / (1.0 + 2.2 * dot(g, vec3(0.3, 0.59, 0.11))); } /* the low sun on a rough wet street is a sheen, not a white sheet */
      refl *= vec3(0.62, 0.64, 0.66) / (1.0 + 0.7 * dot(refl, vec3(0.3, 0.59, 0.11))); /* murky street water, and the glare of the sunset held back, so puddles do not read as snow */
      float amt = max(uReflOn, uCityOn) * wPud * mix(fres, 1.0, 0.1); /* only standing water mirrors; damp asphalt keeps its own (rougher) specular */
      outgoingLight = mix(outgoingLight, refl, clamp(amt, 0.0, 1.0));
    }
    #include <opaque_fragment>`);
}

// years on a city sidewalk: slabs of different age, stains, chewing gum, a dirty band along walls and kerbs
const PAVE_GLSL = `vec3 paveOld(vec3 c, vec2 p, float px){
    float ho = fract(sin(dot(floor(p / 1.5 + 0.5), vec2(41.3, 289.1))) * 43758.5453), old = texture2D(uWear, p / 23.0).r, bl = texture2D(uWear, p.yx / 5.3).g, k = 1.0 - smoothstep(0.02, 0.09, px);
    float slab = mix(1.0, ho < 0.07 ? 1.16 : ho > 0.9 ? 0.8 : 0.93 + 0.13 * ho, 1.0 - smoothstep(0.15, 0.6, px));
    vec2 gc = floor(p / 0.31), gf = fract(p / 0.31) - 0.5; float gh = fract(sin(dot(gc, vec2(127.1, 311.7))) * 43758.5453); vec2 go = vec2(fract(gh * 37.0), fract(gh * 91.0)) - 0.5;
    float gum = step(0.86, gh) * (1.0 - smoothstep(0.05, 0.075, length(gf - go * 0.7))) * k;
    float dirt = clamp(smoothstep(0.34, 0.75, bl) * 0.42 + gTrk.g * 0.32, 0.0, 0.6);
    c *= slab * (0.62 + 0.76 * old); c = mix(c, c * vec3(0.5, 0.485, 0.46), dirt); return mix(c, vec3(0.05, 0.048, 0.046), gum * 0.6); }`;

// ground material: photo grass and broom-finished concrete blended by a paved-area mask, both with normals,
// plus a large-scale variation so the 2 m tiles do not visibly repeat
export function groundMaterial(mask) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  const U = {
    uGc: { value: tex('grass_col', true) }, uGn: { value: tex('grass_nor', false) }, uGa: { value: tex('grass_arm', false) },
    uCc: { value: tex('walk_col', true) }, uCn: { value: tex('walk_nor', false) }, uCa: { value: tex('walk_arm', false) },
    uMask: { value: mask.tex }, uMaskO: { value: new THREE.Vector3(mask.x0, mask.z0, mask.size) },
  };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vGW; uniform sampler2D uGc, uGn, uGa, uCc, uCn, uCa, uMask; uniform vec3 uMaskO; float gK; vec3 gNts; float gRo;\n/*PAVE*/`)
      .replace('#include <map_fragment>', `{
        vec2 w = vec2(vGW.x, -vGW.z);
        gTrk = wearTrk(vGW.xz); gK = texture2D(uMask, (vGW.xz - uMaskO.xy) / uMaskO.z).r;
        vec2 ug = w / ${TILE.grass.toFixed(1)}, uc = w / ${TILE.walk.toFixed(1)};
        vec3 gc = texture2D(uGc, ug).rgb * (0.75 + 0.5 * texture2D(uGc, ug * 0.071 + 0.3).g / 0.32);
        vec3 cc = texture2D(uCc, uc).rgb * (0.86 + 0.28 * texture2D(uCc, uc * 0.083 + 0.7).r / 0.45);
        cc = mix(vec3(dot(cc, vec3(0.3, 0.55, 0.15))), cc, 0.45) * 1.05; /* pale grey Toronto concrete */
        /* slab joints every 1.5 m in the paved areas (Toronto sidewalks / plazas) */
        vec2 jw = fwidth(vGW.xz) + 1e-4; vec2 jj = abs(fract(vGW.xz / 1.5 + 0.5) - 0.5) * 1.5; float joint = 1.0 - min(smoothstep(0.0, 0.012 + jw.x, jj.x), smoothstep(0.0, 0.012 + jw.y, jj.y));
        cc *= 1.0 - 0.16 * joint * (1.0 - smoothstep(0.02, 0.1, max(jw.x, jw.y)));
        cc = mix(cc, paveOld(cc, vGW.xz, max(jw.x, jw.y)), uOld);
        diffuseColor.rgb *= mix(gc, cc, gK);
        gNts = mix(texture2D(uGn, ug).xyz, texture2D(uCn, uc).xyz, gK) * 2.0 - 1.0;
        gRo = mix(0.75 + 0.25 * texture2D(uGa, ug).g, 0.8 + 0.2 * texture2D(uCa, uc).g, gK);
      }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRo;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 nw = normalize(vec3(gNts.x, gNts.z, -gNts.y)); normal = normalize((viewMatrix * vec4(nw, 0.0)).xyz); }`);
    wetPatch(sh, 'mix(0.25, 0.8, gK)', '0.35 * gK'); sh.fragmentShader = sh.fragmentShader.replace('/*PAVE*/', '').replace('void main() {', PAVE_GLSL + '\nvoid main() {'); // grass soaks it up; puddles only on the paving
  };
  return m;
}

// standard PBR material for ribbons whose uv = world metres / 7 (roads, sidewalks, parking lots)
export function ribbonMaterial(set, opts = {}) {
  // weathered asphalt and concrete are matte: the scans' roughness is for clean samples and makes the street
  // mirror the bright dusk sky at grazing angles, so only the AO channel is used and roughness is fixed high
  const k = 7 / TILE[set];
  const m = new THREE.MeshStandardMaterial(Object.assign({
    map: tex(set + '_col', true, k), normalMap: tex(set + '_nor', false, k),
    roughness: 0.93, metalness: 0, normalScale: new THREE.Vector2(1, 1), envMapIntensity: 0.12, // the env map is sky only: glossy wet ground would mirror bright sky where buildings stand
  }, opts));
  const wk = set === 'road' ? ['1.0', '1.0'] : set === 'walk' ? ['0.8', '0.3'] : ['0.25', '0.0'];
  m.onBeforeCompile = sh => { if (set === 'road') roadDetail(sh); if (set === 'walk') sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `{
      vec2 jw = fwidth(vWw.xz) + 1e-4; float px = max(jw.x, jw.y); vec2 jj = abs(fract(vWw.xz / 1.5 + 0.5) - 0.5) * 1.5; float joint = 1.0 - min(smoothstep(0.0, 0.014 + jw.x, jj.x), smoothstep(0.0, 0.014 + jw.y, jj.y));
      diffuseColor.rgb *= 1.0 - 0.4 * joint * (1.0 - smoothstep(0.02, 0.1, px)); diffuseColor.rgb = mix(diffuseColor.rgb, paveOld(diffuseColor.rgb, vWw.xz, px), uOld); }
      #include <emissivemap_fragment>`);
    wetPatch(sh, wk[0], wk[1]); if (set === 'walk') sh.fragmentShader = sh.fragmentShader.replace('void main() {', PAVE_GLSL + '\nvoid main() {'); };
  m.customProgramCacheKey = () => 'wet' + set;
  return m;
}

// Olive Square's floor: pale concrete slabs laid square to the street, dark paver bands every few metres, a strip of
// small brown pavers along the kerb, and the pools of light under the lamp columns that stand on the bands
export function plazaMaterial(o, ang, bands) {
  const k = 7 / TILE.walk, m = new THREE.MeshStandardMaterial({ map: tex('walk_col', true, k), normalMap: tex('walk_nor', false, k), roughness: 0.9, metalness: 0, envMapIntensity: 0.14, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const f = v => v.toFixed(4), half = bands.step / 2;
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `{
      vec2 d = vWw.xz - vec2(${f(o[0])}, ${f(o[1])}), q = vec2(d.x * ${f(Math.cos(ang))} - d.y * ${f(Math.sin(ang))}, d.x * ${f(Math.sin(ang))} + d.y * ${f(Math.cos(ang))}), jw = fwidth(q) + 1e-4; float px = max(jw.x, jw.y), sharp = 1.0 - smoothstep(0.02, 0.1, px);
      float bs = mod(q.y - ${f(bands.first)} + ${f(half)}, ${f(bands.step)}) - ${f(half)}, band = 1.0 - smoothstep(0.48 - jw.y * 0.5, 0.48 + jw.y * 0.5, abs(bs)); band *= step(q.x, 27.0);
      float strip = (1.0 - smoothstep(-4.55 - jw.x, -4.55 + jw.x, q.x)) * (1.0 - band);
      /* concrete: three pours between two bands, saw cuts every 2.4 m, the inner court newer and paler */
      vec2 cell = vec2(2.4, ${f(bands.step / 3)}), sl = vec2(q.x, q.y - ${f(bands.first)}) / cell, e = (0.5 - abs(fract(sl) - 0.5)) * cell; float ho = wh(floor(sl) + 11.0), cut = 1.0 - min(smoothstep(0.0, 0.01 + jw.x, e.x), smoothstep(0.0, 0.01 + jw.y, e.y));
      vec3 c = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, 0.45) * vec3(1.72, 1.67, 1.56) * mix(1.0, 1.12, smoothstep(4.6, 4.7, q.x)) * (0.9 + 0.17 * ho); c = paveOld(c, vWw.xz, px); c *= 1.0 - 0.45 * cut * sharp;
      /* bands: 30 x 60 cm charcoal pavers */
      vec2 bp = vec2(q.x / 0.6 + 0.5 * floor((bs + 0.48) / 0.32), (bs + 0.48) / 0.32), be = (0.5 - abs(fract(bp) - 0.5)) * vec2(0.6, 0.32); float bj = 1.0 - smoothstep(0.0, 0.006 + px, min(be.x, be.y)); vec3 bc = vec3(0.055, 0.056, 0.062) * (0.8 + 0.45 * wh(floor(bp))) * (0.75 + 0.6 * diffuseColor.g / 0.4) * (1.0 - 0.5 * bj * sharp);
      /* kerb strip: 10 x 20 cm brown pavers, patched with concrete here and there */
      vec2 kp = vec2(q.x / 0.105, q.y / 0.21 + 0.5 * floor(q.x / 0.105)), ke = (0.5 - abs(fract(kp) - 0.5)) * vec2(0.105, 0.21); float kj = 1.0 - smoothstep(0.0, 0.005 + px, min(ke.x, ke.y)); vec3 kc = mix(vec3(0.15, 0.088, 0.062), vec3(0.2, 0.135, 0.1), wh(floor(kp))) * (0.7 + 0.7 * texture2D(uWear, vWw.xz / 5.0).r) * (1.0 - 0.45 * kj * sharp); kc = mix(kc, c * 0.8, smoothstep(0.62, 0.66, wn(q * 0.8 + 3.0)));
      diffuseColor.rgb = mix(mix(c, kc, strip), bc, band); roughnessFactor = mix(roughnessFactor, 0.72, band);
      float ld = (q.x - 0.75) * (q.x - 0.75) + bs * bs, on = step(-15.5, q.y) * step(q.y, 19.5); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.56) * (0.5 * exp(-ld / 1.6) + 0.16 * exp(-ld / 7.0)) * on;
    }
    #include <emissivemap_fragment>`);
    wetPatch(sh, '0.75', '0.3'); sh.fragmentShader = sh.fragmentShader.replace('void main() {', PAVE_GLSL + '\nvoid main() {');
  };
  m.customProgramCacheKey = () => 'plaza'; return m;
}

// worn asphalt, in world space (needs vWw from wetPatch, which is applied after this): a tar-sealed crack network
// in some stretches, darker rectangular patches, oil stains and cast-iron manhole covers
function roadDetail(sh) {
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    float rdH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec2 rdH2(vec2 p){ return vec2(rdH(p), rdH(p + 17.3)); }
    float rdN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rdH(i), rdH(i + vec2(1, 0)), f.x), mix(rdH(i + vec2(0, 1)), rdH(i + vec2(1, 1)), f.x), f.y); }
    vec2 rdV(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 8.0, d2 = 8.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(x, y); float d = length(g + rdH2(i + g) - f); if (d < d1){ d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      return vec2(d1, d2); }`)
    .replace('#include <emissivemap_fragment>', `{
      vec2 wp = vWw.xz; float fw = length(fwidth(wp));
      vec2 v = rdV(wp / 5.0 + 0.35 * vec2(rdN(wp * 0.9), rdN(wp * 0.9 + 3.0))); float edge = v.y - v.x;
      float crack = (1.0 - smoothstep(0.0, 0.03 + fw * 0.3, edge)) * smoothstep(0.55, 0.72, rdN(wp / 14.0)) * (1.0 - smoothstep(0.8, 2.0, fw * 8.0));
      vec2 cell = floor(wp / 18.0), cc = (cell + 0.2 + 0.6 * rdH2(cell)) * 18.0, hs = vec2(2.0 + 3.0 * rdH(cell + 3.0), 1.5 + 2.5 * rdH(cell + 5.0));
      float pq = max(abs(wp.x - cc.x) / hs.x, abs(wp.y - cc.y) / hs.y); float patchP = step(0.6, rdH(cell + 9.0)) * (1.0 - smoothstep(0.97, 1.0, pq));
      float stain = smoothstep(0.64, 0.82, rdN(wp / 2.3)) * smoothstep(0.45, 0.7, rdN(wp / 11.0 + 7.0));
      vec2 mc = floor(wp / 31.0), mcc = (mc + 0.25 + 0.5 * rdH2(mc + 11.0)) * 31.0; float md = length(wp - mcc), hasM = step(0.45, rdH(mc + 21.0));
      float man = hasM * (1.0 - smoothstep(0.33, 0.335 + fw, md)), ring = hasM * smoothstep(0.29, 0.295 + fw, md) * (1.0 - smoothstep(0.31, 0.315 + fw, md));
      /* old surface: the scan from above over 30 m, twice at different sizes so it never visibly repeats; polished
         wheel paths, a dark oily strip down each lane, silt along the kerb */
      float o1 = texture2D(uWear, wp / 30.0).r, o2 = texture2D(uWear, wp.yx / 47.0 + 0.31).r, bl = texture2D(uWear, wp / 9.0).g; float old = (0.35 + 1.3 * o1) * (0.55 + 0.9 * o2);
      diffuseColor.rgb *= mix(1.0, old, uOld); diffuseColor.rgb *= 1.0 - gTrk.r * 0.24; diffuseColor.rgb *= 1.0 - gTrk.b * (0.2 + 0.45 * smoothstep(0.3, 0.7, bl));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.062, 0.052), gTrk.g * (0.3 + 0.4 * bl)); roughnessFactor = mix(roughnessFactor, 0.7, gTrk.r * 0.6);
      diffuseColor.rgb *= mix(1.0, 0.72, patchP) * (1.0 - 0.5 * stain);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.016), crack * 0.85);
      float grid = step(0.5, fract((wp.x + wp.y) * 7.0)) * step(0.5, fract((wp.x - wp.y) * 7.0));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.042, 0.04) * (0.75 + 0.5 * grid) * (1.0 - 0.6 * ring), man);
      roughnessFactor = mix(roughnessFactor, 0.5, crack * 0.8); roughnessFactor = mix(roughnessFactor, 0.97, patchP * 0.6);
      roughnessFactor = mix(roughnessFactor, 0.38, stain * 0.6); roughnessFactor = mix(roughnessFactor, 0.45, man);
    }
    #include <emissivemap_fragment>`);
}

