import { describe, it, expect } from 'vitest';
import { PART, MULT, KNEEL, Body, Trigger, HOLD, rayCapsule, hitPart, fallOf, fallAt, SETTLED, aimSlow } from '../../src/combat.js';

const dir = (a, b) => { const d = { x: b[0] - a.x, y: b[1] - a.y, z: b[2] - a.z }, l = Math.hypot(d.x, d.y, d.z); return { x: d.x / l, y: d.y / l, z: d.z / l }; };
// a walker at the origin facing +z with its arms stretched out towards the shooter, who stands 5 m in front
const BONES = { Hips: [0, 0.95, 0], Neck: [0, 1.48, 0.1], LeftUpLeg: [0.1, 0.9, 0], LeftLeg: [0.11, 0.48, 0.05], LeftFoot: [0.11, 0.08, 0], RightUpLeg: [-0.1, 0.9, 0], RightLeg: [-0.11, 0.48, 0.05], RightFoot: [-0.11, 0.08, 0],
  LeftArm: [0.18, 1.42, 0.1], LeftForeArm: [0.2, 1.4, 0.38], LeftHand: [0.2, 1.38, 0.64], RightArm: [-0.18, 1.42, 0.1], RightForeArm: [-0.2, 1.4, 0.38], RightHand: [-0.2, 1.38, 0.64] };
const Z = { x: 0, z: 0, gy: 0, sc: 1, hx: 0, hy: 1.7, hz: 0.15 }, at = n => BONES[n], eye = { x: 0, y: 1.7, z: 5 }, shoot = (p, o = eye, a = at) => hitPart(Z, a, o, dir(o, p), 100);

