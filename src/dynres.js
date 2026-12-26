// Dynamic resolution (as Saltline does): the pixel ratio steps down when frames run long and back up when there is room.
// Two rules keep the picture steady: a step down that does not help is undone and not tried again for a while (the browser
// caps the frame rate, or something other than pixels is the limit), and after one that did help it stays down for half a minute.
export class DynRes {
  constructor() { this.acc = 0; this.n = 0; this.good = 0; this.hold = 0; this.calm = 0; this.wait = 15000; this.from = 0; this.before = 0; }
  // ms: length of this frame; cur, low, top: pixel ratios. Returns the ratio to use from now on.
  step(ms, now, cur, low, top) {
    this.acc += ms; this.n++; if (this.acc < 800) return cur; const avg = this.acc / this.n; this.acc = this.n = 0; let next = cur;
    if (this.from && avg > this.before * 0.93) { next = Math.min(top, this.from); this.from = 0; this.wait = Math.min(480000, this.wait * 2); this.hold = now + this.wait; } // no gain
    else if (avg > 19.5) { this.good = 0; this.from = 0; if (now > this.hold && cur > low + 0.01) { this.before = avg; this.from = cur; next = Math.max(low, cur * Math.max(0.75, Math.sqrt(16 / avg))); this.calm = now + 30000; } }
    else { this.from = 0; if (avg < 17.8 && ++this.good >= 4 && now > this.hold && now > this.calm && cur < top) { next = Math.min(top, cur * 1.12); this.good = 0; } }
    return Math.abs(next - cur) / cur > 0.03 ? next : cur;
  }
}
