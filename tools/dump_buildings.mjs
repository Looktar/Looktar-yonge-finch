// Dumps the parsed footprints for tools/build_lidar.py:  node tools/dump_buildings.mjs out.json
import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'yf-')), 'b.mjs');
await esbuild.build({ entryPoints: ['src/buildings.js'], bundle: true, platform: 'node', format: 'esm', outfile: tmp, logLevel: 'error' });
const { parseBuildings } = await import(pathToFileURL(tmp));
fs.writeFileSync(process.argv[2], JSON.stringify(parseBuildings({ lidar: false }).map(b => ({ id: b.id, t: b.t, H: b.H, house: b.house, mh: b.mh, lv: b.lv, part: b.part, p: b.p, c: b.c, A: b.A }))));
