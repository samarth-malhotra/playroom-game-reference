# Lantern Dash reference integration

A short 2–4 player reaction race. Pick the highlighted lane once per gate using touch, click or keys 1–3. The server awards one point per correct pick over twelve gates. Highest score wins and equal scores share placement. Open [the game](../lantern-dash/index.html) directly for offline practice. Practice never reports results.

## Preview your own export

Install the dependencies below and run `npm run simulate -- 2 "/absolute/path/to/export"` from multiplayer-server. Open the printed playground URL. Use a dedicated folder containing only trusted public game assets and a root index.html. Keep secrets and source projects outside it. The loopback host serves supported static assets, including WebAssembly and precompressed gzip and Brotli files. Symlinks and hidden paths are excluded.

Load `/sdk/v1/playroom.js` from the export and call `Playroom.init()` and `Playroom.ready()` through the Web SDK or the engine adapter. The playground shows connection and readiness status. Reload game after rebuilding assets. The simulated saves last until you clear them or reload the playground page. Custom exports use simulated storage and roster events. The seat links launch the same export with multiplayer sessions. Without a custom server they use the Lantern Dash protocol.

**Frame** shows the game at the sizes Playroom gives it, from a small phone with the chat open to full screen, without loading it again. In full screen it also draws what Playroom puts over a game, so you can see whether a button of yours is under it.

## Connect a custom game server

Run `npm run simulate -- 2 "/path/to/export" "/path/to/server.mjs"`. Use only your own trusted server code. Node imports it with your local user permissions. Keep it outside the public export folder. Omit both paths to use Lantern Dash.

Export a synchronous `createRace({platform, game, key, gateMs, joinMs})` factory returning an unbound Node HTTP server like index.js. The simulator binds it to loopback. Implement signed POST /allocate and WebSocket /race, verify tickets and report admission and results to the supplied disposable platform. Emit `roundEnded` on the HTTP server with the session ID when the round ends. Each seat loads the export in an isolated frame and routes the simulator socket through the SDK. The playground remains the separate storage and roster sandbox.

Use Send delay and Drop sends to impair outgoing gameplay messages after the initial credential. The simulator drops whole application messages and leaves TCP behavior intact. Interrupt all seats cuts all active game sockets and refuses upgrades for three seconds while keeping server memory alive. It does not restart the process.

## Play locally with the SDK simulator

Use Node 26. Keep the sibling sdk-sample and lantern-dash directories alongside multiplayer-server. From multiplayer-server run:

```sh
npm ci --ignore-scripts
npm run simulate -- 2
```

Open the printed playground address for Star Catch, save simulation and the SDK event history. For Lantern Dash choose 2, 3 or 4 seats. Open each seat address in a separate browser window on this machine. The first seat starts the one-minute join window. You can use the playground for as long as you like before opening a seat. The race starts when everyone joins. Once the race ends or expires, reload all seat windows to start a fresh session with the same links. Press Ctrl+C to stop. Keep the links private. Each grants access to a local seat.

During a race, use the buttons above a seat to interrupt its game socket for three seconds or eighteen seconds. The short interruption fits a fresh pause budget. The longer one exceeds it. Reload game recreates the frame and requests a fresh SDK credential for that seat. The controls apply to local simulator sockets.

The simulator creates temporary identities, signing keys and a fresh allocation in memory for each round. It loads the game in a sandbox and points the sample socket at the local race server. No account, cloud saves or hosted leaderboard is involved. Only the simulator redirects the socket. Never deploy the simulator or ship server files inside the game ZIP.

## Run the local proof (full repository only)

Use the repository Node version and install root dependencies and Chromium as for the web browser suite. From this directory run:

```sh
npm ci --ignore-scripts
npm test
node --test browser.js
```

The nested lockfile keeps these dependencies out of the web app and scheduled workers. Run these tests explicitly when changing the examples. The root web suite does not execute them.

The fixture generates disposable Ed25519 keys, signs allocations and tickets and simulates JWKS, joined and result callbacks on loopback. It returns 503 on the first result submission. The browser test loads the repository's SDK into two sandboxed Chromium contexts, simulates the parent bridge, forwards the fixture socket to the local server and checks the reported scores. The gate clock runs faster in tests. No hosted credentials, database or provider jobs are involved.

## Local platform integration

After installing the nested dependencies above, run `npm run test:multiplayer` from the repository root. This separate Vitest suite needs Chromium and takes about 20 seconds locally. It uses the same browser driver as the standalone proof. It does not run during ordinary web CI.

The test applies repository migrations to disposable PGlite, creates two synthetic accounts and a reviewed release, then joins the unranked queue. Playroom signs the allocation and issues SDK tickets. The reference server fetches the public signing key and sends admission and result callbacks through the actual route handlers on loopback. The test drops the first successful result response after commit to check duplicate handling. A second race reverses the winner and checks history, final room state, weekly and all-time scores, privacy and tie ordering.

