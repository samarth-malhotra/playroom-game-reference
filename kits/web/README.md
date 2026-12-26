# Playroom for web games

Playroom SDK 1.6.0 · [Developer guide](https://joinplayroom.in/developers/sdk)

1. Add this line to `index.html`, before your own scripts. The SDK itself is never part of your build:

   `<script src="/sdk/v1/playroom.js"></script>`

   A game on your own site uses `https://joinplayroom.in/sdk/v1/playroom.js`.

2. Copy `playroom.d.ts` into your project. TypeScript and most editors then know every call on `window.Playroom`.
3. Connect, load, and say when the player can act:

```js
const playroom = window.Playroom; // undefined if the script did not load
const context = playroom ? await playroom.init() : null; // null outside Playroom
await loadAssets((done) => playroom?.loading(done)); // 0 to 1
showTitleScreen(context?.player?.name ?? "Player");
playroom?.ready();
```

Lay the game out again whenever its frame is resized: Playroom changes the size during play, down to about 330 × 290 pixels.

Works with Phaser, Three.js, PixiJS, PlayCanvas and plain JavaScript. Use relative paths for your own files.
