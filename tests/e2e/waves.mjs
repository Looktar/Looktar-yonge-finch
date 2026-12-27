// A bot plays the first wave at a dozen random spots on the streets: every zombie must find its way and the wave must end.
//   node tests/e2e/waves.mjs [seed] [--phone]      (a few seconds: nothing is drawn, only the game logic runs)
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2), seed = parseInt(args[0], 10) || 1 + Math.floor(Math.random() * 1e6);
const ROOT = path.resolve('dist'), TYPES = { '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((rq, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(rq.url, 'http://x').pathname.replace(/\/$/, '/index.html')));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = await new Promise(res => server.on('listening', () => res(server.address().port)));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(args.includes('--phone') ? devices['iPhone 13 landscape'] : { viewport: { width: 420, height: 300 } }), p = await ctx.newPage(); p.setDefaultTimeout(170000); let failed = 0;
p.on('pageerror', e => { console.log('pageerror', e.message); failed++; });
await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = cb => (window.__yf && window.__yf.composer ? 0 : raf(cb)); });
await p.goto(`http://localhost:${port}/index.html`);
await p.waitForFunction(() => window.__yf && !document.getElementById('start').disabled, null, { polling: 200 });
await p.evaluate(() => { document.getElementById('q-low').checked = true; setTimeout(() => document.getElementById('start').click(), 0); });
await p.waitForFunction(() => window.__yf && window.__yf.S.state === 'play', null, { polling: 200 });
const res = await p.evaluate(seed => {
  const Y = window.__yf, S = Y.S, P = Y.player, col = Y.W.col, N = Y.nav, D = 0.04, out = [], spots = [], m = { x: 0, z: 0 }; let g = seed; const rnd = () => (g = (g * 16807) % 2147483647) / 2147483647, again = () => document.getElementById('again').click();
  const bot = () => { // shoots at the nearest one it can see
    let b = null, bd = 60; for (const z of Y.zombies) { if (z.dead >= 0) continue; const d = Math.hypot(z.x - P.x, z.z - P.z); if (d < bd && col.ray(P.x, P.z, (z.x - P.x) / d, (z.z - P.z) / d, d, 1.6, 0) >= d - 0.05) { bd = d; b = z; } }
    if (!b) { Y.trig.release(); return; } P.yaw = Math.atan2(P.x - b.x, P.z - b.z); P.pitch = Math.atan2(1.25 * b.sc + (b.gy || 0) - P.y, bd); S.ammo[0].res = 90; if (S.ammo[0].mag < 1) Y.reload(); else if (!Y.trig.down) Y.trig.press();
  };
  // dying and starting again: the first wave must be complete every time
  for (let k = 0; k < 4; k++) { S.intermission = 0.1; const seen = new Set(); for (let t = 0; t < 40 && !(S.wave === 1 && S.toSpawn === 0); t += D) { S.hp = 100; Y.update(D); for (const z of Y.zombies) seen.add(z); } S.hp = 0.01; for (let t = 0; t < 120 && S.state === 'play'; t += D) Y.update(D); out.push([seen.size === 11 && S.state === 'over', `game ${k + 1}: ${seen.size} zombies, ${S.state}`]); again(); }
  N.flood(P.x, P.z); while (spots.length < 12) { const x = (rnd() - 0.5) * 600, z = 60 + (rnd() - 0.5) * 600, c = N.cell(x, z); if (Math.hypot(x, z - 60) > 330 || c < 0 || !N.open[c]) continue; N.mid(c, m); if (!col.isBlocked(m.x, m.z)) spots.push([m.x, m.z]); }
  for (const [x, z] of spots) {
    again(); S.intermission = 0.1; let t = 0, worst = 0, at = ''; const track = new Map();
    while (t < 200 && !(S.wave === 1 && S.toSpawn + S.alive === 0)) {
      S.hp = 100; P.x = x; P.z = z; bot(); Y.update(D); t += D;
      for (const q of Y.zombies) { if (q.dead >= 0) continue; const k = track.get(q) || { x: q.x, z: q.z, t }; if (Math.hypot(q.x - k.x, q.z - k.z) > 1.5) { k.x = q.x; k.z = q.z; k.t = t; } track.set(q, k); if (t - k.t > worst && Math.hypot(q.x - x, q.z - z) > 3) { worst = t - k.t; at = q.x.toFixed(0) + ',' + q.z.toFixed(0); } }
    }
    out.push([t < 200, `at ${x},${z}: ${S.kills} killed in ${t.toFixed(0)} s, ${S.alive + S.toSpawn} left, longest standstill ${worst.toFixed(1)} s at ${at}`]);
  }
  return out;
}, seed);
console.log('seed ' + seed); for (const [ok, text] of res) { if (!ok) failed++; console.log((ok ? 'ok   ' : 'FAIL ') + text); }
await browser.close(); server.close(); process.exit(failed ? 1 : 0);
