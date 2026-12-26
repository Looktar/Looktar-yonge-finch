// Contact sheet of the first-person weapons: idle, aiming, firing and steps of the reload, over one frozen street view.
//   node tests/e2e/guns.mjs out.jpg [rifle|shotgun|pistol|all] [--phone] [--full]   (--full keeps the city visible; slower)
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), out = path.resolve(args[0] || 'test-results/guns.jpg'), kinds = !args[1] || args[1] === 'all' || args[1].startsWith('--') ? [0, 1, 2] : [['rifle', 'shotgun', 'pistol'].indexOf(args[1])];
const ROOT = path.resolve('dist'), TYPES = { '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((rq, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(rq.url, 'http://x').pathname.replace(/\/$/, '/index.html')));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = await new Promise(res => server.on('listening', () => res(server.address().port)));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(args.includes('--phone') ? devices['iPhone 13 landscape'] : { viewport: { width: 960, height: 540 } }), p = await ctx.newPage(); p.setDefaultTimeout(120000);
p.on('pageerror', e => { console.log('pageerror', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); process.exit(1); }); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 2000)); });
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__hold = false; window.requestAnimationFrame = cb => window.__hold || (window.__yf && window.__yf.composer) ? 0 : raf(cb); });
await p.goto(`http://localhost:${port}/index.html`);
await p.waitForFunction(() => window.__yf && !document.getElementById('start').disabled, null, { polling: 200 });
await p.evaluate(() => { const r = document.getElementById('q-low'); if (r) r.checked = true; setTimeout(() => document.getElementById('start').click(), 0); });
await p.waitForFunction(() => window.__yf && window.__yf.composer, null, { polling: 200 });
await p.evaluate(() => { window.__hold = true; }); await p.waitForTimeout(1200);
const url = await p.evaluate(([kinds, full]) => {
  const Y = window.__yf, S = Y.S, R = Y.renderer.domElement; const poses = [['hip'], ['ads'], ['fire', 0.03], ['fire', 0.3], ['rl', 0.18], ['rl', 0.32], ['rl', 0.45], ['rl', 0.6], ['rl', 0.75], ['rl', 0.88], ['draw', 0.15], ['draw', 0.35]];
  const c = document.createElement('canvas'), W = 640, H = Math.round(W * R.height / R.width); c.width = W * 4; c.height = H * 3 * kinds.length; const g = c.getContext('2d'); g.font = '18px sans-serif'; g.fillStyle = '#fff';
  Object.assign(Y.player, { x: -6, z: 128, yaw: 0, pitch: 0.05 }); Y.placeSun(-6, 128); if (!full) Y.scene.traverse(o => { if (o.isMesh && !(o.geometry.boundingSphere && o.geometry.boundingSphere.radius > 300)) o.visible = false; });
  Y.vmRoot.visible = true; for (const q of Y.composer.passes) if (q.scene === Y.vmScene) q.enabled = true;
  kinds.forEach((k, row) => {
    Y.setWeapon(k); const w = Y.WEAP[k];
    poses.forEach(([what, t], i) => {
      S.reloadT = 0; S.adsHeld = what === 'ads'; S.ads = what === 'ads' ? 1 : 0; S.ammo[k].mag = w.mag; S.fireT = 0; for (let n = 0; n < 40; n++) Y.update(0.03);
      if (what === 'fire') { Y.fire(); for (let n = 0; n < 10; n++) Y.update(t / 10); }
      if (what === 'rl') { S.ammo[k].mag = 0; S.ammo[k].res = 90; Y.reload(); const T = S.reloadT; for (let n = 0; n < 60; n++) Y.update(T * t / 60); }
      if (what === 'draw') { Y.setWeapon((k + 1) % 3); Y.setWeapon(k); Y.update(t / 2); Y.update(t / 2); }
      Object.assign(Y.player, { x: -6, z: 128, yaw: 0, pitch: 0.05 }); Y.finalPass.snap = true; Y.composer.render(); g.drawImage(R, W * (i % 4), row * 3 * H + H * (i / 4 | 0), W, H); g.fillText(w.name + ' ' + what + ' ' + (t ?? ''), W * (i % 4) + 8, row * 3 * H + H * (i / 4 | 0) + 22);
    });
  });
  return c.toDataURL('image/jpeg', 0.88);
}, [kinds, args.includes('--full')]);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out);
await browser.close(); server.close();
