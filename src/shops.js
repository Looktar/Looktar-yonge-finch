// The shops at the four corners of Yonge & Finch, unit by unit after the real street (Apple Look Around, 2026): real
// openings with lit rooms behind the glass, stacked signs, upper-floor windows, patios, the covered arcade on the
// north-east side. Shop names are made up (puns on what is there), see D-32.
// Every frontage is described in its own frame: x = metres from the viewer's left, y up, z out towards the street.
import * as THREE from 'three';
import { wearTexture } from './pbr.js';
import { SANS, SERIF, ROUND, SCRIPT, CLEAR, disc } from './signkit.js';
import { YONGE_FRONTS, YONGE_SIGNS, YONGE_EMIT, YONGE_COARSE } from './shops_yonge.js';

// ---- signs: [background, [[text, x 0..1, y 0..1, height 0..1, colour, font, max width 0..1]…], extra drawing] ----
export const SHOP_SIGNS = {
  drug: ['#c4161f', [['SHOPPERS', 0.36, 0.35, 0.46, '#fff', SANS, 0.68], ['DRUG SMART', 0.45, 0.76, 0.27, '#fff', SANS, 0.5]], (g, w, h) => { g.save(); g.translate(w * 0.86, h * 0.5); g.scale(0.85, 1); disc(g, 0, 0, h * 0.42, '#7fb6e6'); g.fillStyle = '#fff'; g.fillRect(-h * 0.07, -h * 0.26, h * 0.14, h * 0.52); g.fillRect(-h * 0.26, -h * 0.07, h * 0.52, h * 0.14); g.restore(); }],
  drug2: ['#b8141c', [['Health · Beauty · Post Office', 0.5, 0.52, 0.55, '#fff', SANS, 0.8]]],
  claw: [CLEAR, [['CLAW ME MAYBE', 0.5, 0.52, 0.84, '#5b1d7c', ROUND, 0.98]], null, '#ffffff'],
  clawbox: ['#0d0c10', [['PLAY · WIN', 0.5, 0.92, 0.09, '#ff7bd5', ROUND, 0.7]], (g, w, h) => { g.strokeStyle = '#e8e8f0'; g.lineWidth = w * 0.03; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h * 0.2); g.stroke(); for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, h * 0.2); g.lineTo(w / 2 + s * w * 0.2, h * 0.3); g.lineTo(w / 2 + s * w * 0.13, h * 0.42); g.stroke(); } disc(g, w / 2, h * 0.58, w * 0.24, '#b7d53a'); disc(g, w / 2, h * 0.47, w * 0.2, '#6d3aa0'); disc(g, w * 0.41, h * 0.6, w * 0.045, '#111'); disc(g, w * 0.59, h * 0.6, w * 0.045, '#111'); g.lineWidth = w * 0.012; g.strokeStyle = '#111'; g.beginPath(); g.arc(w / 2, h * 0.63, w * 0.07, 0.3, 2.8); g.stroke(); }],
  izakaya: ['#ece8dd', [['Hoshi Izakaya', 0.5, 0.42, 0.5, '#1a1512', SCRIPT, 0.8], ['星 居酒屋', 0.5, 0.82, 0.2, '#8a1c1c', SANS, 0.5]]],
  noreb: ['#3a0f10', [['Karaoke', 0.62, 0.28, 0.32, '#f3d9b0', SCRIPT, 0.6], ['영 노래방', 0.62, 0.68, 0.42, '#ffffff', SANS, 0.6]], (g, w, h) => { for (let i = 0; i < 9; i++) disc(g, w * (0.05 + 0.03 * i), h * (0.3 + 0.4 * ((i * 37 % 10) / 10)), h * 0.16, ['#d98a6a', '#8c2f3c', '#e8b48c'][i % 3]); }],
  noreb2: ['#7a1218', [['KARAOKE  YOUNG NOREBANG', 0.5, 0.54, 0.62, '#f3c9a8', SANS, 0.9]]],
  blade: ['#b3151c', [['노', 0.5, 0.13, 0.2, '#fff', SANS, 0.8], ['래', 0.5, 0.37, 0.2, '#fff', SANS, 0.8], ['방', 0.5, 0.61, 0.2, '#fff', SANS, 0.8], ['K', 0.5, 0.86, 0.18, '#ffd23f', SANS, 0.8]]],
  yk: [CLEAR, [['YK', 0.5, 0.55, 0.95, '#f2efe6', SANS, 0.95]]],
  acu: ['#1f8a58', [['Leaf Acupuncture', 0.56, 0.32, 0.42, '#fff', SANS, 0.8], ['& Beauty Clinic', 0.5, 0.76, 0.36, '#fff', SANS, 0.66]], (g, w, h) => { disc(g, w * 0.07, h * 0.5, h * 0.3, '#dff2e4'); }],
  edu: ['#efcf1c', [['TRUE & BRIGHT', 0.57, 0.27, 0.27, '#15406f', SANS, 0.7], ['EDUCATION CENTRE', 0.52, 0.6, 0.27, '#15406f', SANS, 0.66], ['2F', 0.92, 0.8, 0.3, '#15406f', SANS, 0.12]], (g, w, h) => { disc(g, w * 0.1, h * 0.45, h * 0.27, '#15406f'); g.fillStyle = '#efcf1c'; g.fillRect(w * 0.065, h * 0.3, w * 0.07, h * 0.07); g.fillRect(w * 0.09, h * 0.3, w * 0.02, h * 0.32); }],
  twirl: ['#100e0e', [['Twirler', 0.22, 0.4, 0.5, '#ff6a2a', SCRIPT, 0.36], ['노래방', 0.24, 0.8, 0.2, '#ffd23f', SANS, 0.24], ['Karaoke', 0.7, 0.52, 0.58, '#ffffff', SANS, 0.52]]],
  twirlart: ['#e8742a', [['TWIRLER', 0.5, 0.16, 0.13, '#2a1420', ROUND, 0.8], ['KARAOKE', 0.5, 0.86, 0.13, '#2a1420', ROUND, 0.8]], (g, w, h) => { disc(g, w / 2, h * 0.5, w * 0.27, '#f6c65a'); g.fillStyle = '#2a1420'; g.save(); g.translate(w / 2, h * 0.5); g.rotate(0.7); g.fillRect(-w * 0.035, -w * 0.05, w * 0.07, w * 0.33); disc(g, 0, -w * 0.1, w * 0.09, '#2a1420'); g.restore(); }],
  duch: ['#d9d8d2', [['café Duchess', 0.5, 0.52, 0.62, '#141414', SCRIPT, 0.86]]],
  coffee: [CLEAR, [['Coffee          Dessert', 0.5, 0.5, 0.8, '#f4ead8', SCRIPT, 0.98]]],
  hanoi: ['#23524a', [['DEAR HANOI', 0.53, 0.4, 0.55, '#fff', SERIF, 0.84], ['VIETNAMESE NOODLE BAR', 0.53, 0.82, 0.17, '#e8e2d0', SANS, 0.6]], (g, w, h) => { g.strokeStyle = '#fff'; g.lineWidth = h * 0.04; g.strokeRect(w * 0.025, h * 0.22, h * 0.42, h * 0.56); g.beginPath(); g.arc(w * 0.025 + h * 0.21, h * 0.5, h * 0.14, 0, Math.PI); g.stroke(); }],
  hanoi2: ['#5d3a24', [['DEAR HANOI', 0.5, 0.5, 0.42, '#f7efe0', SERIF, 0.5]], (g, w, h) => { for (const x of [0.09, 0.2, 0.8, 0.91]) { disc(g, w * x, h * 0.5, h * 0.36, '#efe7d6'); disc(g, w * x, h * 0.5, h * 0.28, '#a8562a'); disc(g, w * x - h * 0.08, h * 0.45, h * 0.1, '#5b8a34'); disc(g, w * x + h * 0.1, h * 0.55, h * 0.09, '#c9302c'); } }],
  hair: ['#e2c9cf', [['Hair Salon', 0.6, 0.3, 0.42, '#a01c3c', SERIF, 0.7], ['美髮設計 미용실', 0.6, 0.75, 0.3, '#a01c3c', SANS, 0.7]], (g, w, h) => { disc(g, w * 0.12, h * 0.5, h * 0.42, '#fff'); disc(g, w * 0.12, h * 0.5, h * 0.33, '#2f7fd0'); disc(g, w * 0.12, h * 0.42, h * 0.13, '#fff'); }],
  hairwin: [CLEAR, [["KIN'S   HAIR   STUDIO", 0.5, 0.5, 0.86, '#e2202a', SANS, 0.98]]],
  kins: ['#f5f3ee', [["KIN'S", 0.5, 0.26, 0.36, '#20409a', SANS, 0.6]], (g, w, h) => { g.fillStyle = '#d11f2a'; g.fillRect(0, h * 0.48, w, h * 0.52); g.fillStyle = '#fff'; g.font = `bold ${h * 0.27}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('HAIR STUDIO', w / 2, h * 0.75, w * 0.88); }],
  kins2: ['#2a2468', [["Kin's Hair", 0.5, 0.26, 0.28, '#fff', SCRIPT, 0.8], ['Studio', 0.5, 0.55, 0.28, '#fff', SCRIPT, 0.6], ['2층 미용실', 0.5, 0.84, 0.18, '#ffd23f', SANS, 0.8]]],
  bbq: ['#d42a4a', [['낙산', 0.34, 0.48, 0.7, '#fff', SANS, 0.36], ['樂山', 0.73, 0.32, 0.32, '#fff', SANS, 0.2], ['Table B.B.Q.', 0.76, 0.72, 0.28, '#fff', SERIF, 0.4]], (g, w, h) => { disc(g, w * 0.07, h * 0.5, h * 0.24, '#fff'); disc(g, w * 0.07, h * 0.5, h * 0.12, '#d42a4a'); }],
  bbq2: ['#c02026', [['낙산', 0.5, 0.36, 0.5, '#fff', SANS, 0.6], ['Table B.B.Q', 0.5, 0.8, 0.26, '#fff', SERIF, 0.8]]],
  food: ['#2b1c14', [], (g, w, h) => { for (let i = 0; i < 6; i++) { const x = w * (0.2 + 0.3 * (i % 3)), y = h * (0.28 + 0.44 * Math.floor(i / 3)), r = Math.min(w * 0.14, h * 0.2); disc(g, x, y, r, '#efe9dc'); disc(g, x, y, r * 0.78, ['#b5522a', '#d9a13c', '#8a2a1c'][i % 3]); disc(g, x - r * 0.25, y, r * 0.26, '#5b8a34'); disc(g, x + r * 0.3, y - r * 0.2, r * 0.22, '#f1e3b8'); } }],
  welcome: ['#1d1b1a', [['Welcome', 0.5, 0.5, 0.6, '#f5f0e2', SERIF, 0.8]]],
  cafe: [CLEAR, [['CAFÉ', 0.5, 0.4, 0.66, '#f4f4ee', SANS, 0.96], ['Coffee & Beer', 0.5, 0.87, 0.2, '#f4f4ee', SCRIPT, 0.9]]],
  crispy: [CLEAR, [['CRISPY IN THE KITCHEN', 0.55, 0.5, 0.62, '#efece2', SANS, 0.86]], (g, w, h) => disc(g, w * 0.05, h * 0.5, h * 0.42, '#ee5a24')],
  bar: ['#16231c', [['BAR', 0.5, 0.52, 0.72, '#f2ede0', SERIF, 0.8]]],
  exch: ['#141312', [['AMBASSADOR EXCHANGE', 0.5, 0.42, 0.52, '#fff', SERIF, 0.92], ['Currency & Precious Metals', 0.5, 0.84, 0.2, '#e4b53a', SERIF, 0.6]]],
  skin: ['#5d7f6e', [['Skinna', 0.5, 0.52, 0.66, '#f6f8f4', SERIF, 0.7]]],
  skin2: ['#12140f', [['Skinna', 0.5, 0.52, 0.66, '#8fc24a', SANS, 0.8]]],
  kami: ['#3f8fc4', [['Kamiko', 0.6, 0.5, 0.52, '#fff', SCRIPT, 0.6]], (g, w, h) => { disc(g, w * 0.2, h * 0.5, h * 0.25, '#fff'); disc(g, w * 0.2, h * 0.5, h * 0.18, '#3f8fc4'); }],
  pizza: ['#0f7a48', [['PIZZA SUPERNOVA', 0.5, 0.52, 0.56, '#e8242c', SANS, 0.86]], (g, w, h) => { g.fillStyle = '#f6f3ea'; g.fillRect(w * 0.03, h * 0.16, w * 0.94, h * 0.68); }],
  noodle: ['#b4232b', [['NAO LI', 0.6, 0.3, 0.36, '#fff', SANS, 0.5], ['闹哩 NOODLES', 0.6, 0.72, 0.34, '#fff', SANS, 0.66]], (g, w, h) => { disc(g, w * 0.14, h * 0.5, h * 0.34, '#f3c64a'); disc(g, w * 0.11, h * 0.45, h * 0.07, '#111'); disc(g, w * 0.17, h * 0.45, h * 0.07, '#111'); }],
  tattoo: ['#0e0e0f', [['LAZY  TATTOO', 0.5, 0.52, 0.5, '#e9e6de', SERIF, 0.84]]],
  lease: ['#d3242b', [['FOR', 0.5, 0.27, 0.26, '#fff', SANS, 0.8], ['LEASE', 0.5, 0.66, 0.36, '#fff', SANS, 0.9]]],
  variety: ['#e9bf1d', [["A's VARIETY & CLEANERS", 0.5, 0.38, 0.5, '#15130f', SANS, 0.94], ['· ALTERATIONS & REPAIRS ·', 0.5, 0.82, 0.22, '#15130f', SANS, 0.7]]],
  varietyB: ['#f3f1ea', [['CLEANERS', 0.42, 0.5, 0.66, '#17264a', SANS, 0.72], ['& REPAIRS', 0.88, 0.62, 0.26, '#17264a', SANS, 0.2]]],
  travel: ['#f3f1ea', [['좋은 여행을 위한 선택', 0.33, 0.52, 0.56, '#1c2a66', SANS, 0.6]], (g, w, h) => { g.fillStyle = '#1c2a66'; g.fillRect(w * 0.66, 0, w * 0.34, h); g.fillStyle = '#fff'; g.font = `bold ${h * 0.56}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('하늘여행', w * 0.83, h * 0.52, w * 0.3); }],
  travelB: ['#1c2a66', [['하늘여행', 0.5, 0.36, 0.44, '#fff', SANS, 0.8], ['SKY TRAVEL', 0.5, 0.78, 0.26, '#9fc3ff', SANS, 0.7]]],
  rice: ['#e8b51a', [['炒飯專家', 0.2, 0.52, 0.6, '#b3161d', SANS, 0.34], ['港式炒粉麵 · 鑊氣小炒', 0.68, 0.52, 0.46, '#b3161d', SANS, 0.56]]],
  riceB: ['#b3161d', [['炒飯專家', 0.5, 0.38, 0.5, '#ffd83a', SANS, 0.8], ['WOK MASTER', 0.5, 0.8, 0.24, '#fff', SANS, 0.8]]],
  burger: ['#c4202a', [['Smash House', 0.5, 0.52, 0.62, '#fff', SERIF, 0.8]]],
  salon: ['#121212', [['HAIR SALON', 0.5, 0.52, 0.46, '#eee', SANS, 0.8]]],
  curr: ['#efc318', [['CHEQUES CASHED', 0.5, 0.52, 0.52, '#17140c', SANS, 0.86]]],
  currB: ['#efc318', [['INTER CURRENCY', 0.62, 0.52, 0.36, '#2a2f6a', SANS, 0.66]], (g, w, h) => { disc(g, w * 0.15, h * 0.5, h * 0.33, '#2a2f6a'); g.strokeStyle = '#efc318'; g.lineWidth = h * 0.05; for (const k of [-0.15, 0, 0.15]) { g.beginPath(); g.moveTo(w * 0.15 - h * 0.33, h * (0.5 + k)); g.lineTo(w * 0.15 + h * 0.33, h * (0.42 + k)); g.stroke(); } }],
  tea: ['#17181c', [['TAIWAN TEA PROFESSOR', 0.5, 0.52, 0.5, '#e9e4d6', SANS, 0.88]]],
  teaB: ['#1a2338', [['T·PEI TEA', 0.36, 0.52, 0.56, '#fff', SANS, 0.56], ['茶飲會', 0.82, 0.52, 0.4, '#fff', SERIF, 0.26]], (g, w, h) => { g.fillStyle = '#d23a3a'; g.fillRect(w * 0.645, h * 0.2, h * 0.17, h * 0.17); }],
  pharm: ['#0f7a3c', [['PHARMACY 약국', 0.5, 0.52, 0.54, '#fff', SANS, 0.84]]],
  tutor: ['#e8ecf4', [['수학 · 영어 TUTORING', 0.5, 0.52, 0.5, '#1c3f86', SANS, 0.88]]],
  tastea: ['#22b0a4', [['TASTEA', 0.5, 0.72, 0.15, '#fff', SANS, 0.7], ['品 · 茶', 0.5, 0.88, 0.12, '#fff', SANS, 0.6]], (g, w, h) => { g.strokeStyle = '#fff'; g.lineWidth = w * 0.045; g.beginPath(); g.moveTo(w * 0.27, h * 0.27); g.lineTo(w * 0.73, h * 0.27); g.moveTo(w * 0.32, h * 0.27); g.lineTo(w * 0.37, h * 0.58); g.lineTo(w * 0.63, h * 0.58); g.lineTo(w * 0.68, h * 0.27); g.moveTo(w * 0.55, h * 0.27); g.lineTo(w * 0.62, h * 0.12); g.stroke(); }],
  burrito: ['#e58a94', [['BURRITO', 0.56, 0.32, 0.3, '#7a2a18', ROUND, 0.7], ['PALACE', 0.56, 0.68, 0.3, '#7a2a18', ROUND, 0.6]], (g, w, h) => { g.fillStyle = '#2f8a4a'; const c = (x, s) => { g.fillRect(x - s * 0.12, h - s, s * 0.24, s); g.fillRect(x - s * 0.36, h - s * 0.72, s * 0.14, s * 0.3); g.fillRect(x - s * 0.36, h - s * 0.5, s * 0.3, s * 0.12); g.fillRect(x + s * 0.22, h - s * 0.82, s * 0.14, s * 0.3); g.fillRect(x + s * 0.06, h - s * 0.6, s * 0.3, s * 0.12); }; c(w * 0.1, h * 0.7); c(w * 0.93, h * 0.8); }],
  ffmart: ['#c3202c', [['FINCH FUEL', 0.37, 0.52, 0.62, '#fff', SANS, 0.42], ['MARKET', 0.76, 0.52, 0.5, '#ffd34a', SANS, 0.3]], (g, w, h) => { disc(g, w * 0.075, h * 0.5, h * 0.4, '#fff'); disc(g, w * 0.075, h * 0.5, h * 0.35, '#14316e'); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(w * 0.075 + h * 0.24, h * 0.42); g.quadraticCurveTo(w * 0.075, h * 0.4, w * 0.075 - h * 0.24, h * 0.5); g.quadraticCurveTo(w * 0.075, h * 0.68, w * 0.075 + h * 0.24, h * 0.42); g.fill(); g.fillStyle = '#ffc21a'; g.beginPath(); g.moveTo(w * 0.075 + h * 0.06, h * 0.46); g.lineTo(w * 0.075 - h * 0.17, h * 0.26); g.lineTo(w * 0.075 - h * 0.07, h * 0.5); g.fill(); }],
  ffcoffee: ['#2a1710', [['HOT', 0.5, 0.14, 0.15, '#fff', SANS, 0.8], ['COFFEE', 0.5, 0.3, 0.15, '#ffd34a', SANS, 0.9], ['$1.89', 0.5, 0.88, 0.15, '#fff', SANS, 0.8]], (g, w, h) => { g.fillStyle = '#f2efe8'; g.beginPath(); g.moveTo(w * 0.3, h * 0.45); g.lineTo(w * 0.7, h * 0.45); g.lineTo(w * 0.64, h * 0.76); g.lineTo(w * 0.36, h * 0.76); g.fill(); g.fillStyle = '#c3202c'; g.fillRect(w * 0.33, h * 0.54, w * 0.34, h * 0.1); g.fillStyle = '#d9d5cb'; g.fillRect(w * 0.28, h * 0.42, w * 0.44, h * 0.04); }],
  ffatm: ['#14316e', [['ATM', 0.5, 0.3, 0.34, '#fff', SANS, 0.86], ['LOTTERY · ICE', 0.5, 0.6, 0.13, '#ffd34a', SANS, 0.9], ['24 HR', 0.5, 0.82, 0.18, '#fff', SANS, 0.8]]],
  open: ['#120a0e', [['OPEN', 0.5, 0.52, 0.6, '#ff3a4a', ROUND, 0.8]], (g, w, h) => { g.strokeStyle = '#3aa0ff'; g.lineWidth = h * 0.07; g.strokeRect(h * 0.09, h * 0.09, w - h * 0.18, h * 0.82); }],
  fruit: ['#f6f3ec', [['FRESH', 0.5, 0.12, 0.13, '#c4161f', SANS, 0.8]], (g, w, h) => { const c = ['#d8342b', '#f0a02c', '#7fb23a', '#e8d23c']; for (let i = 0; i < 14; i++) disc(g, w * (0.18 + 0.64 * ((i * 0.618) % 1)), h * (0.42 + 0.46 * ((i * 0.37) % 1)), w * 0.13, c[i % 4]); }],
  ...YONGE_SIGNS,
};
const EMIT = { drug: 0.35, drug2: 0.35, claw: 0.25, yk: 0.2, duch: 0.2, food: 0.35, fruit: 0.25, lease: 0.1, burrito: 0.06, twirlart: 0.3, cafe: 0.7, crispy: 0.5, hair: 0.25, edu: 0.2, acu: 0.25, open: 2.2, tastea: 0.6, ffmart: 0.7, ffcoffee: 0.4, ffatm: 0.45, coffee: 0.8, hairwin: 0.7, clawbox: 0.6, tattoo: 0.3, ...YONGE_EMIT };

