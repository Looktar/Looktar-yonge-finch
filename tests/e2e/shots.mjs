// Fixed benchmark views, rendered by hand under software GL and saved as JPEGs, for before/after comparisons.
//   node tests/e2e/shots.mjs out-dir [view,view…] [--q=mid|high|low] [--phone] [--stats] [--eval=js]
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

// x, z: eye position in game metres (x east, z south); yaw 0 looks north, positive turns left; pitch up is positive. Extra views: car-<kind>-front|rear[-n], @x_z_yaw_pitch
export const VIEWS = {
  spawn: { x: -6, z: 128, yaw: 0.01, pitch: 0.08 },
  xingN: { x: 6, z: 118, yaw: 0.35, pitch: 0.22 },
  xingE: { x: -16, z: 96, yaw: -1.45, pitch: 0.2 },
  southE: { x: -12, z: 110, yaw: -2.5, pitch: 0.2 },
  southW: { x: 10, z: 120, yaw: 2.75, pitch: 0.2 },
  yongeS: { x: 8, z: 40, yaw: 3.14, pitch: 0.12 },
  close: { x: 52, z: 84, yaw: -2.2, pitch: 0.35 },
  nac: { x: -14, z: 60, yaw: 1.5, pitch: 0.3 },
  finchE: { x: 60, z: 75, yaw: -1.35, pitch: 0.18 },
  street: { x: -11, z: 172, yaw: 0.05, pitch: 0.06 },
  shopsSW: { x: -4, z: 138, yaw: 1.45, pitch: 0.12 },
  shopsSW2: { x: 0, z: 160, yaw: 1.6, pitch: 0.12 },
  shopsSWn: { x: -7, z: 119, yaw: 1.5, pitch: 0.12 },
  shopsSE: { x: 10, z: 108, yaw: -1.4, pitch: 0.12 },
  shopsSEn: { x: 27, z: 86, yaw: 2.9, pitch: 0.12 },
  shopsNE: { x: -9, z: -6, yaw: -1.75, pitch: 0.12 },
  shopsNE2: { x: -1, z: 34, yaw: -1.45, pitch: 0.12 },
  skyW: { x: -20, z: 60, yaw: 2.0, pitch: 0.35 },
  skyN: { x: -20, z: 60, yaw: 0.6, pitch: 0.35 },
  shopsN: { x: 2, z: 66, yaw: -1.5, pitch: 0.12 },
};
const args = process.argv.slice(2), flag = k => (args.find(a => a.startsWith('--' + k)) || '').split('=')[1];
const out = path.resolve(args[0] || 'test-results/shots'), names = args[1] && !args[1].startsWith('--') ? args[1].split(',') : Object.keys(VIEWS);
const q = flag('q') || 'high', phone = args.includes('--phone');
fs.mkdirSync(out, { recursive: true });
const ROOT = path.resolve('dist'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((rq, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(rq.url, 'http://x').pathname.replace(/\/$/, '/index.html')));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = await new Promise(res => server.on('listening', () => res(server.address().port)));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(phone ? devices['iPhone 13 landscape'] : { viewport: { width: 960, height: 540 } }), p = await ctx.newPage(); p.setDefaultTimeout(240000);
p.on('pageerror', e => { console.log('pageerror', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); process.exit(1); }); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 4000)); });
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__hold = false; window.requestAnimationFrame = cb => window.__hold || (window.__yf && window.__yf.composer) ? 0 : raf(cb); /* the loop stops by itself once the world exists, or it starves this script under software GL */ });
const T0 = Date.now(), lap = m => console.log(m, ((Date.now() - T0) / 1000).toFixed(1) + 's');
await p.goto(`http://localhost:${port}/index.html`);
await p.waitForFunction(() => window.__yf && !document.getElementById('start').disabled, null, { polling: 200 }); lap('menu');
await p.evaluate(v => { const r = document.getElementById('q-' + v); if (r) r.checked = true; setTimeout(() => document.getElementById('start').click(), 0); }, q);
lap('started');
await p.waitForFunction(() => window.__yf && window.__yf.composer, null, { polling: 200 });
await p.evaluate(() => { window.__hold = true; }); await p.waitForTimeout(1500); // the game loop stops here: every frame below is asked for
lap('world built');
if (args.includes('--stats')) { // what the scene costs, without drawing it
  console.log(await p.evaluate(() => {
    const by = {}; window.__yf.scene.traverseVisible(o => { if (!o.isMesh) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); let k = o; while (k.parent && k.parent.parent && k.parent.parent !== window.__yf.scene && k.name !== 'facade') k = k.parent; const key = o.name || k.name || (o.isInstancedMesh ? 'inst' : 'mesh') + '/' + o.material.type; by[key] = by[key] || [0, 0, 0]; by[key][0] += n; by[key][1]++; by[key][2] += o.isInstancedMesh ? o.count : 0; });
    return Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([k, v]) => k + ': tris ' + Math.round(v[0]) + ' meshes ' + v[1] + ' instances ' + v[2]).join('\n');
  })); console.log(await p.evaluate(() => { const L = []; window.__yf.scene.traverseVisible(o => { if (o.isInstancedMesh && o.parent.parent?.name !== 'facade') L.push([(o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3, o.count, o.name || o.parent.name, '#' + o.material.color?.getHexString(), o.castShadow ? 'shadow' : '', o.frustumCulled ? 'cull' : 'always']); }); return L.sort((a, b) => b[0] * b[1] - a[0] * a[1]).slice(0, 26).map(l => Math.round(l[0] * l[1]) + ' = ' + l.join(' ')).join('\n'); })); lap('stats'); await browser.close(); server.close(); process.exit(0);
}
if (flag('eval')) { const r = await p.evaluate(args.find(a => a.startsWith('--eval=')).slice(7)); if (typeof r === 'string') console.log(r); } // try a change without rebuilding, e.g. --eval="__yf.scene.environmentIntensity=.8"; a string result is printed
for (const n of names) {
  const res = await p.evaluate(v => {
    window.__hold = true; const Y = window.__yf;
    if (v.car) { /* front (or -rear) three-quarter view of the nearest car of a kind */ const [kind, end] = v.car, c = Y.W.cars.filter(q => q.kind === kind && !q.burn).sort((a, b) => Math.hypot(a.x + 3, a.z - 92) - Math.hypot(b.x + 3, b.z - 92))[v.n || 0]; const s = end === 'rear' ? -1 : 1, dx = 2.9, dz = s * 4.3; v.x = c.x + dx * Math.cos(c.a) + dz * Math.sin(c.a); v.z = c.z - dx * Math.sin(c.a) + dz * Math.cos(c.a); v.yaw = Math.atan2(v.x - c.x, v.z - c.z); v.pitch = -0.17; }
    Object.assign(Y.player, { x: v.x, z: v.z, yaw: v.yaw, pitch: v.pitch });
    for (let k = 0; k < 40; k++) Y.update(0.03); Object.assign(Y.player, { x: v.x, z: v.z, yaw: v.yaw, pitch: v.pitch }); Y.update(0.001);
    if (Y.placeSun) Y.placeSun(v.x, v.z); Y.vmRoot.visible = true; for (const q of Y.composer.passes) if (q.scene === Y.vmScene) q.enabled = true; /* normally done by the loop */
    Y.finalPass.snap = true; Y.composer.render(); Y.finalPass.snap = true;
    Y.renderer.info.autoReset = false; Y.renderer.info.reset(); Y.composer.render(); const i = Y.renderer.info.render; const o = { exp: Y.finalPass.uniforms.toneMappingExposure.value, avg: Y.finalPass.avg, calls: i.calls, tris: i.triangles }; Y.renderer.info.autoReset = true;
    return { ...o, url: Y.renderer.domElement.toDataURL('image/jpeg', 0.9) };
  }, n.startsWith('car-') ? { car: n.slice(4).split('-'), n: +(n.split('-')[3] || 0) } : n[0] === '@' ? (([x, z, yaw, pitch]) => ({ x, z, yaw, pitch }))(n.slice(1).split('_').map(Number)) : VIEWS[n]);
  fs.writeFileSync(path.join(out, n + '.jpg'), Buffer.from(res.url.split(',')[1], 'base64')); lap(`${n} calls ${res.calls} tris ${res.tris} exposure ${res.exp.toFixed(2)} avg ${res.avg.toFixed(3)}`);
}
await browser.close(); server.close();
