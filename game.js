// The rules of the bingo. No page and no storage here, so it can be tested with node.

// Two different songs can have the same title: Spotify's uri tells them apart. The backup list has none.
export function uniqueSongs(songs) {
  return [...new Map(songs.map((song) => [song.uri ?? `${song.title}\n${song.artist}`, song])).values()];
}

const GUESTS = /\s*(?:\((?:feat|ft|featuring)\b[^()]*\)|\[(?:feat|ft|featuring)\b[^[\]]*\]|(?:-\s+)?\b(?:feat|ft)\.\s.*?(?=\s-\s|$))/gi;
const VERSION = /\b(?:remaster(?:ed)?|edit|mono|stereo)\b|\bversi[oó]n?(?!\p{L})|^live$|^live (?:at|in|from|on)\b|^en (?:vivo|directo|directe)\b|^original mix$|^from ["“]/iu;
const isVersion = (part) => VERSION.test(part) && !/\bremix\b/i.test(part);

// Spotify titles are long: "El Taxi - Video Version", "Memories (feat. Kid Cudi)".
// Remixes keep their name, because they do not sound the same.
export function shortTitle(title) {
  const short = title
    .replace(GUESTS, '')
    .replace(/\s*(?:\(([^()]*)\)|\[([^[\]]*)\])/g, (all, round, square) => (isVersion(round ?? square) ? '' : all))
    .split(/\s+-\s+/)
    .filter((part, i) => i === 0 || !isVersion(part))
    .join(' - ')
    .trim();
  return short || title;
}

// One line of plain text, without the invisible characters that change the direction of the text.
const plainText = (text) =>
  [...text.replace(/\s+/g, ' ').replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, '').trim()]
    .slice(0, 200)
    .join('');

const isTrack = (track) =>
  [track?.title, track?.artists, track?.uri].every((value) => typeof value === 'string') && plainText(track.title) !== '';

// Turns the answer of the Worker into songs for the card. Entries that cannot be shown are left out.
export function songsFromSpotify(tracks) {
  if (!Array.isArray(tracks)) throw new TypeError('The list of songs is not a list');
  const songs = uniqueSongs(
    tracks.filter(isTrack).map(({ title, artists, uri }) => {
      const full = plainText(title);
      // Spotify puts a no-break space between artists, and a normal one inside "Tyler, The Creator".
      return { title: shortTitle(full), full, artist: plainText(artists.split(',\u00a0')[0]), uri };
    }),
  );
  // Two versions of one song would look the same without the part that was dropped.
  const looks = songs.map((song) => `${song.title}\n${song.artist}`.toLowerCase());
  return songs.map(({ full, ...song }, i) => {
    const isAlone = looks.indexOf(looks[i]) === looks.lastIndexOf(looks[i]);
    return isAlone ? song : { ...song, title: full };
  });
}

// A whole number from 0 to max - 1, all equally likely.
// Values above the last full multiple of max are thrown away: keeping them would favour low numbers.
function randomBelow(max) {
  const limit = 2 ** 32 - (2 ** 32 % max);
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value);
  while (value[0] >= limit);
  return value[0] % max;
}

export function createGrid(songs, size) {
  const pool = uniqueSongs(songs);
  const squares = size * size;
  if (pool.length < squares) {
    throw new RangeError(`${squares} songs needed, only ${pool.length} given`);
  }
  for (let i = 0; i < squares; i++) {
    const j = i + randomBelow(pool.length - i);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, squares);
}

// The sizes in config.json: whole numbers, one of them the default.
export function areValidSizes(sizes, defaultSize) {
  return Array.isArray(sizes) && sizes.every((size) => Number.isInteger(size) && size >= 2) && sizes.includes(defaultSize);
}

// Rows and columns of a game. Its songs already say it, so a saved card never depends on config.json.
export const gameSize = (game) => Math.sqrt(game.songs.length);

// Complete lines as lists of square positions. The key names the line: "row-0", "column-2".
export function completeLines(ticked, size) {
  const lines = [];
  for (let i = 0; i < size; i++) {
    const steps = Array.from({ length: size }, (_, step) => step);
    lines.push({ key: `row-${i}`, squares: steps.map((step) => i * size + step) });
    lines.push({ key: `column-${i}`, squares: steps.map((step) => step * size + i) });
  }
  return lines.filter((line) => line.squares.every((square) => ticked[square]));
}

// Ticks or unticks one square and says what to celebrate: "bingo", "line" or null.
// Only the first line counts. If it was a mistake and was undone, another line can be
// the first one, but a line that was already complete once is never celebrated again.
export function toggleSquare(game, square) {
  const size = gameSize(game);
  const hadLine = completeLines(game.ticked, size).length > 0;
  const ticked = game.ticked.map((on, i) => (i === square ? !on : on));
  const keys = completeLines(ticked, size).map((line) => line.key);
  const isNew = keys.length > 0 && !keys.some((key) => game.seenLines.includes(key));

  let celebrate = null;
  if (ticked[square] && ticked.every(Boolean)) celebrate = 'bingo';
  else if (!hadLine && isNew) celebrate = 'line';

  const seenLines = [...new Set([...game.seenLines, ...keys])];
  return { game: { ...game, ticked, seenLines }, celebrate };
}

export const NAME_LENGTH = 20;

export function cleanName(text) {
  return [...text.replace(/\s+/g, ' ').trim()].slice(0, NAME_LENGTH).join('').trim();
}

// A saved game can be from another version or damaged: only accept what the page can draw.
export function isValidGame(game) {
  return (
    typeof game?.name === 'string' &&
    Array.isArray(game.songs) &&
    Number.isInteger(gameSize(game)) &&
    gameSize(game) >= 2 &&
    game.songs.every((song) => typeof song?.title === 'string' && typeof song.artist === 'string') &&
    Array.isArray(game.ticked) &&
    game.ticked.length === game.songs.length &&
    game.ticked.every((on) => typeof on === 'boolean') &&
    Array.isArray(game.seenLines)
  );
}