// ---- frontages. b = building id, edge = which side (at: [x0, x1] when several shops share it); wall: [texture style, colour];
// h = parapet height; rev = how far the glass sits back; deep = a free-standing stone screen with open holes ----
// glass: [x0, x1, y0, y1, panes, door pane (-1 none), room]; win: [x0, x1, y0, y1, panes, lit 0..1]; sign: [name, x0, x1, y0, y1, out]
const BRICK = 8, PLAIN = 12;
const arcade = units => ({ // the long one-storey row under a dark sloping canopy: 5609-5637 Yonge
  wall: [PLAIN, '#a99f8c'], units, canopy: true,
});
export const FRONTS = [
  { b: 58, edge: 1, h: 6.5, wall: [PLAIN, '#b9b2a2'], frame: '#c9ccca', glass: [[1.6, 9.2, 0.45, 3.3, 5, -1, 'store'], [10, 15.2, 0.45, 3.3, 3, -1, 'store'], [15.8, 20, 0.05, 3.1, 4, 1, 'store'], [20.7, 27.9, 0.45, 3.3, 5, -1, 'store']],
    sign: [['drug', 12.2, 25.6, 4.1, 7.2, 0.35], ['drug2', 14.6, 21.2, 3.5, 3.95, 1.7], ['fruit', 3.1, 4.4, 0.8, 2.6, -0.1], ['fruit', 23.6, 24.9, 0.8, 2.6, -0.1]],
    box: [[14.5, 21.3, 3.42, 4.02, 0, 1.68, '#8a1519'], [14.9, 15.35, 0, 3.42, 1.1, 1.55, '#86161a'], [20.45, 20.9, 0, 3.42, 1.1, 1.55, '#86161a'], [0, 29.6, 6.42, 6.58, -0.3, 0.12, '#8d8a80'], [0, 29.6, 3.72, 3.8, 0, 0.03, '#8f897c'], [7.4, 7.44, 3.8, 6.4, 0, 0.02, '#8f897c'], [10.4, 10.44, 3.8, 6.4, 0, 0.02, '#8f897c'], [27.4, 27.44, 3.8, 6.4, 0, 0.02, '#8f897c'], [3.6, 3.64, 3.8, 6.4, 0, 0.02, '#8f897c']] },
  { b: 58, edge: 3, h: 6.2, wall: [PLAIN, '#aba391'], frame: '#c9ccca', win: [[6, 7.5, 1.1, 3.1, 1, 0.2], [13, 14.5, 1.1, 3.1, 1, 0.2], [20, 21.5, 1.1, 3.1, 1, 0.2], [27, 28.5, 1.1, 3.1, 1, 0.2]], sign: [['drug', 8, 19, 3.9, 6.3, 0.3], ['fruit', 6.1, 7.4, 1.2, 2.7, 0.0], ['fruit', 13.1, 14.4, 1.2, 2.7, 0.0], ['fruit', 20.1, 21.4, 1.2, 2.7, 0.0], ['fruit', 27.1, 28.4, 1.2, 2.7, 0.0]] },
  { b: 80, edge: 0, h: 6.7, wall: [PLAIN, '#ecc6c8'], frame: '#141215', glass: [[0.9, 6.5, 0.08, 3.0, 5, 2, 'claw']], gate: [[0.9, 6.5, 0.1, 2.6]], sign: [['claw', 0.4, 6.9, 3.35, 4.5, 0.12], ['clawbox', 2.0, 5.2, 4.8, 8.0, 0.4], ['open', 5.2, 6.1, 1.9, 2.3, -0.12]], box: [[0.7, 6.7, 3.0, 3.3, 0, 0.1, '#17151a'], [0, 7.2, 6.62, 6.78, -0.3, 0.1, '#cfa4a8']] },
  { b: 79, edge: 0, wall: [BRICK, '#93805a'], frame: '#1c1715', glass: [[0.5, 3.4, 0.35, 2.8, 3, -1, 'izakaya'], [3.8, 7.0, 0.05, 2.8, 3, 1, 'karaoke']], win: [[0.9, 2.3, 4.75, 6.0, 2, 0.5], [3.1, 4.5, 4.75, 6.0, 2, 0], [5.3, 6.7, 4.75, 6.0, 2, 0.35]],
    sign: [['izakaya', 0.1, 3.7, 3.35, 4.35, 0.22], ['noreb', 3.75, 7.0, 3.35, 4.45, 0.26], ['noreb2', 0.1, 7.0, 2.86, 3.3, 0.34], ['yk', 3.0, 4.6, 6.1, 7.05, 0.1]], blade: [['blade', 7.3, 2.9, 6.6, 0.75]], box: [[0, 7.6, 7.06, 7.18, -0.3, 0.08, '#6f675a']], patio: [[0.2, 7.0, 0.7, 3.3, 'rail', [3.7, 5.2]]] },
  { b: 78, edge: 0, wall: [PLAIN, '#b7ab93'], frame: '#c8c6bf', glass: [[0.5, 1.6, 0.05, 2.7, 1, 0, 'karaoke'], [2.0, 6.3, 0.3, 2.7, 4, -1, 'karaoke']], win: [[0.4, 6.3, 5.0, 6.1, 6, 0.6]], sign: [['acu', 0.3, 6.4, 7.95, 8.85, 0.2], ['edu', 0.3, 6.4, 6.4, 7.8, 0.24], ['twirl', 0.1, 6.6, 3.2, 4.5, 0.6], ['twirlart', 4.3, 6.1, 0.4, 2.6, 0.02], ['twirlart', 2.1, 3.1, 0.4, 2.6, 0.02]] },
  { b: 77, edge: 0, wall: [PLAIN, '#cfcdc6'], frame: '#20211f', glass: [[0.4, 5.7, 0.4, 2.9, 4, -1, 'noodle']], win: [[0.35, 5.75, 5.05, 6.6, 3, 1]], sign: [['duch', 0.2, 5.9, 6.85, 8.2, 0.12], ['coffee', 0.6, 5.5, 5.95, 6.4, 0.0], ['hanoi', 0, 6.1, 3.3, 4.7, 0.3]], box: [[0, 6.1, 8.36, 8.5, -0.3, 0.1, '#77756e']], patio: [[0.3, 5.6, 0.9, 3.5, 'pergola', [0.3, 1.3], 'hanoi2']] },
  { b: 76, edge: 3, wall: [BRICK, '#7a5140'], frame: '#8d8a83', glass: [[0.4, 1.5, 0.05, 2.2, 1, 0, 'stairs'], [2.2, 3.9, 0.7, 2.7, 1, -1, 'bbq'], [4.1, 5.8, 0.05, 2.5, 2, 0, 'bbq'], [6.0, 7.3, 0.7, 2.7, 1, -1, 'bbq']], win: [[0.2, 7.4, 5.0, 6.3, 5, 0.8]],
    sign: [['hair', 1.3, 5.6, 6.9, 8.1, 0.22], ['hairwin', 0.5, 7.1, 5.35, 5.95, 0.0], ['kins', 0, 2.0, 3.3, 4.55, 0.26], ['bbq', 2.05, 7.6, 3.3, 4.55, 0.3], ['kins2', 0.25, 1.65, 2.2, 3.2, 0.14], ['bbq2', 4.2, 5.8, 2.55, 3.15, 0.12], ['food', 2.35, 3.75, 0.85, 1.9, 0.0], ['food', 6.05, 7.25, 0.85, 1.9, 0.0], ['welcome', 4.5, 5.4, 2.1, 2.4, 0.02]], ac: [[1.2, 4.55], [3.4, 4.55], [6.2, 4.55]], box: [[0, 7.6, 8.24, 8.4, -0.3, 0.1, '#5f5a52']] },
  { b: 20, edge: 0, wall: [PLAIN, '#a4977c'], frame: '#1d1f1c', glass: [[0.6, 6.4, 0.5, 2.9, 4, -1, 'cafe'], [9.4, 14.8, 0.05, 2.9, 4, 1, 'cafe']], win: [[0.8, 2.7, 4.5, 6.2, 1, 0.8], [3.7, 5.6, 4.5, 6.2, 1, 0.3], [6.6, 8.5, 4.5, 6.2, 1, 0.8], [9.6, 11.5, 4.5, 6.2, 1, 0.8], [12.6, 14.5, 4.5, 6.2, 1, 0]],
    box: [[0, 15.4, 6.45, 7.9, 0, 0.12, '#1f4a3a', 3], [0, 15.4, 7.88, 7.98, -0.2, 0.18, '#163528'], [0, 15.4, 3.05, 4.2, 0, 0.1, '#23241f', 4]], sign: [['cafe', 11.2, 14.6, 6.6, 7.8, 0.2], ['crispy', 0.8, 6.8, 3.3, 3.85, 0.14]], patio: [[0.3, 8.6, 0.5, 3.4, 'slat', null], [11.8, 15.2, 0.5, 3.4, 'slat', null]], gable: [[9.0, 11.4, 0.2, 3.0, 'bar']] },
  { b: 20, edge: 3, wall: [PLAIN, '#a4977c'], frame: '#1d1f1c', glass: [[0.8, 6.0, 0.5, 2.9, 4, -1, 'cafe'], [7.4, 13.4, 0.5, 2.9, 4, 1, 'cafe']], win: [[1, 2.9, 4.5, 6.2, 1, 0.8], [4.4, 6.3, 4.5, 6.2, 1, 0.8], [7.8, 9.7, 4.5, 6.2, 1, 0], [11.2, 13.1, 4.5, 6.2, 1, 0.6]], box: [[0, 14.7, 6.45, 7.9, 0, 0.12, '#1f4a3a', 3], [0, 14.7, 3.05, 4.2, 0, 0.1, '#23241f', 4]], sign: [['cafe', 0.8, 4.2, 6.6, 7.8, 0.2], ['crispy', 7, 13, 3.3, 3.85, 0.14]] },
  { b: 12, edge: 5, wall: [PLAIN, '#aeaca7'], frame: '#17181a', glass: [[0.5, 4.5, 0.6, 2.8, 3, -1, 'exchange'], [5.0, 8.4, 0.05, 2.8, 3, 1, 'pizza'], [8.9, 12.9, 0.6, 2.8, 3, -1, 'pizza']], win: [[0.8, 2.3, 4.3, 5.4, 2, 0.3], [4.4, 5.9, 4.3, 5.4, 2, 0], [7.4, 8.9, 4.3, 5.4, 2, 0.6], [10.6, 12.1, 4.3, 5.4, 2, 0]],
    sign: [['exch', 0.1, 4.7, 3.05, 3.85, 0.25], ['kami', 4.95, 6.3, 3.05, 3.95, 0.2], ['pizza', 6.5, 13, 2.95, 4.05, 0.26], ['kami', 6.9, 13, 5.6, 6.85, 0.25], ['skin', 0.1, 4.0, 5.6, 6.7, 0.22], ['open', 5.2, 6.0, 2.2, 2.55, -0.12]], box: [[0, 13.7, 0, 0.55, 0, 0.05, '#191a1b'], [0, 13.7, 6.74, 6.9, -0.3, 0.1, '#77756f']], pipe: [[4.75, 0.5, 6.8], [13.3, 0.3, 6.8]] },
  { b: 12, edge: 0, wall: [PLAIN, '#aeaca7'], frame: '#17181a', glass: [[1.0, 7.2, 0.6, 2.8, 4, 3, 'noodle'], [8.2, 9.2, 0.05, 2.5, 1, 0, 'stairs'], [16.6, 20.5, 0.6, 2.8, 3, -1, 'exchange']], win: [[1.2, 2.5, 4.3, 5.4, 2, 0.6], [3.8, 5.1, 4.3, 5.4, 1, 0], [6.8, 8.1, 4.3, 5.4, 2, 0], [10.2, 12.2, 4.4, 5.4, 2, 0.4], [13.8, 15.1, 4.3, 5.4, 2, 0], [17.0, 18.1, 4.3, 5.4, 1, 0.5]],
    sign: [['tattoo', 1.0, 5.6, 5.65, 6.55, 0.15], ['noodle', 1.0, 6.6, 3.2, 4.2, 0.22], ['skin2', 9.4, 11.0, 3.1, 3.7, 0.2], ['exch', 16.0, 20.8, 3.05, 3.85, 0.25], ['skin', 17.0, 20.8, 5.7, 6.7, 0.22], ['lease', 3.95, 4.95, 4.4, 5.2, 0.0]], door: [[13.4, 14.4, 0, 2.2, '#121315'], [10.0, 11.0, 0, 2.2, '#1a1b1d']], box: [[0, 20.9, 0, 0.55, 0, 0.05, '#191a1b'], [0.8, 9.2, 2.88, 3.08, 0, 0.9, '#121314'], [0, 20.9, 6.74, 6.9, -0.3, 0.1, '#77756f']], pipe: [[12.6, 0.3, 6.8], [15.6, 0.3, 6.6]], fence: [[0.6, 7.6, 2.6]] },
  { b: 13, edge: 3, h: 5.4, wall: [PLAIN, '#d5d3cc'], frame: '#101112', glass: [[6.4, 11.6, 0.05, 3.0, 4, 1, 'tea']], box: [[1.4, 6.1, 0, 5.4, 0, 0.14, '#8a5f3a', 1], [0.1, 1.3, 0, 5.4, 0, 0.1, '#131416'], [6.2, 11.9, 3.1, 4.7, 0, 0.75, '#111214'], [0, 12, 5.36, 5.5, -0.3, 0.16, '#1b1c1e']], sign: [['tastea', 2.9, 4.6, 2.3, 4.0, 0.24], ['tastea', 8.4, 9.7, 3.25, 4.55, 0.8]] },
  { b: 13, edge: 2, h: 5.2, wall: [PLAIN, '#3b3c3e'], frame: '#101112', glass: [[1.0, 5.6, 0.4, 2.8, 3, -1, 'tea']], win: [[9, 10.4, 1.2, 2.6, 1, 0.5], [12, 13.4, 1.2, 2.6, 1, 0]], sign: [['burrito', 14.4, 20.4, 1.2, 4.6, 0.06], ['tastea', 6.3, 7.6, 2.6, 3.9, 0.15]], door: [[7.0, 8.0, 0, 2.2, '#1a1b1d']], box: [[0, 21.4, 5.14, 5.28, -0.3, 0.12, '#1b1c1e'], [0, 21.4, 3.1, 3.16, 0, 0.04, '#55575a']] },
  { b: 14, edge: 5, ...arcade([['salon', null, 'salon', 4.6], ['burger', null, 'burger', 5.8], ['curr', 'currB', 'exchange', 5.7], ['tea', 'teaB', 'tea', 5.7]]) },
  { b: 14, edge: 7, ...arcade([['variety', 'varietyB', 'store', 6.2], ['travel', 'travelB', 'office', 6], ['rice', 'riceB', 'noodle', 5.9], ['salon', null, 'salon', 5.6], ['pharm', null, 'store', 6], ['tutor', null, 'office', 5.8]]) },
  // the gas station's store, 5571 Yonge (gas.js): glazed towards the pumps, plain panels on the other sides
  { b: 60, edge: 3, wall: [PLAIN, '#d9dad6'], frame: '#c9ccca', glass: [[0.35, 3.35, 0.75, 2.95, 3, -1, 'store'], [3.75, 5.95, 0.05, 2.95, 2, 0, 'store'], [6.35, 8.35, 0.75, 2.95, 2, -1, 'store']], sign: [['ffmart', 0.35, 8.35, 3.25, 4.2, 0.2], ['ffcoffee', 1.4, 2.3, 1.05, 2.35, -0.1], ['ffatm', 7.4, 8.2, 1.55, 2.6, -0.1], ['open', 5.05, 5.75, 2.3, 2.65, -0.12]],
    box: [[0, 10.69, 0, 0.6, 0, 0.05, '#14316e'], [0, 10.69, 0.6, 0.66, 0, 0.06, '#c3202c'], [0, 10.69, 4.45, 5.3, 0, 0.1, '#c3202c'], [0, 10.69, 5.3, 5.42, -0.3, 0.14, '#8d9092'], [3.72, 5.98, 2.97, 3.12, 0, 0.7, '#c9ccca']] },
  { b: 60, edge: 0, wall: [PLAIN, '#d5d6d2'], frame: '#c9ccca', box: [[0, 4.12, 0, 0.6, 0, 0.05, '#14316e'], [0, 4.12, 0.6, 0.66, 0, 0.06, '#c3202c'], [0, 4.12, 4.45, 5.3, 0, 0.1, '#c3202c'], [0, 4.12, 5.3, 5.42, -0.3, 0.14, '#8d9092']], sign: [['ffatm', 0.8, 2.0, 1.3, 2.8, 0.09]], ac: [[2.7, 2.9]], pipe: [[3.9, 0.3, 4.4]] },
  { b: 60, edge: 2, wall: [PLAIN, '#d5d6d2'], frame: '#c9ccca', box: [[0, 4.6, 0, 0.6, 0, 0.05, '#14316e'], [0, 4.6, 0.6, 0.66, 0, 0.06, '#c3202c'], [0, 4.6, 4.45, 5.3, 0, 0.1, '#c3202c'], [0, 4.6, 5.3, 5.42, -0.3, 0.14, '#8d9092']], ac: [[3.2, 2.7]], pipe: [[0.25, 0.3, 4.4]] },
  { b: 60, edge: 1, wall: [PLAIN, '#cdceca'], frame: '#c9ccca', door: [[2.2, 3.2, 0, 2.15, '#5d6265']], box: [[0, 10.79, 0, 0.6, 0, 0.05, '#14316e'], [0, 10.79, 4.45, 5.3, 0, 0.1, '#c3202c'], [0, 10.79, 5.3, 5.42, -0.3, 0.14, '#8d9092']], ac: [[5, 2.9], [8.2, 2.9]], pipe: [[10.4, 0.3, 4.4]] },
  ...YONGE_FRONTS,
];
// expands the arcade shorthand: one 5-6 m unit each with a sign under the canopy, a bigger one above its edge
function expand(f, L) {
  if (!f.units) return f;
  const o = { ...f, frame: '#3a2e26', glass: [], sign: [], win: [], box: [] }, sum = f.units.reduce((s, u) => s + u[3], 0); let x = 0;
  f.units.forEach(([s, big, room, w0], i) => {
    const w = w0 / sum * L; o.glass.push([x + 0.25, x + w - 0.25, 0.05, 2.7, 4, i % 2 ? 1 : 2, room]); o.sign.push([s, x + 0.12, x + w - 0.12, 2.78, 3.4, 0.14]); if (big) o.sign.push([big, x + 0.35, x + w - 0.35, 4.2, 5.75, 2.12]); if (i % 2 === 0) o.sign.push(['open', x + 0.5, x + 1.3, 2.1, 2.45, -0.12]);
    o.box.push([x - 0.12, x + 0.12, 0, 3.5, 0, 0.12, '#8c8471']); for (const k of [0.3, 0.7]) o.win.push([x + w * k - 0.9, x + w * k + 0.9, 6.6, 7.9, 2, (i * 7 + k * 10) % 3 < 1 ? 0.6 : 0]); x += w;
  });
  return o;
}

