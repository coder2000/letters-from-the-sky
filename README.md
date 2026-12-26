# Letters from the Sky

Type a message and it becomes the weather a snowflake grows through. A longer
letter falls as several flakes. The words can be read back from nothing but the
picture, even a screenshot or a JPEG of it.

**Try it: https://lettersfromthesky.ca/**

Or open `index.html`, or run `npm start` and visit http://127.0.0.1:8123. There is
nothing to install. `npm test` runs the tests (Node 22 or later).

The picture shown when the site is shared, `og.jpg`, holds a letter too.
`tools/pictures.sh` redraws it and the icons (needs Chrome and ImageMagick).

## How it works

- **Growing.** `crystal.js` runs Reiter's 2005 snow-crystal automaton on 1/12 of
  a hexagonal lattice; mirror symmetry supplies the rest. A test checks this
  against a plain full-lattice version, cell for cell.
- **Writing.** 64 characters, three symbols each. A symbol sets how much vapour
  is added per step (4 levels) for 16 steps. The letter repeats until the
  crystal reaches full size, so every flake is the same width.
- **Splitting.** What one flake can't hold goes on to the next, up to 9, cut
  between words. Flakes are read row by row, so the sheet must stay upright
  (give or take a tilt).
- **Printing.** Brightness records when each cell froze: a slow fade from old to
  new, with a finer ripple (the ribs) on top.
- **Finding.** Each bright blob gets a centre from its centre of mass, a tilt from
  its six tips and a size from its reach. All are then refined until the twelve
  mirror images agree best.
- **Reading.** A beam search grows candidate letters one symbol at a time and
  drops those that stop matching. An answer is given only if it regrows exactly
  the same outline.

## What was learned on the way

- Outline alone was not enough. After one wrong symbol, the outline usually took
  more than half of the remaining growth to contradict it. Adding ice age fixed it.
- The first edition blamed JPEG for smearing the ice's age. The outline in fact
  came through untouched; the print was at fault, giving each symbol one grey
  level. Ribs give it about ten times the contrast, and look more like ice.
- Small pictures blur cells into their neighbours. Paper has one known shade, so
  the light that reaches it measures the blur, which can then be undone.
- In random trials with ImageMagick, 197 of 198 letters were read back from
  JPEGs (quality 60 to 95), screenshots, tilted pictures and shrunken snowfalls.
  The other was refused, not misread. So far nothing has been misread.

## Limits

- About 35 characters to a flake and 300 to a letter. Upper case only.
- Every flake must be whole, and about 600 px across to be safe. Down to 480 px
  often works, slowly; 450 px mostly does not.
- Flat pictures only. A photo of a screen or a printout has not been tried.
- Changing any growth constant in `P` makes older flakes unreadable; a test
  guards this. First edition prints (no ribs) still read: 169 of 169 in a trial.
- This is hiding, not encryption. Anyone with the reader can read a flake.
