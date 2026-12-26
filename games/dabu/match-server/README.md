# Match server

Runs matches for turn-based games on Playroom, on Cloudflare's free plan. One worker serves every
game, each at its own path. It checks who is playing, keeps the turn clock, checks every move, lets dropped
players return and reports results.

| For Playroom's Multiplayer step | Value |
| --- | --- |
| Server address | `wss://matches.joinplayroom.in/dabu` |
| Allocate address (required) | `https://matches.joinplayroom.in/dabu/allocate` |
| Players | 2 to 2 |

Playroom checks `https://matches.joinplayroom.in/dabu/playroom/health`.

## Put it on Cloudflare

> These are Dabu's own addresses. For your game use the
> [match server kit](https://joinplayroom.in/developers/sdk#cloudflare-server): the same server with a simpler sample,
> ready for a free `workers.dev` address and no domain. To use this one, change `wrangler.jsonc`: another `name`,
> `workers_dev` set to `true`, and no `routes`.

Needs Node 24 or newer. Use the Cloudflare account that has `joinplayroom.in`.

1. In this folder:

   ```sh
   npm ci
   npx wrangler login
   npm run deploy
   ```

   This also makes the address `matches.joinplayroom.in`. If a DNS record or tunnel address with that name exists,
   remove it first, or Cloudflare refuses.
2. In the game's draft on Playroom, open **Multiplayer**. Tick **This game has a multiplayer server**, enter the two
   addresses above and 2 to 2 players, and press **Save multiplayer settings**.
3. Press **Create server key**. It is shown once. Give it to the server, which asks for the value:

   ```sh
   npx wrangler secret put DABU_SERVER_KEY
   ```

4. Open the health address above. It should say `{"ok":true}`. `not_set_up` means that the key is missing.
5. Press **Check server now** in the draft, then submit the game.

After **Replace server key** in Playroom, run step 3's command again.

- **Update:** `npm run deploy`. Players may drop for a moment and come back by themselves.
- **Logs:** `npm run logs`
- **Go back:** `npx wrangler rollback`
- **Take it down:** `npx wrangler delete`. Friend matches then fail to start; the rest of Dabu keeps working.

## How it works

`worker.js` is the front door. It passes players and Playroom's requests to one Durable Object, `hub.js`, which
holds every match. The object sleeps between messages and is not billed for that time, so **nothing may live only
in its memory**: matches are in its database, a connection carries its own seat, and one alarm wakes it for
whatever is due next.

The free plan allows 100,000 saved rows and 100,000 requests a day. A move saves one row, and a match about 30,
so rows run out first, at roughly 3,000 matches a day. When a limit is used up, matches fail until midnight UTC
(5:30 in India); nothing is charged. Running time is counted for each object, which is why there is only one: awake
all day it still fits the free plan. On one computer it ran 95 matches at once and answered moves in 4 ms.

One object for each match would scale further. It needs the session in the address, because Cloudflare picks the
object before the player's first message arrives. That is a change to the SDK, for when `limits.matches` is too low.

## What happens when

| Event | Result |
| --- | --- |
| A player does not connect within a minute | The match ends and does not count |
| A turn runs out (90 seconds in Dabu) | It is a pass |
| A player drops | The clock stops. A match can wait two minutes in total |
| A connection dies silently | Noticed after 75 to 95 seconds, because the game pings every ten |
| They do not return, or leave | The other player wins, if both have played |
| A player returns after the match ended | They get the final board and score for two minutes |
| Both are gone | The match does not count |
| Playroom does not answer | The result is kept and sent again for up to 24 hours |

These numbers are in `src/limits.js`. Turn time belongs to each game.

## Add a game

1. Write `games/<name>.js`, using `games/dabu.js` as the example, and list it in `games/index.js`.
2. Run `npm run deploy`, then add the secret `<NAME>_SERVER_KEY`.

A game is one object:

| Part | Does |
| --- | --- |
| `players`, `turnMs` | `{ min, max }` from 2 to 8, and the length of a turn |
| `load()` | Optional. Prepares data, such as a word list, each time the server wakes |
| `setup(random)` | Returns the first state. Must be plain JSON |
| `move(state, seat, move)` | Returns `{ state }`, or anything else to refuse the move |
| `timeout(state)` | Returns the state after a turn runs out |
| `scores(state)` | One score per seat when the match is over, otherwise `null` |
| `forfeit(state, seat)` | Scores when this seat leaves, or `null` if it should not count |
| `view(state, seat)` | What this seat may see. Hide other players' cards here |

The browser side uses `Playroom.connectMatch()` from SDK 1.6, which keeps reconnecting for as long as this server
holds the seat. Send `{ revision, move }` with the newest `revision` received, or `{ leave: true }`, and
`{"ping":true}` every ten seconds. `game/src/room.js` can be copied as it is.
It suits games with a move every second or slower, because each move is saved.

## Tests

`npm test` in the folder above runs this worker in Cloudflare's own runtime on your computer, with a pretend
Playroom. It puts the server to sleep and restarts it in the middle of matches. No Cloudflare account is needed.