const HOME = { // room themes: wall, floor, accent colours, light colour, brightness, furniture
  store: ['#b3b1aa', '#6f6d68', ['#8f4038', '#46688a', '#b79a4c', '#577a58', '#cfcabd', '#a8a59b', '#7d5a48', '#d8d4c8'], '#eef4ff', 0.72, 'shelves'], claw: ['#5a2a78', '#2a2030', ['#ff5ab8', '#58c8ff', '#ffe04a', '#8aff6a'], '#ff9ae0', 1.0, 'claw'],
  izakaya: ['#5a3a24', '#3a2a1e', ['#a8322a', '#d9b27a', '#3a2418'], '#ffb468', 0.7, 'tables'], karaoke: ['#4a1c26', '#241820', ['#c2204a', '#6a3ac0', '#e0a03a'], '#ff7a6a', 0.6, 'counter'], noodle: ['#8a7a60', '#5a4636', ['#3f6a4c', '#c9a05a', '#7a4a2a'], '#ffc684', 0.9, 'tables'], bbq: ['#7a5a40', '#4a3a30', ['#8a2a20', '#c9a05a', '#3a3a3a'], '#ffbe7a', 0.9, 'tables'],
  cafe: ['#6a5a48', '#5a4a3a', ['#c98a4a', '#3a5a48', '#2a2a2a'], '#ffc078', 0.9, 'tables'], stairs: ['#a8a196', '#6a665e', ['#8a8478'], '#fff0d8', 0.45, 'none'], exchange: ['#8f897a', '#5a564c', ['#1a3a5a', '#c9a03a', '#e6e6e0'], '#fff4e2', 0.8, 'counter'], pizza: ['#a39a88', '#6a463a', ['#c4242c', '#1f7a48', '#e9e6dd'], '#ffe8c4', 0.85, 'counter'],
  tea: ['#a08c68', '#7a6d5a', ['#22a89c', '#e9e6dd', '#8a5f3a'], '#ffe2b8', 0.9, 'tables'], salon: ['#8f8984', '#5a5651', ['#1c1c1e', '#c94a62', '#b9b6b0'], '#fff0e0', 0.75, 'chairs'], burger: ['#7a2a24', '#4a2a22', ['#d8a03a', '#1c1c1e', '#c4202a'], '#ffc890', 0.85, 'tables'], books: ['#c9c6bd', '#8a7f70', ['#8a3a34', '#2f5a7a', '#c9a24a', '#3f6a4c', '#e6e2d6', '#5a4a6a', '#b0703a'], '#f4f8ff', 0.85, 'shelves'], lobby: ['#a9a79f', '#77736a', ['#8a8478', '#5a5a58'], '#f2f4ff', 0.7, 'none'],
  office: ['#8b9096', '#565b61', ['#1c2a66', '#e9e6dd', '#6a4a32'], '#f2f4ff', 0.75, 'desks'],
};

