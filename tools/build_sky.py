#!/usr/bin/env python3
"""Photographed dusk sky -> dist/tex/sky.webp (the upper half, turned so that its sun sits where the game's sun is).

usage: python3 -I tools/build_sky.py <belfast_sunset_puresky_4k.hdr> dist/tex     (needs numpy and Pillow)

Source: Poly Haven "Belfast Sunset (Pure Sky)", CC0. The picture is mirrored left to right, so its cloud deck lies over
the north end of Yonge Street; columns run clockwise from north, rows from 90 degrees down to -3 degrees.
Encoding: byte = 255 * (radiance * SCALE / MAX) ^ (1 / GAMMA); src/fx.js photoSky() decodes it with the same numbers.
Prints the colour of the horizon for the fog in src/main.js."""
import sys
import numpy as np
from PIL import Image

SUN_AZ, SCALE, MAX, GAMMA, LOW = 240.0, 0.28, 2.5, 2.2, -3.0


def read_hdr(path):
    d = open(path, 'rb').read(); i = d.index(b'\n\n') + 2; j = d.index(b'\n', i); s = d[i:j].split(); h, w = int(s[1]), int(s[3]); p = j + 1
    out = np.empty((h, w, 4), np.uint8)
    for y in range(h):
        assert d[p] == 2 and d[p + 1] == 2, 'only run-length encoded files'
        p += 4
        for c in range(4):
            row, x = bytearray(), 0
            while x < w:
                n = d[p]; p += 1
                if n > 128: n -= 128; row += d[p:p + 1] * n; p += 1
                else: row += d[p:p + n]; p += n
                x += n
            out[y, :, c] = np.frombuffer(bytes(row), np.uint8)
    f = np.ldexp(1.0, out[..., 3].astype(int) - 136); return (out[..., :3] * f[..., None]).astype(np.float32)


a = read_hdr(sys.argv[1])[:, ::-1]; H, W = a.shape[:2]
lum = a @ np.float32([0.2126, 0.7152, 0.0722]); band = np.minimum(lum[int(H * 0.40):H // 2], 20).sum(0)
k = W // 24; ring = np.concatenate([band[-k:], band, band[:k]]); glow = np.convolve(ring, np.ones(2 * k + 1), 'valid')  # middle of the bright part of the horizon
sun = int(np.argmax(glow)); a = np.roll(a, int(round(SUN_AZ / 360 * W)) - sun, 1) * SCALE
rows = int(round((90 - LOW) / 180 * H)); a = a[:rows]
v = np.clip(a / MAX, 0, 1) ** (1 / GAMMA); v = v * 255 + np.random.default_rng(1).uniform(-0.5, 0.5, v.shape)
Image.fromarray(np.clip(np.round(v), 0, 255).astype(np.uint8)).save(sys.argv[2] + '/sky.webp', quality=95, method=6)
el = lambda e: int((90 - e) / 180 * H)
print('sun column', sun, 'size', W, rows)
for az in range(0, 360, 30):
    c = int(az / 360 * W); s = a.take(range(c - 80, c + 80), axis=1, mode='wrap'); print(az, 'el 2-6', s[el(6):el(2)].mean((0, 1)).round(3), 'el 25', s[el(28):el(22)].mean((0, 1)).round(3), 'el 60', s[el(65):el(55)].mean((0, 1)).round(3))
