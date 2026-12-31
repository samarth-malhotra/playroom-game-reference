# Playroom for Godot 4

Playroom SDK 1.7.0 · [Developer guide](https://joinplayroom.in/developers/sdk)

1. Copy the `addons` folder of this kit into your project.
2. Turn on **Playroom** in Project Settings → Plugins. That adds the `Playroom` autoload.
3. In the **Web** export preset turn **Thread Support** and **Progressive Web App** off, and set HTML → Head Include to:

   `<script src="/sdk/v1/playroom.js"></script>`

4. In Project Settings → Display → Window → Stretch set **Mode** to `canvas_items`, and **Aspect** to `expand` with anchored controls, or `keep` for a fixed shape. Leave the preset's **Canvas Resize Policy** on **Adaptive**. Playroom changes the size of the game during play.
5. Call `await Playroom.init()` early, and `Playroom.ready_to_play()` when the player can act. The top of `playroom.gd` shows saves and rooms.
6. Export as `index.html` into an empty folder and zip its **contents**.

Use the Compatibility renderer. Godot cannot export C# projects to the web.

To update, replace all three files together.
