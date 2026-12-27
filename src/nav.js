// How zombies find the player. A flow field over the 2 m grid, in which a step from one cell to the next only exists if a
// body can really walk it: walls, fences and cars, but also lamp posts, trees and planters. (Those small things used to be
// solid but missing from the grid, so zombies walked against them for ever and the wave never ended.)
import { EXT, CELL, GN, segDist } from './world.js';

export const BODY = 0.32;          // radius of a zombie against the city (m)
const WALK = 0.3, NONE = 65535, LIM = 150, POCKET = 1500; // clearance asked of a path, "no way", longest way in steps, fewest cells that count as the street

export class Nav {
  constructor(col) {
    this.col = col; this.dist = new Uint16Array(GN * GN).fill(NONE); this.queue = new Int32Array(GN * GN); this.px = 0; this.pz = 0;
    this.open = new Uint8Array(GN * GN); this.big = false; // cells known to belong to the streets, not to a closed yard or a nook
    this.shut = new Uint8Array(GN * GN); // bit 1: no step to x + 1, bit 2: no step to z + 1
    const E = col.edges, at = v => v * CELL - EXT + CELL / 2, idx = v => (v + EXT - CELL / 2) / CELL;
    for (let e = 0; e < E.length; e += 4) {
      const [ax, az, bx, bz] = [E[e], E[e + 1], E[e + 2], E[e + 3]];
      const x0 = Math.max(0, Math.floor(idx(Math.min(ax, bx) - WALK)) - 1), x1 = Math.min(GN - 1, Math.ceil(idx(Math.max(ax, bx) + WALK))), z0 = Math.max(0, Math.floor(idx(Math.min(az, bz) - WALK)) - 1), z1 = Math.min(GN - 1, Math.ceil(idx(Math.max(az, bz) + WALK)));
      for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
        const x = at(ix), z = at(iz), c = ix + iz * GN;
        if (!(this.shut[c] & 1) && segDist(x, z, x + CELL, z, ax, az, bx, bz) < WALK) this.shut[c] |= 1;
        if (!(this.shut[c] & 2) && segDist(x, z, x, z + CELL, ax, az, bx, bz) < WALK) this.shut[c] |= 2;
      }
    }
  }
  cell(x, z) { const ix = Math.floor((x + EXT) / CELL), iz = Math.floor((z + EXT) / CELL); return ix < 0 || iz < 0 || ix >= GN || iz >= GN ? -1 : ix + iz * GN; }
  mid(c, out) { out.x = (c % GN) * CELL - EXT + CELL / 2; out.z = ((c / GN) | 0) * CELL - EXT + CELL / 2; return out; }
  // the neighbours of c that can be walked to
  steps(c, f) {
    const x = c % GN, z = (c / GN) | 0, S = this.shut;
    if (x < GN - 1 && !(S[c] & 1)) f(c + 1); if (z < GN - 1 && !(S[c] & 2)) f(c + GN);
    if (x > 0 && !(S[c - 1] & 1)) f(c - 1); if (z > 0 && !(S[c - GN] & 2)) f(c - GN);
  }
  // distances to a player at px, pz
  flood(px, pz) {
    const D = this.dist, Q = this.queue, m = { x: 0, z: 0 }; this.px = px; this.pz = pz; D.fill(NONE); let h = 0, t = 0; const own = this.cell(px, pz); if (own < 0) return;
    for (const R of [1, 2]) { // the cells around the player that can be reached from where they stand
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const c = own + dx + dz * GN; if (c < 0 || c >= D.length || D[c] !== NONE) continue; this.mid(c, m); if (this.col.clear(px, pz, m.x, m.z, WALK)) { D[c] = Math.abs(dx) + Math.abs(dz); Q[t++] = c; } }
      if (t) break;
    }
    if (!t) { D[own] = 0; Q[t++] = own; }
    const go = n => { if (D[n] === NONE) { D[n] = D[this.c] + 1; Q[t++] = n; } }, run = () => { while (h < t) { this.c = Q[h++]; if (D[this.c] < LIM) this.steps(this.c, go); } }; run();
    if (t < POCKET && this.big) { // the grid sees no way out of where the player stands: come to the nearest place on the street instead
      let b = -1, bd = 1e9; for (let dz = -20; dz <= 20; dz++) for (let dx = -20; dx <= 20; dx++) { const c = own + dx + dz * GN, d = dx * dx + dz * dz; if (d < bd && c >= 0 && c < D.length && this.open[c]) { bd = d; b = c; } }
      if (b >= 0) { D[b] = 0; Q[t++] = b; run(); }
    } else if (t >= POCKET) { this.big = true; for (let i = 0; i < t; i++) this.open[Q[i]] = 1; }
  }
  reach(x, z) { return this.way(x, z) < Infinity; }
  // metres to walk from x, z to the player, round the corners (in grid steps, so up to 1.4 times too long)
  way(x, z) { const c = this.cell(x, z), d = c < 0 ? NONE : this.dist[c]; return d === NONE ? Infinity : d * CELL; }
  // where to walk next from x, z: the farthest of the next few cells that can be reached in a straight line. false: no way
  next(x, z, out) {
    const D = this.dist, m = { x: 0, z: 0 }; let c = this.cell(x, z); if (c < 0) return false;
    if (D[c] === NONE || !this.col.clear(x, z, this.mid(c, m).x, m.z, WALK - 0.02)) { // beside something: start from the best cell around that can be reached
      let b = -1, bd = 1e9; for (const R of [1, 2]) { if (b >= 0) break; for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const n = c + dx + dz * GN; if (n < 0 || n >= D.length || D[n] === NONE) continue; this.mid(n, m); const d = D[n] * CELL + Math.hypot(m.x - x, m.z - z); if (d < bd && this.col.clear(x, z, m.x, m.z, WALK - 0.02)) { bd = d; b = n; } } }
      if (b < 0) return false; c = b;
    }
    const way = [c];
    for (let i = 0; i < 7 && D[c] > 0; i++) { let b = -1, bd = 1e9; this.steps(c, n => { if (D[n] >= D[c]) return; this.mid(n, m); const d = Math.hypot(m.x - this.px, m.z - this.pz); if (d < bd) { bd = d; b = n; } }); if (b < 0) break; way.push(c = b); }
    for (let i = way.length - 1; i > 0; i--) { this.mid(way[i], m); if (this.col.clear(x, z, m.x, m.z, WALK - 0.02)) { out.x = m.x; out.z = m.z; return true; } }
    this.mid(way[0], m); out.x = m.x; out.z = m.z; return true;
  }
}

