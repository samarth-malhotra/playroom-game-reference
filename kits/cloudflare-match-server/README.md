# Match server for Cloudflare

A complete server for turn-based multiplayer games on Playroom: word, card and board games. It runs on Cloudflare's free plan, in your own account. You write one file, the rules of your game.

It checks who is playing, checks every move, keeps the turn clock, lets dropped players come back and reports the result to Playroom. Players cannot fake a win, because only the server decides. The sample game is tic-tac-toe.

It suits games with a move every second or slower, because each move is saved. It is not for shooters, races or anything that sends positions many times a second.

## Try it on your computer

You need Node 26. No Cloudflare account yet.

```sh
npm ci
npm test
```

To play the sample in two browser windows, also download the [test tool](https://joinplayroom.in/sdk/v1/kits/playroom-test-tool.zip). In its `multiplayer-server` folder run:

```sh
npm ci --ignore-scripts
npm run simulate -- 2 "/full/path/to/this/kit/game" "/full/path/to/this/kit/simulator.js"
```

Open the two player addresses it prints. The tool plays the first game in `games/index.js`.

## Write your own game

Copy `games/tic-tac-toe.js`, change it, and list it in `games/index.js`. The name there is the address: `"word-duel"` is served at `/word-duel`. Use small letters, digits and `-`. One server can run several games.

| Part                      | Does                                                                                                           |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `players`, `turnMs`       | `{ min, max }` from 2 to 8, and the length of a turn                                                           |
| `setup(random, count)`    | Returns the first state for this many players. Must be plain JSON. Everything random happens here or in `move` |
| `move(state, seat, move)` | Returns `{ state }`, or `{ error }` to refuse. Never trust `move`                                              |
| `timeout(state)`          | Returns the state after a turn runs out. Make sure a match always ends                                         |
| `scores(state)`           | One whole number for each seat when the match is over, otherwise `null`                                        |
| `forfeit(state, seat)`    | Scores when this seat leaves, or `null` if the match should not count                                          |
| `view(state, seat)`       | What this seat may see. Hide other players' cards here                                                         |
| `load()`                  | Optional. Prepares data, such as a word list, each time the server wakes                                       |

In the browser, start from `game/game.js`. It connects with `Playroom.connectMatch()`, which reconnects by itself. Send `{ revision, move }` with the newest `revision` you received, `{ leave: true }` to give up, and exactly `{"ping":true}` every ten seconds. Unity and Godot can use the same messages through their `ConnectMatch` and `connect_match` calls.

| Message from the server                         | Meaning                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------ |
| `phase: "waiting"`                              | Not everyone is here yet                                                       |
| `phase: "playing"`                              | Your seat's `state`, and `remainingMs` of this turn                            |
| `phase: "paused"`                               | Somebody dropped. `connected` says who, `remainingMs` how long the match waits |
| `phase: "reporting"`                            | The match is over and the result is on its way                                 |
| `phase: "recorded"` or `"unconfirmed"`          | Final. `scores` for each seat, and `left` if somebody gave up                  |
| `phase: "abandoned"`, `"expired"` or `"failed"` | Final. The match does not count                                                |
| `refused`                                       | Your move was not accepted, with the `error` from your rules                   |

## Put it on Cloudflare

You need a free Cloudflare account. No domain and no payment card.

1. Change `name` in `wrangler.jsonc`. It becomes part of the address.
2. Sign in and deploy:

   ```sh
   npx wrangler login
   npm run deploy
   ```

   It prints your address, such as `https://my-match-server.your-name.workers.dev`. If it says that you need a workers.dev subdomain, open **Workers & Pages** once in the Cloudflare dashboard, choose a name, and deploy again.

3. In your game's draft on Playroom open **Multiplayer**, tick **This game has a multiplayer server** and enter:

   | Field                                           | Value                                                                |
   | ----------------------------------------------- | -------------------------------------------------------------------- |
   | Server address                                  | `wss://my-match-server.your-name.workers.dev/tic-tac-toe`            |
   | Allocate address (**required** for this server) | `https://my-match-server.your-name.workers.dev/tic-tac-toe/allocate` |
   | Players                                         | The same numbers as `players` in your rules                          |

   Save the settings.

4. Press **Create server key**. It is shown once. Then run this, exactly as written but with your game's name in capitals and `_` for `-`:

   ```sh
   npx wrangler secret put TIC_TAC_TOE_SERVER_KEY
   ```

   Paste the key only when it asks for the secret's **value**. Never put the key in the command, in a file or in an AI chat.

5. Open `https://my-match-server.your-name.workers.dev/tic-tac-toe/playroom/health`. It should say `{"ok":true}`. `not_set_up` means that the key is missing or has another name.
6. Press **Check server now** in the draft, then submit the game.

After **Replace server key** in Playroom, run step 4's command again.

- **Update:** `npm run deploy`. Players may drop for a moment and come back by themselves.
- **Logs:** `npm run logs`
- **Go back:** `npx wrangler rollback`

## What the free plan holds

Cloudflare's free plan allows 100,000 saved rows a day. A move saves one row, so a game with 30 moves can be played about 3,000 times a day. When a daily limit is used up, matches fail until midnight UTC, and nothing is charged. Check [Cloudflare's current limits](https://developers.cloudflare.com/durable-objects/platform/limits/).

The server takes 100 matches at once. That and every other number is in `src/limits.js`.

## How it works

`src/worker.js` is the front door. It passes players and Playroom's requests to one Durable Object, `src/hub.js`, which holds every match. The object sleeps between messages, so nothing may live only in its memory: matches are in its database and one alarm wakes it for whatever is due next.

| Event                                     | Result                                                 |
| ----------------------------------------- | ------------------------------------------------------ |
| A player does not connect within a minute | The match ends and does not count                      |
| A player drops                            | The clock stops. A match can wait two minutes in total |
| They do not return, or leave              | `forfeit` decides                                      |
| Both are gone                             | The match does not count                               |
| Playroom does not answer                  | The result is kept and sent again for up to 24 hours   |