describe('which part a bullet hits', () => {
  it('finds the distance to a limb', () => {
    expect(rayCapsule({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, [-1, 0, 5], [1, 0, 5], 0.2)).toBeCloseTo(4.8, 5);
    expect(rayCapsule({ x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }, [-1, 0, 5], [1, 0, 5], 0.2)).toBe(-1);
    expect(rayCapsule({ x: 0, y: 0, z: 9 }, { x: 0, y: 0, z: 1 }, [-1, 0, 5], [1, 0, 5], 0.2)).toBe(-1); // behind
  });
  it('tells head, chest, arm and leg apart', () => {
    expect(shoot([0, 1.72, 0.15]).part).toBe(PART.HEAD); expect(shoot([0, 1.2, 0]).part).toBe(PART.TORSO);
    expect(shoot([0.11, 0.4, 0])).toMatchObject({ part: PART.LEG, side: 1 }); expect(shoot([-0.11, 0.4, 0])).toMatchObject({ part: PART.LEG, side: -1 });
    expect(shoot([0.55, 1.4, 0], { x: 1.4, y: 1.4, z: 4 }, n => (n === 'LeftHand' ? [0.55, 1.4, 0] : at(n))).part).toBe(PART.ARM);
  });
  it('a head shot through the raised hands stays a head shot', () => { const o = { x: 0, y: 1.2, z: 3 }, up = n => (/Hand/.test(n) ? [0, 1.5, 0.9] : at(n)); expect(shoot([0, 1.7, 0.15], o, up).part).toBe(PART.HEAD); });
  it('never lets through what the old cylinder caught', () => {
    for (let x = -0.28; x <= 0.28; x += 0.04) for (let y = 0.05; y < 1.45; y += 0.07) expect(shoot([x, y, 0]), `${x} ${y}`).toBeTruthy();
    expect(shoot([0, 1.2, 0], eye, () => null).part).toBe(PART.TORSO); expect(shoot([0, 0.4, 0], eye, () => null).part).toBe(PART.LEG); // no pose this frame
    expect(shoot([0.9, 1.2, 0])).toBeNull(); expect(hitPart(Z, at, eye, dir(eye, [0, 1.2, 0]), 3)).toBeNull(); // past it; a wall in between
  });
  it('one round to the head kills a walker, even the weakest roll of the rifle', () => { expect(34 * MULT[PART.HEAD] * 0.9).toBeGreaterThan(100); expect(34 * MULT[PART.HEAD] * 1.1).toBeLessThan(480); expect(34 * MULT[PART.TORSO] * 1.1 * 2).toBeLessThan(100); });
});

describe('reactions', () => {
  const run = (b, s) => { let top = 0; for (let t = 0; t < s; t += 1 / 60) { b.update(1 / 60); top = Math.max(top, Math.abs(b.pitch.x)); } return top; };
  it('a hit pushes the chest back and it comes to rest again', () => { const b = new Body('walk'); b.hit(PART.TORSO, 0, -1, 0, 0, 1, 0); b.update(0.05); expect(b.pitch.x).toBeLessThan(-0.05); const top = run(b, 2); expect(top).toBeGreaterThan(0.12); expect(top).toBeLessThan(0.7); expect(Math.abs(b.pitch.x)).toBeLessThan(0.01); expect(b.pace).toBe(1); });
  it('is the same at 20 and at 120 frames a second', () => { const go = f => { const b = new Body('walk'); b.hit(PART.HEAD, 0, -1, 0, 0.05, 1, 0); let m = 0; for (let i = 0; i < f; i++) { b.update(1 / f); m = Math.max(m, Math.abs(b.nod.x)); } return m; }; expect(Math.abs(go(20) - go(120))).toBeLessThan(0.12); });
  it('stays in bounds under automatic fire', () => { const b = new Body('walk'); for (let i = 0; i < 40; i++) { b.hit(PART.TORSO, 0, -1, 0, 0.2, 1, 0); for (let k = 0; k < 5; k++) b.update(1 / 60); expect(Math.abs(b.pitch.x)).toBeLessThan(0.75); expect(Math.abs(b.yaw.x)).toBeLessThan(0.9); } });
  it('two rounds to the legs bring a walker to its knee; it gets up again and limps', () => {
    const b = new Body('walk'), d = 34 * MULT[PART.LEG]; expect(b.hit(PART.LEG, 1, -1, 0, 0, 1, d)).toBe(false); expect(b.down).toBe(false); expect(b.hit(PART.LEG, 1, -1, 0, 0, 1, d)).toBe(true); run(b, 0.5); expect(b.kneel).toBe(1); expect(b.pace).toBe(0); expect(b.side).toBe(1);
    run(b, KNEEL.time + KNEEL.out + 0.4); expect(b.kneel).toBe(0); expect(b.pace).toBeCloseTo(KNEEL.limp); });
  it('a brute takes far more', () => { const b = new Body('brute'); let n = 0; while (!b.hit(PART.LEG, 1, -1, 0, 0, 1, 25) && n < 50) n++; expect(n).toBeGreaterThanOrEqual(6); });
});

describe('falling', () => {
  const kinds = []; for (const w of [0, 1, 2, 3]) for (const part of [0, 1, 2, 3]) for (const type of ['walk', 'run', 'brute']) for (const f of [-1, 1]) for (const kneeling of [false, true]) for (const q of [0.1, 0.5, 0.9]) kinds.push(fallOf({ w, part, side: 1, dist: 4, f, l: 0.2, type, speed: type === 'run' ? 4 : 1, kneeling, rnd: () => q }));
  it('always ends flat, at rest, before it stops being posed', () => { for (const F of kinds) { const e = fallAt(F, SETTLED); expect(e.tilt).toBeCloseTo(1, 5); expect(e.y).toBe(0); expect(e.limp).toBe(1); expect(e.twist).toBe(1); expect(e.knees).toBeLessThan(0.25); expect(fallAt(F, 0).tilt).toBe(0); } });
  it('hips never rise again on the way down', () => { for (const F of kinds) { if (F.up > 0) continue; let last = 9; for (let t = 0; t < SETTLED; t += 0.01) { const e = fallAt(F, t), h = Math.cos(e.tilt * Math.PI / 2) * (0.95 - 0.47 * e.knees); expect(h, F.mode + ' ' + t.toFixed(2)).toBeLessThan(last + 0.05); last = Math.min(last, h); } } });
  it('goes the way of the shot; a close shotgun throws, a distant one does not', () => {
    expect(fallOf({ w: 1, part: 1, dist: 2, f: -1, l: 0 })).toMatchObject({ mode: 'blast' }); expect(fallOf({ w: 1, part: 1, dist: 2, f: -1, l: 0 }).dir[0]).toBeLessThan(-0.9); expect(fallOf({ w: 1, part: 1, dist: 2, f: 1, l: 0 }).dir[0]).toBeGreaterThan(0.9);
    expect(fallOf({ w: 1, part: 1, dist: 20, f: -1, l: 0 }).mode).not.toBe('blast'); expect(fallOf({ w: 1, part: 1, dist: 2, type: 'brute' }).v).toBeLessThan(3); expect(fallOf({ w: 0, part: 1, type: 'run', speed: 4 }).mode).toBe('trip');
  });
});

describe('trigger', () => {
  const sim = (early, auto = false) => { const t = new Trigger(); let ready = early, n = 0; t.press(); t.release(); for (let s = 0; s < 1; s += 0.01) { ready -= 0.01; t.update(0.01, auto, () => { if (ready > 0) return false; n++; ready = 0.5; return true; }); } return n; };
  it('a press just before the gun is ready still fires, once', () => { for (const e of [0, 0.05, 0.1, 0.2]) expect(sim(e), 'early by ' + e).toBe(1); expect(sim(HOLD + 0.1)).toBe(0); });
  it('holding fires an automatic again and again, a semi-automatic once', () => { const go = auto => { const t = new Trigger(); let n = 0; t.press(); for (let i = 0; i < 100; i++) t.update(0.01, auto, () => { n++; return true; }); return n; }; expect(go(true)).toBe(100); expect(go(false)).toBe(1); });
});

it('the crosshair turns slower over a target and at full speed elsewhere', () => { expect(aimSlow(0, 10)).toBeCloseTo(0.5); expect(aimSlow(0.5, 10)).toBe(1); expect(aimSlow(0.06, 4)).toBeLessThan(aimSlow(0.06, 30)); let last = 0; for (let a = 0; a < 0.3; a += 0.005) { const k = aimSlow(a, 12); expect(k).toBeGreaterThanOrEqual(last - 1e-9); last = k; } });