// one zombie's sense of direction: looks for its way a few times a second and side-steps when it is held up
export class Walker {
  constructor(rnd = Math.random) { this.rnd = rnd; this.t = rnd() * 0.3; this.way = { x: 0, z: 0 }; this.mode = 0; this.held = 0; this.side = 0; this.sideT = 0; this.ox = null; this.oz = 0; this.chk = 0; this.lost = 0; }
  // writes the direction to walk into out; d: distance to the player, sp: speed asked for
  steer(nav, dt, x, z, px, pz, d, sp, out) {
    if ((this.t -= dt) <= 0) { this.t = 0.22 + this.rnd() * 0.16; this.mode = d < 30 && nav.col.clear(x, z, px, pz, WALK - 0.02) ? 2 : nav.next(x, z, this.way) ? 1 : 0; }
    let tx = px - x, tz = pz - z; if (this.mode === 1) { tx = this.way.x - x; tz = this.way.z - z; if (Math.hypot(tx, tz) < 0.3) this.t = 0; }
    const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    if (sp > 0 && d > 2) { // progress check: less than a third of the way it should have made in the last 0.8 s
      this.chk += dt; if (this.ox === null) { this.ox = x; this.oz = z; }
      if (this.chk > 0.8) { const m = Math.hypot(x - this.ox, z - this.oz); if (m < sp * this.chk * 0.33) { this.held++; this.side = this.rnd() < 0.5 ? -1 : 1; this.sideT = 0.35 + this.rnd() * 0.5; this.t = 0; } else this.held = Math.max(0, this.held - 1); this.lost = this.held >= 6 ? this.lost + this.chk : 0; this.chk = 0; this.ox = x; this.oz = z; }
    } else { this.chk = 0; this.ox = null; }
    if (this.sideT > 0) { this.sideT -= dt; const sx = -tz * this.side, sz = tx * this.side; tx = tx * 0.35 + sx; tz = tz * 0.35 + sz; const k = Math.hypot(tx, tz); tx /= k; tz /= k; }
    out.x = tx; out.z = tz; return out;
  }
}
