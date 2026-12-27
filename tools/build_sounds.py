#!/usr/bin/env python3
"""Real recordings -> dist/snd/fx.mp3 (one file, all sounds) + src/data_snd.js (where each one is).

Source: the USC Sound Effects Library / Sunset Editorial collection on archive.org (CC0 1.0), see CREDITS.md. The raw files
(130 MB) are not in the repository:  python3 tools/build_sounds.py <folder> --fetch   downloads them, without --fetch it
only builds. Needs numpy and ffmpeg.

The library was recorded on tape and film: honest bodies and tails, but nothing above 6 kHz and little below 100 Hz. So a
gunshot is four layers: a synthetic crack (the first 12 ms), the recorded body, a synthetic thump underneath, and a recorded tail.
"""
import json, os, re, subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np

SR = 44100
G, B, C, F, M = 'SSE_Library_GUNS', 'SSE_Library_BULLETS', 'SSE_Library_CREATURES', 'SSE_Library_FIGHT', 'SSE_Library_METAL'
SRC = {  # key: (archive.org item, part of the file name)
    'rifle_sharp': (G, 'Very sharp small rifle'), 'rifle_shots': (G, 'GUNRif_Rifle shots_CS'), 'rifle_reverb': (G, 'GUNRif_Rifle shots with reverb_CS'),
    'sg_r48': ('Red_Library_Guns_Misc', 'R11-48'), 'sg_big': (G, 'Gun Shot; very big'), 'ps_ext': (G, 'Exterior pistol shot_CS'), 'ps_gold': ('GOLD_TAPE_35_Gun_Shots', 'G35-02'),
    'mech_clip': (G, 'Loading a clip into'), 'mech_cock': (G, 'Cocking a rifle; indoors'), 'mech_shell': (G, 'Loading shotgun'), 'mech_slide': (G, 'Slide breech pistol'),
    'ric_rifle': (B, 'Rifle ricochets'), 'gallery_metal': (B, 'hitting metal targets'), 'metal_foley': (M, 'Metal hits against metal; foley'),
    'punch_box': ('Red_Library_Fights', 'R15-03'), 'punch_big': ('Red_Library_Fights', 'R19-27'), 'punch_face': (F, 'Fist crack; face punch'), 'pipe_head': (F, 'Thumps on the head with steel pipe'),
    'debris_hit': ('Red_Library_Fights', 'R15-18'), 'fall_muf': ('Red_Library_Fights', 'R15-19'), 'glass_small': ('SSE_Library_GLASS', 'GLASCrsh_Small glass breaks'), 'rocks': ('SSE_Library_DIRT_SAND', 'Falling rock'),
    'growl_wolf': (C, 'Werewolf growls; grunts'), 'growl_cat': (C, 'Deep throated growls of a big cat'), 'growl_half': (C, 'Half grown monster'), 'growl_beast': (C, 'Mythical beast groans and screams_CS'),
}
rng = np.random.default_rng(5)


def fetch(folder):
    ua = {'User-Agent': 'yf-game-build/1.0'}; get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=ua), timeout=120).read(); os.makedirs(folder, exist_ok=True)
    names = {i: [f['name'] for f in json.loads(get('https://archive.org/metadata/' + i))['files'] if f['name'].lower().endswith('.wav')] for i in {v[0] for v in SRC.values()}}
    def one(kv):
        k, (item, part) = kv; o = os.path.join(folder, k + '.wav')
        if not os.path.exists(o): n = min((n for n in names[item] if part.lower() in n.lower()), key=len); open(o, 'wb').write(get(f'https://archive.org/download/{item}/{urllib.parse.quote(n)}'))
        return k
    with ThreadPoolExecutor(5) as ex:
        for k in ex.map(one, SRC.items()): print('have', k)


def load(folder, k): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', os.path.join(folder, k + '.wav'), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(np.float64)


def filt(x, lo=0, hi=0):  # smooth band edges in the spectrum
    X = np.fft.rfft(x, len(x) * 2); f = np.fft.rfftfreq(len(x) * 2, 1 / SR); H = np.ones_like(f)
    if lo: H *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: H *= 1 / (1 + (f / hi) ** 4)
    return np.fft.irfft(X * H)[:len(x)]


