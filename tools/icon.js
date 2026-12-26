// Writes a flake on paper to stdout as raw RGBA, 1024 square. See pictures.sh.
const C = require('../crystal.js'), n = 1024;
process.stdout.write(C.paint(C.grow('SNOW').at, C.pixelMap(n, n, { h: n * C.EXTENT / C.P.R, turn: 0 }), new Uint8ClampedArray(n * n * 4)));
