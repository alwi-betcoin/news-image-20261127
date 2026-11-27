// The Friday Meridian — deterministic Node stdlib newspaper generator.
// Draws entry.png (1024x1024) with a hand-made 5x7 bitmap font and a
// hand-rolled PNG encoder (node:zlib only). No network, no packages.
'use strict';
const fs = require('fs');
const zlib = require('zlib');

const W = 1024, H = 1024;
const px = new Uint8Array(W * H * 3);
function setPx(x, y, c) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function rect(x, y, w, h, c) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) setPx(i, j, c); }
function frame(x, y, w, h, c, t) { rect(x, y, w, t, c); rect(x, y + h - t, w, t, c); rect(x, y, t, h, c); rect(x + w - t, y, t, h, c); }
function line(x0, y0, x1, y1, c, t) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy), 1);
  for (let s = 0; s <= n; s++) {
    const x = Math.round(x0 + dx * s / n), y = Math.round(y0 + dy * s / n);
    for (let a = 0; a < (t || 1); a++) for (let b = 0; b < (t || 1); b++) setPx(x + a, y + b, c);
  }
}
function disc(cx, cy, r, c) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) setPx(cx + i, cy + j, c); }
function ring(cx, cy, r, c) { for (let a = 0; a < 360; a += 2) { const rad = a * Math.PI / 180; setPx(Math.round(cx + r * Math.cos(rad)), Math.round(cy + r * Math.sin(rad)), c); } }
function tri(x0, y0, x1, y1, x2, y2, c) {
  const minx = Math.min(x0, x1, x2), maxx = Math.max(x0, x1, x2), miny = Math.min(y0, y1, y2), maxy = Math.max(y0, y1, y2);
  const d = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0); if (!d) return;
  for (let y = miny; y <= maxy; y++) for (let x = minx; x <= maxx; x++) {
    const a = ((x - x0) * (y2 - y0) - (y - y0) * (x2 - x0)) / d;
    const b = ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / d;
    if (a >= 0 && b >= 0 && a + b <= 1) setPx(x, y, c);
  }
}

