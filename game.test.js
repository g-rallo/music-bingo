import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  areValidSizes,
  cleanName,
  completeLines,
  createGrid,
  gameSize,
  isValidGame,
  shortTitle,
  songsFromSpotify,
  toggleSquare,
  uniqueSongs,
} from './game.js';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url)));
const songs = read('songs.json');
const { sizes, defaultSize } = read('config.json');

test('the song list has no repeated songs and fills the biggest grid', () => {
  assert.equal(uniqueSongs(songs).length, songs.length);
  assert.ok(songs.length >= Math.max(...sizes) ** 2);
});

test('sizes that cannot be used are refused', () => {
  assert.ok(areValidSizes(sizes, defaultSize));
  assert.ok(!areValidSizes(undefined, 4));
  assert.ok(!areValidSizes([], undefined));
  assert.ok(!areValidSizes([3, 4], 5));
  for (const bad of [1, 3.5, '3', null]) assert.ok(!areValidSizes([bad, 4], 4));
});

for (const size of sizes) {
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
      const result = toggleSquare(game, square);
      game = result.game;
      celebrations.push(result.celebrate);
    }
    return { game, celebrations };
  };
  const row = (i) => Array.from({ length: size }, (_, step) => i * size + step);
  const column = (i) => Array.from({ length: size }, (_, step) => step * size + i);
  const sizeTest = (name, run) => test(`${size}x${size}: ${name}`, run);

  sizeTest('1000 grids are all different and never repeat a song inside', () => {
    const seen = new Set();
    for (let i = 0; i < 1000; i++) {
      const grid = createGrid(songs, size);
      assert.equal(grid.length, squares);
      assert.equal(uniqueSongs(grid).length, squares);
      seen.add(JSON.stringify(grid));
    }
    assert.equal(seen.size, 1000);
  });

  sizeTest('every song is equally likely in every square', () => {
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

  sizeTest('too few different songs is refused', () => {
    assert.throws(() => createGrid(songs.slice(0, squares - 1), size), RangeError);
    assert.throws(() => createGrid(Array(squares).fill(songs[0]), size), RangeError);
    assert.equal(createGrid(songs.slice(0, squares), size).length, squares);
  });

  sizeTest('rows and columns are lines, diagonals are not', () => {
    const tick = (list) => Array.from({ length: squares }, (_, i) => list.includes(i));
    assert.deepEqual(completeLines(tick(row(1)), size).map((l) => l.key), ['row-1']);
    assert.deepEqual(completeLines(tick(column(2)), size).map((l) => l.key), ['column-2']);
    assert.deepEqual(completeLines(tick(row(0).map((step) => step * (size + 1))), size), []);
    assert.equal(completeLines(tick([...tick([]).keys()]), size).length, size * 2);
  });

  sizeTest('only the first line is celebrated, and once', () => {
    const first = play(newGame(), ...row(0));
    assert.deepEqual(first.celebrations.slice(-2), [null, 'line']);
    assert.deepEqual(play(first.game, 0, 0).celebrations, [null, null]);
    assert.ok(play(first.game, ...row(1)).celebrations.every((c) => c === null));
  });

  sizeTest('a line made by mistake does not use up the celebration of another one', () => {
    const mistake = play(newGame(), ...row(0), 0);
    assert.equal(play(mistake.game, ...column(1).slice(1)).celebrations.at(-1), 'line');
  });

  sizeTest('the last square is a bingo, also after an undo', () => {
    const all = play(newGame(), ...Array(squares).keys());
    assert.equal(all.celebrations.at(-1), 'bingo');
    assert.deepEqual(play(all.game, 5, 5).celebrations, [null, 'bingo']);
  });

  sizeTest('a saved game is accepted with its own size, and refused when it is damaged', () => {
    const saved = JSON.parse(JSON.stringify(play(newGame(), ...row(0)).game));
    assert.ok(isValidGame(saved));
    assert.equal(gameSize(saved), size);
    assert.ok(!isValidGame({ ...saved, ticked: [] }));
    assert.ok(!isValidGame({ ...saved, ticked: saved.ticked.slice(1) }));
    assert.ok(!isValidGame({ ...saved, songs: saved.songs.slice(1), ticked: saved.ticked.slice(1) }));
    assert.ok(!isValidGame({ ...saved, songs: Array(squares).fill(null) }));
  });
}

test('a 4x4 game saved by the first version goes on', () => {
  const old = JSON.parse(
    JSON.stringify({
      name: 'Maria',
      songs: songs.slice(0, 16),
      ticked: Array.from({ length: 16 }, (_, i) => i < 3),
      seenLines: [],
    }),
  );
  assert.ok(isValidGame(old));
  assert.equal(gameSize(old), 4);
  const { game, celebrate } = toggleSquare(old, 3);
  assert.equal(celebrate, 'line');
  assert.deepEqual(game.seenLines, ['row-0']);
});

test('nothing that is not a game is accepted', () => {
  for (const bad of [null, {}, 'text', { name: 'A', songs: [], ticked: [], seenLines: [] }]) assert.ok(!isValidGame(bad));
});

test('names are trimmed and limited', () => {
  assert.equal(cleanName('  Maria   del Mar '), 'Maria del Mar');
  assert.equal([...cleanName('🎉'.repeat(50))].length, 20);
  assert.equal(cleanName('   '), '');
});

// The playlist as Spotify gave it on 30 December 2026: title, artists, and how the card shows them.
const playlist = [
  ['Municiones', 'Anuel AA,\u00a0Ozuna', 'Municiones', 'Anuel AA'],
  ['Palillos y Panderos', 'Niña Pastori', 'Palillos y Panderos', 'Niña Pastori'],
  ['Al mar!', 'Manel', 'Al mar!', 'Manel'],
  ['SUPERESTRELLA', 'Aitana', 'SUPERESTRELLA', 'Aitana'],
  ["L'Empordà", 'Sopa De Cabra', "L'Empordà", 'Sopa De Cabra'],
  ['Guapíssima', 'Banda Neon', 'Guapíssima', 'Banda Neon'],
  ['Mi Estrella Blanca', 'Fondo Flamenco', 'Mi Estrella Blanca', 'Fondo Flamenco'],
  ['Tobogan', 'ZOO', 'Tobogan', 'ZOO'],
  ['Boig Per Tu', 'Sau', 'Boig Per Tu', 'Sau'],
  ['Memories (feat. Kid Cudi)', 'David Guetta,\u00a0Kid Cudi', 'Memories', 'David Guetta'],
  ['Entre poetas y presos', 'La Raíz', 'Entre poetas y presos', 'La Raíz'],
  ["Danza dell'autunno rosa", 'Talco', "Danza dell'autunno rosa", 'Talco'],
  ['LA MARINA STA MORENA', 'Figa Flawas', 'LA MARINA STA MORENA', 'Figa Flawas'],
  ['Eenie Meenie', 'Sean Kingston,\u00a0Justin Bieber', 'Eenie Meenie', 'Sean Kingston'],
  ['capaz (merengueton)', 'Alleh,\u00a0Yorghaki', 'capaz (merengueton)', 'Alleh'],
  ['Young, Wild & Free (feat. Bruno Mars)', 'Snoop Dogg,\u00a0Wiz Khalifa,\u00a0Bruno Mars', 'Young, Wild & Free', 'Snoop Dogg'],
  ['Talk To You (ft. 54 Ultra)', 'ANOTR,\u00a054 Ultra', 'Talk To You', 'ANOTR'],
  ['Princesas', 'Pereza', 'Princesas', 'Pereza'],
  ['Serem Ocells', 'Oques Grasses', 'Serem Ocells', 'Oques Grasses'],
  ['Zapatillas', 'El Canto Del Loco', 'Zapatillas', 'El Canto Del Loco'],
  ['El Taxi - Video Version', 'Osmani Garcia "La Voz",\u00a0DJ Unic,\u00a0Pitbull,\u00a0Sensato,\u00a0Dayami La Musa', 'El Taxi', 'Osmani Garcia "La Voz"'],
  ['YMCA', 'Village People', 'YMCA', 'Village People'],
  ['Gimme! Gimme! Gimme! (A Man After Midnight)', 'ABBA', 'Gimme! Gimme! Gimme! (A Man After Midnight)', 'ABBA'],
  ['Amanece', 'Anuel AA,\u00a0Haze', 'Amanece', 'Anuel AA'],
  ['Baila Baila Baila - Remix', 'Ozuna,\u00a0Daddy Yankee,\u00a0J Balvin,\u00a0Farruko,\u00a0Anuel AA', 'Baila Baila Baila - Remix', 'Ozuna'],
  ['Tití Me Preguntó', 'Bad Bunny', 'Tití Me Preguntó', 'Bad Bunny'],
  ['Como Camarón', 'Estopa', 'Como Camarón', 'Estopa'],
  ['Let Me Out', 'Dover', 'Let Me Out', 'Dover'],
  ['Country Roads', 'Hermes House Band', 'Country Roads', 'Hermes House Band'],
  ['Cap. 2: Havia de Passar', 'La Fúmiga,\u00a0The Tyets', 'Cap. 2: Havia de Passar', 'La Fúmiga'],
  ['Yo Quiero Bailar', 'Sonia Y Selena', 'Yo Quiero Bailar', 'Sonia Y Selena'],
  ['El Farsante', 'Ozuna', 'El Farsante', 'Ozuna'],
  ['Ave María', 'David Bisbal', 'Ave María', 'David Bisbal'],
  ['Torero', 'Chayanne', 'Torero', 'Chayanne'],
  ['Ni Una Sola Palabra', 'Paulina Rubio', 'Ni Una Sola Palabra', 'Paulina Rubio'],
  ['Beauty And A Beat', 'Justin Bieber,\u00a0Nicki Minaj', 'Beauty And A Beat', 'Justin Bieber'],
  ['Dancing Queen', 'ABBA', 'Dancing Queen', 'ABBA'],
];
const track = (title, artists = 'Somebody', uri = title) => ({ title, artists, uri });

test('the real playlist gets short titles and one artist', () => {
  const songs = songsFromSpotify(playlist.map(([title, artists], i) => track(title, artists, `spotify:track:${i}`)));
  assert.deepEqual(
    songs.map((song) => [song.title, song.artist]),
    playlist.map((row) => row.slice(2)),
  );
});

test('titles lose guests and versions, and keep everything else', () => {
  for (const [title, short] of [
    ['Song (ft. A & B)', 'Song'],
    ['Song [feat. A]', 'Song'],
    ['Song feat. A - Remix', 'Song - Remix'],
    ['Song (feat. A) - Radio Edit', 'Song'],
    ['Song - Remastered 2011', 'Song'],
    ['Song - 2011 Remaster', 'Song'],
    ['Song (Remastered)', 'Song'],
    ['Song - Live at Wembley', 'Song'],
    ['Song - En Vivo', 'Song'],
    ['Song - Versión Acústica', 'Song'],
    ['Song - From "A Film"', 'Song'],
    ['Song - Remix', 'Song - Remix'],
    ['Song (Remix Version)', 'Song (Remix Version)'],
    ['Song - A - B', 'Song - A - B'],
    ['Live Forever', 'Live Forever'],
    ['Mono', 'Mono'],
    ['(feat. A)', '(feat. A)'],
    ['Defeat. Again', 'Defeat. Again'],
    ['Left (Behind)', 'Left (Behind)'],
  ]) {
    assert.equal(shortTitle(title), short);
  }
});

test('songs are counted by uri, and never look the same on the card', () => {
  const same = [track('Hello', 'A', '1'), track('Hello', 'B', '2'), track('Hello', 'A', '1')];
  assert.equal(songsFromSpotify(same).length, 2);
  const versions = [track('Hello', 'A', '1'), track('Hello - Live', 'A', '2')];
  assert.deepEqual(songsFromSpotify(versions).map((song) => song.title), ['Hello', 'Hello - Live']);
});

test('text from Spotify is cleaned, and what cannot be shown is left out', () => {
  const [song] = songsFromSpotify([track('A\u202e\n  B\u0000', 'Tyler, The Creator,\u00a0C')]);
  assert.deepEqual([song.title, song.artist], ['A B', 'Tyler, The Creator']);
  assert.equal(songsFromSpotify([track('x'.repeat(5000))])[0].title.length, 200);
  assert.deepEqual(songsFromSpotify([null, 'text', {}, track(' '), { ...track('A'), artists: 7 }]), []);
  for (const bad of [null, {}, 'text']) assert.throws(() => songsFromSpotify(bad), TypeError);
});
