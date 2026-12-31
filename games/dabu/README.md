# Dabu

A two-player word and territory game for [Playroom](https://joinplayroom.in), named after Jaipur's
mud-resist block printing. [Play it](https://joinplayroom.in/games/playroom/dabu).

![The board in the middle of a match](artwork/2-match.png)

 Spell words from 25 letters to dye tiles your colour. Surround a tile to lock it.

| Folder | What it is |
| --- | --- |
| `rules/` | The rules as pure functions. The game and the server share them |
| `game/` | The web game. Only `platform.js` talks to Playroom; all text is in `strings.js` |
| `match-server/` | Runs matches between friends on Cloudflare, for Dabu and our other turn-based games |
| `artwork/` | The cover and screenshots for the store page |
| `data/` | Word lists, built by `npm run words`. `avoid.txt` holds words the computer never plays |

## Work on it

Use Node 24 or newer.

```sh
npm ci && npm ci --prefix match-server --ignore-scripts
npm test
npm run build      # dist/game and dist/dabu.zip
```

Needs Playroom SDK 1.6, and 1.8 for ads. When Playroom has an ad, Dabu may show one between two games against the
computer, and offers one for a hint. Never in a match with a friend. Without ads nothing changes. To play two seats and test cloud saves on this computer, download Playroom's
[test tool](https://joinplayroom.in/sdk/v1/kits/playroom-test-tool.zip). In its `multiplayer-server` folder run
`npm ci --ignore-scripts`, then:

```sh
npm run simulate -- 2 "<dabu>/dist/game" "<dabu>/match-server/simulator.js"
```

## Put it on Playroom

1. In the developer console, create a draft and upload `dist/dabu.zip`.
2. Under Progress, choose **Playroom cloud saves**.
3. For matches with a friend, follow [the match server's steps](match-server/README.md#put-it-on-cloudflare).
   Without them everything else in Dabu works.
4. Submit.

## What it uses

The fonts and word lists belong to others: see [NOTICE](NOTICE) and the full texts in [licenses](licenses/).
