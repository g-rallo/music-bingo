# Music bingo

A music bingo for New Year's Eve. Open the link, enter your name, and tick the songs you hear.

https://g-rallo.github.io/music-bingo/

Everybody uses the same link and gets a different random card. A line is a full row or a full column.
The songs are the ones in the [Spotify playlist](https://open.spotify.com/playlist/4iJCEOV5eczWZcZjTj1SVf) at the moment the card is made.
The card, the ticks and the name stay in the browser of each phone: the page only asks for the list of songs.
Reloading keeps the same card, but another browser or a private window is a new player, so everybody should always open the link in the same way.

## Change the songs

Change the playlist in Spotify. Cards made from then on use the new songs, after one minute at most. Cards that already exist do not change.
The playlist must be public and have at least as many different songs as squares: 16 for a 4x4 card. Only its first 100 songs are used.
The titles are shortened with general rules (no "feat.", no "Remastered 2011"): they are in `shortTitle`, in `game.js`.

To use another playlist, change `PLAYLIST` in `worker/index.js` and push it to `main`. It is the text after `/playlist/` in the address of the playlist.

### The backup list

If Spotify or the Worker fails, takes more than 4 seconds or gives too few songs, the card is made from `songs.json` and the player notices nothing.
That list is not updated by itself: when the playlist changes a lot, copy the changes there. Each song has a `title` and an `artist`, and there must be at least 16.

## The Worker that reads Spotify

A web page is not allowed to read Spotify, so a small Cloudflare Worker does it: `worker/index.js`, with its settings in `wrangler.jsonc`.
It needs no key, and it does not publish the web page: GitHub Pages does that.

To put it on Cloudflare, once:

1. Open https://dash.cloudflare.com and go to **Workers & Pages**.
2. Select **Create application**, and then **GitHub** (or **Import a repository**). If it asks, let Cloudflare read the repository `g-rallo/music-bingo`.
3. Select `g-rallo/music-bingo`.
4. Check the settings: the name is `music-bingo`, the branch is `main`, the build command is empty and the deploy command is `npx wrangler deploy`.
5. Select **Save and Deploy** and wait until it finishes.
6. Open https://music-bingo.gil-rallo01.workers.dev. It works if you see the songs of the playlist, starting with `[{"title":`.

If you see `{"error":` instead, Cloudflare could not read Spotify: the bingo goes on with the backup list.
If Cloudflare gives the Worker another address, write it in `songsUrl` in `config.json`.
From then on, Cloudflare publishes the Worker again after every push to `main`.

## Start a new game

Each player can start again with the button "New bingo": the card, the ticks and the name are deleted.

To do it for everybody, change `gameId` in `config.json` to any other text, for example `cap-dany-2027-b`, and push it to `main`.
When GitHub Pages has published it (usually a minute or two), everybody who opens or reloads the page enters their name again and gets a new card.
Do this to clear the test games before the party, and never during a game.

`size` in the same file is the number of rows and columns. When you change it, change `gameId` too.

## Change the name of the group

Change `groupName` in `config.json`: the start screen, the card, the bingo screen and the title of the page use it. Leave it empty to show no name.
WhatsApp does not run the game, so the shared link has its own copy: the `<title>` and `og:title` in `index.html`, and the picture `assets/preview.jpg`.

## Change the texts

All the texts of the game are in `texts.js`, in Catalan, Spanish and English. The phone's language decides which one is used, English if it is another one.
Only the title and description of the shared link are in `index.html`, and its picture is `assets/preview.jpg`.
The year is in `title` and `happy`.

## Run it on your computer

There is nothing to install or build. From this folder:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # tests of the cards, the titles and the Worker, needs Node 22.7 or later
```

When you change `style.css`, `app.js`, `texts.js` or `celebrate.js`, change the `?v=` number after their names in `index.html` and `app.js`.
Browsers keep files for ten minutes, and the number stops them from mixing old and new ones.

The fonts are [Pinyon Script](https://fonts.google.com/specimen/Pinyon+Script) for the titles, [Gupter](https://fonts.google.com/specimen/Gupter) for the texts, [Mouse Memoirs](https://fonts.google.com/specimen/Mouse+Memoirs) for the songs and buttons, and [Shrikhand](https://fonts.google.com/specimen/Shrikhand) for the name of the group.
All are under the SIL Open Font License: the licences are next to them in `assets/`.
