// The rules of the bingo. No page and no storage here, so it can be tested with node.

export function uniqueSongs(songs) {
  return [...new Map(songs.map((song) => [`${song.title}\n${song.artist}`, song])).values()];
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
export function toggleSquare(game, square, size) {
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
export function isValidGame(game, size) {
  const squares = size * size;
  return (
    typeof game?.name === 'string' &&
    Array.isArray(game.songs) &&
    game.songs.length === squares &&
    game.songs.every((song) => typeof song?.title === 'string' && typeof song.artist === 'string') &&
    Array.isArray(game.ticked) &&
    game.ticked.length === squares &&
    game.ticked.every((on) => typeof on === 'boolean') &&
    Array.isArray(game.seenLines)
  );
}