def cut(x, t, dur, fade=0.4, pre=0.0015):  # from the attack nearest to t: the steepest 2 ms within -60 .. +140 ms
    a = max(0, int((t - 0.06) * SR)); w = x[a:a + int(0.2 * SR)]; n = 88; e = np.sqrt(np.convolve(w ** 2, np.ones(n) / n, 'same') + 1e-12); d = e[n:] - e[:-n]
    first = np.argmax(d > 0.6 * d.max()); i = max(0, a + first + n // 2 - int(pre * SR)); s = x[i:i + int(dur * SR)].copy(); k = int(pre * SR); s[:k] *= np.linspace(0, 1, k)
    m = int(len(s) * fade); s[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2; return s / (abs(s).max() + 1e-9)


def rate(x, r): return np.interp(np.arange(0, len(x) - 1, r), np.arange(len(x)), x)
def decay(n, t): return np.exp(-np.arange(n) / SR / t)
def crack(ms=12, tone=7000, lo=1800): n = int(0.06 * SR); x = filt(rng.standard_normal(n), lo, tone * 1.7) * decay(n, ms / 1000); x[:20] *= np.linspace(0, 1, 20); return x / abs(x).max()
def thump(f0, f1, t, dur=0.35): n = int(dur * SR); f = f1 + (f0 - f1) * decay(n, t * 0.35); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * decay(n, t); x[:60] *= np.linspace(0, 1, 60); return x
def wet(ms=45, lo=300, hi=2600):  # soft matter: noise broken into a few lumps
    n = int(0.16 * SR); x = filt(rng.standard_normal(n), lo, hi) * decay(n, ms / 1000); lump = np.interp(np.arange(n), np.linspace(0, n, 14), rng.uniform(0.15, 1, 14)); x *= lump; x[:80] *= np.linspace(0, 1, 80); return x / abs(x).max()


def mix(*parts, drive=1.0, peak=0.9):  # parts: (gain, samples[, start in s]); soft clipping glues the layers together
    n = max(len(p[1]) + int((p[2] if len(p) > 2 else 0) * SR) for p in parts); o = np.zeros(n)
    for p in parts: a = int((p[2] if len(p) > 2 else 0) * SR); o[a:a + len(p[1])] += p[0] * p[1]
    o = np.tanh(o * drive); m = min(len(o), int(0.03 * SR)); o[-m:] *= np.linspace(1, 0, m); return o / abs(o).max() * peak


def build(folder):
    S = {k: load(folder, k) for k in SRC}; O = {}
    # --- guns: crack + body + thump + tail ---
    body = [cut(S['rifle_sharp'], .02, .34), cut(S['rifle_sharp'], 2.07, .34), cut(S['rifle_shots'], .04, .34)]
    tail = filt(cut(S['rifle_reverb'], 4.21, .9, .8), 250, 3500)
    for i in range(4): O[f'rifle{i}'] = mix((.95, crack(9 + i, 6500 + 500 * i)), (1.15, rate(body[i % 3], [1.0, 1.04, .97, .95][i])), (.75, thump(150, 58, .06)), (.34, tail, .02), drive=1.9)
    sb, sl = cut(S['sg_r48'], .24, .7), filt(cut(S['sg_big'], .03, .8), 0, 420)
    for i in range(2): O[f'shotgun{i}'] = mix((.8, crack(16, 5200)), (1.1, rate(sb, 1 - .05 * i)), (.8, sl), (1.0, thump(120, 42, .12, .5)), (.4, rate(tail, .86), .03), drive=2.2, peak=.96)
    pb = [cut(S['ps_ext'], .01, .3), cut(S['ps_gold'], 3.87, .3), cut(S['ps_gold'], 4.57, .3)]
    for i in range(3): O[f'pistol{i}'] = mix((1.0, crack(7, 8000)), (.95, rate(pb[i], 1.06)), (.6, thump(190, 75, .045)), (.26, tail, .02), drive=1.7, peak=.86)
    # --- hits on a zombie ---
    for i, t in enumerate([1.12, 1.68, 2.26, 3.86]): O[f'flesh{i}'] = mix((1, cut(S['punch_box'], t, .2)), (.5, wet(40)), (.35, crack(4, 3500, 900)), drive=1.5, peak=.8)
    for i, t in enumerate([2.15, 3.51, 4.89]): O[f'head{i}'] = mix((.9, rate(cut(S['pipe_head'], t, .2), .9)), (.75, wet(60, 500, 4200), .004), (.6, crack(6, 7000)), (.4, thump(210, 90, .04)), drive=1.7, peak=.9)
    O['kill'] = mix((1, cut(S['punch_big'], 5.52, .32)), (.6, thump(130, 48, .1)), (.55, wet(70), .012), (.3, crack(5, 6000)), drive=1.8)
    O['headkill'] = mix((1, cut(S['punch_face'], .04, .3)), (.8, rate(cut(S['pipe_head'], 4.89, .24), .78)), (1.0, wet(95, 350, 4500), .008), (.7, crack(8, 8000)), (.7, thump(160, 46, .11)), drive=2.0, peak=.96)
    for i, t in enumerate([2.59, 6.2]): O[f'fall{i}'] = mix((1, cut(S['fall_muf'], t, .42)), (.5, thump(85, 45, .08)), drive=1.4, peak=.8)
    O['bash'] = mix((.8, cut(S['punch_big'], .79, .3)), (.6, rate(cut(S['pipe_head'], .51, .2), .72)), (.5, thump(110, 50, .08)), drive=1.7)
    n = int(.24 * SR); O['swing'] = filt(rng.standard_normal(n), 300, 1500) * np.sin(np.linspace(0, np.pi, n)) ** 3; O['swing'] *= .5 / abs(O['swing']).max()
    # --- bullets on things ---
    for i, t in enumerate([.24, 2.25, 3.56]): O[f'stone{i}'] = mix((1, cut(S['debris_hit'], t, .34, .6)), (.6, crack(5, 6000)), drive=1.4, peak=.75)
    for i, (k, t) in enumerate([('metal_foley', .57), ('metal_foley', 5.14), ('gallery_metal', 2.84)]): O[f'metal{i}'] = mix((1, cut(S[k], t, .4, .7)), (.4, crack(4, 8000)), (.35, thump(180, 110, .03)), drive=1.3, peak=.75)
    for i, t in enumerate([.12, 1.5, 2.44]): O[f'glass{i}'] = mix((1, cut(S['glass_small'], t, .55 if i == 0 else .3, .6)), (.45, crack(5, 9500, 3000)), drive=1.3, peak=.75)
    for i, t in enumerate([3.43, 5.93]): O[f'dirt{i}'] = mix((.5, cut(S['rocks'], t, .24, .7)), (.8, wet(35, 120, 900)), (.6, thump(120, 60, .04)), drive=1.3, peak=.65)
    for i, t in enumerate([1.78, 5.19, 7.28]): O[f'ric{i}'] = cut(S['ric_rifle'], t, .7, .7) * .5
    # --- reloading ---
    O['magOut'] = mix((1, cut(S['mech_clip'], 1.38, .16)), (.2, thump(200, 120, .03)), peak=.5); O['magIn'] = mix((1, cut(S['mech_clip'], 4.58, .22)), (.45, thump(170, 100, .035)), drive=1.4, peak=.65)
    O['bolt'] = mix((.9, cut(S['mech_cock'], .36, .1)), (1, cut(S['mech_cock'], 1.12, .16), .085), drive=1.3, peak=.6); O['rack'] = mix((1, cut(S['mech_slide'], .23, .12)), (1, cut(S['mech_cock'], .61, .2), .09), drive=1.3, peak=.6)
    for i, t in enumerate([1.33, 1.98, 4.65]): O[f'shell{i}'] = mix((1, cut(S['mech_shell'], t, .18)), drive=1.2, peak=.5)
    # --- voices ---
    for name, parts, pk in VOICES:
        L = []
        for k, t, d, r, g in parts: x = S[k][int(t * SR):int((t + d) * SR)].copy(); m, f = int(.05 * SR), int(len(x) * .4); x[:m] *= np.linspace(0, 1, m); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)) ** 2; x = filt(rate(x, r), 90, 4800); L.append((g, x / abs(x).max()))
        O[name] = mix(*L, drive=2.0, peak=pk)  # the drive adds overtones, so that a phone's speaker still carries the low growl
    return O


