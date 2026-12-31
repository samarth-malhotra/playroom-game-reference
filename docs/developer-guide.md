<!-- Made from Playroom's own files. Do not edit here: the next export replaces it. -->

# Playroom developer guide

How to get a browser game from your engine onto Playroom: access, packaging, the rules games run under, review, updates, and the optional SDK for player names and cloud saves.

<a id="start"></a>

## Start here

Playroom hosts browser games and shows them in a protected frame on their own page, at `https://joinplayroom.in/games/your-studio/your-game`. Players can play without an account; signed-in players and Playroom guests also get favourites, rooms with friends and, if your game uses the SDK, cloud saves.

There are two ways to ship a game:

- **ZIP build** (recommended): you upload your engine's web export. Playroom checks it, hosts it on a separate game domain and serves it to players. Read sections 2 to 4.
- **Externally hosted**: your game stays on your own site and Playroom frames it. Read section 5.

### The whole path, in order

1. Request developer access and accept the invitation.
2. Create your studio and wait for its name to be approved (you can build drafts meanwhile).
3. Accept the Developer Agreement.
4. Create a draft and fill in its details.
5. Upload a ZIP (or enter your game's address), then test it in private preview.
6. Add a cover image and screenshots.
7. Submit for review. A person plays it and decides.
8. Approved games go live at once. Update them by submitting a new build.

Playroom is in beta. Everything here is free; there is no revenue share and no ads. Questions: [contact Playroom](https://joinplayroom.in/contact).

<a id="access"></a>

## 1. Get developer access

Developer accounts are invite-only during the beta. A player account alone cannot publish games.

1. **Request access** on the [developer access form](https://joinplayroom.in/signup) with your name, email and a link to your game or portfolio. Every request is read by a person.
2. **Accept the invitation.** If approved you get an email to set a password. If that email already has a Playroom account, say so in your request so Playroom can give that account access. You must be 18 or older.
3. **Create or join a studio.** Games are published by studios, never by individuals. First choose a username in [Account settings](https://joinplayroom.in/account). Then, in the [developer workspace](https://joinplayroom.in/developer), choose Set up your studio. You pick:

   - a **studio name**, which becomes your address (`/games/studio-name/…`): 3 to 30 characters, lower-case letters, digits and single hyphens. Playroom approves each name by hand, and it is fixed once you submit a game.
   - a **display name** shown on game pages (“by Lantern Games”), up to 60 characters.

   To join an existing studio instead, ask its admin to invite your Playroom username.
4. **Accept the Developer Agreement** when the workspace asks, or from the submission checklist. You cannot submit without it. Read the [Developer Agreement](https://joinplayroom.in/developer-agreement) and [Content & Takedown Policy](https://joinplayroom.in/content-policy) first.

Each studio can start 1 new draft a week; the workspace shows how many are left. Replacing the build of an existing draft does not count, so keep updating one draft rather than creating new ones. Ask Playroom if you need more.

<a id="build"></a>

## 2. Prepare a ZIP build

Export your game for the web, test it locally with a static web server (not by opening the file), then zip the *contents* of the export folder so that `index.html` is at the top of the archive.

### Limits

| Limit | Value |
| --- | --- |
| ZIP size | 50 MB |
| Unpacked size | 250 MB |
| Files | 1,500 |
| Folder depth / path length | 16 folders / 240 bytes |
| Your organization's storage | 150 MB for all its games, ZIPs and artwork together. Replaced builds stop counting once nothing uses them. |
| Replacing a build | 5 times in 24 hours for each game |
| Entry point | exactly one index.html (or index.htm) |

### Allowed file types

`html htm js mjs css json wasm data pck bin png jpg jpeg webp gif svg ico ogg mp3 wav mp4 webm txt ttf otf woff woff2 atlas xml map symbols`, plus the same files compressed as `.gz` or `.br` (for example `game.wasm.br`), which Playroom serves with the right encoding. Playroom compresses the rest for you, so exporting uncompressed files is fine. Operating-system leftovers such as `__MACOSX`, `.DS_Store` and `Thumbs.db` are removed automatically.

### How files must be referenced

- Every file the page loads must be inside the ZIP and referenced with a **relative path**: `assets/hero.png`, not `/assets/hero.png` and not `https://cdn…/hero.png`. Paths are case-sensitive.
- The single exception is the Playroom SDK, `/sdk/v1/playroom.js`.
- HTML may not use `<base>`, `<iframe>`, `<object>`, `<embed>`, `srcdoc`, `srcset` or a meta refresh.

### Processing

After upload the build waits in private quarantine. Structural checks usually start within a few minutes (at least once an hour) and the build is then prepared for private preview. If the build is refused, the build panel shows the reason, the file it is about and how to fix it. These are all the reasons:

| Reason | Fix |
| --- | --- |
| `zip_too_large, expanded_too_large, too_many_files` | The ZIP, its unpacked size or its file count is over the limits above. Remove unused assets, compress textures and audio, or use your engine's compressed build option. |
| `entry_point_required` | The archive needs exactly one index.html. Zip the contents of your export folder, not a folder that contains several exports. |
| `unsupported_file_type` | A file has an extension outside the list above (for example .exe, .php, .zip inside the ZIP, or .mov). Remove it or convert it. |
| `unsafe_path, duplicate_path, path_collision` | A file name is not allowed: it contains .., \ : % ? or #, ends in a dot or space, uses a reserved Windows name (con, nul, com1…), is deeper than 16 folders or longer than 240 bytes, or two names differ only by upper and lower case. |
| `unsupported_compression` | The ZIP is encrypted or uses an unusual compression method. Create it with your system's standard Compress or Send to ZIP, or zip -r. |
| `external_dependency_requires_review` | An HTML src or CSS url() points to another site (http://, https:// or //). Download the file into your build and use a relative path. This includes CDNs, web fonts and analytics scripts. |
| `unsupported_sdk_script` | Use /sdk/v1/playroom.js without a query string. Update your engine export template before rebuilding. |
| `root_relative_asset_requires_review` | A path starts with /, such as /assets/hero.png. Use a relative path (assets/hero.png). The only allowed root path is /sdk/v1/playroom.js. |
| `missing_asset` | The page references a file that is not in the ZIP. Paths are case-sensitive: Hero.png and hero.png are different files. |
| `unsupported_document_feature, unsupported_srcset` | The HTML uses &lt;base>, &lt;iframe>, &lt;object>, &lt;embed>, srcdoc, a meta refresh or srcset. Remove them; load images with a single src. |
| `unsupported_preview_encoding` | A .unityweb file: Unity's Decompression Fallback is on. Turn it off (see Unity below). |
| `unsupported_css_syntax, unsupported_css_escape` | A CSS url() uses escapes or syntax the checker cannot read safely. Write plain url("images/bg.png"). |
| `validation_timeout, inspection_timeout` | The build took more than 30 seconds to check, usually because of thousands of small files. Bundle assets into fewer files. |

To try again, upload a corrected ZIP to the same draft with **Replace build**. Need more room or more tries? Ask Playroom.

<a id="sandbox"></a>

## 3. What a game can do

ZIP games run on a separate game domain inside a locked-down frame, so a game can never read a player's Playroom account, and one game can never touch another. Design for these rules from the start; most engines work within them with the settings in section 4.

| Feature | In a Playroom ZIP game |
| --- | --- |
| Scripts and WebAssembly | Allowed, from your own files and inline. eval() and new Function() are blocked; WebAssembly compiles normally. |
| Network | Your own files only in private preview. Published multiplayer builds may also connect to the reviewed game server origin. Keep analytics, ads, CDNs and web fonts out of the build. |
| Storage | No cookies, localStorage, sessionStorage, IndexedDB or Cache Storage: they throw or are missing. Keep progress in memory and use SDK cloud saves (section 9). |
| Workers and threads | Web Workers, SharedArrayBuffer and engine thread support are not available. Use single-threaded exports. |
| Images, audio, video | From your files, data: URLs and blob: URLs your game makes. Workers cannot start from a blob: URL. |
| Windows and dialogs | No pop-ups, new tabs, alert(), confirm(), prompt(), form submission or nested frames. Links to other sites will not open. |
| Input | Keyboard, mouse, touch, gamepad and pointer lock work. Click into the game first so it has keyboard focus. |
| Fullscreen | Players use Playroom's Fullscreen and Theatre buttons; your own fullscreen button also works where the browser allows it. |
| Sensors | Motion and compass only when you declare them in the draft. Camera, microphone and location are always blocked. |
| Sound | Browsers allow audio only after the player taps or presses a key. Start or resume your audio context on the first input. |

Size the game to its frame, not to the screen, and lay it out again whenever the frame is resized. A person can change the frame during play, and the game is not loaded again.

- **Page and Theatre:** on a computer the game gets a wide player. On a phone, Theatre gives it everything below one slim bar, edge to edge. A game set to landscape keeps a 16:9 shape there while the phone is upright.
- **In a room:** the chat takes part of the space and can open at any time. On a small phone that leaves about 330 by 290 pixels. Keep the board, the score and every button usable at that size.
- **Fullscreen:** Playroom puts its Exit fullscreen button in the top right corner, and in a room a small chat marker on the right edge. Put your pause button somewhere else, such as the top left.

<a id="engines"></a>

## 4. Engine settings

### HTML5, JavaScript and TypeScript

Upload your production build (for example the `dist` folder). Set your bundler's base path to relative (Vite: `base: "./"`; webpack: `publicPath: "auto"`), bundle every dependency, and do not load scripts or fonts from CDNs.

### Phaser

Build as above and include Phaser in the bundle rather than from a CDN. Use `Phaser.Scale.FIT` with `autoCenter` so the canvas fits the frame, and call `ready()` from your first interactive scene. FIT makes everything small in a narrow frame: use `Phaser.Scale.RESIZE` and place buttons in the scale manager's `resize` event if yours become hard to press.

### Unity (Web / WebGL)

- Build target: Web. Use Unity 2021.3 or newer.
- Player Settings → Publishing Settings: **Compression Format** Gzip, Brotli or Disabled; **Decompression Fallback** off (it produces `.unityweb` files, which are rejected); **Data Caching** off (the game has no browser storage).
- Do not enable multithreading. Avoid packages that need outside network access, such as Unity Analytics or ads SDKs.
- Frame size: the Playroom template fills the frame, while Unity's default template keeps a fixed size. On each Canvas set the **Canvas Scaler** to **Scale With Screen Size** and anchor buttons and scores to their corners. `Screen.width` and `Screen.height` change during play, so do not read them only once.
- Zip the build folder's contents: `index.html`, `Build/` and `TemplateData/`.
- To use the SDK, add a WebGL template and a small plug-in (section 10).

### Godot 4

- Rendering: Compatibility renderer. Install the matching Web export templates.
- Export preset → Web: **Thread Support** off, **Progressive Web App** off, export as `index.html` into an empty folder.
- Frame size: leave **Canvas Resize Policy** on Adaptive. In Project Settings → Display → Window → Stretch set **Mode** to `canvas_items`, and **Aspect** to `expand` with anchored controls, or `keep` for a game with a fixed shape.
- To load the SDK, set **HTML → Head Include** to `<script src="/sdk/v1/playroom.js"></script>` so every export includes it (section 10).
- Zip the exported files (`index.html`, `.js`, `.wasm`, `.pck`, icons). Include Godot's licence notice.

### Other engines

Construct, GameMaker, Defold, PlayCanvas and others work if their web export is a static folder of the allowed file types, runs on a single thread, does not use `eval`, and does not fetch anything from the internet. Choose **Browser game** as the engine. Native executables and app store packages cannot be uploaded.

<a id="external"></a>

## 5. Externally hosted games

Choose **Externally hosted game** as the source and enter the page that runs your game. Use this when your game needs its own server (multiplayer, accounts, live content). Playroom frames your page with scripts, same-origin storage, forms and pointer lock allowed; pop-ups and dialogs are still blocked.

### Requirements

- A public `https://` address on a domain you control, answering within 8 seconds with HTTP 200 and an HTML page, without redirects.
- Your page must allow framing by Playroom: send no `X-Frame-Options` header, and if you send a `frame-ancestors` rule, include Playroom:

Response headers on your game page

```
# Allow Playroom to show your game page in a frame.
Content-Security-Policy: frame-ancestors 'self' https://joinplayroom.in
# …and do not send X-Frame-Options at all.
```

- Load the SDK from Playroom with the full address: `<script src="https://joinplayroom.in/sdk/v1/playroom.js"></script>`.
- Browsers may limit cookies and storage for sites shown inside another site, especially Safari. Do not depend on your own sign-in or third-party cookies working inside Playroom; use SDK saves for progress.

Playroom checks the address when you submit, and about once a day while the game is live. A game that fails the daily check shows players that it cannot start until it passes again. Changing the address needs a new submission. Check results:

| Result | What it means |
| --- | --- |
| `url_invalid` | Use a public https:// address with no port, user name, password or #fragment. IP addresses and localhost are refused. |
| `not_public` | The name resolves to a private or local network address. |
| `unreachable, timeout` | The site did not answer, or took over 8 seconds. |
| `bad_status` | The page did not return HTTP 200. |
| `redirect` | The address redirects. Enter the final address, including any trailing slash your host adds. |
| `not_html` | The address does not serve an HTML page. |
| `frame_blocked` | The page sends X-Frame-Options (any value) or a frame-ancestors rule that leaves out Playroom. |

<a id="draft"></a>

## 6. Create, preview, submit

### Game details

| Field | Notes |
| --- | --- |
| Title | Up to 80 characters. |
| Description | Required to submit; up to 2,000 characters. Say what the player does and how to control it. |
| Genre and tags | One genre (required) and up to four tags; they drive search and the home page. |
| Engine | Unity, Godot, Phaser, HTML5 / JavaScript, or Browser game. |
| Devices, orientation, controls | What you have actually tested: phone and tablet and/or desktop; landscape, portrait or any; keyboard, mouse, touch, gamepad. Players see these before they play. |
| Sensors | Motion or compass, only if the game uses them. Undeclared sensors are blocked. |
| Progress | Choose Playroom cloud saves if the game uses SDK saves; the game page then shows a Cloud saves badge. |

### Artwork

- **Cover** (required): shown on catalogue cards. Landscape, ideally 16:9 such as 1280 × 720, with the title readable at small sizes.
- **Screenshots**: up to four, from real gameplay.
- JPEG, PNG or WebP, at least 320 × 180 px, at most 16 megapixels and 4 MB each. Use only images you have the right to distribute.

### Private preview

Once a ZIP build is prepared, **Preview game** runs the exact uploaded files under the same rules as players, for five minutes, visible only to you. You can start 10 previews an hour. Check that it loads, fits the frame, takes input and plays sound after a tap. The SDK answers with a test player: saves last until you close the preview, and the list under the game shows which calls your build made. You can also send it a test invitation. Before you upload, do the same with a game on your own computer on [Test on your computer](https://joinplayroom.in/developers/test).

### Submit for review

The Submit step lists what is still missing:

- Description saved, genre chosen
- ZIP build prepared for preview, or game address saved
- Cover image added
- Studio name approved
- Developer Agreement accepted

Confirm that you may distribute the build and artwork and that you tested it, then submit. The submission is a snapshot: editing the draft afterwards does not change what is reviewed. You can withdraw it while it waits.

<a id="review"></a>

## 7. Review and publishing

A person plays every submission on Playroom. They check that it starts and plays on the devices and controls you declared, that the details and artwork match the game, that you appear to have the rights to it, and that it follows the content policy. Reviews are done by hand and there is no fixed turnaround during the beta. You get an email when a decision is made.

| Outcome | What to do |
| --- | --- |
| Approved | The game is live at once as release 1 (or the next release number). The reviewer sets its address, normally from the title; it never changes afterwards, so shared links keep working. |
| Changes requested | Read the reviewer's note, fix the game or details in the same draft, save, and submit again. |
| Rejected | Contact Playroom before submitting the game again. |

<a id="live"></a>

## 8. After launch

- **Analytics:** on the game's page in the developer workspace. Plays, players and time; where people stop, from seeing the cover to playing; where they come from; how fast the game starts; when and in which countries people play; who comes back; crashes; and whether a new version does better than the last. Analytics in the menu shows all your games together. Your own team's plays and likes do not count, and numbers under 5 are left out.
- **Crashes:** a game with the SDK reports what broke by itself, with the file, the line, the versions and the devices. Copy one for your AI agent, fix it, and mark it as fixed: it comes back to the top if it happens again. Names, addresses, emails and long numbers are taken out, and reports are deleted after 30 days. Unity shows the place in your code when the build has full stack traces (Player Settings → Publishing → Enable Exceptions), which makes it larger. Godot prints script errors only in a build exported with debug; push_error() works in every build.
- **Followers:** people who follow your organization or save a game hear about new games and versions. Write release notes for them.
- **Updates:** in the same draft, Replace build (or edit the details or artwork), preview, and submit again. Approval publishes it as the next release; until then players keep the current one. Releases are fixed: nothing changes on a live game without review.
- **Multiplayer rounds during an update:** a round that started before approval finishes on its release for up to two hours, and new rounds use the new release. Keep your server able to accept the previous release for that time. A roll back, take-down, unpublish or pause ends such rounds at once.
- **Roll back:** ask Playroom to put the previous release back if an update goes wrong.
- **Unpublish and republish:** under Manage. Unpublish removes the page and play link at once and keeps your address; Republish brings the same release back.
- **Take-downs:** Playroom may take a game down after a valid report or a policy problem, and will tell you why. You can reply or appeal by contacting Playroom.
- **Deleting:** a draft that was never published can be deleted under Manage. Published games are unpublished instead.

<a id="sdk"></a>

## 9. Game SDK

The SDK is optional. Without it your game plays exactly the same. With it, your game can greet the player by name, read room members, report when it is ready, and keep progress in cloud saves across devices. It is one small script and needs no keys.

### Add the script

ZIP build

```
<!-- index.html, before your game's own scripts -->
<script src="/sdk/v1/playroom.js"></script>
<script src="game.js"></script>
```

Externally hosted games use `https://joinplayroom.in/sdk/v1/playroom.js` instead. The script defines `window.Playroom` and talks only to the Playroom page around your game.

### Connect and report readiness

Launch lifecycle

```
// game.js
const playroom = window.Playroom; // undefined if the script did not load

async function boot() {
  const context = playroom ? await playroom.init() : null;
  // context is null outside Playroom: the game must still work.

  await loadAssets((done) => playroom?.loading(done)); // 0 to 1, optional
  showTitleScreen(context?.player?.name ?? "Player");
  playroom?.ready(); // the player can interact now
}

boot().catch((error) => {
  playroom?.error("boot_failed");
  showErrorScreen(error);
});
```

### The launch context

What init() resolves with

```
{
  game: "6f0c…",          // this game's id
  release: 3,             // live release number
  player: {               // null for signed-out visitors
    id: "b1e4…",          // stable for this player in this game only
    name: "Asha",         // public name, @username, or "Player"
    guest: false          // true for a Playroom guest account
  },
  room: {                 // null unless started from a room
    code: "k7p2qd",
    members: [{ id: "b1e4…", name: "Asha", host: true }]
  },
  round: false,           // true when opened for a multiplayer round
  capabilities: { saves: true }
}
```

- `player` is null for signed-out visitors. Guests have accounts and keep their saves if they later sign up.
- `player.id` is different in every game, so it cannot be used to follow a player across games. Use it to tell players apart, for example in a room.
- `room` is set when the game was started from a Playroom room: use it to show the party and who is host. When someone joins or leaves, `on("room")` delivers the new list. Your own server synchronises the game.

<a id="own-rooms"></a>

### Rooms your game runs itself

Your game already has rooms, for example with Unity, Photon or your own server? Keep them, with your matchmaking and your sign-in. Three calls tell Playroom which room the player is in, and Playroom adds an Invite button, the friends who are online, invitations inside other games, and a chat.

It is all on one page: [Add Playroom to a multiplayer game](https://joinplayroom.in/developers/rooms).

<a id="multiplayer"></a>

### Multiplayer rooms

This is for a game whose rounds Playroom starts on your match server.

In the draft’s Multiplayer step, enter your public WSS or HTTPS server address, choose 2–8 players and create a server key. Copy it once into your server’s secret store. Keep it out of the build and logs. Changing the key invalidates the previous credential.

Serve `GET /playroom/health` below your server’s base path over HTTPS. Return HTTP 200 with `{"ok":true}` within five seconds, without a redirect. Use Check server now. Submission requires a passing check from the last 15 minutes. The reviewed addresses and player limits apply to that release.

A round starts by itself when everyone in the room is ready, or as many as your game takes. With fewer, the host can start it. Guests can join a room. Everyone selected for a round has one minute to connect.

<a id="cloudflare-server"></a>

#### A ready server for turn-based games

Playroom does not run game servers: you host yours. For word, card and board games you can start from our [match server for Cloudflare](https://joinplayroom.in/sdk/v1/kits/playroom-cloudflare-server.zip). It runs on Cloudflare's free plan in your own account, with no domain or payment card, and already does everything in the rest of this section.

1. Write your game's rules in one file, or give the kit and the AI skill to your agent. The sample is a complete tic-tac-toe.
2. Run `npm run deploy`. Enter the address it prints in the Multiplayer step, with the Allocate address.
3. Create the server key and give it to Cloudflare as a secret. Then press Check server now.

Its README has every step. It saves each move, so it does not suit shooters, races or other games that send many messages a second. For those, use your own server with the calls below.

JavaScript · WSS example

```
await Playroom.init();
const round = await Playroom.session();
if (round) {
  const socket = new WebSocket(round.serverUrl);
  socket.addEventListener("open", () => {
    socket.send(JSON.stringify({
      game: round.game, session: round.session, ticket: round.ticket
    }));
  });
}
```

Use the returned address for the game connection. For HTTPS games, send the ticket in a request body. Keep tickets out of URLs, chat and persistent storage. A hosted ZIP runs with an opaque origin. Authenticate the ticket even if the browser sends a null origin.

#### Admit a player on your server

1. Fetch public keys from `https://joinplayroom.in/.well-known/playroom-keys.json`. Verify Ed25519 (EdDSA), type `playroom-launch+jwt`, issuer `https://joinplayroom.in`, your game ID as audience, the expected session and release, and the two-minute expiry. Use the signed subject as the game-scoped player ID.
2. Send `POST https://joinplayroom.in/api/multiplayer/sessions/{id}/joined` with `Authorization: Bearer <server key>` and JSON `{"game":"…","ticket":"…"}`. Admit the player only after HTTP 200 with `{"joined":true}`. A replay fails.

#### Optional server allocation

Leave Allocate address blank if a single server groups players by session ID. Otherwise supply an HTTPS endpoint on the same hostname. Playroom posts JSON containing `session`, `release` and `players` (game-scoped IDs). Return 2xx when ready. Each attempt has ten seconds. Transient failures get up to two retries with the same Idempotency-Key. Reserve the session once.

Node.js · verify the exact request bytes before parsing JSON

```
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

function verifyAllocation(headers, rawBody, serverKey) {
  const time = headers["x-playroom-timestamp"];
  const sig = headers["x-playroom-signature"];
  if (!/^\d{10}$/.test(time) || Math.abs(Date.now()/1000 - Number(time)) > 60)
    return false;
  if (!/^v1=[0-9a-f]{64}$/.test(sig)) return false;
  const fingerprint = createHash("sha256").update(serverKey).digest();
  const key = createHmac("sha256", fingerprint)
    .update("playroom.allocate.v1").digest();
  const expected = createHmac("sha256", key)
    .update(time + ".").update(rawBody).digest();
  return timingSafeEqual(expected, Buffer.from(sig.slice(3), "hex"));
}
```

After verification, check that the signed session matches the idempotency key. Reject a repeated ID with different contents. Keep the fingerprint private too, since it can sign allocations.

<a id="multiplayer-results"></a>

#### Report the result

When a round ends, your server sends one result. Send `POST https://joinplayroom.in/api/multiplayer/sessions/{id}/result` with `Authorization: Bearer <server key>`. List only players who joined this round, using their game-scoped IDs, with an integer score and a placement from 1 to 8. Ties may share a placement.

JSON · result body

```
{
  "idempotencyKey": "round-7f3c2a91",
  "results": [
    { "player": "<game-scoped ID>", "score": 1420, "placement": 1 },
    { "player": "<game-scoped ID>", "score": 980,  "placement": 2 }
  ]
}
```

- `200` with `{"recorded":true}`: saved. Retrying the same key and results answers `"duplicate":true`, so retry freely after a timeout.
- `409 result_exists`: this round already has a different result. `409 session_closed`: the round was cancelled, failed or is older than six hours.
- `422 result_player_unknown`: a listed player did not join this round. `400 result_invalid`: check the body.

Players see results in the room and in their play history. Only results your server reports count, never scores sent from the browser.

The game stays open after the result, so show a final screen: who won and the score. Playroom shows **Play again** above the game, also in full screen, and the results under it. When the players press it, your game opens again with a new session.

<a id="leaderboards"></a>

#### Leaderboards

Every multiplayer game gets a leaderboard built from the scores your server reports: this week (from Monday 00:00 UTC) and all time, each player's best score, top 100. In the Multiplayer step of a published game you can turn it off, or make lower scores win (for example, fastest time). Guests and players who chose to stay off leaderboards are not listed, and Playroom staff can remove an entry.

### Cloud saves

Select **Playroom cloud saves** under Progress in the draft. Then, whenever `context.capabilities.saves` is true (signed-in players and guests), you can use:

- 3 slots per player per game, 256 KiB each.
- 5 MiB per player across all games.
- Up to 30 writes a minute per player per game.
- Saves of a game that is not live for 90 days are deleted. Players can see and delete their saves in My Playroom.

Every save has a version. Pass the version you read as `expect` so that two devices cannot silently overwrite each other; on `conflict`, load the newer save, merge, and try again. Put a schema number in your data so later releases can read older saves. Save at checkpoints (end of a level or run), not every frame.

Saving with conflict handling

```
const SLOT = 1;
let version = 0;          // version of the save we last read or wrote
let progress = { schema: 1, level: 1, best: 0 };

async function loadProgress() {
  if (!Playroom.context?.capabilities?.saves) return;
  const saved = await Playroom.saves.load(SLOT);
  if (saved) {
    progress = migrate(saved.data); // handle older schema numbers
    version = saved.version;
  }
}

async function saveProgress() {
  if (!Playroom.context?.capabilities?.saves) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await Playroom.saves.save(SLOT, progress, {
        expect: version,
      });
      version = result.version;
      return;
    } catch (error) {
      if (error.code !== "conflict") throw error; // see error codes
      // Another device saved first: merge with it and try again.
      const latest = await Playroom.saves.load(SLOT);
      progress = merge(progress, migrate(latest?.data));
      version = latest?.version ?? 0;
    }
  }
}
```

<a id="engine-sdk"></a>

## 10. Downloads: Unity, Godot, web, AI

Pick your engine. The **kit** adds Playroom to a game you already have. The **starter** is a small finished game to open, run and change. Every ZIP holds a short README.

### Unity

Player, saves, rooms, multiplayer, copy and paste. Includes the Playroom template, so you never edit exported files.

ZIP · Unity 2021.3 or newer

[Download Unity kit](https://joinplayroom.in/sdk/v1/kits/playroom-unity.zip)[Starter game](https://joinplayroom.in/sdk/v1/kits/playroom-unity-starter.zip)

### Unity: rooms with friends

A small Unity project whose rooms are Unity sessions, with Playroom's invitations, friends and chat around them. For a game that runs its own rooms.

ZIP · Unity 6 · needs a Unity project ID

[Download Unity rooms sample](https://joinplayroom.in/sdk/v1/kits/playroom-unity-rooms.zip)

### Godot 4

The same calls as an add-on. Turn it on in Project Settings and the Playroom autoload is ready.

ZIP · GDScript

[Download Godot kit](https://joinplayroom.in/sdk/v1/kits/playroom-godot.zip)[Starter game](https://joinplayroom.in/sdk/v1/kits/playroom-godot-starter.zip)

### Web, Phaser and others

One script tag, nothing to install. The kit adds types, so your editor knows every call.

ZIP · JavaScript and TypeScript

[Download web kit](https://joinplayroom.in/sdk/v1/kits/playroom-web.zip)[Starter game](https://joinplayroom.in/sdk/v1/kits/playroom-web-starter.zip)

### Multiplayer and testing

Play your export with saves, up to 4 players and the frame sizes Playroom uses, on your own computer, before you upload. Also a complete example of a game server you can host.

ZIP · needs Node 26

[Download test tool](https://joinplayroom.in/sdk/v1/kits/playroom-test-tool.zip)

### Match server for Cloudflare

A ready server for turn-based games, on your own free Cloudflare account. It checks moves, keeps time, lets dropped players back in and reports results. You write the rules in one file.

ZIP · needs Node 26

[Download match server](https://joinplayroom.in/sdk/v1/kits/playroom-cloudflare-server.zip)

### AI skill

Give it to your AI agent and it knows the whole SDK, the packaging rules and the limits. The adapter files are inside.

ZIP · for any agent that reads files

[Download AI skill](https://joinplayroom.in/sdk/v1/kits/playroom-ai-skill.zip)

<a id="ai"></a>

### Build with an AI agent

The skill is one file that teaches your agent the whole SDK: setup for each engine, saves, rooms, multiplayer, packaging and what Playroom does not allow. It works with any agent that reads files.

1. Download the AI skill and unzip it into your agent's skills folder, for example `.claude/skills/` in your project. If your agent has no skills folder, put `SKILL.md` anywhere in the project and point the agent to it.
2. Or give your agent this link: [https://joinplayroom.in/sdk/v1/SKILL.md](https://joinplayroom.in/sdk/v1/SKILL.md)
3. Then ask, for example: *Use the Playroom skill to add cloud saves to my game and prepare the ZIP.*

Read what your agent changed and play the game in private preview before you submit. Never paste a server key into an AI chat.

### Unity package

The kit holds these three files in the right folders.

1. [Playroom.jslib](https://joinplayroom.in/sdk/v1/unity/Playroom.jslib) → `Assets/Plugins/WebGL/`
2. [Playroom.cs](https://joinplayroom.in/sdk/v1/unity/Playroom.cs) → `Assets/Playroom/`, or anywhere under `Assets/`
3. [index.html](https://joinplayroom.in/sdk/v1/unity/index.html) → `Assets/WebGLTemplates/Playroom/`, then choose the **Playroom** template in Player Settings → Resolution and Presentation. It loads the SDK, fills the frame and reports loading progress, so you never edit exported files.

In the Editor every call answers as if the game were opened outside Playroom, so your scenes run unchanged. Results come back on Unity's main thread.

Using Playroom in C#

```
using UnityEngine;

public class Boot : MonoBehaviour
{
    int version; // the save version we last read or wrote

    void Start()
    {
        Playroom.Connected += context =>
        {
            // context is null outside Playroom: the game still runs.
            ShowName(context != null && context.HasPlayer ? context.player.name : "Player");
            if (Playroom.CanSave)
                Playroom.Load(1, r =>
                {
                    if (r.ok && r.found) { Apply(r.data); version = r.version; }
                });
            Playroom.Ready();
        };
        Playroom.RoomChanged += room => ShowParty(room);
        Playroom.Init();
    }

    public void SaveProgress(string json)
    {
        Playroom.Save(1, json, version, r =>
        {
            if (r.ok) version = r.version;
            else if (r.code == "conflict") { /* load, merge, save again */ }
        });
    }
}
```

### Godot 4 add-on

1. Put [plugin.cfg](https://joinplayroom.in/sdk/v1/godot/plugin.cfg), [plugin.gd](https://joinplayroom.in/sdk/v1/godot/plugin.gd) and [playroom.gd](https://joinplayroom.in/sdk/v1/godot/playroom.gd) in `res://addons/playroom/` and enable it in Project Settings → Plugins. That adds the `Playroom` autoload.
2. In the Web export preset, set **HTML → Head Include** to `<script src="/sdk/v1/playroom.js"></script>`.

Outside a Web export the calls answer at once as if the game were opened outside Playroom. Every save call returns a Dictionary with `ok`, and `code` when it failed (see the error codes below).

Using Playroom in GDScript

```
extends Node

var version := 0 # the save version we last read or wrote

func _ready() -> void:
	var context := await Playroom.init() # {} outside Playroom
	Playroom.room_changed.connect(_show_party)
	if Playroom.can_save():
		var r := await Playroom.load_slot(1)
		if r.ok and r.found:
			apply(JSON.parse_string(r.data))
			version = r.version
	Playroom.ready_to_play()

func save_progress(progress: Dictionary) -> void:
	var r := await Playroom.save_slot(1, JSON.stringify(progress), version)
	if r.ok:
		version = r.version
	elif r.code == "conflict":
		pass # load, merge, save again
```

### Connect with the reference server

SDK 1.2 includes an optional helper for servers using the Lantern Dash seat protocol. Choose one connection method per round. The helper sends the ticket, handles reconnects and reports connected, message, reconnecting and closed events. Send gameplay text only after connected. Its value is the seat number. Connect only when the game was opened for a round: context.round on the web, Playroom.Current.round in Unity or Playroom.in_round() in Godot.

After a drop the helper tries again for 15 seconds. If your server holds seats for longer, add holdMs in milliseconds to its first message, up to ten minutes: {"seat":0,"resume":"…","holdMs":120000}.

Web · after init

```
const match = Playroom.connectMatch((kind, text) => {
  if (kind === "message") handleGameMessage(text);
  if (kind === "closed") showConnectionStatus(text);
});
// During play use match.send(text). On exit call match.close().
```

Unity uses Playroom.MatchChanged, ConnectMatch(), SendMatch(text) and CloseMatch(). Godot uses Playroom.match_changed, connect_match(), send_match(text) and close_match().

### Crashes

Uncaught errors are reported by themselves. For one you caught, call Playroom.crash(error) on the web, Playroom.Crash(message, stack) in Unity or Playroom.report_crash(message, stack) in Godot. If your game cannot go on, call Playroom.error(code): the player then sees that something went wrong and can start again.

### Join a multiplayer round

Request one launch after initialization for each multiplayer round. Both adapters return ok and found. If ok is false, inspect code. If ok is true and found is false, there is no unused seat. On success use game, release, session, serverUrl and ticket. Implement the connection and return-to-room functions in your game. Send the ticket only in the first WSS message or an HTTPS request body. Never log or save it. Wait for server admission before starting play.

Unity · after Connected

```
Playroom.Session(r =>
{
    if (!r.ok || !r.found)
    {
        ShowReturnToRoom();
        return;
    }
    ConnectToGame(r.serverUrl, r.game, r.session, r.ticket);
});
```

Godot · after init

```
var r := await Playroom.session()
if not r.ok or not r.found:
    show_return_to_room()
    return
connect_to_game(r.serverUrl, r.game, r.session, r.ticket)
```

<a id="reference"></a>

## 11. SDK reference

| Call | What it does |
| --- | --- |
| `init({ timeout }?)` | Connects to Playroom and resolves with the launch context, or null when the game is not running inside a Playroom game page (opened directly). Waits up to timeout ms (default 8000, between 1000 and 60000). Calling it again returns the same context. |
| `context, player, room` | The context from init and its player and room, or null before init. |
| `session()` | After init(), request your multiplayer launch. Resolves to null outside a round or when no unused seat remains; context.round tells you which. Handle a rejected promise by offering a return to the room. |
| `connectMatch(callback)` | Optional. Takes the seat and connects to your match server if it follows the reference seat protocol, and reconnects after a drop. Calls back with connected, message, reconnecting or closed. Returns { send(text), close() }. |
| `available` | true once connected to Playroom. |
| `version` | The SDK version, currently 1.8.0. See section 14 for changes. |
| `loading(progress)` | Optional. Reports loading progress from 0 to 1 while assets load. |
| `ready()` | Call once, when the player can first interact. Playroom uses it to measure launch success. |
| `error(code)` | Call when the game cannot continue, with a short code of your own such as webgl_unavailable (64 characters at most, no player data). The player sees that something went wrong. |
| `crash(error)` | Adds an error you caught to your game's Crashes list. The player sees nothing. Uncaught errors get there by themselves. |
| `on("room", callback)` | Calls back with the new room whenever someone joins or leaves (null if the player left the room or it closed). Returns a function that unsubscribes. |
| `lobby.set(id, { max, joinable, data, key }?)` | For a game that runs its own rooms: the player is in this room of yours. Friends can then be invited to it. data is up to 4 KB of JSON for whoever joins. Resolves with { member, key }, or with member: false and a reason: key_needed, left (the player left while it was asked), not_signed_in. Call it whenever something changes; the same call again costs nothing. |
| `lobby.leave()` | The player left your room. |
| `lobby.invite()` | Opens Playroom's invite list over the game. Resolves with false when the player is in no room. |
| `lobby.pauseInvites(on)` | No invitations over the game until you call it with false, for example during a race. |
| `on("join", callback), context.join` | Where an invitation leads: { room, data, key }. In the context when it opened the game, as an event when the player accepted one while playing. |
| `on("chat", callback), context.chat` | Whether Playroom shows a chat beside the game. |
| `friends.list(), friends.invite(id)` | For a friends screen of your own, once the Multiplayer step allows it. The player is asked first. |
| `auth.token()` | An OpenID Connect ID token for your own sign-in. It lasts 10 minutes; ask again when you need another. |
| `ads.ready("reward")` | Whether to offer a button for a reward now. Resolves with true or false and never fails. |
| `ads.show("reward"), ads.show("break")` | Shows an ad if there is one: for a reward after the player pressed your button, or between levels. Playroom decides whether one comes, so ask at every natural break. For a reward, true means it was seen to its end. Resolves with false without ads, in rooms or too soon, and never fails. While it shows, the game gets pause and then resume. |
| `copy(text)` | Copies text to the player's clipboard. Call it from a click or a key press. Resolves with true when it worked. navigator.clipboard.writeText works too. |
| `on("paste", callback)` | Gives you the text when the player presses Ctrl+V or Cmd+V outside a text field. Made for Unity and Godot, whose own fields never see a browser paste. Ordinary HTML text fields already paste by themselves. Reading the clipboard at any other time is blocked. |
| `saves.list()` | Resolves with an array of { slot, bytes, version, updatedAt } for the slots in use. |
| `saves.load(slot, { text }?)` | Resolves with { slot, bytes, version, updatedAt, data } or null for an empty slot. data is parsed from JSON when it was saved as JSON, otherwise it is the saved text. With text: true it is always the exact text, as Unity and Godot get it. |
| `saves.save(slot, data, { expect }?)` | Saves text, or any value JSON.stringify accepts, and resolves with { slot, bytes, version, updatedAt }. With expect, the write only succeeds if the slot is still at that version (0 for empty); otherwise it fails with conflict. |
| `saves.delete(slot)` | Removes the slot. Ask the player first: it cannot be undone. |

### Errors

Failed calls reject with an `Error` whose `code` is one of these:

| Code | Meaning and what to do |
| --- | --- |
| `not_signed_in` | The player is a signed-out visitor. Keep their progress for the session and, if you like, mention that signing in keeps it. |
| `unavailable` | Playroom could not be reached, or the SDK is not connected. Carry on without saving and try again later. |
| `timeout` | No answer within 10 seconds. Load the slot again before retrying a write. |
| `rate_limited` | More than 30 writes a minute for this game, or too many requests at once. Save less often; combine writes. |
| `slot_invalid` | Use slot 1, 2 or 3. |
| `save_invalid` | The data was not text and could not be turned into JSON. |
| `too_large` | The saved text is over 256 KiB. |
| `quota_full` | The player has used their 5 MiB across all games. Save less, or let them free space in My Playroom. |
| `conflict` | Another device saved first. error.current.version holds the newer version: load it, merge, and save again with that version. |
| `not_allowed` | An operation the SDK does not offer, or one this release was not approved for: check the Multiplayer step. |
| `denied` | The player said no to showing their friends in this game. |
| `room_full, room_unavailable, friend_offline` | The player or friend cannot come into this room now. Carry on with the game. |
| `lobby_invalid` | The room's name must be 1 to 200 characters and max from 1 to 32. |

<a id="troubleshooting"></a>

## 12. Troubleshooting

| Problem | Check |
| --- | --- |
| Blank or black frame | Open the browser console in preview. Usually a missing file (wrong case or root path), a blocked outside request, or code using localStorage without try/catch. |
| Unity stops at the loading bar | Data Caching or Decompression Fallback is on, or the build uses threads. |
| Godot shows a thread or SharedArrayBuffer error | Thread Support is on in the Web export preset. |
| No sound | Start or resume audio after the first tap or key press. |
| Keys do nothing | The frame needs focus: ask the player to click or tap the game first. |
| init() returns null | Expected outside Playroom. On a live game, check the script tag comes before your code and that its path is /sdk/v1/playroom.js (or the full Playroom address for external games). |
| capabilities.saves is false | The player is signed out, or Playroom cloud saves is not selected under Progress for this release. |
| External game: frame_blocked | Remove X-Frame-Options and add Playroom to frame-ancestors (section 5). |
| Build did not pass the checks | See the reasons in section 2, then Replace build. |

Still stuck? [Contact Playroom](https://joinplayroom.in/contact) with your studio, the game's draft or address, the browser and device, and what you see. Leave out passwords and save contents.

<a id="rules"></a>

## 13. Rules and data

- You must own or have permission for everything in your game: code, art, music, fonts and names ([Developer Agreement](https://joinplayroom.in/developer-agreement)).
- Not allowed: sexual content, hate, harassment, real-money gambling, malware, impersonation, or trying to escape the frame ([Content & Takedown Policy](https://joinplayroom.in/content-policy)).
- Do not collect personal data, track players, or show ads of your own. Use the game-scoped player id only inside your game, and never ask players for their Playroom password or email.
- Declare devices, controls and sensors truthfully; players rely on them.

<a id="versions"></a>

## 14. SDK versions and upgrades

The current SDK is **1.8.0**. Every 1.x release keeps the script address `/sdk/v1/playroom.js`, the message format and the calls you already use. New releases only add optional calls and fields, so ignore fields you do not recognise. Published games keep working without changes.

- **Web:** the script always serves the latest 1.x release. Read `Playroom.version` to see which one loaded.
- **Unity and Godot:** the adapter files are part of your build. They keep working until you replace them. Replace all of them together with the current downloads from section 10, and check the version in `plugin.cfg`.
- **Breaking changes** would get a new address such as `/sdk/v2/`, a migration guide and advance notice. Version 1 stays available for games already published.

| Version | Changes and how to upgrade |
| --- | --- |
| `1.8.0` | Ads through Playroom, for now in Playroom's own games only. ads.ready("reward") says whether to offer a button for a reward, and ads.show("reward") or ads.show("break") shows an ad if there is one. Both answer false when there is none, so a game works the same without ads. In private preview a pretend ad answers after two seconds. **Upgrade:** Nothing is required. Web games get 1.8 automatically. For Unity (AdReady, ShowAd) and Godot (ad_ready, show_ad), replace the adapter files with the current downloads. |
| `1.7.0` | Rooms your game runs itself. lobby.set() says which of your rooms the player is in, and Playroom puts friends, invitations and chat around it; the join event and context.join bring a friend in. lobby.invite() opens Playroom's invite list and pauseInvites() keeps invitations away for a while. The chat event says whether Playroom shows a chat. friends.list() is for a friends screen of your own, and auth.token() signs players in to your own server with OpenID Connect. The SDK now also answers in private preview, with a test player. **Upgrade:** Nothing is required. Web games get 1.7 automatically. For Unity (SetLobby, JoinRequested, InviteFriends, Friends, Token) and Godot (set_lobby, join_requested, invite_friends, friends, sign_in_token), replace the adapter files with the current downloads. Choose The game runs its own rooms in the Multiplayer step before you submit. |
| `1.6.0` | connectMatch keeps reconnecting for as long as your server holds the seat: add holdMs to its first message. context.round tells a game it was opened for a multiplayer round. Unity and Godot now load a save exactly as it was written; before, long numbers could change. An error thrown in your on() listeners or connectMatch callback now shows under Crashes. observeErrors() is deprecated and does nothing, because crashes are reported by themselves. player.avatar is gone. **Upgrade:** Web games get 1.6 automatically. For Unity and Godot, replace the adapter files with the current downloads and upload a new build. Calls to observeErrors() are harmless and can be deleted. Use error(code) when the game cannot go on. |
| `1.5.0` | Crash reports. Uncaught errors, failed promises, lost graphics, Unity exceptions and Godot errors show under Crashes on your game's Analytics step, with the place in your code. crash(error) adds one you caught yourself. **Upgrade:** Nothing is required. Web games get 1.5 automatically, and so do Godot games for push_error(). For Unity exceptions, and for Playroom.Crash and report_crash, replace the adapter files with the current downloads and upload a new build. |
| `1.4.0` | Copy and paste. copy(text) puts text on the player's clipboard, and the paste event hands your game what the player pastes, also in Unity and Godot. **Upgrade:** Nothing is required. Web games get 1.4 automatically, and copy buttons that use navigator.clipboard.writeText now work as they are. For Unity (Playroom.Copy, Playroom.Pasted) and Godot (copy_text, listen_for_paste, pasted), replace the adapter files with the current downloads, connect your input field and upload a new build. |
| `1.3.0` | Lifecycle events: pause, resume, theme and leaving. Playroom sends leaving about half a second before it closes the game, so a last save can finish. The context now has language and theme. A connection that arrives after init() gave up raises a connected event. loading(progress) fills Playroom's own loading bar. **Upgrade:** Nothing is required. Web games get 1.3 automatically. For Unity (Playroom.Lifecycle) and Godot (the lifecycle signal), replace the adapter files with the current downloads. |
| `1.2.0` | Optional reference connection for servers using the Lantern Dash seat protocol (connectMatch, ConnectMatch, connect_match), with reconnects and connected, message, reconnecting and closed events. Opt-in runtime error reporting for Web games with observeErrors(). Clearer upload errors when an SDK script is referenced from an unsupported path. **Upgrade:** Nothing is required. Web games get 1.2 automatically from /sdk/v1/playroom.js. To use the helpers in Unity or Godot, replace all three adapter files with the current downloads. Your server must follow the reference protocol before you call the connection helper. |
| `1.1.0` | Optional seat recovery after a refresh or a dropped connection: session({ recover: true }) on Web, Playroom.session(true) in Godot and Playroom.RecoverSession in Unity. Recovery uses a separate 15-second proof of type playroom-recovery+jwt. **Upgrade:** Nothing is required. Upgrade your server to verify recovery proofs before enabling recovery in the game, and never send a recovery proof to the joined callback. |
| `1.0.0` | Connection and context, player and room updates, loading, ready and error events, multiplayer launch with session(), and versioned cloud saves with conflict handling. **Upgrade:** First release. |