// shelf packing, tallest first; the resolution drops until every sign fits. size: { name: [w, h] in metres } -> [name, w, h, x, y] in pixels
export function packSigns(size, W, H = W) {
  for (let q = 130; q > 20; q *= 0.97) {
    const list = Object.entries(size).map(([n, [w, h]]) => { const k = Math.min(q * (YONGE_COARSE[n] || 1) * Math.max(1, Math.min(1.8, 0.8 / Math.min(w, h))), (W - 16) / w, H / 4 / h); return [n, Math.round(w * k), Math.round(h * k)]; }).sort((a, b) => b[2] - a[2]);
    let x = 4, y = 4, row = 0; for (const s of list) { if (x + s[1] + 8 > W) { x = 4; y += row + 8; row = 0; } s.push(x, y); x += s[1] + 8; row = Math.max(row, s[2]); } if (y + row + 4 <= H) return list;
  }
  throw new Error('shop signs do not fit');
}

function drawAtlas(small) {
  const W = small ? 3072 : 4096, S = 2048, c = document.createElement('canvas'); c.width = W; c.height = S; const g = c.getContext('2d'), where = {}, size = {};
  for (const f of FRONTS) { const L = f.units ? f.units.reduce((s, u) => s + u[3], 0) : 0, e = expand(f, L); for (const [n, x0, x1, y0, y1] of e.sign || []) { const a = [x1 - x0, y1 - y0]; if (!size[n] || a[0] > size[n][0]) size[n] = a; } for (const [n, , y0, y1, w] of f.blade || []) size[n] = [w, y1 - y0]; for (const p of f.patio || []) if (p[6]) size[p[6]] = [p[1] - p[0], 0.7]; for (const q of f.gable || []) size[q[4]] = [1.3, 0.45]; for (const q of f.aboard || []) size[q[2]] ||= [0.6, 0.8]; }
  const list = packSigns(size, W, S);
  for (const [n, w, h, x, y] of list) {
    const [bg, texts, extra] = SHOP_SIGNS[n]; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); if (bg !== CLEAR) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } if (extra) extra(g, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle'; for (const [t, tx, ty, th, col, font, mw] of texts) { let px = th * h; g.font = `bold ${px}px ${font}`; const m = g.measureText(t).width; if (m > mw * w) { px *= mw * w / m; g.font = `bold ${px}px ${font}`; } g.fillStyle = col; g.fillText(t, tx * w, ty * h); }
    if (bg !== CLEAR) { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(0,0,0,0.22)'); v.addColorStop(0.25, 'rgba(0,0,0,0)'); v.addColorStop(0.8, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,14,8,0.3)'); g.fillStyle = v; g.fillRect(0, 0, w, h); }
    g.restore(); where[n] = [x / W, 1 - (y + h) / S, (x + w) / W, 1 - y / S];
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = small ? 4 : 8; return { t, where };
}