VOICES = [  # name, [(source, start, length, speed, level)], peak
    ('groan0', [('growl_beast', 2.2, 1.6, .85, .9), ('growl_cat', .7, 1.6, 1, .5)], .6), ('groan1', [('growl_wolf', 1.25, 1.0, .58, .8), ('growl_cat', 11.3, 1.5, .95, .6)], .6),
    ('groan2', [('growl_beast', 3.6, 1.5, .75, .9), ('growl_cat', 22.2, 1.6, 1.1, .5)], .6), ('groan3', [('growl_wolf', 22.95, 1.1, .52, .8), ('growl_cat', .9, 1.8, .85, .6)], .6),
    ('die0', [('growl_wolf', 22.95, 1.3, .8, 1), ('growl_cat', 11.3, 1.2, 1, .3)], .75), ('die1', [('growl_wolf', 1.25, 1.2, .72, 1), ('growl_beast', 4.0, 1.2, .9, .3)], .75), ('die2', [('growl_half', .35, .8, .55, .55), ('growl_beast', 2.2, 1.3, .9, .7)], .75),
]


def pack(O, root):
    gap, pos, out = int(.06 * SR), {}, [np.zeros(int(.1 * SR))]; out[0][int(.05 * SR):int(.05 * SR) + 3] = [.9, -.9, .9]; n = len(out[0])  # the click at 0.05 s tells the game how far the decoder shifted everything
    for k, x in O.items(): pos[k] = [round(n / SR, 4), round(len(x) / SR, 3)]; out += [x, np.zeros(gap)]; n += len(x) + gap
    raw = np.clip(np.concatenate(out), -1, 1).astype(np.float32).tobytes(); os.makedirs(root + '/dist/snd', exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '112k', root + '/dist/snd/fx.mp3'], input=raw, check=True)
    open(root + '/src/data_snd.js', 'w').write('// generated by tools/build_sounds.py: [start, length] in seconds inside dist/snd/fx.mp3; a click at MARK shows the decoder\'s delay\nexport const MARK = 0.05;\nexport const SND = ' + re.sub(r'"(\w+)":', r'\1:', json.dumps(pos, separators=(', ', ': '))) + ';\n')
    print(len(O), 'sounds', round(n / SR, 1), 's', os.path.getsize(root + '/dist/snd/fx.mp3') // 1024, 'KB')


if __name__ == '__main__':
    folder = sys.argv[1]
    if '--fetch' in sys.argv: fetch(folder)
    pack(build(folder), os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
