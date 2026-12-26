# Rooftop Bounce

Hold Space or press and hold the screen to charge. Release in the gold zone to jump. Reach eight gardens and try for a new best. Each player saves independently in slot 1. Room membership updates the player count.

## Build a Web export

Open this folder in a terminal. The download already has the SDK files. In the Playroom repository first run `node scripts/prepare-engine-starters.mjs`, which adds them, and enter `artifacts/starters/rooftop-bounce`.

Use Unity 6000.7.0f1 with Web Build Support. Run this in a fresh copy with the editor closed. The build generates a scene at `Assets/Rooftop.unity` and replaces its contents on subsequent builds. Set UNITY to your editor executable.

```sh
"$UNITY" -batchmode -quit -nographics -projectPath "$PWD" -buildTarget WebGL -executeMethod BuildRooftop.Export -logFile "$PWD/build.log"
```

Zip the contents of Web with index.html at the archive root. Keep gzip compression and the Playroom template. Enable cloud saves in the draft and launch through Playroom to use the hosted SDK. Finish a round and reload to check the best score.
