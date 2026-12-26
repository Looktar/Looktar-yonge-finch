// Final "camera" pass, modelled on Saltline's post chain: works on the HDR (linear) frame after bloom and does
// sun shafts (radial scatter of the bright sky around the sun), an anamorphic streak on highlights, auto exposure,
// ACES/AgX blended tone mapping, a contrast/saturation look, chromatic aberration, unsharp sharpening, film grain
// and vignette, then outputs sRGB. Replaces three's OutputPass.
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

// Phones: the street and the gun in one multisampled picture (their GPUs smooth edges on the fly, next to free), then the
// same clean-up of broken pixels the desktop chain does. Takes the place of three passes there.
export class PhoneScenePass extends Pass {
  constructor(scene, camera, over, overCam, overOn, clean, samples) { super(); Object.assign(this, { scene, camera, over, overCam, overOn, samples, rt: null, tried: false }); this.mat = clean.clone(); this.quad = new FullScreenQuad(this.mat); this.needsSwap = true; }
  setSize(w, h) { if (!this.rt) this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples }); else this.rt.setSize(w, h); }
  render(r, writeBuffer) {
    if (!this.tried) { // a phone that cannot multisample this format gets the plain picture instead of a black one
      this.tried = true; const gl = r.getContext(); r.setRenderTarget(this.rt);
      if (this.samples && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { console.warn('no multisampling on this device'); const { width, height } = this.rt; this.rt.dispose(); this.rt = null; this.samples = 0; this.setSize(width, height); }
    }
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.camera); if (this.overOn()) { r.clearDepth(); r.render(this.over, this.overCam); } r.autoClear = ac;
    this.mat.uniforms.tDiffuse.value = this.rt.texture; r.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(r);
  }
}

export const LOOK = { agx: 0.3, pow: 1.1, sat: 1.08, ca: 0.00025, sharpen: 0.2, grain: 0.02, vignette: 0.3, shafts: 0.6, streak: 0.05, key: 0.16, minExp: 0.6, maxExp: 2.0, tau: 1.5 };

