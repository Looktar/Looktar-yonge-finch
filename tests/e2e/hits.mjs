// Contact sheet of zombies being hit, going down on a knee, being shoved and falling, seen from the side.
//   node tests/e2e/hits.mjs out.jpg [case,case,...] [--phone]
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), out = path.resolve(args[0] || 'test-results/hits.jpg'), only = args[1] && !args[1].startsWith('--') ? args[1].split(',') : null;
const ROOT = path.resolve('dist'), TYPES = { '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((rq, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(rq.url, 'http://x').pathname.replace(/\/$/, '/index.html')));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = await new Promise(res => server.on('listening', () => res(server.address().port)));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(args.includes('--phone') ? devices['iPhone 13 landscape'] : { viewport: { width: 420, height: 300 } }), p = await ctx.newPage(); p.setDefaultTimeout(170000);
p.on('pageerror', e => { console.log('pageerror', e.message, (e.stack || '').split('\n').slice(1, 4).join(' | ')); process.exit(1); }); p.on('console', m => { if (m.type() === 'error') console.log('console', m.text().slice(0, 2000)); });
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.__hold = false; window.requestAnimationFrame = cb => window.__hold || (window.__yf && window.__yf.composer) ? 0 : raf(cb); });
await p.goto(`http://localhost:${port}/index.html`);
await p.waitForFunction(() => window.__yf && !document.getElementById('start').disabled, null, { polling: 200 });
await p.evaluate(() => { const r = document.getElementById('q-low'); if (r) r.checked = true; setTimeout(() => document.getElementById('start').click(), 0); });
await p.waitForFunction(() => window.__yf && window.__yf.S.state === 'play', null, { polling: 200 });
await p.evaluate(() => { window.__hold = true; }); await p.waitForTimeout(800);
const url = await p.evaluate(only => {
  const Y = window.__yf, S = Y.S, R = Y.renderer.domElement, T = [0, 0.09, 0.18, 0.32, 0.5, 0.75, 1.3], V = Y.camera.position.clone();
  // [name, type, weapon, distance, part to aim at, shots, what turns the body: yaw offset]
  const CASES = [['body hit', 'walk', 0, 5, 'Spine1', 1], ['head hit, brute', 'brute', 0, 5, 'Head', 1], ['arm hit', 'walk', 0, 5, 'LeftForeArm', 1], ['leg hits: kneel', 'walk', 0, 5, 'LeftLeg', 2], ['kneel then shove', 'walk', 3, 1.7, 'kneel', 1], ['shove', 'walk', 3, 1.7, '', 1],
    ['head kill', 'walk', 0, 6, 'Head', 9], ['body kill', 'walk', 0, 6, 'Spine1', 9], ['shotgun close', 'walk', 1, 3, 'Spine1', 9], ['runner killed', 'run', 0, 7, 'Spine1', 9], ['shot from behind', 'walk', 0, 6, 'Spine1', 9, Math.PI], ['against a wall', 'walk', 0, 6, 'Spine1', 9, 0, 1]].filter(c => !only || only.some(o => c[0].includes(o)));
  const c = document.createElement('canvas'), W = 300, H = Math.round(W * R.height / R.width); c.width = W * T.length; c.height = H * CASES.length; const g = c.getContext('2d'); g.font = '15px sans-serif'; g.fillStyle = '#fff';
  Y.placeSun(-6, 128); Y.vmRoot.visible = false; for (const q of Y.composer.passes) if (q.scene === Y.vmScene) q.enabled = false;
  CASES.forEach(([name, type, w, dist, part, shots, turn = 0, wall], row) => {
    for (const z of Y.zombies.splice(0)) { z.actor.free = true; z.actor.root.visible = false; } S.wave = 5; S.toSpawn = 0; S.intermission = 99; S.hp = 100; S.hitStop = 0; Y.setWeapon(w === 3 ? 0 : w); S.reloadT = 0; S.ammo.forEach((a, i) => { a.mag = Y.WEAP[i].mag; });
    const P = wall ? { x: 9, z: 124, yaw: -Math.PI / 2 } : { x: -6, z: 128, yaw: 0 }; Object.assign(Y.player, { ...P, vx: 0, vz: 0, pitch: 0 }); Y.nav.flood(P.x, P.z); Y.spawnZombie(type); const z = Y.zombies[0]; z.sc = type === 'brute' ? 1.4 : 1; z.actor.root.scale.setScalar(z.sc); z.seed = 3 + row; z.actor.uni.uTint.value.setRGB(1.9, 1.9, 1.9);
    const dx = -Math.sin(P.yaw), dz = -Math.cos(P.yaw), put = () => { z.x = P.x + dx * dist; z.z = P.z + dz * dist; z.yaw = Math.atan2(-dx, -dz) + turn; }; put(); if (wall) { const t = Y.W.col.ray(P.x, P.z, dx, dz, 60); z.x = P.x + dx * (t - 0.6); Y.player.x = P.x = z.x - dx * dist; }
    const keep = z.sp; z.sp = 0.001; for (let i = 0; i < 12; i++) { Y.update(0.03); put(); S.hp = 100; z.atkT = 9; } z.sp = keep;
    const aim = n => { const b = z.actor.at(n), e = Y.camera.position; const x = b[0] - e.x, y = b[1] + (n === 'Head' ? 0.09 * z.sc : 0) - e.y, q = b[2] - e.z; Y.player.yaw = Math.atan2(-x, -q); Y.player.pitch = Math.atan2(y, Math.hypot(x, q)); };
    if (part === 'kneel') { z.body.hit(3, 1, -1, 0, 0, 1, 99); for (let i = 0; i < 12; i++) Y.update(0.03); }
    const cam = () => { const sx = -dz, sz = dx, m = type === 'brute' ? 1.25 : 1; Y.camera.position.set(z.x + (sx * 3.4 + dx * 1.2) * m, 1.35, z.z + (sz * 3.4 + dz * 1.2) * m); Y.camera.lookAt(z.x + dx * 0.4, 0.85, z.z + dz * 0.4); Y.camera.fov = 48; Y.camera.updateProjectionMatrix(); Y.camera.updateMatrixWorld(); };
    let t = 0; T.forEach((at, i) => {
      if (i === 1) { if (w === 3) { Y.bash(); for (let n = 0; n < 12; n++) Y.update(0.01); } else for (let n = 0; n < shots && z.dead < 0; n++) { aim(part); Y.update(0.001); S.fireT = 0; if (type === 'run') z.pace = 4; aim(part); Y.camera.rotation.set(Y.player.pitch, Y.player.yaw, 0, 'YXZ'); Y.camera.updateMatrixWorld(); if (Y.TOUCH) S.slow = 1; Y.fire(); } }
      while (t < at - 1e-6) { const d = Math.min(0.02, at - t); t += d; S.hitStop = 0; z.atkT = 9; Y.update(d); } V.copy(Y.camera.position); cam(); Y.finalPass.snap = true; Y.composer.render(); g.drawImage(R, W * i, H * row, W, H); g.fillText((i ? '' : name + '  ') + at + ' s', W * i + 6, H * row + 18); Y.camera.position.copy(V);
    });
    if (row === 3 || z.dead >= 0) g.fillText(z.fall ? z.fall.mode : 'kneel ' + z.body.kneel.toFixed(1), W * 6 + 6, H * row + 36);
  });
  return c.toDataURL('image/jpeg', 0.86);
}, only);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64')); console.log(out);
await browser.close(); server.close();
