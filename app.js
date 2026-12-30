import { celebrate, stopCelebration } from './celebrate.js';
import { cleanName, completeLines, createGrid, isValidGame, NAME_LENGTH, toggleSquare, uniqueSongs } from './game.js';
import { language, text } from './texts.js';

const $ = (id) => document.getElementById(id);
const LINE_BANNER_MS = 4500;

let size;
let songs;
let storageKey;
let game = null;
let lineTimer;

document.documentElement.lang = language;
document.title = text('title');
for (const element of document.querySelectorAll('[data-text]')) {
  element.textContent = text(element.dataset.text);
}
$('grid').setAttribute('aria-label', text('grid'));
$('name').maxLength = NAME_LENGTH;

function show(screen) {
  for (const id of ['start', 'play', 'problem']) $(id).hidden = id !== screen;
}

// Always asks the server first, so a new game id arrives at once.
// Without connection the copy the browser kept is good enough to go on playing.
async function load(file) {
  const response = await fetch(file, { cache: 'no-cache' }).catch(() => fetch(file, { cache: 'force-cache' }));
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return response.json();
}

function readSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return isValidGame(saved, size) ? saved : null;
  } catch (error) {
    console.warn('The saved game could not be read', error);
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(game));
    $('not-saved').hidden = true;
  } catch (error) {
    console.warn('The game could not be saved', error);
    $('not-saved').hidden = false;
  }
}

function drawGrid() {
  $('player').textContent = game.name;
  $('grid').style.setProperty('--size', size);
  $('grid').replaceChildren(
    ...game.songs.map((song, square) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'square';
      const title = document.createElement('span');
      title.className = 'song';
      title.textContent = song.title;
      const artist = document.createElement('span');
      artist.className = 'artist';
      artist.textContent = song.artist;
      button.append(title, ' ', artist);
      button.addEventListener('click', () => tap(square));
      return button;
    }),
  );
  drawTicks();
  show('play');
  fitTitles();
}

function drawTicks() {
  const inLine = new Set(completeLines(game.ticked, size).flatMap((line) => line.squares));
  [...$('grid').children].forEach((button, square) => {
    button.setAttribute('aria-pressed', game.ticked[square]);
    button.classList.toggle('in-line', inLine.has(square));
  });
  const ticked = game.ticked.filter(Boolean).length;
  const total = game.ticked.length;
  $('ticked').textContent = ticked;
  $('total').textContent = `/${total}`;
  $('count').setAttribute('aria-label', text('count', { ticked, total }));
  $('play').classList.toggle('won', ticked === total);
  $('hint').textContent = text(ticked === total ? 'happy' : 'hint');
}

// Each title gets the biggest letters that fit in its square.
function fitTitles() {
  for (const button of $('grid').children) {
    const title = button.firstElementChild;
    let letters = Math.min(Math.max(button.clientWidth * 0.25, 17), 32);
    title.classList.remove('break');
    title.style.fontSize = `${letters}px`;
    const overflows = () => title.scrollWidth > title.clientWidth || button.scrollHeight > button.clientHeight;
    while (letters > 13 && overflows()) {
      letters -= 0.5;
      title.style.fontSize = `${letters}px`;
    }
    title.classList.toggle('break', overflows());
  }
}

function tap(square) {
  const result = toggleSquare(game, square, size);
  game = result.game;
  save();
  drawTicks();
  hideLineBanner();
  if (result.celebrate === 'line') celebrateLine();
  if (result.celebrate === 'bingo') celebrateBingo();
}

function celebrateLine() {
  $('line-title').textContent = text('line');
  $('line-shout').textContent = text('lineShout');
  $('line').classList.add('visible');
  lineTimer = setTimeout(hideLineBanner, LINE_BANNER_MS);
  celebrate('line', document.body);
}

function hideLineBanner() {
  clearTimeout(lineTimer);
  $('line').classList.remove('visible');
}

function celebrateBingo() {
  $('bingo-text').textContent = text('bingoText', { name: game.name });
  $('bingo').showModal();
  celebrate('bingo', $('bingo'));
}

$('bingo').addEventListener('close', stopCelebration);
$('show-songs').addEventListener('click', () => $('bingo').close());
$('retry').addEventListener('click', () => location.reload());

$('form').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = cleanName($('name').value);
  $('name-missing').hidden = name !== '';
  $('name').setAttribute('aria-invalid', name === '');
  if (!name) {
    $('name').setAttribute('aria-describedby', 'name-missing');
    $('name').focus();
    return;
  }
  // Another tab may have started already: that grid wins, so nobody can collect several.
  game = readSaved() ?? {
    name,
    songs: createGrid(songs, size),
    ticked: Array(size * size).fill(false),
    seenLines: [],
  };
  save();
  $('name').blur();
  drawGrid();
  scrollTo(0, 0);
});

// The same game open in two tabs: follow the ticks of the other one.
addEventListener('storage', (event) => {
  if (event.key !== storageKey || !event.newValue) return;
  const saved = readSaved();
  if (!saved) return;
  game = saved;
  drawGrid();
});

function showProblem(message) {
  $('problem-text').textContent = message;
  show('problem');
}

try {
  let config;
  [config, songs] = await Promise.all([load('config.json'), load('songs.json')]);
  size = config.size;
  storageKey = `music-bingo:${config.gameId}`;
  if (config.groupName) {
    document.title = `${config.groupName} · ${text('title')}`;
    for (const element of document.querySelectorAll('[data-group]')) element.textContent = config.groupName;
  }
  if (!Number.isInteger(size) || size < 2 || !config.gameId) throw new Error('config.json is not valid');

  const available = uniqueSongs(songs).length;
  if (available < size * size) {
    showProblem(text('tooFewSongs', { squares: size * size, songs: available }));
  } else {
    // The space changes when the phone turns, and the letters when the font arrives.
    new ResizeObserver(fitTitles).observe($('grid'));
    document.fonts.addEventListener('loadingdone', fitTitles);
    game = readSaved();
    if (game) drawGrid();
    else show('start');
  }
} catch (error) {
  console.error('The bingo could not be loaded', error);
  showProblem(text('loadError'));
}
