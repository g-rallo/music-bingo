import { celebrate, stopCelebration } from './celebrate.js';
import {
  areValidSizes,
  cleanName,
  completeLines,
  createGrid,
  gameSize,
  isValidGame,
  NAME_LENGTH,
  songsFromSpotify,
  toggleSquare,
} from './game.js';
import { language, text } from './texts.js';

const $ = (id) => document.getElementById(id);
const LINE_BANNER_MS = 4500;
const SPOTIFY_TIMEOUT_MS = 4000;
const BINGO_GUARD_MS = 1000;

let songsUrl;
let storageKey;
let game = null;
let making = false;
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
async function makeSongs(size) {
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
    return isValidGame(saved) ? saved : null;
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
  $('grid').style.setProperty('--size', gameSize(game));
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
  const inLine = new Set(completeLines(game.ticked, gameSize(game)).flatMap((line) => line.squares));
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

// Each title gets the biggest letters that fit in its square. If even the smallest do not, it ends in "…".
function fitTitles() {
  if (!game) return;
  // The limit is 32px for a 4x4 card. Bigger squares can have bigger letters.
  const biggest = 128 / gameSize(game);
  for (const button of $('grid').children) {
    const title = button.firstElementChild;
    let letters = Math.min(Math.max(button.clientWidth * 0.25, 17), biggest);
    title.classList.remove('break', 'cut');
    title.style.fontSize = `${letters}px`;
    // The text is centred, so when it is too tall it also goes up, over the place of the tick.
    const top = parseFloat(getComputedStyle(button).paddingTop);
    const overflows = () => title.scrollWidth > title.clientWidth || title.offsetTop < Math.floor(top);
    while (letters > 12 && overflows()) {
      letters -= 0.5;
      title.style.fontSize = `${letters}px`;
    }
    title.classList.toggle('break', overflows());
    for (let lines = 6; lines > 1 && overflows(); lines--) {
      title.classList.add('cut');
      title.style.setProperty('--lines', lines);
    }
  }
}

function tap(square) {
  const result = toggleSquare(game, square);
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
  // The last tap can be a double one: it must not throw away a full card.
  $('bingo-new').disabled = true;
  setTimeout(() => ($('bingo-new').disabled = false), BINGO_GUARD_MS);
  $('bingo').showModal();
  celebrate('bingo', $('bingo'));
}

$('bingo').addEventListener('close', stopCelebration);
$('show-songs').addEventListener('click', () => $('bingo').close());

// A full restart: the card, the ticks and the name are gone, and the player starts again.
function newBingo() {
  forget();
  showStart();
  $('name').focus();
}

function drawSizes(sizes, defaultSize) {
  for (const size of sizes) {
    const option = document.createElement('label');
    option.className = 'size';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'size';
    radio.value = size;
    radio.defaultChecked = size === defaultSize;
    const face = document.createElement('span');
    face.className = 'size-face';
    face.style.setProperty('--size', size);
    face.textContent = `${size}x${size}`;
    option.append(radio, face);
    $('sizes').append(option);
  }
}

function showStart() {
  game = null;
  hideLineBanner();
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
  $('sizes').disabled = on;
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
  const size = Number($('form').elements.size.value);
  $('name').blur();
  setMaking(true);
  try {
    const songs = await makeSongs(size);
    // Another tab may have started meanwhile: that card wins, so both tabs show the same one.
    game = readSaved() ?? { name, songs, ticked: Array(songs.length).fill(false), seenLines: [] };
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
    if (!game.ticked.every(Boolean)) $('bingo').close();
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
  songsUrl = config.songsUrl;
  storageKey = `music-bingo:${config.gameId}`;
  if (config.groupName) {
    document.title = `${config.groupName} · ${text('title')}`;
    for (const element of document.querySelectorAll('[data-group]')) element.textContent = config.groupName;
  }
  if (!areValidSizes(config.sizes, config.defaultSize) || !config.gameId) throw new Error('config.json is not valid');
  drawSizes(config.sizes, config.defaultSize);

  // The space changes when the phone turns, and the letters when the font arrives.
  new ResizeObserver(fitTitles).observe($('grid'));
  document.fonts.addEventListener('loadingdone', fitTitles);
  game = readSaved();
  if (game) drawGrid();
  else show('start');
} catch (error) {
  console.error('The bingo could not be loaded', error);
  showProblem(text('loadError'));
}