// ---- geometry: everything opaque goes into one vertex-coloured mesh, glass into a second, signs into a third ----
const WR = 0.16; // depth of the upper-window recess
class Buf { constructor() { this.P = []; this.N = []; this.A = []; this.B = []; this.U = []; } }
const col3 = c => { const k = new THREE.Color(c); return [k.r, k.g, k.b]; };
class Front {
  constructor(e, out) { Object.assign(this, out); this.o = [e.q[0], e.q[1]]; this.X = [-e.tx, -e.tz]; this.Z = [e.nx, e.nz]; this.L = e.L; }
  at(x, y, z) { return [this.o[0] + this.X[0] * x + this.Z[0] * z, y, this.o[1] + this.X[1] * x + this.Z[1] * z]; }
  dir(x, y, z) { return [this.X[0] * x + this.Z[0] * z, y, this.X[1] * x + this.Z[1] * z]; }
  // four corners counter-clockwise seen from the side the normal points to; fx = [roughness, metalness, glow, kind]
  quad(p, n, c, fx, glow) { const b = this.solid, N = this.dir(...n); for (const i of [0, 1, 2, 0, 2, 3]) { b.P.push(...this.at(...p[i])); b.N.push(...N); b.A.push(...c); const f = glow ? glow[i] : fx[2]; b.B.push(fx[0], fx[1], f, fx[3]); b.U.push(p[i][0], p[i][1], p[i][2]); } }
  box(x0, x1, y0, y1, z0, z1, color, kind = 0, rough = 0.7, metal = 0, glow = 0) {
    const c = typeof color === 'string' ? col3(color) : color, f = [rough, metal, glow, kind];
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], c, f); this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], c, f);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], c, f); this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], c, f);
    this.quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], c, f); if (y0 > 0.02) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], c, f);
  }
  glass(x0, x1, y0, y1, z, tint = 0) { const b = this.panes, N = this.dir(0, 0, 1), p = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; for (const i of [0, 1, 2, 0, 2, 3]) { b.P.push(...this.at(p[i][0], p[i][1], z)); b.N.push(...N); b.A.push(tint); } }
  // a textured plate; side = 'z' faces the street, 'x' is a blade sign seen from along the pavement (both faces)
  sign(n, x0, x1, y0, y1, z, blade = 0) {
    const r = this.where[n]; if (!r) return; const b = this.signs, em = EMIT[n] ?? 0.45; const put = (p, N, uv) => { for (const i of [0, 1, 2, 0, 2, 3]) { b.P.push(...this.at(...p[i])); b.N.push(...N); b.U.push(uv[i][0], uv[i][1]); b.A.push(em); } };
    const uv = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    if (blade) { put([[x1 + 0.005, y0, z + blade], [x1 + 0.005, y0, z], [x1 + 0.005, y1, z], [x1 + 0.005, y1, z + blade]], this.dir(1, 0, 0), uv); put([[x0 - 0.005, y0, z], [x0 - 0.005, y0, z + blade], [x0 - 0.005, y1, z + blade], [x0 - 0.005, y1, z]], this.dir(-1, 0, 0), uv); }
    else put([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], this.dir(0, 0, 1), uv);
  }
  // a lit room behind an opening; light from ceiling panels is baked into the glow of every surface
  room(x0, x1, y0, y1, theme, z1, depth, rnd) {
    const [wall, floor, acc, light, bright, kind] = HOME[theme], lc = col3(light), H = Math.max(y1 + 0.25, 2.9), zb = z1 - depth, w = x1 - x0, lamps = []; const nx = Math.max(1, Math.round(w / 2.4));
    for (let i = 0; i < nx; i++) for (const k of [0.25, 0.7]) lamps.push([x0 + (i + 0.5) / nx * w, H - 0.05, z1 - depth * k]);
    const lit = (p, n) => { let s = 0.1; for (const l of lamps) { const d = [l[0] - p[0], l[1] - p[1], l[2] - p[2]], r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 + 0.25, c = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / Math.sqrt(r2); s += Math.max(0.12, c) * Math.max(0.15, d[1] / Math.sqrt(r2) + 0.2) * 1.15 / (0.55 + r2 * 0.42); } return Math.min(1.6, s) * bright; };
    const f4 = (p, n, c, kindId = 10) => { const m = c.map((v, i) => v * lc[i]); this.quad(p, n, m, [0.8, 0, 0, kindId], p.map(q => lit(q, n))); };
    const grid = (o, u, v, n, c, nu, nv, k) => { for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = (a, b) => [o[0] + u[0] * a / nu + v[0] * b / nv, o[1] + u[1] * a / nu + v[1] * b / nv, o[2] + u[2] * a / nu + v[2] * b / nv]; f4([q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], n, c, k); } };
    const W = col3(wall), F = col3(floor), n1 = Math.ceil(w / 1.5), n2 = Math.ceil(depth / 1.5);
    grid([x0, 0.03, z1], [w, 0, 0], [0, 0, -depth], [0, 1, 0], F, n1, n2, 11); grid([x0, 0, zb], [w, 0, 0], [0, H, 0], [0, 0, 1], W, n1, 2); grid([x0, 0, z1], [0, 0, -depth], [0, H, 0], [1, 0, 0], W, n2, 2); grid([x1, 0, zb], [0, 0, depth], [0, H, 0], [-1, 0, 0], W, n2, 2);
    this.quad([[x0, H, zb], [x1, H, zb], [x1, H, z1], [x0, H, z1]], [0, -1, 0], lc.map(v => v * 0.5), [0.9, 0, 0.4 * bright, 10]); for (const l of lamps) this.quad([[l[0] - 0.55, H - 0.02, l[2] - 0.15], [l[0] + 0.55, H - 0.02, l[2] - 0.15], [l[0] + 0.55, H - 0.02, l[2] + 0.15], [l[0] - 0.55, H - 0.02, l[2] + 0.15]], [0, -1, 0], lc, [0.9, 0, 3.2 * bright, 10]);
    const bx = (a0, a1, b0, b1, c0, c1, color, gl = 0) => { const c = Array.isArray(color) ? color : col3(color); if (gl) { this.box(a0, a1, b0, b1, c0, c1, c, 10, 0.6, 0, gl); return; }
      f4([[a0, b0, c1], [a1, b0, c1], [a1, b1, c1], [a0, b1, c1]], [0, 0, 1], c); f4([[a1, b0, c1], [a1, b0, c0], [a1, b1, c0], [a1, b1, c1]], [1, 0, 0], c); f4([[a0, b0, c0], [a0, b0, c1], [a0, b1, c1], [a0, b1, c0]], [-1, 0, 0], c); f4([[a0, b1, c1], [a1, b1, c1], [a1, b1, c0], [a0, b1, c0]], [0, 1, 0], c); };
    const A = () => acc[Math.floor(rnd() * acc.length)];
    if (kind === 'shelves') for (const z of [z1 - 1.5, z1 - 3.4, zb + 0.4]) for (let x = x0 + 0.5; x + 1.1 < x1; x += 1.35) { const back = z < zb + 0.6, hh = back ? 2.1 : 1.45; bx(x, x + 1.2, 0, hh, z - 0.2, z - 0.14, '#b9b7b0'); for (let y = 0.12; y < hh - 0.2; y += 0.42) { bx(x, x + 1.2, y - 0.03, y, z - 0.14, z + 0.2, '#c9c7c0'); for (let q = x + 0.03; q < x + 1.12;) { const qw = 0.05 + rnd() * 0.1; bx(q, Math.min(x + 1.18, q + qw - 0.015), y, y + 0.16 + rnd() * 0.17, z - 0.1, z + 0.15, A()); q += qw; } } }
    else if (kind === 'claw') for (let i = 0, x = x0 + 0.35; x + 0.85 < x1; x += 1.05, i++) for (const z of [z1 - 1.5, z1 - 3.6]) { const c = acc[(i + (z < z1 - 2 ? 1 : 0)) % acc.length]; bx(x, x + 0.85, 0, 0.8, z - 0.8, z, c, 0.45); bx(x, x + 0.85, 1.75, 2.1, z - 0.8, z, c, 1.1); for (const [a, d] of [[0, -0.8], [0.8, -0.8], [0, -0.05], [0.8, -0.05]]) bx(x + a, x + a + 0.05, 0.8, 1.75, z + d, z + d + 0.05, '#dddddd', 0.5); bx(x + 0.05, x + 0.8, 0.8, 0.84, z - 0.75, z - 0.05, '#ffffff', 0.9); for (let q = 0; q < 7; q++) { const a = x + 0.1 + rnd() * 0.5, d = z - 0.7 + rnd() * 0.45, s = 0.12 + rnd() * 0.08; bx(a, a + s, 0.84, 0.84 + s, d, d + s, A(), 0.55); } }
    else if (kind === 'tables' || kind === 'desks') { for (let x = x0 + 0.5; x + 0.9 < x1; x += 1.75) for (let z = z1 - 0.8; z > zb + 1.6; z -= 1.9) { bx(x, x + 0.85, 0.7, 0.75, z - 0.75, z, kind === 'desks' ? '#c9c6bd' : '#8a6440'); bx(x + 0.38, x + 0.47, 0, 0.7, z - 0.42, z - 0.33, '#2a2826'); for (const s of [0, 1]) { const cz = s ? z + 0.12 : z - 1.32; const c = A(); bx(x + 0.2, x + 0.65, 0.42, 0.47, cz, cz + 0.45, c); bx(x + 0.2, x + 0.65, 0.47, 0.9, s ? cz + 0.4 : cz, s ? cz + 0.45 : cz + 0.05, c); for (const a of [0.22, 0.6]) bx(x + a, x + a + 0.03, 0, 0.42, cz + 0.2, cz + 0.23, '#2a2826'); } if (kind === 'desks') bx(x + 0.2, x + 0.65, 0.8, 1.1, z - 0.45, z - 0.42, '#9fc3ff', 0.8); else if (rnd() < 0.7) { bx(x + 0.41, x + 0.44, 1.95, H, z - 0.39, z - 0.36, '#1c1a18'); bx(x + 0.29, x + 0.56, 1.75, 1.95, z - 0.51, z - 0.24, light, 1.6); } } bx(x0 + 0.3, x1 - 0.3, 0, 1.05, zb + 0.5, zb + 1.0, acc[0]); for (let x = x0 + 0.4; x + 0.6 < x1; x += 0.95) bx(x, x + 0.7, 1.5, 2.1, zb + 0.02, zb + 0.06, A(), 0.5); }
    else if (kind === 'counter') { bx(x0 + 0.2, x1 - 0.2, 0, 1.1, z1 - 2.4, z1 - 1.8, acc[0]); bx(x0 + 0.15, x1 - 0.15, 1.1, 1.15, z1 - 2.45, z1 - 1.7, '#d5d0c4'); for (let x = x0 + 0.3; x + 0.9 < x1; x += 1.15) { bx(x, x + 1.0, 1.75, 2.35, zb + 0.02, zb + 0.08, A(), 0.9); bx(x + 0.1, x + 0.55, 1.15, 1.45, z1 - 2.2, z1 - 2.0, '#26282b'); } }
    else if (kind === 'chairs') for (let x = x0 + 0.5; x + 0.8 < x1; x += 1.5) { bx(x, x + 0.7, 0.45, 0.6, zb + 1.2, zb + 1.9, acc[0]); bx(x, x + 0.7, 0.6, 1.25, zb + 1.8, zb + 1.95, acc[0]); bx(x + 0.3, x + 0.4, 0, 0.45, zb + 1.5, zb + 1.6, '#8a8a88'); bx(x, x + 0.75, 0.95, 2.05, zb + 0.02, zb + 0.06, '#c9d6e2', 0.7); bx(x - 0.05, x + 0.8, 0.85, 0.92, zb, zb + 0.35, '#e9e6dd'); }
    else if (theme === 'stairs') for (let i = 0; i < 9; i++) bx(x0, x1, 0, 0.19 * (i + 1), z1 - 1.1 - 0.28 * (i + 1), z1 - 1.1 - 0.28 * i, '#8f8a7e');
  }
}

