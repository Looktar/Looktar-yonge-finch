// What a hit does to a zombie: which part was hit, how the body reacts, how it falls. Pure logic, no three.js: the pose is
// drawn by zombie.js, the rest by main.js. Lengths in metres for a body of scale 1, angles in radians.
export const PART = { HEAD: 0, TORSO: 1, ARM: 2, LEG: 3 };
export const MAT = { STONE: 0, METAL: 1, GLASS: 2, WOOD: 3, DIRT: 4, CAR: 5 }; // what a bullet hits when it misses
export const MULT = [3.4, 1, 0.9, 0.75]; // damage by part; one rifle or pistol round to the head kills a walker or a runner

// [from bone, to bone, radius, part, side] - side +1 is the body's left
export const LIMBS = [
  ['Hips', 'Neck', 0.2, PART.TORSO, 0],
  ['LeftUpLeg', 'LeftLeg', 0.115, PART.LEG, 1], ['LeftLeg', 'LeftFoot', 0.09, PART.LEG, 1], ['RightUpLeg', 'RightLeg', 0.115, PART.LEG, -1], ['RightLeg', 'RightFoot', 0.09, PART.LEG, -1],
  ['LeftArm', 'LeftForeArm', 0.085, PART.ARM, 1], ['LeftForeArm', 'LeftHand', 0.08, PART.ARM, 1], ['RightArm', 'RightForeArm', 0.085, PART.ARM, -1], ['RightForeArm', 'RightHand', 0.08, PART.ARM, -1],
];
export const HEAD_R = 0.15;

// distance along the ray (unit direction) at which it enters a ball swept from a to b; -1: misses. points are arrays or .x .y .z
export function rayCapsule(o, d, a, b, r) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = o.x - a[0], wy = o.y - a[1], wz = o.z - a[2];
  const uu = ux * ux + uy * uy + uz * uz, ud = ux * d.x + uy * d.y + uz * d.z, uw = ux * wx + uy * wy + uz * wz, dw = d.x * wx + d.y * wy + d.z * wz, den = uu - ud * ud;
  let s = den > 1e-7 ? (uw - ud * dw) / den : 0; s = s < 0 ? 0 : s > 1 ? 1 : s; // nearest point on the limb to the line
  const t = s * ud - dw; if (t < 0) return -1;
  const x = wx + d.x * t - ux * s, y = wy + d.y * t - uy * s, z = wz + d.z * t - uz * s, q = r * r - x * x - y * y - z * z; return q < 0 ? -1 : Math.max(0, t - Math.sqrt(q));
}

/* the part a ray hits, or null. z: { x, z, gy, sc, hx, hy, hz } (feet, ground, scale, head centre); at(name) gives a bone's
   position as [x, y, z] or null. A ray often crosses several parts, as the arms reach out in front: the one that counts most
   wins, so aiming at the head through a raised hand is a head shot. The plain cylinder catches what the limbs leave open. */
export function hitPart(z, at, o, d, maxT) {
  const sc = z.sc, head = [z.hx, z.hy, z.hz]; let t = rayCapsule(o, d, head, head, HEAD_R * sc); if (t >= 0 && t < maxT) return { t, part: PART.HEAD, side: 0 };
  let torso = null, leg = null, arm = null;
  for (const [a, b, r, part, side] of LIMBS) {
    const p = at(a), q = at(b); if (!p || !q) continue; t = rayCapsule(o, d, p, q, r * sc); if (t < 0 || t >= maxT) continue; const h = { t, part, side };
    if (part === PART.TORSO) torso = h; else if (part === PART.LEG) { if (!leg || t < leg.t) leg = h; } else if (!arm || t < arm.t) arm = h;
  }
  if (torso) return torso; if (leg) return leg;
  const dx = z.x - o.x, dz = z.z - o.z, A = d.x * d.x + d.z * d.z, B = dx * d.x + dz * d.z, r = 0.3 * sc, q = B * B - A * (dx * dx + dz * dz - r * r);
  if (q > 0 && A > 1e-6) { t = (B - Math.sqrt(q)) / A; const y = (o.y + d.y * t - (z.gy || 0)) / sc; if (t > 0 && t < maxT && y > 0 && y < 1.5) return y > 0.85 ? { t, part: PART.TORSO, side: 0 } : { t, part: PART.LEG, side: dx * d.z - dz * d.x > 0 ? 1 : -1 }; }
  return arm;
}

