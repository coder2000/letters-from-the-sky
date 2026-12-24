const test = require('node:test'), assert = require('node:assert/strict');
const { letter, shrink, jpeg, read } = require('./help/pictures.js');
const LETTER = 'IT SNOWED ALL NIGHT AND THE GARDEN HAS GONE QUIET. THE DOG REFUSES TO BELIEVE IN IT. SOUP ON SUNDAY?';

test('a long letter reads back in order', () => assert.equal(read(letter(LETTER)).join(''), LETTER));
test('a long letter survives being shrunk and sent as a JPEG', () => assert.equal(read(jpeg(shrink(letter(LETTER), 1300), 75)).join(''), LETTER));
