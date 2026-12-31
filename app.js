import { celebrate, stopCelebration } from './celebrate.js?v=2';
import { cleanName, completeLines, createGrid, isValidGame, NAME_LENGTH, songsFromSpotify, toggleSquare } from './game.js';
import { language, text } from './texts.js?v=2';

const $ = (id) => document.getElementById(id);
const LINE_SHOUT_MS = 2500;
const BINGO_SHOUT_MS = 4000;
const SPOTIFY_TIMEOUT_MS = 4000;
const BINGO_GUARD_MS = 1000;
const PAPER = '#e9e7e2';
const CLOTH = '#2f2e2e';

let size;
let songsUrl;
let storageKey;
let game = null;
let making = false;
let shoutTimer;
let tapsFrom = 0;

document.documentElement.lang = language;
document.title = text('title');
for (const element of document.querySelectorAll('[data-text]')) {
  element.textContent = text(element.dataset.text);
}
$('grid').setAttribute('aria-label', text('grid'));
$('name').maxLength = NAME_LENGTH;
$('name').placeholder = text('nameLabel');
$('name').setAttribute('aria-label', text('nameLabel'));

function show(screen) {
  for (const id of ['start', 'play', 'problem']) $(id).hidden = id !== screen;
  document.documentElement.dataset.screen = screen;
  colourBrowser(screen === 'play' ? CLOTH : PAPER);
}

// The bars of the browser take the colour of what is behind the page: the tablecloth or the menu.
function colourBrowser(colour) {
  document.querySelector('meta[name=theme-color]').content = colour;
}

// Always asks the server first, so a new game id arrives at once.
// Without connection the copy the browser kept is good enough to go on playing.
async function load(file) {
  const response = await fetch(file, { cache: 'no-cache' }).catch(() => fetch(file, { cache: 'force-cache' }));
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return response.json();
}

async function loadPlaylist() {
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), SPOTIFY_TIMEOUT_MS);
  try {
    const response = await fetch(songsUrl, { cache: 'no-store', signal: timeout.signal });
    if (!response.ok) throw new Error(`${songsUrl}: ${response.status}`);
    return songsFromSpotify(await response.json());
  } finally {
    clearTimeout(timer);
  }
}

// The playlist as it is now or, if that does not work, the backup list. The player does not notice.
async function makeSongs() {
  try {
    return createGrid(await loadPlaylist(), size);
  } catch (error) {
    console.warn('The playlist could not be used, so the card comes from songs.json', error);
    return createGrid(await backup(), size);
  }
}

// Asked for before it is needed, so it is there even if the connection fails later.
let backupList;
function backup() {
  backupList ??= load('songs.json').catch((error) => {
    backupList = undefined;
    throw error;
  });
  return backupList;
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

function forget() {
  try {
    localStorage.removeItem(storageKey);
  } catch (error) {
    console.warn('The saved game could not be deleted', error);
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
      // Read aloud in full, even if a very long text is shortened on the square.
      button.setAttribute('aria-label', `${song.title}, ${song.artist}`);
      button.addEventListener('click', () => tap(square));
      return button;
    }),
  );
  drawTicks();
  show('play');
  fitTexts();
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

// The song and the artist get the biggest letters that fit in their square, and lines only end between words.
// If even the smallest letters do not fit, the text ends in "…" after a whole word.
function fitTexts() {
  [...$('grid').children].forEach((button, square) => {
    const style = getComputedStyle(button);
    const width = button.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = button.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (width <= 0) return;

    const [title, artist] = button.children;
    const limit = (value, min, max) => Math.min(Math.max(value, min), max);
    const parts = [
      { element: title, full: game.songs[square].title, min: 12, max: limit(width * 0.3, 18, 34), lines: Infinity },
      { element: artist, full: game.songs[square].artist, min: 11, max: limit(width * 0.21, 14, 22), lines: 2 },
    ];
    const resize = (part, size) => {
      part.size = Math.max(size, part.min);
      part.element.style.fontSize = `${part.size}px`;
    };
    const tooWide = ({ element }) => element.scrollWidth > element.clientWidth;
    const tooManyLines = ({ element, lines }) => element.offsetHeight > (lines + 0.5) * parseFloat(getComputedStyle(element).lineHeight);
    const tooTall = () => title.offsetHeight + parseFloat(style.rowGap) + artist.offsetHeight > height;

    for (const part of parts) {
      part.element.textContent = part.full;
      resize(part, part.max);
      while (part.size > part.min && (tooWide(part) || tooManyLines(part))) resize(part, part.size - 0.5);
    }
    // Too tall together: the one that is bigger for its kind gives way first.
    const spare = ({ size, min, max }) => (size - min) / (max - min);
    while (tooTall() && parts.some((part) => part.size > part.min)) {
      const part = spare(parts[0]) >= spare(parts[1]) ? parts[0] : parts[1];
      resize(part, part.size - 0.5);
    }
    for (const part of parts) {
      while ((tooWide(part) || tooManyLines(part)) && shorten(part.element));
    }
    while (tooTall() && (shorten(title) || shorten(artist)));
  });
}

// Takes away the last word or, when only one is left, its last letter. Says if there was something to take away.
function shorten(element) {
  const text = element.textContent.replace(/…$/, '');
  const words = text.split(' ');
  const rest = words.length > 1 ? words.slice(0, -1).join(' ') : [...text].slice(0, -1).join('');
  const clean = rest.replace(/[\s\p{Pd}\p{Ps},;:&]+$/u, '');
  if (!clean) return false;
  element.textContent = `${clean}…`;
  return true;
}