class Spring { // damped, returns to 0
  constructor(k, z) { this.k = k; this.c = 2 * z * Math.sqrt(k); this.x = 0; this.v = 0; }
  step(dt) { const n = Math.ceil(dt / 0.012); for (let i = 0; i < n; i++) { this.v += (-this.k * this.x - this.c * this.v) * dt / n; this.x += this.v * dt / n; } }
  hit(v, lim) { this.v = Math.max(-lim, Math.min(lim, this.v + v)); }
}

export const KNEEL = { walk: 45, run: 24, brute: 170, time: 2.3, limp: 0.62, in: 0.2, out: 0.55 }; // leg damage that brings one down
export class Body { // how one zombie reacts while it is alive
  constructor(type) {
    this.type = type; this.pitch = new Spring(150, 0.42); this.yaw = new Spring(130, 0.45); this.nod = new Spring(230, 0.38); this.turn = new Spring(210, 0.4); this.arm = [0, 0]; this.legs = 0; this.kneelT = 0; this.kneel = 0; this.side = 1; this.limp = false;
    this.stag = 0; this.vx = 0; this.vz = 0; // held up by a hit; pushed away (m/s)
  }
  /* part, side: from hitPart; f, l: the bullet's direction towards the body's front and left; off: how far left of the middle it
     hit (m); power: 1 for a rifle round; dmg: damage done. Returns true when it goes down on its knees. */
  hit(part, side, f, l, off, power, dmg) {
    const k = (this.type === 'brute' ? 0.35 : 1) * power;
    if (part === PART.HEAD) { this.nod.hit(f * 11 * k, 16); this.turn.hit((l * 6 - off * f * 30) * k, 14); this.pitch.hit(f * 2.2 * k, 7); }
    else if (part === PART.LEG) { this.pitch.hit(2.6 * k, 7); this.yaw.hit(side * -f * 1.5 * k, 7); }
    else { this.pitch.hit(f * 6 * k, 9.5); this.yaw.hit((part === PART.ARM ? side * -f * 7.5 : -off * f * 34 + l * 2) * k, 9); this.nod.hit(f * -3 * k, 9); if (part === PART.ARM) this.arm[side > 0 ? 0 : 1] = 1; }
    this.stag = Math.max(this.stag, (part === PART.HEAD ? 0.34 : part === PART.LEG ? 0.36 : 0.25) * (this.type === 'brute' ? 0.4 : 1));
    if (part !== PART.LEG) return false;
    this.legs += dmg; this.side = side || 1; if (this.kneelT > 0 || this.legs < KNEEL[this.type]) return false;
    this.legs = 0; this.kneelT = KNEEL.time; this.limp = true; return true;
  }
  push(x, z, v) { const k = this.type === 'brute' ? 0.3 : 1; this.vx = x * v * k; this.vz = z * v * k; this.stag = Math.max(this.stag, 0.8 * k); }
  get down() { return this.kneelT > 0; }
  // share of its normal speed
  get pace() { return this.kneelT > 0 || this.kneel > 0.5 ? 0 : (this.stag > 0 ? 0.25 : 1) * (this.limp ? (this.type === 'run' ? 0.42 : KNEEL.limp) : 1); }
  update(dt) {
    for (const s of [this.pitch, this.yaw, this.nod, this.turn]) if (Math.abs(s.x) + Math.abs(s.v) > 1e-3) s.step(dt); else s.x = s.v = 0;
    this.stag = Math.max(0, this.stag - dt); this.kneelT = Math.max(0, this.kneelT - dt); this.kneel = Math.max(0, Math.min(1, this.kneel + (this.kneelT > 0 ? dt / KNEEL.in : -dt / KNEEL.out)));
    for (let i = 0; i < 2; i++) this.arm[i] = Math.max(0, this.arm[i] - dt / 0.7); const d = Math.exp(-6 * dt); this.vx *= d; this.vz *= d;
  }
}

// ---------- falling ----------
/* w: what killed it (0 rifle, 1 shotgun, 2 pistol, 3 shove); part; dist (m); f, l: direction of the shot in the body's frame.
   mode: 'blast' thrown through the air, 'drop' the knees give way first, 'trip' a runner goes down on its own speed, 'spin' turned
   round by a hit at the shoulder, 'tip' over stiffly. dir: way it falls, in the body's frame [front, left]; speed: m/s */
