# Music bingo

A music bingo for New Year's Eve. Open the link, enter your name, and tick the songs you hear.

https://g-rallo.github.io/music-bingo/

Everybody uses the same link and gets a different random card. A line is a full row or a full column.
The card, the ticks and the name stay in the browser of each phone: nothing is sent anywhere.
Reloading keeps the same card, but another browser or a private window is a new player, so everybody should always open the link in the same way.

## Change the songs

Edit `songs.json`. Each song has a `title` and an `artist`.
There must be at least as many different songs as squares: 16 for a 4x4 card.
Cards that already exist do not change, so start a new game afterwards.

## Start a new game

Change `gameId` in `config.json` to any other text, for example `cap-dany-2027-b`, and push it to `main`.
When GitHub Pages has published it (usually a minute or two), everybody who opens or reloads the page enters their name again and gets a new card.
Do this to clear the test games before the party, and never during a game.

`size` in the same file is the number of rows and columns. When you change it, change `gameId` too.

## Change the name of the group

Change `groupName` in `config.json`: the start screen, the card, the bingo screen and the title of the page use it. Leave it empty to show no name.
WhatsApp does not run the game, so the shared link has its own copy: the `<title>` and `og:title` in `index.html`, and the picture `assets/preview.jpg`.

## Change the texts

All the texts of the game are in `texts.js`, in Catalan, Spanish and English. The phone's language decides which one is used, English if it is another one.
Only the title and description of the shared link are in `index.html`, and its picture is `assets/preview.jpg`.
The drawing of the year is `assets/2027.svg`.

## Run it on your computer

There is nothing to install or build. From this folder:

```sh
python3 -m http.server 8000   # then open http://localhost:8000
node --test                   # tests of the cards and lines, needs Node 22.7 or later
```

The fonts are [Sofia Sans Extra Condensed](https://github.com/lettersoup/Sofia-Sans) and, for the name of the group, [Damion](https://fonts.google.com/specimen/Damion).
Both are under the SIL Open Font License: the licences are next to them in `assets/`.