export function makeFinalPass(small = false) { // small: phones, about a third of the texture reads
  const pass = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) }, uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(0.5, 0.5, 0) }, uShafts: { value: LOOK.shafts }, uStreak: { value: LOOK.streak },
      uAgx: { value: LOOK.agx }, uPow: { value: LOOK.pow }, uSat: { value: LOOK.sat }, uCA: { value: LOOK.ca }, uSharpen: { value: LOOK.sharpen }, uGrain: { value: LOOK.grain }, uVig: { value: LOOK.vignette },
      uSunCol: { value: new THREE.Color(1.0, 0.62, 0.34) }, uDmg: { value: 0 }, uLow: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      #include <common>
      #include <tonemapping_pars_fragment>
      uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uTime; uniform vec3 uSun; uniform float uShafts, uStreak, uAgx, uPow, uSat, uCA, uSharpen, uGrain, uVig, uDmg, uLow; uniform vec3 uSunCol;
      varying vec2 vUv;
      float fin(float x){ return ((floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u) ? 0.0 : clamp(x, 0.0, 3e4); }
      float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
      vec3 hdr(vec2 uv){ return texture2D(tDiffuse, uv).rgb; }
      vec3 tone(vec3 c){ vec3 a = ACESFilmicToneMapping(c); vec3 g = AgXToneMapping(c); return mix(a, g, uAgx); }
      vec3 grade(vec3 c){ c = pow(max(c, 0.0), vec3(uPow)); float l = lum(c); c = mix(vec3(l), c, uSat); c *= mix(vec3(0.92, 0.98, 1.06), vec3(1.05, 1.0, 0.92), smoothstep(0.1, 0.7, l)); return max(c, 0.0); }
      ${small ? `/* the picture is drawn smaller than the screen: a sharp cubic enlargement (five reads), kept inside its neighbours so that edges do not ring */
      vec3 enlarge(vec2 uv){
        vec2 p = uv / uTexel, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2;
        vec2 a = (c - 1.0) * uTexel, b = (c + w2 / w12) * uTexel, e = (c + 2.0) * uTexel;
        vec4 s = vec4(hdr(vec2(b.x, a.y)), 1.0) * (w12.x * w0.y) + vec4(hdr(vec2(a.x, b.y)), 1.0) * (w0.x * w12.y) + vec4(hdr(b), 1.0) * (w12.x * w12.y) + vec4(hdr(vec2(e.x, b.y)), 1.0) * (w3.x * w12.y) + vec4(hdr(vec2(b.x, e.y)), 1.0) * (w12.x * w3.y);
        ivec2 i = ivec2(c), m = textureSize(tDiffuse, 0) - 1; vec3 q0 = texelFetch(tDiffuse, clamp(i, ivec2(0), m), 0).rgb, q1 = texelFetch(tDiffuse, clamp(i + ivec2(1, 0), ivec2(0), m), 0).rgb, q2 = texelFetch(tDiffuse, clamp(i + ivec2(0, 1), ivec2(0), m), 0).rgb, q3 = texelFetch(tDiffuse, clamp(i + 1, ivec2(0), m), 0).rgb;
        return clamp(s.rgb / s.w, min(min(q0, q1), min(q2, q3)), max(max(q0, q1), max(q2, q3)));
      }` : ''}
      vec3 shade(vec2 uv){
        ${small ? 'return enlarge(uv);' : ''} /* no colour fringes on phones: at their resolution they read as broken pixels */
        vec2 d = uv - 0.5; float r = length(d);
        /* chromatic aberration grows towards the edges */
        vec2 ca = d * uCA * (1.0 + 3.0 * r);
        vec3 c = vec3(hdr(uv + ca).r, hdr(uv).g, hdr(uv - ca).b);
        return c;
      }
      void main(){
        vec2 uv = vUv; vec3 c = shade(uv); c = vec3(fin(c.r), fin(c.g), fin(c.b));
        /* sun shafts: march toward the sun, gathering only the very bright sky */
        if (uSun.z > 0.001 && uShafts > 0.0) {
          vec2 dv = (uSun.xy - uv) / ${small ? '7.0' : '18.0'}${small ? '; float jt = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5' : ''}; vec2 p = uv${small ? ' + dv * jt' : ''}; float acc = 0.0, w = 1.0;
          for (int i = 0; i < ${small ? 7 : 18}; i++) { p += dv; float b = max(lum(hdr(p)) - 1.6, 0.0); acc += min(b, 6.0) * w; w *= ${small ? '0.83' : '0.93'}; }
          float fall = 1.0 - smoothstep(0.0, 0.9, length((uv - uSun.xy) * vec2(uTexel.y / uTexel.x, 1.0)));
          c += uSunCol * acc / ${small ? '7.0' : '18.0'} * uShafts * uSun.z * (0.35 + 0.65 * fall);
        }
        /* anamorphic streak on highlights (lamps, signal heads, sun) */
        if (uStreak > 0.0) {
          vec3 st = vec3(0.0);
          for (int i = ${small ? '-4; i <= 4' : '-12; i <= 12'}; i++) { if (i == 0) continue; float o = float(i) * ${small ? '0.0125' : '0.0045'} * (1.0 + 0.35 * fract(sin(dot(uv, vec2(91.3, 47.1))) * 4375.5)); vec3 s = hdr(uv + vec2(o, 0.0)); st += max(s - 2.5, 0.0) * pow(1.0 - abs(float(i)) / ${small ? '4.6' : '13.0'}, 2.0); } st /= ${small ? '2.2' : '6.0'};
          c += st * vec3(0.55, 0.7, 1.0) * uStreak;
        }
        /* tone map (exposure is applied by the chunk via toneMappingExposure), then the look */
        vec3 t = tone(c);
        /* unsharp mask on the tone-mapped neighbours */
        vec3 nb = tone((hdr(uv + vec2(uTexel.x, 0.0)) + hdr(uv - vec2(uTexel.x, 0.0)) + hdr(uv + vec2(0.0, uTexel.y)) + hdr(uv - vec2(0.0, uTexel.y))) * 0.25);
        t = max(t + (t - nb) * uSharpen, 0.0);
        t = grade(t);
        vec2 d = uv - 0.5; t *= 1.0 - uVig * smoothstep(0.25, 0.95, length(d * vec2(1.0, 0.8)) * 1.35);
        ${small ? `if (uDmg + uLow > 0.0) { float l = lum(t); t = mix(vec3(l), t, 1.0 - uLow * 0.55); t = mix(t, vec3(0.2, 0.0, 0.0), smoothstep(0.25, 0.75, length(d)) * uDmg * 0.9); }` : ''}
        vec4 o = sRGBTransferOETF(vec4(clamp(t, 0.0, 1.0), 1.0));
        float g = fract(sin(dot(uv * 1000.0 + uTime * 13.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
        o.rgb += g * uGrain;
        gl_FragColor = vec4(o.rgb, 1.0);
      }`,
  });
  pass.material.toneMapped = false; // it maps the tones itself, also when it is the last pass and draws straight to the screen
  // auto exposure: read a 16x16 copy of the HDR frame every few frames and ease toward key / average luminance
  const dim = new THREE.WebGLRenderTarget(16, 16, { type: THREE.UnsignedByteType, depthBuffer: false });
  const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; float fin(float x){ return ((floatBitsToUint(x) & 0x7f800000u) == 0x7f800000u) ? 0.0 : x; } void main(){ vec3 c = texture2D(t, v).rgb; gl_FragColor = vec4(clamp(vec3(fin(c.r), fin(c.g), fin(c.b)) / 8.0, 0.0, 1.0), 1.0); }', depthTest: false, depthWrite: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy); const qs = new THREE.Scene(); qs.add(quad); const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const buf = new Uint8Array(16 * 16 * 4); let n = 0, exp = 1, auto = true;
  const sv = new THREE.Vector3(); let pack = null, sync = null;
  // reading the pixels back at once makes the processor wait for the whole frame (a hitch four times a second on phones):
  // let the GPU copy them into a buffer and collect that some frames later. three's own async read is not used because it
  // leaves its buffer bound in between, and every other readPixels then fails (the environment self-test did, in the dark)
  const request = gl => { if (!pack) { pack = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack); gl.bufferData(gl.PIXEL_PACK_BUFFER, buf.length, gl.STREAM_READ); } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
    gl.readPixels(0, 0, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); };
  const collect = gl => { const st = gl.clientWaitSync(sync, 0, 0); if (st === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(sync); sync = null; if (st === gl.WAIT_FAILED) return;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, buf); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); measure(); };
  const measure = () => { let s = 0; for (let i = 0; i < buf.length; i += 4) { const l = (0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2]) / 255 * 8; s += Math.log(1e-4 + Math.max(0, l)); } pass.avg = Math.exp(s / 256); };
  pass.update = (renderer, readTex, dt, camera, sunDir) => {
    const U = pass.uniforms; U.uTime.value += dt;
    const snap = pass.snap; pass.snap = false;
    const gl = renderer.getContext(); if (sync) collect(gl);
    if (auto && (snap || !sync) && (snap || (n++ % 15) === 0) && readTex) {
      copy.uniforms.t.value = readTex; const prev = renderer.getRenderTarget(); renderer.setRenderTarget(dim); renderer.render(qs, qc);
      if (snap) { renderer.readRenderTargetPixels(dim, 0, 0, 16, 16, buf); measure(); } else request(gl);
      renderer.setRenderTarget(prev);
    }
    if (pass.avg > 1e-3 && isFinite(pass.avg)) { const target = THREE.MathUtils.clamp(LOOK.key / pass.avg, LOOK.minExp, LOOK.maxExp); exp += (target - exp) * (snap ? 1 : 1 - Math.exp(-dt / LOOK.tau)); }
    if (!isFinite(exp)) exp = 1;
    U.toneMappingExposure.value = exp;
    // sun position on screen (z = visibility)
    sv.copy(camera.position).addScaledVector(sunDir, 1000).project(camera);
    const vis = sv.z < 1 ? THREE.MathUtils.clamp(1.4 - Math.max(Math.abs(sv.x), Math.abs(sv.y)) * 0.8, 0, 1) : 0;
    U.uSun.value.set(sv.x * 0.5 + 0.5, sv.y * 0.5 + 0.5, vis);
  };
  // pass.snap = true: the next frame measures and adopts its exposure at once (screenshots, start of a run)
  pass.setAuto = v => { auto = v; if (!v) exp = 1; };
  pass.setSize = (w, h) => pass.uniforms.uTexel.value.set(1 / w, 1 / h);
  return pass;
}