// ---- 5x7 bitmap font (rows of 5 bits) ----
const F = {
 'A':[14,17,17,31,17,17,17],'B':[30,17,17,30,17,17,30],'C':[14,17,16,16,16,17,14],'D':[30,17,17,17,17,17,30],
 'E':[31,16,16,30,16,16,31],'F':[31,16,16,30,16,16,16],'G':[14,17,16,23,17,17,15],'H':[17,17,17,31,17,17,17],
 'I':[14,4,4,4,4,4,14],'J':[7,2,2,2,2,18,12],'K':[17,18,20,24,20,18,17],'L':[16,16,16,16,16,16,31],
 'M':[17,27,21,21,17,17,17],'N':[17,25,21,19,17,17,17],'O':[14,17,17,17,17,17,14],'P':[30,17,17,30,16,16,16],
 'Q':[14,17,17,17,21,18,13],'R':[30,17,17,30,20,18,17],'S':[15,16,16,14,1,1,30],'T':[31,4,4,4,4,4,4],
 'U':[17,17,17,17,17,17,14],'V':[17,17,17,17,17,10,4],'W':[17,17,17,21,21,27,17],'X':[17,10,4,4,4,10,17],
 'Y':[17,10,4,4,4,4,4],'Z':[31,1,2,4,8,16,31],
 '0':[14,17,19,21,25,17,14],'1':[4,12,4,4,4,4,14],'2':[14,17,1,2,4,8,31],'3':[31,2,4,2,1,17,14],
 '4':[2,6,10,18,31,2,2],'5':[31,16,30,1,1,17,14],'6':[6,8,16,30,17,17,14],'7':[31,1,2,4,8,8,8],
 '8':[14,17,17,14,17,17,14],'9':[14,17,17,15,1,2,12],
 ' ':[0,0,0,0,0,0,0],'.':[0,0,0,0,0,12,12],',':[0,0,0,0,12,4,8],"'":[4,4,8,0,0,0,0],
 '-':[0,0,0,31,0,0,0],':':[0,12,12,0,12,12,0],'/':[1,1,2,4,8,16,16],'(':[2,4,8,8,8,4,2],
 ')':[8,4,2,2,2,4,8],'$':[4,15,20,14,5,30,4],'%':[24,25,2,4,8,19,3],'+':[0,4,4,31,4,4,0],
 '!':[4,4,4,4,4,0,4],'?':[14,17,1,2,4,0,4],'&':[12,18,20,8,21,18,13],';':[0,12,12,0,12,4,8],
 '*':[0,4,21,14,21,4,0],'=':[0,0,31,0,31,0,0],'#':[10,10,31,10,31,10,10]
};
function textW(s, sc) { return s.length * 6 * sc - sc; }
function drawText(x, y, s, sc, c, bold) {
  s = String(s).toUpperCase();
  for (let k = 0; k < s.length; k++) {
    const g = F[s[k]] || F['?'];
    for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) {
      if (g[r] & (16 >> b)) {
        for (let a = 0; a < sc; a++) for (let d = 0; d < sc; d++) setPx(x + k * 6 * sc + b * sc + a, y + r * sc + d, c);
        if (bold) for (let a = 0; a < sc; a++) for (let d = 0; d < sc; d++) setPx(x + k * 6 * sc + b * sc + a + sc, y + r * sc + d, c);
      }
    }
  }
}
function drawTextC(cx, y, s, sc, c, bold) { drawText(Math.round(cx - textW(s, sc) / 2), y, s, sc, c, bold); }
// word-wrap into lines of maxChars; returns lines drawn
function wrapText(x, y, s, maxChars, sc, c, lh, bold) {
  const words = String(s).split(' '); let cur = '', n = 0;
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) { drawText(x, y + n * lh, cur, sc, c, bold); n++; cur = w; }
    else cur = (cur + ' ' + w).trim();
  }
  if (cur) { drawText(x, y + n * lh, cur, sc, c, bold); n++; }
  return n;
}

