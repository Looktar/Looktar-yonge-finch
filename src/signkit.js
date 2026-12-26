// Shared by the shop sign drawings (shops.js, shops_yonge.js): font stacks and small canvas helpers.
export const SANS = '"Helvetica Neue", Arial, "Apple SD Gothic Neo", "Malgun Gothic", "PingFang SC", "Microsoft YaHei", sans-serif', SERIF = 'Georgia, "Times New Roman", serif', ROUND = '"Arial Rounded MT Bold", "Trebuchet MS", ' + SANS, SCRIPT = '"Snell Roundhand", "Segoe Script", "Brush Script MT", ' + SERIF;
export const CLEAR = 'rgba(0,0,0,0)';
export const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
export const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
export const ring = (g, x, y, r, lw, c) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
export const poly = (g, p, c) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
export const word = (g, t, x, y, px, c, font = SANS, max) => { g.font = `bold ${px}px ${font}`; g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, max); };
// text that runs down a tall banner
export const down = (g, t, x, y, px, c, font = SANS) => { g.save(); g.translate(x, y); g.rotate(Math.PI / 2); word(g, t, 0, 0, px, c, font); g.restore(); };
