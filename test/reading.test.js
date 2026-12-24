const test = require('node:test'), assert = require('node:assert/strict');
const { C, sheet, put, flake, letter, shrink, jpeg, read } = require('./help/pictures.js');

for (const m of ['A', 'MERRY CHRISTMAS', 'SEE YOU AT 6:30?\nBRING SOCKS!', '♥♥♥', 'AAAAAAAAAAAAAAAAAAAA'])
  test('reads back ' + JSON.stringify(m), () => { assert.ok(C.fits(m, C.grow(m))); assert.deepEqual(read(flake(m)), [m]); });

for (const m of ['A', 'CO', 'PEACE ON EARTH', '♥♥♥'])
  test('reads the first edition’s print of ' + m, () => assert.deepEqual(read(flake(m, 900, 0, C.plain)), [m]));

test('finds a tilted flake anywhere in a screenshot', () => {
  const p = put(sheet(1100, 1500, [240, 240, 240]), flake('PEACE ON EARTH', 700, 0.23), 310, 480);
  put(p, sheet(500, 40, [30, 30, 30]), 40, 60); // some interface
  assert.deepEqual(read(p), ['PEACE ON EARTH']);
});

test('reads a shrunken, low quality JPEG', () => assert.deepEqual(read(jpeg(shrink(flake('PEACE ON EARTH', 1200), 700), 65)), ['PEACE ON EARTH']));

test('refuses rather than guesses', () => {
  assert.deepEqual(read(sheet(900, 900)), [], 'blank');
  const p = flake('PEACE'), n = p.w;
  for (let i = 0; i < n * n; i++) if (i % n < n * 0.62) p.px.set(C.PAPER, i * 4);
  assert.ok(read(p).every(t => t === null), 'mostly wiped');
  const disc = sheet(700, 700); // perfectly symmetrical, but not a letter
  for (let i = 0; i < 700 * 700; i++) if (Math.hypot(i % 700 - 350, Math.floor(i / 700) - 350) < 300) disc.px.set([230, 240, 245], i * 4);
  assert.ok(read(disc).every(t => t === null), 'a snowball');
});
