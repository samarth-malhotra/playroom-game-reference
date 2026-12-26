# Playroom for Unity

Playroom SDK 1.6.0 · [Developer guide](https://joinplayroom.in/developers/sdk)

1. Copy the `Assets` folder of this kit into your Unity project, next to your own `Assets`.
2. Switch the build target to **Web**. In Player Settings → Resolution and Presentation choose the **Playroom** template.
3. In Publishing Settings turn **Decompression Fallback** and **Data Caching** off. Leave multithreading off.
4. On each Canvas set the **Canvas Scaler** to **Scale With Screen Size**, and anchor buttons and scores to their corners. Playroom changes the size of the game during play.
5. Call `Playroom.Init()` early, and `Playroom.Ready()` when the player can act. The top of `Playroom.cs` shows saves and rooms.
6. Build, then zip the **contents** of the build folder with `index.html` at the top.

In the Editor every call answers as if the game were opened outside Playroom, so your scenes run unchanged.

To update, replace all three files together.
