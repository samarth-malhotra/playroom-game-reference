# Playroom game reference

Complete games for [Playroom](https://joinplayroom.in), to read, run and learn from. Each one is live or ready to
upload, and shows how the parts of the platform fit together.

| Game | What it is | Shows |
| --- | --- | --- |
| [Dabu](games/dabu/) | A two-player word and territory game. Plain JavaScript, no engine | Cloud saves, a daily puzzle, a computer rival, matches with a friend, a match server on Cloudflare, layouts from a small phone to full screen |

## Run a game

Every folder in `games/` stands on its own: its README has the commands, and nothing outside the folder is needed.
Start there.

## Where to look in Dabu

| You want to | Read |
| --- | --- |
| Start the SDK, save progress, work without Playroom | [`game/src/platform.js`](games/dabu/game/src/platform.js) |
| Join a match and come back after a lost connection | [`game/src/room.js`](games/dabu/game/src/room.js) |
| Check moves and scores on a server | [`match-server/games/dabu.js`](games/dabu/match-server/games/dabu.js) |
| Share the rules between the game and the server | [`rules/dabu.js`](games/dabu/rules/dabu.js) |
| Fit every frame, down to 330 by 290 pixels | [`game/style.css`](games/dabu/game/style.css) |
| Pack the ZIP that Playroom takes | [`scripts/build-game.mjs`](games/dabu/scripts/build-game.mjs) |

## Make your own

- [Developer guide](https://joinplayroom.in/developers/sdk), with kits for Unity, Godot and the web
- [Match server for Cloudflare](https://joinplayroom.in/developers/sdk#cloudflare-server): the server Dabu uses, with a
  small sample, for your own free account

## Add a game to this repo

Put it in `games/<name>/` with its own README, a `NOTICE` for anything made by others, and tests. Then add a row to the
table above. Never commit server keys, `.env` files or built ZIPs.
