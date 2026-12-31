# Playroom game reference

Everything you need to build a browser game for [Playroom](https://joinplayroom.in): the developer guide, the kits and
complete games to read, run and change.

| Folder | What is in it |
| --- | --- |
| [docs/developer-guide.md](docs/developer-guide.md) | The whole [developer guide](https://joinplayroom.in/developers/sdk): packaging, the rules games run under, review, the SDK reference |
| [docs/multiplayer-rooms.md](docs/multiplayer-rooms.md) | [Add Playroom to a multiplayer game](https://joinplayroom.in/developers/rooms) that already has rooms, with Unity, Photon or your own server |
| [kits/](kits/) | What you add to your own project |
| [games/](games/) | Complete games |

## Kits

| Kit | For |
| --- | --- |
| [unity](kits/unity/) | The SDK for Unity 2021.3 or newer, with the Playroom template |
| [godot](kits/godot/) | The SDK for Godot 4, as an add-on |
| [web](kits/web/) | Types and a start for JavaScript, TypeScript, Phaser and others |
| [test-tool](kits/test-tool/) | Play your export with saves, 2 to 4 players and every frame size on your own computer. Also an example of a game server for Node |
| [cloudflare-match-server](kits/cloudflare-match-server/) | A ready server for turn-based games, on your own free Cloudflare account |
| [ai-skill](kits/ai-skill/) | Give it to your AI agent and it knows the SDK, the packaging rules and the limits |

## Games

| Game | Made with | Shows |
| --- | --- | --- |
| [Dabu](games/dabu/) | Plain JavaScript | Cloud saves, a daily puzzle, a computer rival, matches with a friend, a match server on Cloudflare, layouts from a small phone to full screen |
| [Star Catch](games/star-catch/) | Plain JavaScript | The smallest useful game: the player's name, one cloud save and the ready signal |
| [Rooftop Bounce](games/rooftop-bounce/) | Unity | The Unity kit, a cloud save and the party in a room |
| [Rooms with friends](games/rooms-with-friends/) | Unity | Rooms of your own with Unity sessions, and Playroom's invitations, friends and chat around them. Not built in Unity yet |
| [Petal Post](games/petal-post/) | Godot 4 | The Godot add-on, unlocks kept in a cloud save and the party in a room |

Two more are inside the kits: a real-time race, [Lantern Dash](kits/test-tool/lantern-dash/), and
[tic-tac-toe](kits/cloudflare-match-server/game/) for the Cloudflare server.

Every folder stands on its own: its README has the commands, and nothing outside the folder is needed.

## Where to look in Dabu

| You want to | Read |
| --- | --- |
| Start the SDK, save progress, work without Playroom | [`game/src/platform.js`](games/dabu/game/src/platform.js) |
| Join a match and come back after a lost connection | [`game/src/room.js`](games/dabu/game/src/room.js) |
| Check moves and scores on a server | [`match-server/games/dabu.js`](games/dabu/match-server/games/dabu.js) |
| Share the rules between the game and the server | [`rules/dabu.js`](games/dabu/rules/dabu.js) |
| Fit every frame, down to 330 by 290 pixels | [`game/style.css`](games/dabu/game/style.css) |
| Pack the ZIP that Playroom takes | [`scripts/build-game.mjs`](games/dabu/scripts/build-game.mjs) |

## Add a game to this repo

Put it in `games/<name>/` with its own README, a `NOTICE` for anything made by others, and tests. Then add a row to the
table above. Never commit server keys, `.env` files or built ZIPs.

## What is copied from Playroom

`docs/`, `kits/`, `games/star-catch/`, `games/rooftop-bounce/`, `games/rooms-with-friends/` and `games/petal-post/` are made from Playroom's own files,
so they match the website. A change made here is lost at the next export. Limits in the guide can change: the
[website](https://joinplayroom.in/developers/sdk) has the current ones.