function material(kind) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 }); m.name = kind;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, wearTexture());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aCol; attribute vec4 aFx; attribute vec3 aLoc; varying vec3 vC; varying vec4 vX; varying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aCol; vX = aFx; vL = aLoc;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vC; varying vec4 vX; varying vec3 vL; uniform sampler2D uWear; uniform float uOld; float sR;
      float sh1(vec2 p){ return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `
      { vec3 c = vC; float k = floor(vX.w + 0.5); sR = vX.x; vec2 wv = vec2(vL.x + vL.z, vL.y);
        if (k < 9.5) { /* outdoors */
          if (k > 0.5 && k < 2.5) { /* boards: grain along x (1) or y (2), a gap and a different tone every 14 cm */
            vec2 g = k < 1.5 ? wv : wv.yx; float b = g.y / 0.14; float fw = fwidth(b); float far = smoothstep(0.3, 0.9, fw); float gr = texture2D(uWear, vec2(g.x * 0.07 + sh1(vec2(b, 3.0)), g.y * 1.9)).r;
            c *= mix((0.78 + 0.4 * sh1(vec2(b, 7.0))) * (0.55 + 0.9 * gr), 0.95, far * 0.7); c *= 1.0 - 0.7 * (1.0 - far) * (1.0 - smoothstep(0.04, 0.09 + fw, abs(fract(b) - 0.5) * -1.0 + 0.5)); }
          else if (k > 2.5 && k < 3.5) { float r = vL.x / 0.2; float fw = fwidth(r); c *= mix(0.72 + 0.4 * smoothstep(0.15, 0.4, abs(fract(r) - 0.5)), 0.95, smoothstep(0.3, 1.0, fw)); sR = 0.45; } /* ribbed sheet metal */
          else if (k > 4.5) { vec2 t = vec2(vL.x + vL.z, vL.y) / vec2(1.36, 1.1); vec2 fw = fwidth(t); vec2 f = abs(fract(t) - 0.5); float j = smoothstep(0.492 - fw.x, 0.5 - 0.5 * fw.x, f.x) + smoothstep(0.49 - fw.y, 0.5 - 0.5 * fw.y, f.y); c *= (0.93 + 0.12 * sh1(t + 5.0)) * (0.94 + 0.12 * texture2D(uWear, wv / 1.7).r) * (1.0 - 0.28 * min(j, 1.0) * (1.0 - smoothstep(0.06, 0.2, max(fw.x, fw.y)))); sR = 0.62; } /* stone panels */
          else if (k > 3.5) { vec2 t = vL.xy / vec2(0.2, 0.065); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 fw = fwidth(t); float far = smoothstep(0.3, 0.8, max(fw.x, fw.y)); vec2 f = fract(t); float j = step(0.05, f.x) * step(0.12, f.y); c *= mix(mix(0.55, 0.8 + 0.5 * sh1(t), j), 0.95, far); sR = 0.35; } /* small glazed tiles */
          float w = texture2D(uWear, wv / 3.7).g, s = texture2D(uWear, wv / 6.0).b; float dirt = clamp(smoothstep(0.35, 0.8, w) * 0.35 + s * 0.4 + 0.45 * (1.0 - smoothstep(0.0, 0.5, vL.y)), 0.0, 0.8) * uOld;
          c = mix(c, c * vec3(0.42, 0.39, 0.35), dirt); sR = mix(sR, 0.92, dirt * 0.7);
        } else if (k > 10.5) { vec2 t = vL.xz / 0.45; vec2 fw = fwidth(t); vec2 f = abs(fract(t) - 0.5); c *= 1.0 - 0.3 * step(0.47, max(f.x, f.y)) * (1.0 - smoothstep(0.1, 0.4, max(fw.x, fw.y))); }
        diffuseColor.rgb = k > 9.5 ? c * 0.1 : c; totalEmissiveRadiance = c * vX.z; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = sR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vX.y;');
  };
  return m;
}
function glassMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0x0a0c0d, roughness: 0.05, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 1.1 }); m.name = 'shopglass';
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, wearTexture());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTint; varying float vT; varying vec3 vGp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvT = aTint; vGp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vGp; uniform sampler2D uWear;')
      /* the pane itself is almost clear; what it reflects is added on top, so it must not be faded with the pane */
      .replace('#include <opaque_fragment>', `{ float f = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 5.0); float film = texture2D(uWear, vec2(vGp.x + vGp.z, vGp.y) / 2.9).g;
        float a = clamp(0.1 + vT + 0.65 * f + 0.1 * film, 0.0, 0.92); outgoingLight = min(outgoingLight * 0.9 / a, vec3(1.6)) + vec3(0.05, 0.045, 0.04) * film; diffuseColor.a = a; }
        #include <opaque_fragment>`); };
  return m;
}
function signMaterial(t) {
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.4, alphaTest: 0.5 }); m.name = 'shopsigns';
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGl = aGlow;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGl;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vGl;'); };
  return m;
}

export const frontsOf = id => FRONTS.filter(f => f.b === id);