export function fallOf({ w, part, side = 0, dist = 10, f = -1, l = 0, type = 'walk', speed = 0, kneeling = false, rnd = Math.random }) {
  const L = Math.hypot(f, l) || 1; f /= L; l /= L; const heavy = type === 'brute' ? 0.45 : 1, slew = (rnd() - 0.5) * 0.5, dir = [f - l * slew, l + f * slew];
  if (w === 1 && dist < 9) { const k = 1 - dist / 14; return { mode: 'blast', dir, v: 6.6 * k * heavy, up: 2.7 * k * heavy, time: 0.42, twist: slew * 1.6 }; }
  if (w === 3) return { mode: kneeling ? 'tip' : 'blast', dir, v: 3.4 * heavy, up: 1.1 * heavy, time: 0.46, twist: slew };
  if (type === 'run' && speed > 2 && f < 0.3) return { mode: 'trip', dir: [1, slew], v: speed * 0.8, up: 0.4, time: 0.4, twist: slew * 1.5 };
  if (kneeling) return { mode: 'tip', dir, v: 0.6, up: 0, time: 0.5, twist: slew };
  if (part === PART.HEAD) return rnd() < 0.6 ? { mode: 'drop', dir: rnd() < 0.55 ? dir : [-dir[0], -dir[1]], v: 0.3, up: 0, time: 0.78, twist: slew } : { mode: 'tip', dir, v: 1.1 * heavy, up: 0, time: 0.55, twist: slew };
  if (part === PART.ARM || (part === PART.TORSO && rnd() < 0.3)) return { mode: 'spin', dir, v: 0.8 * heavy, up: 0, time: 0.7, twist: (side || (slew > 0 ? 1 : -1)) * -Math.sign(f || 1) * 1.7 };
  if (part === PART.LEG) return { mode: 'drop', dir: [1, slew], v: 0.3, up: 0, time: 0.72, twist: slew };
  return { mode: rnd() < 0.45 ? 'drop' : 'tip', dir, v: 1.0 * heavy, up: 0, time: 0.62, twist: slew };
}
const smooth = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
// bent knees only straighten when the body is almost down; sooner, and it would seem to stand up again
export const unbend = tilt => smooth((tilt - 0.5) / 0.5);
/* where the falling body is after t seconds: tilt 0 standing .. 1 flat (a little bounce at the end), knees 0..1, limp 0..1
   (muscles let go), twist 0..1 share of the turn about its own length, y: height of the feet above the ground while thrown */
export function fallAt(F, t) {
  const T = F.time, d = F.mode === 'drop' ? 0.24 : 0, u = Math.max(0, Math.min(1, (t - d) / (T - d))), after = t - T;
  const fly = F.up > 0 ? 2 * F.up / 9.8 : 0, y = t < fly ? F.up * t - 4.9 * t * t : 0, bounce = after > 0 && after < 0.22 ? Math.sin(after / 0.22 * Math.PI) * -0.035 : 0;
  const tilt = F.mode === 'blast' ? Math.sin(u * Math.PI / 2) : u * u, stretch = unbend(tilt);
  return { tilt: tilt + bounce, knees: F.mode === 'drop' ? smooth(t / 0.26) * (1 - 0.8 * stretch) : F.mode === 'trip' ? 0.6 * smooth(t / 0.15) * (1 - stretch) : 0.3 * smooth(t / 0.2) * (1 - 0.6 * stretch), limp: smooth(t / (F.mode === 'blast' ? 0.5 : 0.35)), twist: smooth(t / T), y };
}
export const SETTLED = 1.25; // seconds after which a body lies still and needs no more posing

// ---------- triggers ----------
/* remembers a press for a moment: one that comes just before the gun is ready again still fires, instead of being swallowed */
export const HOLD = 0.28;
export class Trigger {
  constructor() { this.down = false; this.q = 0; }
  press() { this.down = true; this.q = HOLD; } release() { this.down = false; } reset() { this.down = false; this.q = 0; }
  update(dt, auto, shoot) { if (this.q > 0 || (this.down && auto)) { if (shoot()) this.q = 0; } if (this.q > 0) this.q -= dt; }
}

/* thumbs on glass: how much slower the crosshair turns (1: not at all) when it passes a target. ang: angle to the target's
   middle, dist: metres. Only the turning slows down; the crosshair is never moved by itself. */
export function aimSlow(ang, dist) { const r = Math.min(0.12, 0.022 + 0.42 / Math.max(3, dist)); return ang > r * 1.8 ? 1 : 0.5 + 0.5 * smooth((ang / r - 0.7) / 1.1); }
