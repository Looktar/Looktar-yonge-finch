#!/usr/bin/env python3
"""Measured building heights, rooftop plant and sloped roofs from the national 1 m lidar -> src/data_h.js,
and tree positions / heights / crown sizes -> src/data_tl.js.

Source: NRCan HRDEM, project TRCA-GTA 2023 (DSM and DTM, 1 m), Open Government Licence - Canada.
Needs network plus rasterio, shapely, scipy (dev machine only; the two output files are committed):
    node tools/dump_buildings.mjs /tmp/b.json && python3 tools/build_lidar.py /tmp/b.json [cache.npz]
"""
import json, math, os, sys
import numpy as np
import rasterio
from rasterio.features import rasterize
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import from_bounds
from scipy import ndimage as nd
from shapely.geometry import MultiPoint, Point, Polygon
from shapely.ops import unary_union

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
BASE = 'https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-lidar/TRCA-GTA_2023-1m-'
LAT0, LON0 = 43.78060, -79.41550
K = 111320 * math.cos(math.radians(LAT0))
R, CZ = 620, 60  # half size of the sampled square, centre z (game metres)
X0, Z0, N = -R, CZ - R, 2 * R
T = Affine(1, 0, X0, 0, 1, Z0)


def grids(cache):
    if cache and os.path.exists(cache):
        d = np.load(cache)
        return d['dsm'], d['dtm']
    os.environ['GDAL_DISABLE_READDIR_ON_OPEN'] = 'EMPTY_DIR'
    dst = Affine(1 / K, 0, LON0 + X0 / K, 0, -1 / 111320, LAT0 - Z0 / 111320)
    out = []
    for kind in ('dsm', 'dtm'):
        with rasterio.open('/vsicurl/' + BASE + kind + '.tif') as s:
            b = transform_bounds('EPSG:4326', s.crs, LON0 + X0 / K - .001, LAT0 - (Z0 + N) / 111320 - .001, LON0 + (X0 + N) / K + .001, LAT0 - Z0 / 111320 + .001)
            w = from_bounds(*b, s.transform).round_offsets().round_lengths()
            a = s.read(1, window=w, boundless=True, fill_value=s.nodata).astype('f4')
            a[a == s.nodata] = np.nan
            g = np.full((N, N), np.nan, 'f4')
            reproject(a, g, src_transform=s.window_transform(w), src_crs=s.crs, dst_transform=dst, dst_crs='EPSG:4326', src_nodata=np.nan, dst_nodata=np.nan, resampling=Resampling.nearest)
            out.append(g)
    if cache:
        np.savez_compressed(cache, dsm=out[0], dtm=out[1])
    return out


def mask(poly):
    return rasterize([(poly, 1)], (N, N), transform=T).astype(bool) if not poly.is_empty else np.zeros((N, N), bool)


