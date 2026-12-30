import assert from 'node:assert/strict';
import test from 'node:test';

const PAGE = 'https://g-rallo.github.io';
const track = { title: 'Memories (feat. Kid Cudi)', subtitle: 'David Guetta,\u00a0Kid Cudi', uri: 'spotify:track:1', uid: 'x' };
const song = { title: track.title, artists: track.subtitle, uri: track.uri };
const embed = (trackList) =>
  `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: { pageProps: { state: { data: { entity: { trackList } } } } },
  })}</script></html>`;

// Each test gets a Worker with an empty memory and a Spotify of its own.
let copies = 0;
async function start(t, spotify) {
  const { default: worker } = await import(`./index.js?copy=${copies++}`);
  const { mock } = t.mock.method(globalThis, 'fetch', async (url) => spotify(url));
  t.mock.method(console, 'error', () => {});
  const ask = ({ path = '/', origin = PAGE, method = 'GET' } = {}) =>
    worker.fetch(new Request(`https://worker.test${path}`, { method, headers: origin ? { Origin: origin } : {} }));
  return { ask, spotifyCalls: mock };
}

test('gives the songs of the fixed playlist, whatever the address asks for', async (t) => {
  const { ask, spotifyCalls } = await start(t, () => new Response(embed([track])));
  const response = await ask({ path: '/?playlist=another' });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), [song]);
  assert.equal(spotifyCalls.calls[0].arguments[0], 'https://open.spotify.com/embed/playlist/4iJCEOV5eczWZcZjTj1SVf');
});

test('a strange entry is left out', async (t) => {
  const { ask } = await start(t, () => new Response(embed([null, { ...track, title: 7 }, track])));
  assert.deepEqual(await (await ask()).json(), [song]);
});

test('only the page and localhost can read it from a browser', async (t) => {
  const { ask } = await start(t, () => new Response(embed([track])));
  const allowed = async (origin) => (await ask({ origin })).headers.get('Access-Control-Allow-Origin');
  for (const origin of [PAGE, 'http://localhost', 'http://localhost:8000']) assert.equal(await allowed(origin), origin);
  for (const origin of [
    null,
    'null',
    'https://example.com',
    'https://g-rallo.github.io.example.com',
    'https://gXrallo.github.io',
    'http://localhost.example.com',
  ]) {
    assert.equal(await allowed(origin), null);
  }
});

test('only GET, and only the main address', async (t) => {
  const { ask, spotifyCalls } = await start(t, () => new Response(embed([track])));
  assert.equal((await ask({ method: 'POST' })).status, 405);
  assert.equal((await ask({ path: '/favicon.ico' })).status, 404);
  assert.equal(spotifyCalls.callCount(), 0);
});

test('a good answer is kept one minute', async (t) => {
  t.mock.timers.enable({ apis: ['Date'] });
  const { ask, spotifyCalls } = await start(t, () => new Response(embed([track])));
  await ask();
  t.mock.timers.tick(59_000);
  await ask();
  assert.equal(spotifyCalls.callCount(), 1);
  t.mock.timers.tick(1_000);
  await ask();
  assert.equal(spotifyCalls.callCount(), 2);
});

test('an error has a clear status, the page can read it, and it is never kept', async (t) => {
  const timeout = () => {
    throw new DOMException('late', 'TimeoutError');
  };
  const failures = [
    [502, () => new Response('no', { status: 500 })],
    [502, () => new Response(embed([track]), { status: 404 })],
    [502, () => new Response('<html>another page</html>')],
    [502, () => new Response('<script id="__NEXT_DATA__">{broken</script>')],
    [502, () => new Response(embed(undefined))],
    [502, () => new Response(embed([]))],
    [502, () => new Response(embed([{ ...track, title: 7 }]))],
    [502, () => Promise.reject(new TypeError('network'))],
    [504, timeout],
  ];
  let spotify;
  const { ask } = await start(t, () => spotify());
  for (const [status, failure] of failures) {
    spotify = failure;
    const response = await ask();
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), PAGE);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    assert.match((await response.json()).error, /^Spotify could not be read: /);
  }
  spotify = () => new Response(embed([track]));
  assert.equal((await ask()).status, 200);
});