The harness supplies authentication, maps Supabase calls to role-scoped SQL transactions, forwards the allocation and sockets locally and simulates the parent message channel. It does not exercise real logins, the deployed shell, DNS, TLS, hosted Realtime, independent networks or durable server recovery.

## Hosted setup after capacity approval

1. Use a separate owned draft. Package only index.html, game.js and night.css from [lantern-dash](../lantern-dash/) at the ZIP root. Keep server code and configuration outside the ZIP.
2. Use this directory as the single Node service root. Install with the command above and run `npm start`. Configure PLATFORM as the exact trusted HTTPS issuer origin without a trailing slash, GAME_ID as the registered UUID and SERVER_KEY through the host's secret settings. PORT defaults to 8080. Rotate the key in sync with the studio. Never include it in browser code or logs.
3. Configure 2–4 players, server address `wss://HOST/race` and required allocation address `https://HOST/allocate`. Check `GET /race/playroom/health`. The first socket message is the raw SDK ticket. After admission the server sends the player's seat and the shared gate state. Clients send only gate and lane. The server calculates and reports the scores.
4. Run the hosted matrix (Playroom team: `docs/slice-c-design.md`) after review. Use fresh tickets for rematches. Failure to fill all seats within 60 seconds ends the round without scoring. Use a fresh launch after a round ends.

## Rejoin a running race

An unexpected socket loss during play pauses the current gate for everyone. All interruptions share 15 seconds of pause time per race. Once every seat is connected, the gate continues with its remaining time, scores and previous choices. A player cannot change an accepted choice. An explicit departure, an input flood or an expired pause ends the race without scoring.

The first seat message includes a private resume token. The sample keeps it in frame memory and retries automatically with a new socket to the same server. The first message on that socket is `resume:` followed by the token. The server accepts it only for a disconnected seat during a pause and replaces it on success. Never log or persist these messages. Launch tickets remain single-use. This protocol belongs to Lantern Dash. Other games can implement their own recovery policy.

SDK 1.1 adds optional recovery. Use `await sdk.session({recover:true})`, `await Playroom.session(true)` in Godot or `Playroom.RecoverSession(callback)` in Unity only with a supporting server. For a first admission send the normal ticket. When `recovery` is true, Lantern Dash sends `recover:` followed by the returned proof. Use a separate verification path for the EdDSA type `playroom-recovery+jwt` with a 15-second lifetime. Require the trusted issuer, audience, session, release and disconnected player to match. Reject replay and expired pauses. Never send recovery proofs to the joined callback or store them in logs or saves. A missing seat means return to the room.

The standalone server checkpoints the gate, scores, choices, hashed resume tokens and spent proof IDs in SQLite. After a restart all players must reconnect before the saved pause deadline on the same database. Time since the last checkpoint counts against the budget. Waiting rooms and the in-memory simulator do not survive a restart. A clean departure without a status code ends the round. Browser close codes 1000 and 1001 allow a refresh. A slow connection warning appears above 250 ms round-trip time.

Each accepted choice waits for a disk write, so a restart never loses one. That suits a game with a choice every few seconds. A game with continuous input should checkpoint on a timer, about once a second, and accept losing that much after a crash.

## Recover completed results

Run the server with Node 26. The standalone command `npm start` creates `playroom-results.sqlite` in the working directory. Set `RESULT_DB` to a private writable file outside the web root for a different location. Use one server process per file. Keep the same game ID, platform origin and file when restarting. The local simulator and embedded default use memory only.

Before sending scores, the server commits the session ID, result payload, platform and game scope, and delivery metadata to SQLite. No tickets or server keys are stored. Three immediate attempts reuse the same payload. After that, the client sees an unconfirmed result. Background retries back off from five seconds to five minutes, including after a restart. A recorded or duplicate acknowledgement clears the entry. HTTP 400, 409, 410 and 422 end delivery. Unresolved entries expire after 24 hours. The server reserves space for active rounds and refuses allocations at the 1,024 entry limit.

Recovery requires storage that survives the restart. An ephemeral host can lose the file on replacement. Disk failure before commit leaves scores unconfirmed. Keep database files and journals out of source control, game archives and public storage. Active gates use the recovery rules above. Players need a fresh round.

## Limits of this proof

The process caps concurrent connections at 192 and retains up to 32 allocations including two-minute terminal records. Each input frame is capped at 4 KiB. The server allows a burst of 16 messages and restores eight per second. It pings every five seconds and terminates peers that miss the next interval. These are example guardrails, not measured capacity. Before wider use, address hosting persistence, abuse of automated inputs and latency fairness. Verify real proxy, TLS, origin policy, service wake-up and monitoring. See the capacity assessment (Playroom team: `docs/free-tier-limits.md`).