// ---- PNG encoder ----
function crc32(buf) {
  let table = crc32.t;
  if (!table) { table = crc32.t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; } }
  let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG() {
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    Buffer.from(px.buffer, y * W * 3, W * 3).copy(raw, y * (W * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

// ---- palette ----
const PAPER = [247, 242, 231], INK = [26, 26, 40], RED = [178, 34, 34], BLUE = [36, 74, 140],
  SKY = [174, 205, 232], SEA = [90, 140, 190], LAND = [196, 178, 138], GREY = [110, 110, 118],
  DARK = [52, 56, 68], GOLD = [196, 150, 40], GREEN = [70, 130, 80], WHITE = [252, 250, 244],
  ORANGE = [220, 120, 40], TEAL = [40, 130, 140], BROWN = [130, 92, 60];

// ---- scenes: each draws inside box (x,y,w,h) ----
function sSkyline(x, y, w, h, sun) { // city + parliament dome
  rect(x, y, w, h, SKY); if (sun) disc(x + w - 18, y + 14, 8, GOLD);
  const bw = Math.floor(w / 7);
  for (let i = 0; i < 7; i++) { const bh = 18 + ((i * 37) % 26); rect(x + i * bw + 2, y + h - bh, bw - 4, bh, i % 2 ? DARK : GREY); }
  disc(x + Math.floor(w / 2), y + h - 26, 13, BROWN); rect(x + Math.floor(w / 2) - 16, y + h - 26, 32, 8, BROWN);
  rect(x, y + h - 4, w, 4, DARK);
}
function sSummit(x, y, w, h) { // EU-style building, stars, flags
  rect(x, y, w, h, SKY);
  rect(x + 8, y + h - 34, w - 16, 30, WHITE); frame(x + 8, y + h - 34, w - 16, 30, BLUE, 2);
  for (let i = 0; i < 6; i++) rect(x + 14 + i * Math.floor((w - 28) / 6), y + h - 28, 6, 10, BLUE);
  for (let i = 0; i < 5; i++) { const fx = x + 12 + i * Math.floor((w - 20) / 5); line(fx, y + 8, fx, y + h - 36, INK, 1); rect(fx, y + 8, 10, 6, i % 2 ? GOLD : BLUE); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * Math.PI; setPx(x + Math.floor(w / 2) + Math.round(9 * Math.cos(a)), y + 12 + Math.round(5 * Math.sin(a)), GOLD); setPx(x + Math.floor(w / 2) + Math.round(9 * Math.cos(a)) + 1, y + 12 + Math.round(5 * Math.sin(a)), GOLD); }
}
function sDrone(x, y, w, h) { // drone over city, radar rings
  rect(x, y, w, h, [214, 196, 168]);
  for (let i = 0; i < 6; i++) { const bh = 12 + ((i * 23) % 18); rect(x + i * Math.floor(w / 6) + 1, y + h - bh, Math.floor(w / 6) - 3, bh, GREY); }
  const cx = x + Math.floor(w * 0.62), cy = y + Math.floor(h * 0.34);
  rect(cx - 12, cy - 3, 24, 6, DARK); line(cx - 20, cy - 8, cx - 8, cy - 2, DARK, 2); line(cx + 20, cy - 8, cx + 8, cy - 2, DARK, 2);
  line(cx - 24, cy - 9, cx - 14, cy - 9, INK, 2); line(cx + 14, cy - 9, cx + 24, cy - 9, INK, 2);
  tri(cx - 3, cy + 3, cx + 3, cy + 3, cx, cy + 12, RED);
  ring(x + 16, y + h - 14, 5, RED); ring(x + 16, y + h - 14, 10, RED);
}
function sNuclear(x, y, w, h) {
  rect(x, y, w, h, SKY);
  tri(x + 14, y + h - 8, x + 26, y + 12, x + 38, y + h - 8, GREY); tri(x + 17, y + h - 8, x + 26, y + 20, x + 35, y + h - 8, WHITE);
  rect(x + 46, y + h - 30, w - 58, 22, DARK); rect(x + 50, y + h - 38, 10, 10, RED);
  line(x + 60, y + h - 30, x + 60, y + 8, INK, 1); line(x + 60, y + 8, x + w - 14, y + 8, INK, 1); line(x + w - 20, y + 8, x + w - 20, y + h - 30, INK, 1);
  rect(x, y + h - 6, w, 6, GREEN);
}
function sTrain(x, y, w, h) {
  rect(x, y, w, h, [206, 214, 220]);
  rect(x + 6, y + 14, w - 12, 22, BLUE); rect(x + 6, y + 30, w - 12, 6, RED);
  for (let i = 0; i < 6; i++) rect(x + 12 + i * Math.floor((w - 22) / 6), y + 18, 8, 8, WHITE);
  rect(x, y + 40, w, 3, DARK); for (let i = 0; i < 8; i++) rect(x + 4 + i * Math.floor(w / 8), y + 44, 8, 3, BROWN);
  drawText(x + 8, y + 2, 'COURT', 1, INK);
}
function sTanker(x, y, w, h) {
  rect(x, y, w, Math.floor(h * 0.55), SKY); rect(x, y + Math.floor(h * 0.55), w, h - Math.floor(h * 0.55), SEA);
  const sy = y + Math.floor(h * 0.42);
  tri(x + 10, sy + 12, x + w - 8, sy + 12, x + w - 24, sy + 22, RED); rect(x + 16, sy, w - 36, 12, DARK);
  rect(x + 24, sy - 8, 16, 8, WHITE); rect(x + w - 40, sy - 10, 10, 10, GREY);
  for (let i = 0; i < 5; i++) line(x + 14 + i * 16, y + h - 6, x + 20 + i * 16, y + h - 10, WHITE, 1);
  line(x + 30, sy + 16, x + 44, sy + 26, ORANGE, 2);
}
function sRefinery(x, y, w, h) {
  rect(x, y, w, h, [232, 208, 170]);
  for (let i = 0; i < 3; i++) { const tx = x + 12 + i * Math.floor(w / 3); rect(tx, y + 16, 12, h - 22, GREY); rect(tx, y + 12, 12, 5, DARK); tri(tx + 6, y + 2, tx + 2, y + 12, tx + 10, y + 12, ORANGE); }
  rect(x, y + h - 6, w, 6, BROWN); line(x + 6, y + h - 14, x + w - 6, y + h - 14, DARK, 2);
}
function sRubble(x, y, w, h) {
  rect(x, y, w, h, [216, 200, 178]);
  tri(x + 6, y + h - 6, x + 30, y + 14, x + 52, y + h - 6, GREY); tri(x + 40, y + h - 6, x + 62, y + 24, x + w - 6, y + h - 6, DARK);
  rect(x + 14, y + h - 20, 8, 8, WHITE); line(x + 8, y + h - 30, x + 40, y + h - 12, BROWN, 2);
  disc(x + w - 16, y + 12, 7, ORANGE);
}
function sBoat(x, y, w, h) {
  rect(x, y, w, Math.floor(h * 0.5), SKY); rect(x, y + Math.floor(h * 0.5), w, Math.floor(h * 0.5), SEA);
  const by = y + Math.floor(h * 0.44);
  tri(x + 14, by + 10, x + w - 14, by + 10, x + w - 30, by + 20, BROWN); rect(x + 24, by + 2, w - 52, 8, WHITE);
  for (let i = 0; i < 4; i++) disc(x + 32 + i * 14, by + 4, 2, INK);
  line(x + w - 24, by - 12, x + w - 24, by + 2, INK, 1); rect(x + w - 24, by - 12, 10, 6, RED);
}
function sMissile(x, y, w, h) {
  rect(x, y, w, h, [198, 208, 224]);
  const mx = x + Math.floor(w / 2);
  tri(mx - 6, y + h - 10, mx, y + 8, mx + 6, y + h - 10, GREY); rect(mx - 6, y + h - 22, 12, 6, RED);
  tri(mx - 12, y + h - 4, mx, y + h - 16, mx + 12, y + h - 4, ORANGE);
  ring(mx, y + 16, 4, GOLD); disc(mx, y + 16, 2, GOLD);
  rect(x, y + h - 4, w, 4, DARK);
}
function sMine(x, y, w, h) {
  rect(x, y, w, h, [210, 196, 170]);
  tri(x, y + h, x + Math.floor(w / 2), y + 6, x + w, y + h, BROWN);
  rect(x + Math.floor(w / 2) - 9, y + h - 24, 18, 16, DARK); frame(x + Math.floor(w / 2) - 11, y + h - 27, 22, 20, BROWN, 2);
  for (let i = 0; i < 6; i++) line(x + 6 + i * 5, y + 4, x + 3 + i * 5, y + 14, BLUE, 1);
  disc(x + 16, y + h - 12, 4, GOLD);
}
function sSatellite(x, y, w, h) {
  rect(x, y, w, h, [24, 30, 54]);
  for (let i = 0; i < 14; i++) setPx(x + (i * 37) % w, y + (i * 23) % h, WHITE);
  const cx = x + Math.floor(w / 2), cy = y + Math.floor(h / 2);
  rect(cx - 8, cy - 6, 16, 12, GOLD); rect(cx - 30, cy - 4, 18, 8, BLUE); rect(cx + 12, cy - 4, 18, 8, BLUE);
  for (let i = 0; i < 3; i++) { line(cx - 28 + i * 6, cy - 4, cx - 28 + i * 6, cy + 4, WHITE, 1); line(cx + 14 + i * 6, cy - 4, cx + 14 + i * 6, cy + 4, WHITE, 1); }
  ring(cx, cy, 16, TEAL);
}
function sCricket(x, y, w, h) {
  rect(x, y, w, h, GREEN);
  rect(x + Math.floor(w / 2) - 7, y + 8, 14, h - 16, LAND);
  rect(x + Math.floor(w / 2) - 5, y + 12, 2, 8, WHITE); rect(x + Math.floor(w / 2) + 3, y + 12, 2, 8, WHITE);
  disc(x + Math.floor(w / 2) + 14, y + h - 16, 3, RED);
  line(x + Math.floor(w / 2) - 16, y + h - 22, x + Math.floor(w / 2) - 8, y + h - 10, BROWN, 2);
  disc(x + Math.floor(w / 2) - 18, y + h - 26, 3, BLUE);
}
function sChart(x, y, w, h) {
  rect(x, y, w, h, WHITE); frame(x, y, w, h, GREY, 1);
  const pts = [[4, 0.7], [0.2, 0.55], [0.38, 0.62], [0.55, 0.35], [0.72, 0.42], [0.88, 0.18]];
  for (let i = 0; i + 1 < pts.length; i++) line(x + Math.floor(pts[i][0] * w) || x + 4, y + Math.floor(pts[i][1] * h), x + Math.floor(pts[i + 1][0] * w), y + Math.floor(pts[i + 1][1] * h), RED, 2);
  for (let i = 0; i < 4; i++) line(x + 3, y + 8 + i * Math.floor(h / 4), x + w - 3, y + 8 + i * Math.floor(h / 4), [210, 210, 214], 1);
}
function sRocket(x, y, w, h) {
  rect(x, y, w, h, [30, 40, 70]);
  for (let i = 0; i < 10; i++) setPx(x + (i * 29) % w, y + (i * 17) % h, WHITE);
  const rx = x + Math.floor(w / 2);
  tri(rx - 6, y + 30, rx, y + 6, rx + 6, y + 30, WHITE); rect(rx - 6, y + 30, 12, 12, GREY);
  tri(rx - 10, y + 42, rx, y + 30, rx + 10, y + 42, ORANGE); tri(rx - 5, y + 42, rx, y + 34, rx + 5, y + 42, GOLD);
}

// ---- compose ----
rect(0, 0, W, H, PAPER);
rect(0, 0, W, 4, INK); rect(0, 6, W, 2, INK);
drawTextC(512, 16, 'THE FRIDAY MERIDIAN', 5, INK, true);
drawTextC(512, 58, 'FRIDAY, 27 NOVEMBER 2026', 3, RED, true);
rect(8, 88, W - 16, 2, INK);
drawTextC(512, 96, '43 STORIES - 6 CONTINENTS - ONE DAY', 2, INK, true);
drawTextC(512, 122, 'EUROPE 9 - MIDDLE EAST 7 - ASIA 10 - AFRICA 4 - AMERICAS 7 - OCEANIA 4 - WORLD 2', 1, BLUE, true);
rect(8, 136, W - 16, 1, GREY);

// The Day in Numbers
drawText(8, 142, 'THE DAY IN NUMBERS', 1, INK, true);
const NUMS = [
  ['65 OF 130', 'NZ SEATS: COALITION ONE SHORT OF A MAJORITY'],
  ['$97', 'BRENT CRUDE, UP 4.5% ON THE WEEK'],
  ['168', 'HONG KONG FIRE VICTIMS REMEMBERED, 1 YEAR ON'],
  ['32 PFLOPS', 'MOST POWERFUL COMPUTER EVER IN ORBIT'],
  ['318', 'RUNS CHASED IN 41.3 OVERS IN DOHA SEMI'],
  ['7,000 T', 'DIESEL ABOARD TANKER CAPSIZED OFF IBIZA']
];
NUMS.forEach((n, i) => {
  const bx = 8 + i * 169;
  frame(bx, 154, 165, 44, INK, 1);
  drawText(bx + 6, 157, n[0], 2, RED, true);
  wrapText(bx + 6, 175, n[1], 25, 1, INK, 8);
});

// Heroes
const HEROES = [
  { tag: 'OCEANIA - WELLINGTON', scene: sSkyline, head: 'NZ FINAL COUNT: NO MAJORITY', sub: 'COALITION WINS 65 OF 130 SEATS, ONE SHORT. PM LUXON NEEDS CENTRIST OPPORTUNITY (7 SEATS) TO STAY IN POWER.' },
  { tag: 'EUROPE - BRUSSELS', scene: sSummit, head: 'EU BUDGET SUMMIT ENDS WITH NO DEAL', sub: 'TALKS ON THE 2028-34 BUDGET BREAK UP; THE EUR 45BN UKRAINE LOAN STILL SPLITS THE 27 CAPITALS.' },
  { tag: 'MIDDLE EAST - KUWAIT', scene: sDrone, head: 'DRONE KILLS 2 ITALIANS IN KUWAIT', sub: 'STRIKE BLAMED ON IRAN; TEHRAN DENIES IT. ARAB AND EUROPEAN GOVERNMENTS CONDEMN THE ATTACK.' }
];
HEROES.forEach((hh, i) => {
  const hx = 8 + i * 338;
  frame(hx, 202, 330, 218, INK, 2);
  hh.scene(hx + 4, 206, 322, 108);
  drawText(hx + 8, 320, hh.tag, 1, BLUE, true);
  wrapText(hx + 8, 332, hh.head, 26, 2, INK, 17, true);
  wrapText(hx + 8, 372, hh.sub, 52, 1, INK, 10);
});
rect(8, 426, W - 16, 1, GREY);

// Grid of 12
drawText(8, 432, 'MORE OF FRIDAY', 2, INK, true);
const GRID = [
  { s: sNuclear, h: 'IAEA SEEKS TRUCE AT ZAPORIZHZHIA', b: "CEASEFIRE TALKS TO REPAIR THE POWER LINK AT EUROPE'S BIGGEST NUCLEAR PLANT", r: 'EUROPE' },
  { s: sTrain, h: 'TRAIN ATTACKER GUILTY, 14 COUNTS', b: 'UK JURY: MAN TRIED TO MURDER 14 PEOPLE, 10 OF THEM ON A TRAIN', r: 'EUROPE' },
  { s: sTanker, h: 'TANKER CAPSIZES OFF IBIZA', b: 'DIESEL SHIP OVERTURNS; ONE CREW DEAD, SIX INJURED, NO BIG SPILL', r: 'EUROPE' },
  { s: sRefinery, h: 'HOUTHI HIT HALTS JAZAN REFINERY', b: 'ONE WORKER KILLED AS STRIKE STOPS THE SAUDI PLANT; OIL JUMPS', r: 'MIDEAST' },
  { s: sRubble, h: '10 KILLED IN GAZA STRIKES', b: 'DEPUTY EDUCATION MINISTER AMONG THE DEAD; 19 KILLED IN 48 HOURS', r: 'MIDEAST' },
  { s: sBoat, h: 'SEOUL SENDS 6 NORTH KOREANS HOME', b: 'RESCUED FROM A DRIFTING BOAT; A SEVENTH CHOSE TO STAY IN THE SOUTH', r: 'ASIA' },
  { s: sMissile, h: 'KIM ORDERS MORE NUKES DEPLOYED', b: 'PYONGYANG LEADER TOURS NUCLEAR SITES, DEMANDS WIDER DEPLOYMENT', r: 'ASIA' },
  { s: sMine, h: 'RAIN STOPS MINE RESCUE IN JAVA', b: '13 WORKERS STILL TRAPPED IN AN ILLEGAL GOLD MINE IN WEST JAVA', r: 'ASIA' },
  { s: sDrone, h: 'UN CONDEMNS BLUE NILE STRIKES', b: "DRONE STRIKES KILLED 17 CIVILIANS IN SUDAN'S BLUE NILE REGION", r: 'AFRICA' },
  { s: sChart, h: 'BLACK FRIDAY: SHORT SESSION', b: 'US STOCKS REOPEN BRIEFLY; ONLINE SALES HIT $82.5BN SINCE NOV 1', r: 'AMERICAS' },
  { s: sSatellite, h: 'AI MODEL TRAINED IN ORBIT', b: 'LIBRA SATELLITE RUNS AT 32 PFLOPS; QWEN3-32B TRAINED IN SPACE', r: 'ASIA' },
  { s: sCricket, h: 'BRAR STRIKES ON TEST DEBUT', b: 'NZ 77-1 AT LUNCH IN CHRISTCHURCH; CONWAY LBW FOR 31', r: 'OCEANIA' }
];
GRID.forEach((g, i) => {
  const gx = 8 + (i % 4) * 254, gy = 456 + Math.floor(i / 4) * 66;
  frame(gx, gy, 250, 62, GREY, 1);
  g.s(gx + 3, gy + 5, 72, 52);
  drawText(gx + 80, gy + 4, g.r, 1, BLUE, true);
  wrapText(gx + 80, gy + 13, g.h, 27, 1, INK, 9, true);
  wrapText(gx + 80, gy + 33, g.b, 27, 1, INK, 8);
});
rect(8, 660, W - 16, 1, GREY);

// Also on Friday (28 one-liners, two columns)
drawText(8, 666, 'ALSO ON FRIDAY', 2, INK, true);
const ALSO = [
  'EUROPE: ZELENSKYY WARNS OF NEW MASS RUSSIAN STRIKE',
  'EUROPE: DEPARDIEU TO STAND TRIAL ON RAPE CHARGE',
  'EUROPE: SWEDEN SUMMONS RUSSIAN ENVOY OVER AIRSPACE',
  'EUROPE: FRENCH PRODUCER PRICES JUMP 9.6% IN OCT',
  'EUROPE: UK CALLS 100,000 RESERVISTS TO DRILLS',
  'MIDEAST: ARAB STATES CONDEMN HASAKAH DAESH ATTACK',
  'MIDEAST: ISRAEL STRIKES SOUTH LEBANON; DRONES OVER BEIRUT',
  'MIDEAST: IRAQ SEALS PASHTA CROSSING WITH IRAN',
  'MIDEAST: SAUDI TOURISM GROWTH TOPS WORLD SINCE 2019',
  'ASIA: HONG KONG MARKS 1 YEAR SINCE FIRE KILLED 168',
  'ASIA: SEOUL COURT UPHOLDS EX-PRESIDENT ACQUITTAL',
  'ASIA: TEAR GAS AT DHAKA GARMENT-WORKER PROTESTS',
  "ASIA: FIRE AT BANGKOK'S PATTHAVIKORN MARKET",
  'ASIA: THAILAND TO HOST 2027 VOLLEYBALL NATIONS FINALS',
  'ASIA: SRI LANKA A CHASE 318, REACH RISING STARS FINAL',
  'AFRICA: GUINEA ORDERS CONAKRY CLEAN-UP BY DEC 31',
  'AFRICA: ABIY ACCUSES ERITREA OF ARMING REBELS',
  'AFRICA: GUINEA-BISSAU JUNTA PUSHES POLLS TO 2028',
  'AMERICAS: FEDEX JET OFF MIAMI RUNWAY; FLIGHTS RESUME',
  'AMERICAS: EAGLES RALLY PAST COWBOYS; 59-YD FIELD GOAL',
  'AMERICAS: BRADESCO CHIEF TO BE BRAZIL FINANCE MINISTER',
  'AMERICAS: PROTESTS IN MEXICO OVER US EXTRADITION REFUSAL',
  'AMERICAS: EL SALVADOR MEGA-PRISON DRAWS LEADERS',
  'AMERICAS: US APPROVES $621.9M MORE AID FOR UKRAINE',
  'OCEANIA: ROCKET LAB FLIES 14TH ELECTRON FOR SYNSPECTIVE',
  'OCEANIA: ASX EDGES UP AS EUROPE RALLIES',
  'WORLD: FIFA CONFIRMS CYBERATTACK; 12GB TAKEN',
  'WORLD: BRENT NEAR $97, FIRST WEEKLY GAIN IN A MONTH'
];
let ay1 = 690, ay2 = 690;
ALSO.forEach((a, i) => {
  const txt = (i + 1) + '. ' + a;
  if (i < 14) { ay1 += wrapText(8, ay1, txt, 54, 1, INK, 9) * 9 + 3; }
  else { ay2 += wrapText(352, ay2, txt, 54, 1, INK, 9) * 9 + 3; }
});

// Where it happened — small world map
drawText(700, 666, 'WHERE IT HAPPENED', 2, INK, true);
(function map() {
  const mx = 700, my = 690, mw = 316, mh = 128;
  rect(mx, my, mw, mh, [168, 196, 224]); frame(mx, my, mw, mh, INK, 1);
  rect(mx + 8, my + 12, 66, 32, LAND); rect(mx + 26, my + 48, 32, 38, LAND);      // Americas
  rect(mx + 92, my + 8, 42, 24, LAND); rect(mx + 96, my + 36, 46, 44, LAND);       // Europe + Africa
  rect(mx + 140, my + 10, 96, 36, LAND); rect(mx + 196, my + 48, 30, 22, LAND);    // Asia + SE Asia
  rect(mx + 238, my + 62, 48, 24, LAND);                                           // Oceania
  const dots = [[52, 30], [104, 18], [128, 22], [100, 28], [152, 30], [160, 40], [146, 36], [226, 20], [230, 16], [214, 56], [128, 52], [262, 74], [268, 78], [176, 44]];
  dots.forEach(d => { disc(mx + d[0], my + d[1], 4, WHITE); disc(mx + d[0], my + d[1], 3, RED); });
  drawText(mx + 6, my + mh - 12, 'RED DOTS: WHERE FRIDAY HAPPENED', 1, INK, true);
})();

// By the clock
drawText(700, 830, 'BY THE CLOCK - UTC', 2, INK, true);
const CLOCK = [
  '00:20 NZ 77-1 AT LUNCH, CHRISTCHURCH TEST',
  '01:00 NZ FINAL COUNT DECLARED, WELLINGTON',
  '01:36 BESIKTAS MATCH HALTED AMID CLASHES',
  '02:14 ZELENSKYY WARNS OF MAJOR RUSSIAN STRIKE',
  '02:29 IRAN DENIES KUWAIT DRONE ATTACK',
  '02:41 TRUMP URGES PUTIN TO PULL BACK',
  '03:13 ARAB STATES CONDEMN HASAKAH ATTACK',
  '03:31 TANKER CAPSIZES NEAR IBIZA',
  '04:44 SEOUL REPATRIATES SIX NORTH KOREANS'
];
CLOCK.forEach((c, i) => drawText(700, 856 + i * 11, c, 1, INK));

// Footer
rect(8, 962, W - 16, 2, INK);
drawText(8, 970, 'SOURCES: REUTERS, AP, AFP, BBC, AL JAZEERA, BLOOMBERG, ARAB NEWS, EQS, KCNA', 1, INK);
drawText(8, 982, 'DATE CHECK: KEPT OUT AS FIRST REPORTED 26 NOV OR EARLIER: KENYA EBOLA-COURT RULING, EGYPT TANKER FIRE,', 1, INK);
drawText(8, 992, 'SPACEX 1M-SATELLITE APPROVAL, ECB SUCCESSION, US THANKSGIVING STORM (ITS FRIDAY SEQUEL IS ABOVE).', 1, INK);
drawTextC(512, 1006, 'EVERY STORY HAPPENED, OR WAS FIRST REPORTED, ON FRIDAY 27 NOVEMBER 2026', 1, RED, true);

fs.writeFileSync(__dirname + '/entry.png', encodePNG());
console.log('wrote entry.png');
