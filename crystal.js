/*
 * Letters from the Sky: the crystal and the codec.
 *
 * Growth is Reiter's hexagonal cellular automaton (2005). A crystal with
 * perfect sixfold mirror symmetry only has 1/12 of its cells independent, so
 * we simulate just that wedge: a cell is (ring a, offset m), 0 <= m <= a/2.
 *
 * Only + and * on doubles are used while growing, so every IEEE-754 machine
 * grows bit-for-bit the same crystal. The reader depends on that.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Crystal = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const P = {
    R: 120,          // the crystal is finished when its tips reach this ring
    pad: 16,         // the crystal only feels vapour this many rings beyond its tip
    beta: 0.42,      // vapour in the cloud at the start and at the far edge
    steps: 16,       // automaton steps per symbol
    seed: 8,         // every crystal starts as the same plain plate, this big
    seedGamma: 0.002,
    span: 2400,      // steps covered by the tone ramp, oldest ice to newest
    gammas: [0.0002, 0.0022, 0.0055, 0.011], // vapour added, by symbol
  };

  // 64 characters, three base-4 symbols each. Index 0 ends the letter.
  const ALPHABET = '\u0000 ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?\'"-:;&()/+=*#@%$<>♥~_\n';

  const idx = (a, m) => (((a + 1) * (a + 1)) >> 2) + m;

  // Any axial cell (q, r) folds onto the wedge.
  function fold(q, r) {
    const x = Math.abs(q), y = Math.abs(r), z = Math.abs(q + r);
    const a = Math.max(x, y, z);
    return idx(a, Math.min(x + y + z - a - Math.min(x, y, z), Math.min(x, y, z)));
  }

  function lattice(p) {
    const N = p.R + p.pad, n = idx(N + 1, 0);
    const nbr = new Int32Array(n * 6), ring = new Int16Array(n), copies = new Uint8Array(n);
    for (let a = 0; a <= N; a++) for (let m = 0; m <= a >> 1; m++) {
      const i = idx(a, m), q = a - m, r = m; // rings: |q+r| = a
      ring[i] = a;
      [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].forEach(([dq, dr], k) => {
        const j = fold(q + dq, r + dr);
        nbr[i * 6 + k] = j < n ? j : n; // n is the far edge, always beta
      });
    }
    return { n, N, nbr, ring, u: new Float64Array(n + 1).fill(p.beta) }; // u is scratch space for step()
  }

  const cache = new Map();
  function getLattice(p) {
    const k = p.R + ':' + p.pad;
    if (!cache.has(k)) cache.set(k, lattice(p));
    return cache.get(k);
  }

  class Crystal {
    constructor(p = P) {
      this.p = p; this.L = getLattice(p);
      const n = this.L.n;
      this.s = new Float64Array(n + 1).fill(p.beta);
      this.wet = new Uint8Array(n + 1);    // frozen, or touching ice
      this.ice = new Uint8Array(n + 1);
      this.t = 0; this.tip = 0; this.count = 0;
      this.born = [];                       // cells frozen in the latest step
      this.at = new Float32Array(n + 1).fill(-1); // step at which each cell froze
      this.s[0] = 1; this._freeze(0);
      while (this.tip < p.seed) this.step(p.seedGamma);
      this.t0 = this.t;                     // the letter starts here
    }
    clone() {
      const c = Object.create(Crystal.prototype);
      c.p = this.p; c.L = this.L; c.s = this.s.slice();
      c.wet = this.wet.slice(); c.ice = this.ice.slice(); c.at = this.at.slice(); c.t0 = this.t0;
      c.t = this.t; c.tip = this.tip; c.count = this.count; c.born = [];
      return c;
    }
    _freeze(i) {
      this.ice[i] = 1; this.wet[i] = 1; this.at[i] = this.t; this.count++;
      if (this.L.ring[i] > this.tip) this.tip = this.L.ring[i];
      for (let k = i * 6, e = k + 6; k < e; k++) if (this.L.nbr[k] < this.L.n) this.wet[this.L.nbr[k]] = 1;
      this.born.push(i);
    }
    step(gamma) {
      const { nbr, u } = this.L, { s, wet, ice } = this;
      const n = idx(this.tip + this.p.pad, 0), rim = idx(this.tip + this.p.pad + 1, 0);
      for (let i = 0; i < rim; i++) u[i] = wet[i] ? 0 : s[i];
      for (let i = 0, k = 0; i < n; i++, k += 6) {
        if (ice[i]) continue;
        const sum = u[nbr[k]] + u[nbr[k + 1]] + u[nbr[k + 2]] + u[nbr[k + 3]] + u[nbr[k + 4]] + u[nbr[k + 5]];
        s[i] = wet[i] ? s[i] + gamma + sum * 0.08333333333333333
                      : u[i] * 0.5 + sum * 0.08333333333333333;
      }
      this.born = []; this.t++;
      for (let i = 0; i < n; i++) if (!ice[i] && s[i] >= 1) this._freeze(i);
    }
    get done() { return this.tip >= this.p.R; }
  }

  function clean(text) {
    return [...text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
      .replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/\u2764\ufe0f?/g, '♥')]
      .filter(c => ALPHABET.indexOf(c) > 0).join('');
  }
  const symbolsOf = v => [v >> 4, (v >> 2) & 3, v & 3];
  function encode(text) {
    const out = [];
    for (const c of text + '\u0000') out.push(...symbolsOf(ALPHABET.indexOf(c)));
    return out;
  }

  const gammaAt = (sy, c) => c.p.gammas[sy[Math.floor((c.t - c.t0) / c.p.steps) % sy.length]];

  // The letter repeats until the crystal is full grown.
  function grow(text, p = P) {
    const sy = encode(text), c = new Crystal(p);
    while (!c.done) c.step(gammaAt(sy, c));
    return c;
  }
  // Did the whole letter fit? The last few symbols need some later growth to
  // leave a readable mark, so a letter may not run right up to the tips.
  const TAIL = 8;
  const fits = (text, c) => c.t - c.t0 >= (encode(text).length + TAIL) * c.p.steps;

  // Letters too long for one crystal fall as several. Pieces join up with
  // nothing between them, so a piece keeps the space it was cut after.
  const MOST = 9;
  const grown = new Map(); // text -> crystal, so typing only regrows the last flake
  function growOnce(text) {
    let c = grown.get(text);
    if (!c) { if (grown.size > 200) grown.clear(); grown.set(text, c = grow(text)); }
    return c;
  }
  function split(text) {
    const out = [];
    let rest = text;
    while (rest && out.length < MOST) {
      const holds = n => { const t = rest.slice(0, n); return fits(t, growOnce(t)); };
      let cut = 0;
      if (rest.length <= 60 && holds(rest.length)) cut = rest.length;
      for (let n = Math.min(60, rest.length - 1); !cut && n > 0; n--) if (/\s/.test(rest[n - 1]) && holds(n)) cut = n;
      for (let n = Math.min(60, rest.length); !cut; n--) if (n === 1 || holds(n)) cut = n; // one very long word
      const t = rest.slice(0, cut);
      out.push({ text: t, crystal: growOnce(t) });
      rest = rest.slice(cut);
    }
    return { flakes: out, rest };
  }

  /* ---- the print: crystal -> pixels ---- */

  // Newest ice is thinnest. Paper is far darker than any ice, so shape and
  // thickness can both be read from brightness alone.
  const PAPER = [9, 38, 74], THICK = [252, 253, 250], THIN = [48, 116, 176];
  const EXTENT = 0.455;                     // centre to tip, as a share of the side
  const pitch = (size, p) => size * EXTENT / p.R;

  // How thin (0 to 1) is ice that froze at step t? A slow fade says roughly
  // when; ribs, like those on real snow crystals, say exactly when. The fade
  // alone gives a letter's symbol one grey level, which JPEG wipes out.
  const RIB = 0.25, RIBS = 200;             // rib depth, and steps from rib to rib
  const wave = x => 1 - Math.abs(2 * (x - Math.floor(x)) - 1);
  const ribbed = (t, p = P) => Math.min(1, t / p.span) * (1 - RIB) + RIB * wave(t / RIBS);
  const plain = (t, p = P) => Math.min(1, t / p.span); // the first edition's print

  // For each pixel: the three surrounding cells and their weights.
  // (x, y) is the crystal's centre, h the distance between cells, turn its tilt.
  function pixelMap(width, height = width, { x: mx = (width - 1) / 2, y: my = (height - 1) / 2, h = pitch(width, P), turn = 0 } = {}, p = P) {
    const n = getLattice(p).n, cos = Math.cos(turn), sin = Math.sin(turn);
    const cell = new Int32Array(width * height * 3), wt = new Float32Array(width * height * 3);
    for (let y = 0, o = 0; y < height; y++) for (let x = 0; x < width; x++, o += 3) {
      const dx = (x - mx) * cos + (y - my) * sin, dy = (y - my) * cos - (x - mx) * sin;
      // One lattice axis points straight up, so the crystal stands on a tip.
      const q = dx / (h * 0.8660254037844386), r = dy / h - q / 2;
      const q0 = Math.floor(q), r0 = Math.floor(r), a = q - q0, b = r - r0;
      const t = a + b < 1 ? [[0, 0, 1 - a - b], [1, 0, a], [0, 1, b]] : [[1, 1, a + b - 1], [1, 0, 1 - b], [0, 1, 1 - a]];
      for (let k = 0; k < 3; k++) {
        cell[o + k] = Math.min(n, fold(q0 + t[k][0], r0 + t[k][1])); wt[o + k] = t[k][2];
      }
    }
    return { width, height, cell, wt, soft: Math.min(0.5, 0.6 / h) };
  }

  // at: step each cell froze, or -1. Writes RGBA into out.
  function paint(at, map, out, tone = ribbed) {
    const { cell, wt, soft } = map, lo = 0.5 - soft / 2, thin = Float32Array.from(at, t => t < 0 ? -1 : tone(t));
    for (let i = 0, o = 0; i < cell.length; i += 3, o += 4) {
      let w = 0, t = 0, v = 0; // the 4th power gives each cell a flat, legible core
      for (let k = i; k < i + 3; k++) { const f = thin[cell[k]]; if (f >= 0) { const g = wt[k] ** 4; w += wt[k]; v += g; t += g * f; } }
      const cover = w <= lo ? 0 : Math.min(1, (w - lo) / soft);
      const age = cover ? t / v : 0;
      for (let k = 0; k < 3; k++) {
        const ice = THICK[k] + (THIN[k] - THICK[k]) * age;
        out[o + k] = PAPER[k] + (ice - PAPER[k]) * cover; // out rounds for us (Uint8Clamped)
      }
      out[o + 3] = 255;
    }
    return out;
  }

  // Where n flakes hang on a sheet, in reading order: rows, shorter ones centred.
  // Sizes are shares of one flake's square tile.
  function hang(n) {
    const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), at = [];
    for (let r = 0, left = n; r < rows; r++) {
      const k = Math.ceil(left / (rows - r)); left -= k;
      for (let c = 0; c < k; c++) at.push({ x: (cols - k) / 2 + c + 0.5, y: r + 0.5, turn: n === 1 ? 0 : (((at.length * 0.618 + 0.3) % 1) - 0.5) * Math.PI / 3 });
    }
    return { cols, rows, at };
  }

  /* ---- pixels -> what each cell looks like ---- */

  const light = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
  const L0 = light(...THICK), L1 = light(...THIN), DARK = (light(...PAPER) - L0) / (L1 - L0);
  const EDGE = (1 + DARK) / 2;              // thinner than this is paper

  // Brightness only: JPEG keeps it far better than colour.
  function thinness(rgba) {
    const f = new Float32Array(rgba.length >> 2);
    for (let i = 0, o = 0; i < f.length; i++, o += 4) f[i] = Math.max(0, Math.min(DARK, (light(rgba[o], rgba[o + 1], rgba[o + 2]) - L0) / (L1 - L0)));
    return f;
  }

  const spots = new Map();
  function getSpots(p) { // every cell of the whole crystal: offset from the centre, and wedge cell
    const k = p.R + ':' + p.pad;
    if (!spots.has(k)) {
      const X = [], Y = [], I = [];
      for (let q = -p.R; q <= p.R; q++) for (let r = Math.max(-p.R, -q - p.R); r <= Math.min(p.R, p.R - q); r++) { X.push(q * 0.8660254037844386); Y.push(r + q / 2); I.push(fold(q, r)); }
      spots.set(k, { X: Float64Array.from(X), Y: Float64Array.from(Y), I: Int32Array.from(I) });
    }
    return spots.get(k);
  }

  // How well does a crystal at this spot explain the picture? The share of the
  // brightness pattern that repeats in all twelve mirror images. It peaks
  // sharply when centre, size and tilt are all right.
  function symmetry(f, w, h, at, p = P) {
    const { X, Y, I } = getSpots(p), n = idx(p.R + 1, 0), sum = new Float64Array(n), num = new Uint8Array(n);
    const cos = Math.cos(at.turn) * at.h, sin = Math.sin(at.turn) * at.h;
    let all = 0, sq = 0;
    for (let k = 0; k < I.length; k++) {
      const x = at.x + X[k] * cos - Y[k] * sin, y = at.y + X[k] * sin + Y[k] * cos, x0 = Math.floor(x), y0 = Math.floor(y);
      let v = DARK;
      if (x0 >= 0 && y0 >= 0 && x0 < w - 1 && y0 < h - 1) {
        const o = y0 * w + x0, a = x - x0, b = y - y0;
        v = (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + w] * (1 - a) + f[o + w + 1] * a) * b;
      }
      sum[I[k]] += v; num[I[k]]++; all += v; sq += v * v;
    }
    let between = 0; for (let i = 0; i < n; i++) if (num[i]) between += sum[i] * sum[i] / num[i];
    const base = all * all / I.length;
    return { power: between - base, share: (between - base) / (sq - base || 1) };
  }

  // Find every whole crystal in a picture, at any place, size or tilt.
  // Returned in reading order: row by row.
  function find(f, w, h, p = P) {
    const k = Math.max(1, Math.round(Math.max(w, h) / 600)), W = Math.ceil(w / k), H = Math.ceil(h / k);
    const on = new Uint8Array(W * H); // coarse, so hair-thin branches stay joined
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (f[y * w + x] < EDGE) on[Math.floor(y / k) * W + Math.floor(x / k)] = 1;
    const found = [], todo = [];
    for (let s = 0; s < on.length; s++) {
      if (on[s] !== 1) continue;
      const blob = []; todo.push(s); on[s] = 2;
      while (todo.length) {
        const c = todo.pop(), x = c % W, y = (c - x) / W; blob.push(c);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const X = x + dx, Y = y + dy, o = Y * W + X;
          if (X >= 0 && Y >= 0 && X < W && Y < H && on[o] === 1) { on[o] = 2; todo.push(o); }
        }
      }
      if (blob.length < 200) continue;
      // Sixfold symmetry puts the centre of mass at the centre.
      let n = 0, sx = 0, sy = 0; const px = [];
      for (const c of blob) {
        const x0 = (c % W) * k, y0 = Math.floor(c / W) * k;
        for (let y = y0; y < Math.min(h, y0 + k); y++) for (let x = x0; x < Math.min(w, x0 + k); x++) if (f[y * w + x] < EDGE) { n++; sx += x; sy += y; px.push(x, y); }
      }
      const cx = sx / n, cy = sy / n; let far = 0;
      for (let i = 0; i < px.length; i += 2) far = Math.max(far, Math.hypot(px[i] - cx, px[i + 1] - cy));
      if (far < p.R * 0.8) continue;
      let c6 = 0, s6 = 0; // the six tips give the tilt, to within a sixth of a turn
      for (let i = 0; i < px.length; i += 2) {
        const dx = px[i] - cx, dy = px[i + 1] - cy;
        if (Math.hypot(dx, dy) > far * 0.93) { const a = 6 * Math.atan2(dx, -dy); c6 += Math.cos(a); s6 += Math.sin(a); }
      }
      let at = { x: cx, y: cy, h: far / (p.R + 0.4), turn: Math.atan2(s6, c6) / 6 }, best = symmetry(f, w, h, at, p);
      if (best.share < 0.3) continue;
      const step = { x: 1.2, y: 1.2, h: at.h * 0.006, turn: 0.006 };
      for (let round = 0; round < 9; round++) {
        for (let again = 0, moved = true; moved && again < 6; again++) {
          moved = false;
          for (const key of ['h', 'x', 'y', 'turn']) for (const way of [1, -1]) {
            const t = { ...at, [key]: at[key] + way * step[key] }, s = symmetry(f, w, h, t, p);
            if (s.power > best.power) { at = t; best = s; moved = true; break; }
          }
        }
        for (const key in step) step[key] /= 2;
      }
      if (best.share > 0.6) found.push({ ...at, share: best.share });
    }
    found.sort((a, b) => a.y - b.y);
    const rows = [];
    for (const c of found) { const row = rows[rows.length - 1]; if (row && c.y - row[0].y < c.h * p.R) row.push(c); else rows.push([c]); }
    return rows.flatMap(r => r.sort((a, b) => a.x - b.x));
  }

  // How thin is each wedge cell? Averages the flat core of all its (up to 12)
  // copies, leaving out the outliers. Paper is -1.
  //
  // In small or resized pictures each cell bleeds into its six neighbours. Paper
  // has one known shade, so how much light reaches paper beside ice measures
  // the bleeding, and it can then be undone.
  function scan(f, w, h, at, p = P) {
    const { X, Y, I } = getSpots(p), n = getLattice(p).n, got = Array.from({ length: n }, () => []);
    const cos = Math.cos(at.turn) * at.h, sin = Math.sin(at.turn) * at.h, rad = 0.3 * at.h + 0.5;
    for (let k = 0; k < I.length; k++) {
      const x = at.x + X[k] * cos - Y[k] * sin, y = at.y + X[k] * sin + Y[k] * cos;
      let s = 0, m = 0;
      for (let v = Math.max(0, Math.ceil(y - rad)); v <= Math.min(h - 1, y + rad); v++) for (let u = Math.max(0, Math.ceil(x - rad)); u <= Math.min(w - 1, x + rad); u++) {
        const g = Math.min(1, rad - Math.sqrt((u - x) ** 2 + (v - y) ** 2));
        if (g > 0) { s += g * f[v * w + u]; m += g; }
      }
      if (m) got[I[k]].push(s / m);
    }
    const raw = new Float64Array(n + 1).fill(DARK), { nbr } = getLattice(p), inner = idx(p.R, 0);
    got.forEach((g, i) => {
      if (!g.length) return;
      g.sort((a, b) => a - b);
      const cut = g.length >> 2; let s = 0;
      for (let j = cut; j < g.length - cut; j++) s += g[j];
      raw[i] = s / (g.length - 2 * cut);
    });
    let up = 0, down = 0;
    for (let i = 0; i < inner; i++) if (raw[i] >= EDGE) {
      let m = 0; for (let k = i * 6; k < i * 6 + 6; k++) if (raw[nbr[k]] < EDGE) m += DARK - raw[nbr[k]];
      up += m * (DARK - raw[i]); down += m * m;
    }
    const bleed = Math.min(0.09, down ? up / down : 0);
    // Printed ice runs out past its own cell, so until a picture is quite blurred
    // paper hardly reaches the core. Fitted to JPEGs from 450 to 1200 px.
    const shore = Math.max(0, Math.min(0.7, 20 * (bleed - 0.008)));
    let sharp = raw;
    for (let round = 0; round < 12 && bleed > 0.002; round++) {
      const last = sharp; sharp = raw.slice();
      for (let i = 0; i < idx(p.R + 1, 0); i++) {
        let m = 0, got = 0;
        for (let k = i * 6; k < i * 6 + 6; k++) { const by = raw[i] < EDGE && raw[nbr[k]] >= EDGE ? shore : 1; m += by * last[nbr[k]]; got += by; }
        sharp[i] = Math.max(0, Math.min(DARK, (raw[i] - bleed * m) / (1 - got * bleed)));
      }
    }
    const seen = Float32Array.from(sharp, v => v < EDGE ? Math.min(1, v) : -1);
    seen.bleed = bleed;
    return seen;
  }

  /* ---- reading: grow every plausible letter, keep those that match ---- */

  // A beam search, as a generator so a page can draw while it runs. The outline
  // survives nearly anything, so ice where the picture shows paper rules a
  // letter out at once. Thickness gets noisy, so one cell's misfit counts only
  // up to a cap. `sigma` is how far off a cell's thinness may be.
  function* search(seen, { sigma, width, margin = 60, cap = 9, tone = ribbed, p = P }) {
    const Q = 255, T = p.span + 1, now = new Float32Array((Q + 1) * T), late = new Float32Array((Q + 1) * T);
    for (let s = 0; s <= Q; s++) for (let t = T - 1, m = cap; t >= 0; t--) {
      const v = Math.min(cap, ((tone(t, p) - s / Q) / sigma) ** 2), o = s * T + t;
      late[o] = m; now[o] = v; m = Math.min(m, v); // late: the least it can cost to freeze after t
    }
    const row = Int32Array.from(seen, v => v < 0 ? -1 : Math.round(v * Q) * T), cells = [];
    for (let i = 0; i < getLattice(p).n; i++) if (row[i] >= 0) cells.push(i);
    const start = new Crystal(p);
    let beam = [{ c: start, e: 0, v: 0, text: '', sy: null }], tried = 0;
    for (let depth = 0; depth < 400; depth++) {
      const next = []; let best = Infinity;
      for (const b of beam) for (let g = 0; g < 4; g++) {
        if (b.sy && b.sy[depth % b.sy.length] !== g) continue; // past the full stop: it repeats
        const c = b.c.clone(); let e = b.e, ok = true; tried++;
        for (let k = 0; k < p.steps && ok && !c.done; k++) {
          c.step(p.gammas[g]);
          if (c.t >= T) ok = false;
          else for (const i of c.born) { if (row[i] < 0) { ok = false; break; } e += now[row[i] + c.t]; }
          if (e > best + margin) ok = false;
        }
        if (!ok) continue;
        let f = e; for (const i of cells) if (!c.ice[i]) f += late[row[i] + c.t];
        if (f > best + margin) continue;
        const n = { c, e, f, v: b.v * 4 + g, text: b.text, sy: b.sy };
        if (!n.sy && depth % 3 === 2) {
          if (n.v === 0) { if (!n.text) continue; n.sy = encode(n.text); }
          else n.text += ALPHABET[n.v];
          n.v = 0;
        }
        if (f < best) best = f;
        next.push(n);
      }
      beam = next.filter(n => n.f <= best + margin).sort((a, b) => a.f - b.f).slice(0, width);
      if (!beam.length) return null;
      yield { depth, tried, alive: beam.length, text: beam[0].text, closed: !!beam[0].sy, crystal: beam[0].c, beam };
      if (beam[0].c.done) break;
    }
    const found = beam.find(b => b.sy && b.c.done);
    return found ? { text: found.text, tried, crystal: found.c } : null;
  }

  // Regrow a letter from scratch: what share of all cells agree on being ice?
  function agreement(text, seen, p = P) {
    const c = grow(text, p), n = idx(p.R + 1, 0); let same = 0;
    for (let i = 0; i < n; i++) if ((seen[i] >= 0) === (c.ice[i] === 1)) same++;
    return same / n;
  }

  // Ribs make neighbouring cells differ; the first edition's plain fade does so less.
  function roughness(seen, p = P) {
    const { nbr } = getLattice(p); let s = 0, n = 0;
    for (let i = 0; i < idx(p.R, 0); i++) if (seen[i] >= 0) for (let k = i * 6; k < i * 6 + 6; k++) if (seen[nbr[k]] >= 0) { s += Math.abs(seen[i] - seen[nbr[k]]); n++; }
    return s / n;
  }

  // Quick looks first, then a harder one. Only a letter that regrows exactly the
  // same crystal counts, so the reader says "no letter" rather than guess.
  function* read(seen, p = P) {
    if (seen.reduce((n, v) => n + (v >= 0), 0) < 600) return null;
    const looks = [[ribbed, 0.012, 40, 60], [ribbed, 0.025, 80, 35], [ribbed, 0.035, 100, 30], [ribbed, 0.035, 300, 40]];
    // The rougher the ice, the less likely a first edition print, but always check:
    // plain prints run from 0.02 to 0.09, ribbed ones from 0.07.
    const rough = roughness(seen, p);
    looks.splice(rough < 0.065 ? 0 : rough < 0.085 ? 1 : 3, 0, [plain, 0.0015, 150, 60]);
    for (const [tone, sigma, width, margin] of looks) {
      const r = yield* search(seen, { sigma, width, margin, tone, p });
      if (r && agreement(r.text, seen, p) === 1) return r;
    }
    return null;
  }
  const run = g => { let r; do r = g.next(); while (!r.done); return r.value; };

  // A whole picture, start to finish. Null marks a flake that could not be read.
  function readPicture(rgba, w, h) {
    const f = thinness(rgba);
    return find(f, w, h).map(at => run(read(scan(f, w, h, at)))?.text ?? null);
  }

  return {
    P, ALPHABET, PAPER, THIN, THICK, EXTENT, MOST, Crystal, clean, encode, gammaAt, grow, fits, split, fold, idx, getLattice,
    ribbed, plain, pixelMap, paint, hang, thinness, find, scan, roughness, search, read, run, readPicture, agreement,
  };
});