def main():
    B = json.load(open(sys.argv[1]))
    dsm, dtm = grids(sys.argv[2] if len(sys.argv) > 2 else None)
    h = np.nan_to_num(dsm - dtm)
    P = {b['id']: Polygon(b['p']).buffer(0) for b in B}
    by = {b['id']: b for b in B}
    lines, stats, newH = [], [], {}
    # parts standing on another part: cut them out of the part below, or the podium gets the height of its towers
    kids = {}
    for b in B:
        if b['mh'] > 2:
            for o in B:
                if o['id'] != b['id'] and o['mh'] < b['mh'] and o['H'] >= b['mh'] - 6 and P[o['id']].contains(Point(b['c'])):
                    kids.setdefault(o['id'], []).append(b['id'])
    order = sorted(B, key=lambda b: b['mh'])
    for b in order:
        i = b['id']
        poly = P[i]
        if b['house'] or poly.is_empty or b['A'] < 40:
            continue
        cut = poly.difference(unary_union([P[k] for k in kids.get(i, [])])) if i in kids else poly
        E = cut.buffer(-1.5)
        E = E if E.area > 14 else cut.buffer(-0.5)
        m = mask(E)
        v = h[m]
        if len(v) < 10:
            continue
        top = np.percentile(v, 98)
        if top < 3 and b['H'] > 8:
            continue  # built after the 2023 survey: keep the city's figure
        hi = v[v > .55 * top]
        frac = len(hi) / len(v)
        if frac >= .5:
            H = float(np.median(hi))
        else:
            H = float(np.median(v[v <= .55 * top]))  # podium: the tall cells belong to the tower beside it
        if b['H'] < 14 and H < 14:
            H = float(np.percentile(v, 45))
        if H < 2.4 or (b['t'] == 'tr' and abs(H - b['H']) > 3):
            continue
        mh = None
        if b['mh'] > 14:
            under = [o for o, ks in kids.items() if i in ks and o in newH]
            if under:
                mh = max(newH[o] for o in under) - .4
                H = max(H, mh + 2.6)
        # sloped glass crown: a clean steep plane
        crown = ''
        if H > 30 and frac > .8:
            r, c = np.where(m)
            x, z = c + X0 + .5, r + Z0 + .5
            k = v > .6 * top
            A = np.c_[x[k] - b['c'][0], z[k] - b['c'][1], np.ones(k.sum())]
            s, *_ = np.linalg.lstsq(A, v[k], rcond=None)
            res = (v[k] - A @ s).std()
            g = math.hypot(s[0], s[1])
            if g > .9 and res < 1.6:
                q = [(p[0] - b['c'][0]) * s[0] + (p[1] - b['c'][1]) * s[1] + s[2] for p in b['p']]
                H = max(q)
                crown = '%.1f,%d' % (max(q) - min(q), round(math.degrees(math.atan2(-s[0], s[1])) % 360))
        # rooftop plant: connected cells clearly above the main roof
        mech = []
        if H > 22 and not crown:
            up = mask(cut.buffer(-1)) & (h > H + 2.2)
            lab, n = nd.label(nd.binary_opening(up, iterations=1))
            for q in sorted(range(1, n + 1), key=lambda q: -(lab == q).sum())[:3]:
                r, c = np.where(lab == q)
                if len(r) < 14:
                    continue
                rect = MultiPoint([(x + X0 + .5, z + Z0 + .5) for x, z in zip(c, r)]).minimum_rotated_rectangle.buffer(.4, join_style=2).intersection(cut)
                rect = rect.minimum_rotated_rectangle if not rect.is_empty else rect
                if rect.geom_type != 'Polygon' or rect.area < 12:
                    continue
                mh2 = float(np.median(h[lab == q])) - H
                mech.append('%.1f,' % min(9, mh2) + ','.join('%.1f' % t for p in list(rect.exterior.coords)[:4] for t in p))
        newH[i] = H
        if b['H'] > 14 or H > 14:
            stats.append((b['H'] - H, i))
        lines.append('%d:%.1f:%s:%s:%s' % (i, H, '' if mh is None else '%.1f' % mh, crown, '/'.join(mech)))
    d = np.array([abs(s[0]) for s in stats])
    print('buildings', len(lines), 'towers', len(d), 'mean |old - lidar| %.1f m' % d.mean(), '> 5 m:', int((d > 5).sum()), '> 10 m:', int((d > 10).sum()))
    open(os.path.join(ROOT, 'src/data_h.js'), 'w').write(
        '// Generated by tools/build_lidar.py from NRCan HRDEM lidar (TRCA-GTA 2023, 1 m). Contains information licensed\n'
        '// under the Open Government Licence - Canada. id:roof height:base of a raised part:crown drop,down-slope bearing:plant h,x,z x4 /...\n'
        "export const LH = '" + ';'.join(lines) + "';\n")

    # trees: local maxima of the canopy outside buildings, wires and poles
    allb = mask(unary_union([p.buffer(1.6) for p in P.values()]))
    ch = np.where(allb, 0, h)
    ch = nd.median_filter(ch, 3)
    ch[ch > 24] = 0
    sm = nd.gaussian_filter(ch, 1.1)
    pk = (sm == nd.maximum_filter(sm, size=7)) & (ch > 4)
    rr, cc = np.where(pk)
    trees = []
    for r, c in zip(rr, cc):
        x, z = c + X0 + .5, r + Z0 + .5
        if math.hypot(x, z - 60) > 520:
            continue
        H = float(ch[r, c])
        rad = 1
        while rad < 8:
            a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
            q = [ch[min(N - 1, max(0, int(r + rad * math.sin(t)))), min(N - 1, max(0, int(c + rad * math.cos(t))))] for t in a]
            if np.mean(np.array(q) > .45 * H) < .6:
                break
            rad += .5
        if rad < 1.5:
            continue  # lamp posts, signs, wires
        trees.append((x, z, H, rad))
    print('trees', len(trees))
    trees.sort(key=lambda t: math.hypot(t[0], t[1] - 60))
    enc, px, pz = [], 0, 0
    for x, z, H, rad in trees:
        ix, iz = round(x), round(z)
        enc.append('%d,%d,%d,%d' % (ix - px, iz - pz, round(H), round(rad * 2)))
        px, pz = ix, iz
    open(os.path.join(ROOT, 'src/data_tl.js'), 'w').write(
        '// Generated by tools/build_lidar.py: tree crowns seen by the 2023 lidar (Open Government Licence - Canada).\n'
        '// dx,dz (delta coded, m), height m, crown radius x2\n'
        "export const TL = '" + ';'.join(enc) + "';\n")


main()
