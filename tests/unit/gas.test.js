// The gas station (src/gas.js): on its real plot, printed faces fit their sheet, cars stand in the lanes and not in the pumps.
import { describe, it, expect } from 'vitest';
import { GAS, GAS_CARS, gasCar, gasWorld, onGasLot, packPrints } from '../../src/gas.js';
import { parseBuildings } from '../../src/buildings.js';

describe('gas station', () => {
  it('stands on its own asphalt: canopy corners and store are on the lot, Yonge Street is not', () => {
    for (const [x, z] of [[-9.1, -5.6], [9.1, -5.6], [9.1, 5.6], [-9.1, 5.6]]) expect(onGasLot(...gasWorld(x, z))).toBe(true);
    const b = parseBuildings().find(q => +q.id === 60); expect(onGasLot(...b.c)).toBe(true); expect(onGasLot(14, 176)).toBe(false);
  });
  it('the store faces the pumps', () => { const b = parseBuildings().find(q => +q.id === 60), a = b.p[3], q = b.p[0], mid = [(a[0] + q[0]) / 2, (a[1] + q[1]) / 2]; expect(Math.hypot(mid[0] - GAS.c[0], mid[1] - GAS.c[1])).toBeLessThan(Math.hypot(b.c[0] - GAS.c[0], b.c[1] - GAS.c[1])); });
  it('all printed faces fit the sheet without touching', () => {
    const { sheet, out } = packPrints(), L = Object.values(out); expect(L.length).toBeGreaterThan(15); for (const [x, y, w, h] of L) { expect(x + w).toBeLessThanOrEqual(sheet[0]); expect(y + h).toBeLessThanOrEqual(sheet[1]); }
    L.forEach((p, i) => L.slice(i + 1).forEach(q => expect(p[0] < q[0] + q[2] && q[0] < p[0] + p[2] && p[1] < q[1] + q[3] && q[1] < p[1] + p[3]).toBe(false)));
  });
  it('cars are on the lot and clear of the islands', () => { for (const c of GAS_CARS) { const w = gasCar(c); expect(onGasLot(w.x, w.z)).toBe(true); for (const z of [-2.6, 2.6]) if (Math.abs(c[0]) < 5.5) expect(Math.abs(c[1] - z)).toBeGreaterThan(0.62 + 0.95); } });
});
