# Lantern Dash client

Open index.html for practice. For a shared race, follow the [multiplayer server instructions](../multiplayer-server/README.md). Select the highlighted lane with 1–3 or tap it. The server scores each gate.

For a hosted build, zip only index.html, night.css and game.js at the archive root. The Playroom host supplies the SDK. Keep the server separate.

Keep the game open after a brief network interruption. It retries automatically while the race is paused. The whole race has 15 seconds of shared pause time. On SDK 1.1, reloading during the pause requests a new recovery proof for the same seat.
