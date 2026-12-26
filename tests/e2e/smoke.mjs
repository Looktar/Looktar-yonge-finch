// Smoke test: serves dist/, opens the game on desktop and on an emulated iPhone (landscape), starts a run, renders
// one frame from the spawn point and saves it to test-results/smoke/. Fails on any page error or console error.
// Software rendering (swiftshader) needs seconds per frame and an endless loop starves this script, so the game loop is
// held in the menu, runs a few real frames after the start, and the picture is then rendered by hand. Cases run in parallel.
import { chromium, devices } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('dist'), OUT = path.resolve('test-results/smoke'), PORT = 8766;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
fs.mkdirSync(OUT, { recursive: true });
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname.replace(/\/$/, '/index.html')));
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
}).listen(PORT);

const CASES = [
  { name: 'desktop', ctx: { viewport: { width: 1280, height: 720 } }, q: 'mid' },
  { name: 'iphone', ctx: { ...devices['iPhone 13 landscape'], viewport: { width: 744, height: 340 }, screen: { width: 874, height: 402 } }, q: 'mid', inset: { left: 62, right: 0, top: 0, bottom: 21 } }, // the page Chrome gives an iPhone 17 Pro: beside the notch, whose width it still reports
];
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
await Promise.all(CASES.map(async c => {
  const errors = [], t0 = Date.now();
  const ctx = await browser.newContext(c.ctx), p = await ctx.newPage(); p.setDefaultTimeout(300000);
  p.on('console', m => { if (m.type() === 'error' || /self-test failed/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); let left = 0, held = null; window.__frames = 0;
    window.requestAnimationFrame = cb => { if (!window.__yf) return raf(cb); if (left > 0) { left--; return raf(t => { cb(t); window.__frames++; }); } held = cb; return 0; };
    window.__go = n => { left = n - 1; const cb = held; held = null; if (cb) raf(t => { cb(t); window.__frames++; }); }; });
  if (c.inset) await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: c.inset });
  try {
    await p.goto(`http://localhost:${PORT}/index.html`);
    await p.waitForFunction(() => window.__yf && window.__yf.composer && !document.getElementById('start').disabled, null, { polling: 200 });
    await p.evaluate(q => { const r = document.getElementById('q-' + q); if (r) r.checked = true; setTimeout(() => { document.getElementById('start').click(); window.__go(3); }, 0); }, c.q);
    await p.waitForFunction(() => window.__frames >= 3, null, { polling: 200 }); // three frames of the real loop
    const res = await p.evaluate(() => {
      const Y = window.__yf; Y.finalPass.snap = true;
      Y.update(0.016); if (Y.placeSun) Y.placeSun(Y.player.x, Y.player.z); Y.renderer.info.autoReset = false; Y.renderer.info.reset(); Y.composer.render(); const calls = Y.renderer.info.render.calls; Y.renderer.info.autoReset = true;
      const cv = Y.renderer.domElement, url = cv.toDataURL('image/png');
      // a blank frame (all black / all white) is the classic failure: sample the canvas brightness
      const s = document.createElement('canvas'); s.width = 32; s.height = 18; const g = s.getContext('2d'); g.drawImage(cv, 0, 0, 32, 18);
      const d = g.getImageData(0, 0, 32, 18).data; let sum = 0, sq = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; sum += l; sq += l * l; }
      const n = d.length / 4, mean = sum / n;
      // the gun must be in the picture: the same frame without it differs in the lower half (its pass once went missing unnoticed)
      const px = () => { const k = document.createElement('canvas'); k.width = 96; k.height = 54; const q = k.getContext('2d'); q.drawImage(cv, 0, 0, 96, 54); return q.getImageData(0, 27, 96, 27).data; };
      Y.composer.render(); const a = px(); Y.vmRoot.visible = false; Y.composer.render(); const b = px(); Y.vmRoot.visible = true; let gun = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) gun++;
      return { gun: gun / (a.length / 4), url, mean, sd: Math.sqrt(sq / n - mean * mean), calls };
    });
    if (c.inset) { // what is on the screen, controls included; nothing may cover anything else or leave the page
      const bad = await p.evaluate(async url => {
        document.getElementById('banner').style.display = 'none'; const im = Object.assign(document.createElement('img'), { style: 'position:fixed;inset:0;width:100vw;height:100vh' }); document.body.insertBefore(im, document.getElementById('hud')); im.src = url; await im.decode();
        document.getElementById('loc').textContent = '央街 Yonge St × Olive Avenue'; document.getElementById('wv').textContent = '第 12 波'; document.getElementById('zl').textContent = '24 只丧尸'; document.getElementById('sc').textContent = '12450'; document.getElementById('fps').textContent = '60 FPS · 1.60x';
        const ids = ['mmw', 'loc', 'stats', 'cmpw', 'wave', 'fps', 'hpw', 'ammo', 'joyBase', 'tFire', 'tAds', 'tReload', 'tJump', 'tSwap', 'tLight', 'tPause'], R = ids.map(i => { const r = document.getElementById(i).getBoundingClientRect(); return { i, l: r.left, r: r.right, t: r.top, b: r.bottom, o: /^(t[A-Z]|joy|mm)/.test(i) }; }), out = [];
        for (const a of R) { if (a.r - a.l < 4) out.push(a.i + ' is not shown'); if (a.l < 0 || a.t < 0 || a.r > innerWidth || a.b > innerHeight - 21) out.push(a.i + ' leaves the page'); }
        for (const [k, a] of R.entries()) for (const b of R.slice(k + 1)) { const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (w <= 1 || h <= 1) continue; if (a.o && b.o && Math.hypot((a.l + a.r - b.l - b.r) / 2, (a.t + a.b - b.t - b.b) / 2) >= (a.r - a.l + b.r - b.l) / 2 - 1) continue; /* round ones */ out.push(a.i + ' covers ' + b.i); }
        return out;
      }, res.url);
      errors.push(...bad.map(b => 'controls: ' + b)); await p.screenshot({ path: path.join(OUT, c.name + '-hud.png') });
    }
    fs.writeFileSync(path.join(OUT, c.name + '.png'), Buffer.from(res.url.split(',')[1], 'base64'));
    if (res.mean < 8 || res.mean > 247 || res.sd < 4) errors.push(`frame looks blank (mean ${res.mean.toFixed(1)}, sd ${res.sd.toFixed(1)})`);
    if (res.gun < 0.04) errors.push(`no gun in the picture (${(res.gun * 100).toFixed(1)} % of the lower half)`);
    console.log(`${c.name}: gun ${(res.gun * 100).toFixed(0)} % mean ${res.mean.toFixed(1)} sd ${res.sd.toFixed(1)} draw calls ${res.calls} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  } catch (e) { errors.push('exception: ' + e.message); }
  if (errors.length) { failed++; console.log(`FAIL ${c.name}\n  ` + errors.join('\n  ')); } else console.log(`ok ${c.name}`);
  await ctx.close();
}));
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
