import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cleanName, completeLines, createGrid, isValidGame, toggleSquare, uniqueSongs } from './game.js';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const songs = read('songs.json');
const { size } = read('config.json');
const squares = size * size;

const newGame = () => ({
  name: 'Test',
  songs: createGrid(songs, size),
  ticked: Array(squares).fill(false),
  seenLines: [],
});
const play = (game, ...taps) => {
  const celebrations = [];
  for (const square of taps) {
    const result = toggleSquare(game, square, size);
    game = result.game;
    celebrations.push(result.celebrate);
  }
  return { game, celebrations };
};
const row = (i) => Array.from({ length: size }, (_, step) => i * size + step);
const column = (i) => Array.from({ length: size }, (_, step) => step * size + i);

test('the song list has no repeated songs and fills the grid', () => {
  assert.equal(uniqueSongs(songs).length, songs.length);
  assert.ok(songs.length >= squares);
});

test('1000 grids are all different and never repeat a song inside', () => {
  const seen = new Set();
  for (let i = 0; i < 1000; i++) {
    const grid = createGrid(songs, size);
    assert.equal(grid.length, squares);
    assert.equal(uniqueSongs(grid).length, squares);
    seen.add(JSON.stringify(grid));
  }
  assert.equal(seen.size, 1000);
});

test('every song is equally likely in every square', () => {
  const rounds = 35000;
  const counts = new Map();
  for (let i = 0; i < rounds; i++) {
    createGrid(songs, size).forEach((song, square) => {
      const key = `${song.title}|${square}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
  }
  const expected = rounds / songs.length;
  assert.equal(counts.size, songs.length * squares);
  for (const [key, count] of counts) {
    assert.ok(Math.abs(count - expected) < 7 * Math.sqrt(expected), `${key}: ${count}`);
  }
});

test('too few different songs is refused', () => {
  assert.throws(() => createGrid(songs.slice(0, squares - 1), size), RangeError);
  assert.throws(() => createGrid(Array(squares).fill(songs[0]), size), RangeError);
  assert.equal(createGrid(songs.slice(0, squares), size).length, squares);
});

test('rows and columns are lines, diagonals are not', () => {
  const tick = (list) => Array.from({ length: squares }, (_, i) => list.includes(i));
  assert.deepEqual(completeLines(tick(row(1)), size).map((l) => l.key), ['row-1']);
  assert.deepEqual(completeLines(tick(column(2)), size).map((l) => l.key), ['column-2']);
  assert.deepEqual(completeLines(tick(row(0).map((step) => step * (size + 1))), size), []);
  assert.equal(completeLines(tick([...tick([]).keys()]), size).length, size * 2);
});

test('only the first line is celebrated, and once', () => {
  const first = play(newGame(), ...row(0));
  assert.deepEqual(first.celebrations.slice(-2), [null, 'line']);
  assert.deepEqual(play(first.game, 0, 0).celebrations, [null, null]);
  assert.ok(play(first.game, ...row(1)).celebrations.every((c) => c === null));
});

test('a line made by mistake does not use up the celebration of another one', () => {
  const mistake = play(newGame(), ...row(0), 0);
  assert.equal(play(mistake.game, ...column(1).slice(1)).celebrations.at(-1), 'line');
});

test('the last square is a bingo, also after an undo', () => {
  const all = play(newGame(), ...Array(squares).keys());
  assert.equal(all.celebrations.at(-1), 'bingo');
  assert.deepEqual(play(all.game, 5, 5).celebrations, [null, 'bingo']);
});

test('names are trimmed and limited', () => {
  assert.equal(cleanName('  Maria   del Mar '), 'Maria del Mar');
  assert.equal([...cleanName('🎉'.repeat(50))].length, 20);
  assert.equal(cleanName('   '), '');
});

test('damaged saved games are refused', () => {
  assert.ok(isValidGame(newGame(), size));
  assert.ok(!isValidGame(null, size));
  assert.ok(!isValidGame({ ...newGame(), ticked: [] }, size));
  assert.ok(!isValidGame({ ...newGame(), songs: Array(squares).fill(null) }, size));
  assert.ok(!isValidGame(newGame(), size + 1));
});
