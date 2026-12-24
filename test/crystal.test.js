const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto');
const C = require('../crystal.js');

test('fold sends all twelve mirror images of a cell to one place', () => {
  for (const [q, r] of [[5, 2], [7, 0], [4, 4], [9, 3]]) {
    const seen = new Set(); let a = q, b = r;
    for (let i = 0; i < 6; i++) { [a, b] = [-b, a + b]; seen.add(C.fold(a, b)); seen.add(C.fold(b, a)); }
    assert.equal(seen.size, 1);
  }
  const all = new Set();
  for (let q = -30; q <= 30; q++) for (let r = -30; r <= 30; r++) if (Math.abs(q + r) <= 30) all.add(C.fold(q, r));
  assert.equal(all.size, C.idx(31, 0));
  assert.equal(Math.max(...all), C.idx(31, 0) - 1);
});

test('the wedge grows exactly what a full, unfolded lattice grows', () => {
  const p = { ...C.P, R: 26 }, c = new C.Crystal(p), gs = C.encode('SNOW');
  const N = 60, W = 2 * N + 1, at = (q, r) => (r + N) * W + q + N;
  let s = new Float64Array(W * W).fill(p.beta), ice = new Uint8Array(W * W); s[at(0, 0)] = 1; ice[at(0, 0)] = 1;
  const D = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]];
  const step = g => {
    const wet = (q, r) => ice[at(q, r)] || D.some(([a, b]) => ice[at(q + a, r + b)]);
    const u = s.map(() => p.beta), next = s.slice();
    for (let q = 1 - N; q < N; q++) for (let r = 1 - N; r < N; r++) u[at(q, r)] = wet(q, r) ? 0 : s[at(q, r)];
    for (let q = 2 - N; q < N - 1; q++) for (let r = 2 - N; r < N - 1; r++) {
      const i = at(q, r); if (ice[i]) continue;
      const m = D.reduce((t, [a, b]) => t + u[at(q + a, r + b)], 0) / 12;
      next[i] = wet(q, r) ? s[i] + g + m : s[i] / 2 + m;
    }
    s = next; for (let i = 0; i < s.length; i++) if (s[i] >= 1) ice[i] = 1;
  };
  for (let t = 0; t < c.t0; t++) step(p.seedGamma);
  while (!c.done) { const g = C.gammaAt(gs, c); c.step(g); step(g); }
  for (let q = -26; q <= 26; q++) for (let r = -26; r <= 26; r++) if (Math.abs(q + r) <= 26)
    assert.equal(ice[at(q, r)], c.ice[C.fold(q, r)], `cell ${q},${r}`);
});

test('clean keeps what ice can hold', () => {
  assert.equal(C.clean('Joyeux Noël ❤️ “hi” 雪'), 'JOYEUX NOEL ♥ "HI" ');
});

// This fingerprint was taken from the first edition's code.
test('growth has not changed, so flakes already sent stay readable', () => {
  const h = crypto.createHash('sha256').update(new Uint8Array(C.grow('MERRY CHRISTMAS').at.buffer)).digest('hex');
  assert.equal(h.slice(0, 16), '0482162f35a3d250');
});

test('split loses nothing and every piece fits', () => {
  const joined = ({ flakes, rest }) => flakes.map(f => f.text).join('') + rest;
  const text = 'IT SNOWED ALL NIGHT AND THE GARDEN HAS GONE QUIET. THE DOG REFUSES TO BELIEVE IN IT.', cut = C.split(text);
  assert.equal(joined(cut), text);
  assert.ok(cut.flakes.length > 1 && cut.flakes.every(f => C.fits(f.text, f.crystal)));
  assert.ok(cut.flakes.slice(0, -1).every(f => f.text.endsWith(' ')), 'cut between words');
  assert.equal(joined(C.split('X'.repeat(90))), 'X'.repeat(90), 'one very long word');
  const long = 'SNOW '.repeat(200).trim(), full = C.split(long);
  assert.equal(full.flakes.length, C.MOST);
  assert.equal(joined(full), long, 'what does not fit is handed back');
});
