// A small Cloudflare Worker that gives the page the songs of the playlist as they are now.
// The page cannot read Spotify itself: browsers do not allow it.
// No key and no login: it reads the public page Spotify makes for embedding a playlist.

const PLAYLIST = '4iJCEOV5eczWZcZjTj1SVf';
const PAGE = /^(https:\/\/g-rallo\.github\.io|http:\/\/localhost(:\d+)?)$/;
const CACHE_MS = 60_000;
const SPOTIFY_TIMEOUT_MS = 3500; // Less than the page waits, so the page gets a clear answer.

// Kept in memory only, and only good answers.
let cached = null;

export function readTracks(html) {
  const data = html.match(/<script id="__NEXT_DATA__"[^>]*>(.*?)<\/script>/s)?.[1];
  if (!data) throw new Error('the page has no data');
  const tracks = JSON.parse(data)?.props?.pageProps?.state?.data?.entity?.trackList;
  if (!Array.isArray(tracks)) throw new Error('the page has no list of songs');
  // One strange entry must not take away all the others.
  const songs = tracks
    .map((track) => ({ title: track?.title, artists: track?.subtitle, uri: track?.uri }))
    .filter((song) => Object.values(song).every((value) => typeof value === 'string'));
  if (songs.length === 0) throw new Error('the list has no songs');
  return songs;
}

async function readPlaylist() {
  if (cached && Date.now() - cached.time < CACHE_MS) return cached.songs;
  const response = await fetch(`https://open.spotify.com/embed/playlist/${PLAYLIST}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible)' },
    signal: AbortSignal.timeout(SPOTIFY_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`status ${response.status}`);
  const songs = readTracks(await response.text());
  cached = { songs, time: Date.now() };
  return songs;
}

function answer(request, status, body, headers = {}) {
  const origin = request.headers.get('Origin');
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      Vary: 'Origin',
      ...(PAGE.test(origin ?? '') && { 'Access-Control-Allow-Origin': origin }),
      ...headers,
    },
  });
}

export default {
  async fetch(request) {
    if (request.method !== 'GET') return answer(request, 405, { error: 'Only GET' }, { Allow: 'GET' });
    if (new URL(request.url).pathname !== '/') return answer(request, 404, { error: 'Not found' });
    try {
      return answer(request, 200, await readPlaylist());
    } catch (error) {
      console.error('The playlist could not be read', error);
      const late = error.name === 'TimeoutError';
      return answer(request, late ? 504 : 502, { error: `Spotify could not be read: ${late ? 'too slow' : error.message}` });
    }
  },
};
