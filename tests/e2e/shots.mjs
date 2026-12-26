// Fixed benchmark views, rendered by hand under software GL and saved as JPEGs, for before/after comparisons.
//   node tests/e2e/shots.mjs out-dir [view,view…] [--q=mid|high|low] [--phone] [--stats]
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

// x, z: eye position in game metres (x east, z south); yaw 0 looks north, positive turns left; pitch up is positive
export const VIEWS = {
  spawn: { x: -6, z: 128, yaw: 0, pitch: 0.08 },
  xingN: { x: 6, z: 118, yaw: 0.35, pitch: 0.22 },
  xingE: { x: -16, z: 96, yaw: -1.45, pitch: 0.2 },
  southE: { x: -12, z: 110, yaw: -2.5, pitch: 0.2 },
  southW: { x: 10, z: 120, yaw: 2.75, pitch: 0.2 },
  yongeS: { x: 8, z: 40, yaw: 3.14, pitch: 0.12 },
  finchE: { x: 60, z: 75, yaw: -1.35, pitch: 0.18 },
  street: { x: -22, z: 170, yaw: 0.05, pitch: 0.06 },
};
const args = process.argv.slice(2), flag = k => (args.find(a => a.startsWith('--' + k)) || '').split('=')[1];
const out = path.resolve(args[0] || 'test-results/shots'), names = args[1] && !args[1].startsWith('--') ? args[1].split(',') : Object.keys(VIEWS);
const q = flag('q') || 'high', phone = args.includes('--phone');
fs.mkdirSync(out, { recursive: true });
const ROOT = path.resolve('dist'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const server = http.createServer((rq, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(rq.url, 'http://x').pathname.replace(/\/$/, '/index.html')));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = await new Promise(res => server.on('listening', () => res(server.address().port)));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(phone ? devices['iPhone 13 landscape'] : { viewport: { width: 960, height: 540 } }), p = await ctx.newPage(); p.setDefaultTimeout(240000);
p.on('pageerror', e => console.log('pageerror', e.message)); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 400)); });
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
  })); lap('stats'); await browser.close(); server.close(); process.exit(0);
}
for (const n of names) {
  const res = await p.evaluate(v => {
    window.__hold = true; const Y = window.__yf; Y.S.swap = 0;
    Object.assign(Y.player, { x: v.x, z: v.z, yaw: v.yaw, pitch: v.pitch });
    Y.update(0.016); Object.assign(Y.player, { x: v.x, z: v.z, yaw: v.yaw, pitch: v.pitch }); Y.update(0.001);
    if (Y.placeSun) Y.placeSun(v.x, v.z); Y.composer.render();
    Y.renderer.info.autoReset = false; Y.renderer.info.reset(); Y.composer.render(); const i = Y.renderer.info.render; const o = { calls: i.calls, tris: i.triangles }; Y.renderer.info.autoReset = true;
    return { ...o, url: Y.renderer.domElement.toDataURL('image/jpeg', 0.9) };
  }, VIEWS[n]);
  fs.writeFileSync(path.join(out, n + '.jpg'), Buffer.from(res.url.split(',')[1], 'base64')); lap(`${n} calls ${res.calls} tris ${res.tris}`);
}
await browser.close(); server.close();