function tap(square) {
  // The last tap can be a double one: it must not take back the song that made the bingo.
  if (performance.now() < tapsFrom) return;
  const result = toggleSquare(game, square, size);
  game = result.game;
  save();
  drawTicks();
  hideShout();
  if (result.celebrate === 'line') celebrateLine();
  if (result.celebrate === 'bingo') celebrateBingo();
}

// Big words over the darkened card. Taps go through them, and any tap takes them away.
const shout = document.createElement('div');
shout.className = 'shout';
shout.setAttribute('role', 'status');
document.body.append(shout);

function showShout(kind, title, words, time, after) {
  const sign = document.createElement('strong');
  sign.className = 'sign';
  writeSign(sign, title);
  shout.replaceChildren(sign);
  if (words) {
    const line = document.createElement('p');
    line.textContent = words;
    shout.append(' ', line);
  }
  shout.classList.add('visible', kind);
  shoutTimer = setTimeout(() => {
    hideShout();
    after?.();
  }, time);
  celebrate(kind, document.body);
}

function hideShout() {
  clearTimeout(shoutTimer);
  shout.className = 'shout';
  shout.replaceChildren();
}

// The shiny letters are a copy (data-again), and the size depends on the length: see .sign in style.css.
function writeSign(element, words) {
  element.textContent = words;
  element.dataset.again = words;
  element.style.setProperty('--length', [...words].length);
}

function celebrateLine() {
  showShout('line', text('line'), text('lineShout'), LINE_SHOUT_MS);
}

function celebrateBingo() {
  tapsFrom = performance.now() + BINGO_GUARD_MS;
  showShout('bingo', text('bingo'), '', BINGO_SHOUT_MS, openBingo);
}

function openBingo() {
  if ($('confirm').open) $('confirm').close();
  $('bingo-text').textContent = text('bingoText', { name: game.name });
  // A tap meant for the card must not throw it away when this screen opens under the finger.
  $('bingo-new').disabled = true;
  setTimeout(() => ($('bingo-new').disabled = false), BINGO_GUARD_MS);
  $('bingo').showModal();
  colourBrowser(PAPER);
  celebrate('bingo', $('bingo'));
}

$('bingo').addEventListener('close', () => {
  stopCelebration();
  colourBrowser(game ? CLOTH : PAPER);
});
$('show-songs').addEventListener('click', () => $('bingo').close());

// A full restart: the card, the ticks and the name are gone, and the player starts again.
function newBingo() {
  forget();
  showStart();
  $('name').focus();
}

function showStart() {
  game = null;
  hideShout();
  stopCelebration();
  for (const id of ['confirm', 'bingo']) $(id).close();
  $('form').reset();
  $('name-missing').hidden = true;
  $('card-error').hidden = true;
  $('name').removeAttribute('aria-invalid');
  show('start');
  scrollTo(0, 0);
}

$('new-bingo').addEventListener('click', () => {
  if (game.ticked.every(Boolean)) newBingo();
  else $('confirm').showModal();
});
$('bingo-new').addEventListener('click', newBingo);
$('confirm-yes').addEventListener('click', newBingo);
$('confirm-no').addEventListener('click', () => $('confirm').close());
$('retry').addEventListener('click', () => location.reload());

function setMaking(on) {
  making = on;
  $('name').readOnly = on;
  $('make-card').setAttribute('aria-disabled', on);
  $('make-card').classList.toggle('making', on);
  $('make-card').textContent = text(on ? 'making' : 'start');
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (making) return;
  const name = cleanName($('name').value);
  $('name-missing').hidden = name !== '';
  $('card-error').hidden = true;
  $('name').setAttribute('aria-invalid', name === '');
  if (!name) {
    $('name').setAttribute('aria-describedby', 'name-missing');
    $('name').focus();
    return;
  }
  $('name').blur();
  setMaking(true);
  try {
    const songs = await makeSongs();
    // Another tab may have started meanwhile: that card wins, so both tabs show the same one.
    game = readSaved() ?? { name, songs, ticked: Array(size * size).fill(false), seenLines: [] };
    save();
    drawGrid();
    scrollTo(0, 0);
  } catch (error) {
    console.error('The card could not be made', error);
    $('card-error').hidden = false;
  } finally {
    setMaking(false);
  }
});

// The same game open in two tabs: follow the ticks and the new bingos of the other one.
addEventListener('storage', (event) => {
  if (event.key !== storageKey && event.key !== null) return;
  const saved = readSaved();
  if (saved) {
    game = saved;
    if (!game.ticked.every(Boolean)) {
      hideShout();
      stopCelebration();
      $('bingo').close();
    }
    drawGrid();
  } else if (game) {
    showStart();
  }
});

function showProblem(message) {
  $('problem-text').textContent = message;
  show('problem');
}

try {
  backup().catch((error) => console.warn('The backup list could not be loaded', error));
  const config = await load('config.json');
  ({ size, songsUrl } = config);
  storageKey = `music-bingo:${config.gameId}`;
  if (config.groupName) {
    document.title = `${config.groupName} · ${text('title')}`;
    for (const element of document.querySelectorAll('[data-group]')) writeSign(element, config.groupName);
  }
  if (!Number.isInteger(size) || size < 2 || !config.gameId) throw new Error('config.json is not valid');

  // The space changes when the phone turns, and the letters when the font arrives.
  new ResizeObserver(fitTexts).observe($('grid'));
  document.fonts.addEventListener('loadingdone', fitTexts);
  game = readSaved();
  if (game) drawGrid();
  else show('start');
} catch (error) {
  console.error('The bingo could not be loaded', error);
  showProblem(text('loadError'));
}
