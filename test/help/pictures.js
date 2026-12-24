// Helpers: print letters to pixels, then treat the pixels the way the world does.
const C = require('../../crystal.js');

const sheet = (w, h, rgb = C.PAPER) => {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < px.length; i += 4) { px.set(rgb, i); px[i + 3] = 255; }
  return { px, w, h };
};
const put = (to, from, X, Y) => { for (let y = 0; y < from.h; y++) to.px.set(from.px.subarray(y * from.w * 4, (y + 1) * from.w * 4), ((Y + y) * to.w + X) * 4); return to; };

// One flake (tone: C.plain gives the first edition's print).
const flake = (text, size = 900, turn = 0, tone) => ({
  px: C.paint(C.grow(text).at, C.pixelMap(size, size, { h: size * C.EXTENT / C.P.R, turn }), new Uint8ClampedArray(size * size * 4), tone), w: size, h: size,
});
// A whole letter, laid out as the page lays it out.
const letter = (text, size = 800) => {
  const { flakes } = C.split(text), g = C.hang(flakes.length), out = sheet(g.cols * size, g.rows * size);
  flakes.forEach((f, i) => put(out, flake(f.text, size, g.at[i].turn), Math.round((g.at[i].x - 0.5) * size), Math.round((g.at[i].y - 0.5) * size)));
  return out;
};

// Shrink by averaging, to width w.
const shrink = (p, w) => {
  const k = p.w / w, h = Math.round(p.h / k), out = sheet(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = [0, 0, 0]; let m = 0;
    for (let v = Math.floor(y * k); v < Math.min(p.h, (y + 1) * k); v++) for (let u = Math.floor(x * k); u < Math.min(p.w, (x + 1) * k); u++) {
      const a = (Math.min(u + 1, (x + 1) * k) - Math.max(u, x * k)) * (Math.min(v + 1, (y + 1) * k) - Math.max(v, y * k)), o = (v * p.w + u) * 4;
      for (let c = 0; c < 3; c++) s[c] += a * p.px[o + c]; m += a;
    }
    for (let c = 0; c < 3; c++) out.px[(y * w + x) * 4 + c] = s[c] / m;
  }
  return out;
};

// JPEG's loss, brightness channel: 8x8 cosine transform, standard table, rounded.
// Colour is dropped altogether, which is worse than any JPEG does.
const TABLE = [16,11,10,16,24,40,51,61,12,12,14,19,26,58,60,55,14,13,16,24,40,57,69,56,14,17,22,29,51,87,80,62,18,22,37,56,68,109,103,77,24,35,55,64,81,104,113,92,49,64,78,87,103,121,120,101,72,92,95,98,112,100,103,99];
const COS = Array.from({ length: 64 }, (_, i) => Math.cos((2 * (i & 7) + 1) * (i >> 3) * Math.PI / 16) * ((i >> 3) ? 0.5 : Math.SQRT1_2 / 2));
const jpeg = (p, quality) => {
  const s = quality < 50 ? 5000 / quality : 200 - 2 * quality, q = TABLE.map(v => Math.max(1, Math.floor((v * s + 50) / 100))), out = sheet(p.w, p.h);
  const b = new Float64Array(64), t = new Float64Array(64);
  const turn = back => { // along rows then columns
    for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { let v = 0; for (let n = 0; n < 8; n++) v += b[r * 8 + n] * (back ? COS[n * 8 + k] : COS[k * 8 + n]); t[r * 8 + k] = v; }
    for (let c = 0; c < 8; c++) for (let k = 0; k < 8; k++) { let v = 0; for (let n = 0; n < 8; n++) v += t[n * 8 + c] * (back ? COS[n * 8 + k] : COS[k * 8 + n]); b[k * 8 + c] = v; }
  };
  for (let Y = 0; Y < p.h; Y += 8) for (let X = 0; X < p.w; X += 8) {
    const at = i => (Math.min(p.h - 1, Y + (i >> 3)) * p.w + Math.min(p.w - 1, X + (i & 7))) * 4;
    for (let i = 0; i < 64; i++) { const o = at(i); b[i] = Math.round(0.299 * p.px[o] + 0.587 * p.px[o + 1] + 0.114 * p.px[o + 2]) - 128; }
    turn(false); for (let i = 0; i < 64; i++) b[i] = Math.round(b[i] / q[i]) * q[i]; turn(true);
    for (let i = 0; i < 64; i++) if (Y + (i >> 3) < p.h && X + (i & 7) < p.w) out.px.fill(b[i] + 128, at(i), at(i) + 3);
  }
  return out;
};
const read = p => C.readPicture(p.px, p.w, p.h);

module.exports = { C, sheet, put, flake, letter, shrink, jpeg, read };