/* edges: Map(front -> edge of its building); wallFace(edge, x0, x1, y0, y1, front) draws a piece of plain wall */
export function buildShops(edges, wallFace, block, small) {
  const { t, where } = drawAtlas(small), part = [0, 1, 2].map(() => ({ solid: new Buf(), panes: new Buf(), signs: new Buf() })); let sd = 7; const panes = [], rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  for (const [f0, e] of edges) {
    const f = expand(f0, e.L), F = new Front(e, { ...part[e.q[1] < -20 ? 0 : e.q[1] < 200 ? 1 : 2], where }), h = Math.max(f.h || 0, e.H + (f.at ? 0.12 : 0)), fr = f.frame, rev = f.rev || 0.16, wallC = f.wall[1];
    panes.push({ o: F.o, t: F.X, n: F.Z, L: e.L, r: [...(f.glass || []), ...(f.win || [])].map(q => q.slice(0, 4)) }); const holes = [...(f.glass || []), ...(f.win || []), ...(f.door || []), ...(f.open || [])], wall = f.deep ? (a, b, y0, y1) => F.box(a, b, y0, y1, -rev, 0, wallC, 5, 0.7) : (a, b, y0, y1) => wallFace(e, a, b, y0, y1, f, h);
    // the wall, cut around its openings
    const xs = [...new Set([0, e.L, ...holes.flatMap(q => [q[0], q[1]])])].filter(x => x >= 0 && x <= e.L).sort((a, b) => a - b);
    for (let i = 0; i < xs.length - 1; i++) { const a = xs[i], b = xs[i + 1], m = (a + b) / 2; if (b - a < 1e-3) continue; const cut = holes.filter(q => q[0] < m && q[1] > m).map(q => [q[2], q[3]]).sort((p, q) => p[0] - q[0]); let y = 0; for (const [c0, c1] of cut) { if (c0 > y + 1e-3) wall(a, b, y, c0); y = Math.max(y, c1); } if (h > y) wall(a, b, y, h); }
    if (h > e.H + 0.05 && !f.deep) F.box(0, e.L, e.H - 0.2, h, -0.28, -0.02, wallC, 0, 0.9);
    const reveal = (x0, x1, y0, y1, d, c) => { const k = col3(c), fx = [0.85, 0, 0, 0]; F.quad([[x0, y0, 0], [x0, y0, -d], [x0, y1, -d], [x0, y1, 0]], [1, 0, 0], k, fx); F.quad([[x1, y0, -d], [x1, y0, 0], [x1, y1, 0], [x1, y1, -d]], [-1, 0, 0], k, fx); F.quad([[x0, y1, -d], [x1, y1, -d], [x1, y1, 0], [x0, y1, 0]], [0, -1, 0], k, fx); F.quad([[x0, y0, 0], [x1, y0, 0], [x1, y0, -d], [x0, y0, -d]], [0, 1, 0], k, fx); };
    const frame = (x0, x1, y0, y1, n, z, w, door) => { F.box(x0, x1, y0, y0 + w, z - 0.05, z + 0.04, fr, 0, 0.45, 0.4); F.box(x0, x1, y1 - w, y1, z - 0.05, z + 0.04, fr, 0, 0.45, 0.4);
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; F.box(Math.max(x0, x - w / 2), Math.min(x1, x + w / 2), y0 + w, y1 - w, z - 0.05, z + 0.04, fr, 0, 0.45, 0.4); }
      for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n; if (i === door) { const ty = Math.min(2.15, y1 - 0.2); F.box(a, b, ty, ty + 0.07, z - 0.05, z + 0.04, fr, 0, 0.45, 0.4); F.box(a + 0.05, b - 0.05, y0 + w, y0 + 0.24, z - 0.03, z + 0.05, '#8f9396', 0, 0.35, 0.8); F.box(a + 0.12, b - 0.12, 1.0, 1.04, z + 0.05, z + 0.09, '#b9bcbe', 0, 0.3, 0.9); F.box(b - 0.16, b - 0.12, 0.9, 1.35, z + 0.05, z + 0.1, '#b9bcbe', 0, 0.3, 0.9); } } };
    const rooms = [], paper = ['#e8e4d8', '#d9d2bf', '#c9d3dc', '#e3cfc4', '#d6dcc6'];
    for (const [x0, x1, y0, y1, n, door, theme] of f.glass || []) if (theme !== 'stairs') for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, w = (x1 - x0) / n; for (let k = 0; k < 3; k++) if (rnd() < 0.42) { const pw = 0.14 + rnd() * 0.2, ph = pw * (1.2 + rnd() * 0.4), px = a + 0.1 + rnd() * Math.max(0.01, w - pw - 0.2), py = i === door ? 1.45 + rnd() * 0.25 : Math.max(y0 + 0.1, 0.8) + rnd() * 0.75; F.box(px, px + pw, py, Math.min(y1 - 0.1, py + ph), -rev + 0.004, -rev + 0.008, paper[Math.floor(rnd() * 5)], 0, 0.8); F.box(px + pw * 0.12, px + pw * 0.88, py + ph * 0.55, py + ph * 0.88, -rev + 0.009, -rev + 0.011, ['#8f3a34', '#2f4a72', '#3a3a3c', '#8a6a2c'][Math.floor(rnd() * 4)], 0, 0.8); } if (i === door) F.box(a + 0.1, a + w - 0.1, 0.012, 0.03, 0.05, 0.75, '#1a1a1a', 0, 0.95); }
    for (const [x0, x1, y0, y1, n, door, theme] of f.glass || []) { if (!f.deep) reveal(x0, x1, y0, y1, rev, wallC); frame(x0, x1, y0, y1, n, -rev, 0.07, door); F.glass(x0, x1, y0, y1, -rev); const last = rooms[rooms.length - 1]; if (last && last.theme === theme && x0 - last.x1 < 1.2) { last.x1 = x1; last.y1 = Math.max(last.y1, y1); } else rooms.push({ x0, x1, y1, theme }); }
    for (const q of rooms) F.room(Math.max(0.05, q.x0 - 0.1), Math.min(e.L - 0.05, q.x1 + 0.1), 0, q.y1, q.theme, -rev - 0.06, e.b.A > 1000 ? 7 : q.theme === 'stairs' ? 4 : 5.2, rnd);
    // upper windows: frame, glass, and a blind or a dim room just behind
    for (const [x0, x1, y0, y1, n, lit] of f.win || []) {
      reveal(x0, x1, y0, y1, WR, wallC); frame(x0, x1, y0, y1, n, -WR, 0.055, -1); F.glass(x0, x1, y0, y1, -WR, 0.12); const c = col3(lit ? '#ffd9a0' : '#3a4048'), g = lit * 0.5, hh = y1 - y0;
      F.quad([[x0, y0, -1.3], [x1, y0, -1.3], [x1, y1, -1.3], [x0, y1, -1.3]], [0, 0, 1], c, [0.9, 0, 0, 10], [g * 0.45, g * 0.45, g, g]); for (const [x, s] of [[x0, 1], [x1, -1]]) F.quad(s > 0 ? [[x, y0, -0.2], [x, y0, -1.3], [x, y1, -1.3], [x, y1, -0.2]] : [[x, y0, -1.3], [x, y0, -0.2], [x, y1, -0.2], [x, y1, -1.3]], [s, 0, 0], c, [0.9, 0, g * 0.5, 10]); F.quad([[x0, y1, -1.3], [x1, y1, -1.3], [x1, y1, -0.2], [x0, y1, -0.2]], [0, -1, 0], c, [0.9, 0, g, 10]); F.quad([[x0, y0, -0.2], [x1, y0, -0.2], [x1, y0, -1.3], [x0, y0, -1.3]], [0, 1, 0], c, [0.9, 0, g * 0.4, 10]);
      for (let i = 0; i < n; i++) { const a = x0 + (x1 - x0) * i / n, b = x0 + (x1 - x0) * (i + 1) / n, d = [0, 0.3, 0.55, 0.85][Math.floor(rnd() * 4)]; if (d) F.box(a + 0.04, b - 0.04, y1 - d * hh, y1, -WR - 0.12, -WR - 0.09, '#cfc8b8', 10, 0.9, 0, lit ? 0.32 : 0.07); }
      F.box(x0 - 0.08, x1 + 0.08, y0 - 0.09, y0, -0.02, 0.09, '#9a958a', 0, 0.9);
    }
    for (const [x0, x1, y0, y1, c] of f.door || []) { reveal(x0, x1, y0, y1, 0.12, wallC); F.box(x0, x1, y0, y1, -0.2, -0.1, c, 0, 0.5, 0.2); F.box(x1 - 0.16, x1 - 0.08, 0.98, 1.12, -0.1, -0.03, '#a9acad', 0, 0.35, 0.9); }
    for (const [x0, x1, y0, y1, z0, z1, c, k = 0] of f.box || []) F.box(x0, x1, y0, y1, z0, z1, c, k, k === 3 ? 0.45 : 0.75, 0);
    for (const [n, x0, x1, y0, y1, z] of f.sign || []) { if (z > 0.08 && SHOP_SIGNS[n][0] !== CLEAR) F.box(x0 - 0.03, x1 + 0.03, y0 - 0.03, y1 + 0.03, z > 1 ? z - 0.12 : 0, z - 0.006, '#1d1c1b', 0, 0.5, 0.2); F.sign(n, x0, x1, y0, y1, z + 0.004); }
    for (const [n, x, y0, y1, w] of f.blade || []) { F.box(x - 0.09, x + 0.09, y0, y1, 0.1, 0.1 + w, '#1d1c1b', 0, 0.5, 0.2); F.sign(n, x - 0.09, x + 0.09, y0, y1, 0.1, w); }
    for (const [x, y] of f.ac || []) { F.box(x, x + 0.62, y, y + 0.42, 0, 0.42, '#b9b7af', 0, 0.7, 0.1); F.box(x + 0.05, x + 0.57, y + 0.05, y + 0.37, 0.42, 0.43, '#4a4a48', 0, 0.9); }
    for (const [x, y0, y1] of f.pipe || []) { F.box(x - 0.045, x + 0.045, y0, y1, 0.02, 0.11, '#6f6e6a', 0, 0.6, 0.3); for (let y = y0 + 0.5; y < y1; y += 1.8) F.box(x - 0.07, x + 0.07, y, y + 0.04, 0, 0.12, '#4a4a48', 0, 0.6, 0.4); }
    for (const [x0, x1, y0, y1] of f.gate || []) for (let x = x0; x <= x1; x += 0.16) F.box(x - 0.008, x + 0.008, y0, y1, -0.3, -0.285, '#8f9094', 0, 0.4, 0.8);
    for (const [x0, x1, z] of f.fence || []) { for (const y of [0.25, 1.0]) { F.box(x0, x1, y, y + 0.04, z - 0.02, z + 0.02, '#151617', 0, 0.5, 0.4); for (const x of [x0, x1]) F.box(x - 0.02, x + 0.02, y, y + 0.04, 0.2, z, '#151617', 0, 0.5, 0.4); } for (let x = x0; x <= x1; x += 0.14) F.box(x - 0.009, x + 0.009, 0, 1.04, z - 0.009, z + 0.009, '#151617', 0, 0.5, 0.4); block(F, x0, x1, z - 0.06, z + 0.06); }
    for (const [x0, x1, z, hh, c] of f.hoard || []) { // low timber screen around a patio
      const n = Math.max(1, Math.round((x1 - x0) / 1.8)); F.box(x0, x1, 0.08, hh, z - 0.03, z + 0.03, c, 1, 0.8); F.box(x0 - 0.05, x1 + 0.05, hh, hh + 0.05, z - 0.07, z + 0.07, c, 1, 0.8); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; F.box(x - 0.05, x + 0.05, 0, hh + 0.08, z - 0.08, z + 0.05, c, 2, 0.8); }
      for (const x of [x0, x1]) F.box(x - 0.03, x + 0.03, 0.08, hh, 0.3, z, c, 1, 0.8); block(F, x0, x1, z - 0.1, z + 0.1);
    }
    for (const [x0, x1, z] of f.rail || []) { for (const y of [0.55, 1.02]) F.box(x0, x1, y, y + 0.045, z - 0.05, z + 0.022, '#4d5052', 0, 0.45, 0.6); const n = Math.round((x1 - x0) / 1.7); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; F.box(x - 0.025, x + 0.025, 0, 1.02, z - 0.025, z + 0.025, '#4d5052', 0, 0.45, 0.6); } block(F, x0, x1, z - 0.06, z + 0.06); }
    for (const [x, z, n] of f.aboard || []) { const c = '#2a2826'; for (const k of [0, 1]) F.box(x + k * 0.6 - 0.02, x + k * 0.6 + 0.02, 0, 1.02, z - 0.2, z + 0.2, c, 0, 0.7); F.box(x, x + 0.6, 0.16, 1.0, z + 0.1, z + 0.14, c, 0, 0.7); F.box(x, x + 0.6, 0.16, 1.0, z - 0.14, z - 0.1, c, 0, 0.7); F.sign(n, x + 0.03, x + 0.57, 0.2, 0.96, z + 0.146); }
    for (const [x, z, c] of f.brolly || []) { // square patio umbrella, a table and two stools under it
      const k = col3(c), r = 1.45, y0 = 2.35, y1 = 2.95, fx = [0.9, 0, 0, 0], s = 0.38; F.box(x - 0.025, x + 0.025, 0, y1, z - 0.025, z + 0.025, '#3a3a3c', 0, 0.5, 0.5); const q = [[x - r, z + r], [x + r, z + r], [x + r, z - r], [x - r, z - r]]; q.forEach((a, i) => { const b = q[(i + 1) % 4], m = [(a[0] + b[0]) / 2 - x, (a[1] + b[1]) / 2 - z], l = Math.hypot(...m), nn = [m[0] / l * s, 0.92, m[1] / l * s]; F.quad([[a[0], y0, a[1]], [b[0], y0, b[1]], [x, y1, z], [x, y1, z]], nn, k, fx); F.quad([[b[0], y0 - 0.02, b[1]], [a[0], y0 - 0.02, a[1]], [x, y1 - 0.02, z], [x, y1 - 0.02, z]], [0, -1, 0], k.map(v => v * 0.6), fx); const o = 0.012; F.quad([[a[0] + m[0] * o, y0 - 0.2, a[1] + m[1] * o], [b[0] + m[0] * o, y0 - 0.2, b[1] + m[1] * o], [b[0], y0, b[1]], [a[0], y0, a[1]]], [m[0] / l, 0, m[1] / l], k, fx); });
      F.box(x - 0.36, x + 0.36, 0.71, 0.75, z - 0.36, z + 0.36, '#4a4b4d', 0, 0.5, 0.4); for (const d of [-0.75, 0.45]) { F.box(x + d, x + d + 0.34, 0.42, 0.46, z - 0.17, z + 0.17, '#2e2f31', 0, 0.6, 0.3); for (const [u, v] of [[0.02, -0.15], [0.29, -0.15], [0.02, 0.12], [0.29, 0.12]]) F.box(x + d + u, x + d + u + 0.03, 0, 0.42, z + v, z + v + 0.03, '#2e2f31', 0, 0.6, 0.3); }
    }
    for (const [x0, x1, z0, z1] of f.pave || []) F.quad([[x0, 0.05, z1], [x1, 0.05, z1], [x1, 0.05, z0], [x0, 0.05, z0]], [0, 1, 0], col3('#4c4e52'), [0.5, 0, 0, 0]); // dark bands in the paving
    for (const [x, z, w, deep = 0.9] of f.planter || []) { // concrete trough with low planting
      F.box(x - w / 2, x + w / 2, 0, 0.62, z - deep / 2, z + deep / 2, '#a19c90', 0, 0.9); F.box(x - w / 2 - 0.05, x + w / 2 + 0.05, 0.62, 0.74, z - deep / 2 - 0.05, z + deep / 2 + 0.05, '#aba698', 0, 0.9); F.box(x - w / 2 + 0.1, x + w / 2 - 0.1, 0.7, 0.76, z - deep / 2 + 0.09, z + deep / 2 - 0.09, '#3a3024', 0, 1); block(F, x - w / 2, x + w / 2, z - deep / 2, z + deep / 2);
      for (let i = 0, n = Math.round(w * 70); i < n; i++) { const a = x + (rnd() - 0.5) * (w - 0.25), b = z + (rnd() - 0.5) * (deep - 0.24), l = 0.12 + rnd() * 0.22, t = rnd() * 6.283, c = Math.cos(t), d = Math.sin(t), q = 0.05 + rnd() * 0.05, g = 0.75 + rnd() * 0.6, lx = (rnd() - 0.5) * 0.2, lz = (rnd() - 0.5) * 0.2; for (const k of [1, -1]) F.quad([[a - c * q * k, 0.75, b - d * q * k], [a + c * q * k, 0.75, b + d * q * k], [a + lx + c * q * 0.4 * k, 0.75 + l, b + lz + d * q * 0.4 * k], [a + lx - c * q * 0.4 * k, 0.75 + l, b + lz - d * q * 0.4 * k]], [-d * k * 0.6, 0.8, c * k * 0.6], [0.11 * g, 0.15 * g, 0.05 * g], [0.9, 0, 0, 0]); }
    }
    for (const [x0, x1, y0, y1, z, c, n] of f.solar || []) { // glazed lean-to over a shopfront
      const l = Math.hypot(z, y1 - y0), ny = z / l, nz = (y1 - y0) / l, g = col3('#171311'), k = col3(c), at = (x, s, o) => [x, y1 + (y0 - y1) * s + ny * o, z * s + nz * o]; F.quad([at(x0, 1, 0), at(x1, 1, 0), at(x1, 0, 0), at(x0, 0, 0)], [0, ny, nz], g, [0.07, 0, 0, 0]);
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; F.quad([at(x - 0.04, 1, 0.03), at(x + 0.04, 1, 0.03), at(x + 0.04, 0, 0.03), at(x - 0.04, 0, 0.03)], [0, ny, nz], k, [0.45, 0.4, 0, 0]); } F.box(x0, x1, y0 - 0.22, y0, z - 0.1, z + 0.02, c, 0, 0.45, 0.4); F.quad([[x0, y0 - 0.2, 0], [x0, y0 - 0.2, z], [x0, y0, z], [x0, y1, 0]], [-1, 0, 0], k, [0.5, 0.3, 0, 0]); F.quad([[x1, y0 - 0.2, z], [x1, y0 - 0.2, 0], [x1, y1, 0], [x1, y0, z]], [1, 0, 0], k, [0.5, 0.3, 0, 0]); for (const x of [x0, x1 - 0.12]) F.box(x, x + 0.12, 0, y0 - 0.2, z - 0.12, z, c, 0, 0.45, 0.4);
    }
    for (const [x0, x1, z0, z1, kind, gap, banner] of f.patio || []) {
      const T = '#b98d55', post = (x, z, y) => F.box(x - 0.06, x + 0.06, 0, y, z - 0.06, z + 0.06, T, 2, 0.8), n = Math.max(2, Math.round((x1 - x0) / 2.2)), top = kind === 'slat' ? 2.35 : 2.6;
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n; post(x, z1, top); post(x, z0, top + 0.15); F.box(x - 0.04, x + 0.04, top, top + 0.14, z0 - 0.15, z1 + 0.25, T, 1, 0.8); }
      F.box(x0 - 0.1, x1 + 0.1, top + 0.14, top + 0.28, z1 - 0.05, z1 + 0.05, T, 1, 0.8); const hh = kind === 'slat' ? 1.25 : 0.95, seg = (a, b) => { if (b - a < 0.2) return; for (let y = 0.12; y < hh; y += 0.16) F.box(a, b, y, y + (kind === 'slat' ? 0.145 : 0.09), z1 - 0.02, z1 + 0.02, T, 1, 0.8); F.box(a, b, hh, hh + 0.05, z1 - 0.09, z1 + 0.07, T, 1, 0.8); F.box(a, b, 0.42, 0.48, z1 - 0.5, z1 - 0.06, T, 1, 0.8); block(F, a, b, z1 - 0.5, z1 + 0.1); };
      if (gap) { seg(x0, gap[0]); seg(gap[1], x1); } else seg(x0, x1);
      for (const x of [x0, x1]) { for (let y = 0.12; y < hh; y += 0.16) F.box(x - 0.02, x + 0.02, y, y + 0.12, z0, z1, T, 1, 0.8); block(F, x - 0.08, x + 0.08, z0, z1); }
      if (kind === 'pergola') for (let x = x0; x <= x1; x += 0.42) F.box(x - 0.025, x + 0.025, top + 0.28, top + 0.42, z0 - 0.3, z1 + 0.4, T, 1, 0.8);
      else if (kind === 'slat') { F.glass(x0, x1, hh + 0.05, top, z1, 0.14); F.box(x0 - 0.1, x1 + 0.1, top + 0.24, top + 0.34, z0 - 0.4, z1 + 0.3, '#a9adb0', 0, 0.5, 0.2); F.box(x0 - 0.1, x1 + 0.1, top + 0.05, top + 0.2, z1 + 0.05, z1 + 0.2, '#b9bdc0', 0, 0.45, 0.2); }
      else F.box(x0 - 0.15, x1 + 0.15, top + 0.28, top + 0.33, z0 - 0.4, z1 + 0.3, '#5a4a38', 1, 0.85);
      if (banner) F.sign(banner, x0 + 0.1, x1 - 0.1, top - 0.6, top + 0.08, z1 + 0.09);
    }
    for (const [x0, x1, z0, z1, n] of f.gable || []) { // the small roofed bar entrance
      const G = '#1d3329'; for (const x of [x0, x1]) { F.box(x - 0.09, x + 0.09, 0, 2.7, z1 - 0.18, z1, G, 0, 0.6); F.box(x - 0.05, x + 0.05, 0, 2.6, z0, z1 - 0.18, G, 2, 0.6); block(F, x - 0.1, x + 0.1, z0, z1); }
      const m = (x0 + x1) / 2, c = col3(G), fx = [0.55, 0, 0, 3], k = 0.8 / (m - x0 + 0.3), nl = 1 / Math.hypot(k, 1); F.quad([[x0 - 0.3, 2.6, z1 + 0.25], [m, 3.4, z1 + 0.25], [m, 3.4, z0], [x0 - 0.3, 2.6, z0]], [-k * nl, nl, 0], c, fx); F.quad([[m, 3.4, z1 + 0.25], [x1 + 0.3, 2.6, z1 + 0.25], [x1 + 0.3, 2.6, z0], [m, 3.4, z0]], [k * nl, nl, 0], c, fx);
      const A = [[x0 - 0.15, 2.62, z1], [x1 + 0.15, 2.62, z1], [m, 3.3, z1], [m, 3.3, z1]]; F.quad(A, [0, 0, 1], col3('#16231c'), [0.6, 0, 0, 1]); F.box(x0, x1, 2.35, 2.62, z1 - 0.12, z1, G, 0, 0.6); F.sign(n, m - 0.6, m + 0.6, 2.66, 3.02, z1 + 0.012);
    }
    if (f.canopy) { // covered walkway: dark boarded soffit, sloping fascia, round white columns
      const d = 2.1, c = col3('#4a3a2e'), fas = col3('#3d322b'); F.quad([[0, 3.62, 0], [e.L, 3.62, 0], [e.L, 3.42, d], [0, 3.42, d]], [0, -1, 0], c, [0.8, 0, 0, 1]); F.box(0, e.L, 3.42, 4.1, d - 0.1, d, '#3d322b', 0, 0.7); F.quad([[0, 4.1, d], [e.L, 4.1, d], [e.L, 5.0, 0], [0, 5.0, 0]], [0, 0.9, 0.43], fas, [0.85, 0, 0, 3]);
      for (const s of f.units.reduce((a, u) => [...a, a[a.length - 1] + u[3]], [0])) { const x = Math.min(e.L - 0.3, Math.max(0.3, s / f.units.reduce((q, u) => q + u[3], 0) * e.L)), N = 10, R = 0.16; for (let i = 0; i < N; i++) { const p = i / N * 6.2832, q = (i + 1) / N * 6.2832, z = d - 0.45, mm = (p + q) / 2; for (const [r, y0, y1, cc] of [[R, 0.7, 3.44, '#cfccc4'], [R + 0.1, 0, 0.7, '#a39f95']]) F.quad([[x + Math.sin(p) * r, y0, z + Math.cos(p) * r], [x + Math.sin(q) * r, y0, z + Math.cos(q) * r], [x + Math.sin(q) * r, y1, z + Math.cos(q) * r], [x + Math.sin(p) * r, y1, z + Math.cos(p) * r]], [Math.sin(mm), 0, Math.cos(mm)], col3(cc), [0.7, 0, 0, 0]); } block(F, x - 0.25, x + 0.25, d - 0.7, d - 0.2); }
      for (let x = 1.5; x < e.L; x += 3) F.box(x - 0.09, x + 0.09, 3.46, 3.5, 0.9, 1.08, '#ffe2b0', 10, 0.5, 0, 3);
    }
  }
  const grp = new THREE.Group(), geo = (b, extra) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.N, 3)); for (const [n, a, s] of extra) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); return g; };
  const mats = [material('shops'), glassMat(), signMaterial(t)]; grp.userData = { tris: 0 };
  for (const { solid, panes, signs } of part) { // three stretches of street, culled on their own
    const a = new THREE.Mesh(geo(solid, [['aCol', solid.A, 3], ['aFx', solid.B, 4], ['aLoc', solid.U, 3]]), mats[0]), g = new THREE.Mesh(geo(panes, [['aTint', panes.A, 1]]), mats[1]), q = new THREE.Mesh(geo(signs, [['uv', signs.U, 2], ['aGlow', signs.A, 1]]), mats[2]);
    a.castShadow = a.receiveShadow = true; g.renderOrder = 5; for (const m of [a, g, q]) { m.matrixAutoUpdate = false; grp.add(m); } grp.userData.tris += solid.P.length / 9;
  }
  grp.userData.panes = panes; return grp; // panes: where the glass is, for bullets
}
