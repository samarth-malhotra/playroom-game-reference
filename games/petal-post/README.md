# Petal Post

Deliver letters by flying through garden arches. Skim flowers to build a streak and raise the value of your next delivery. Deliver four letters on Clover Hill to unlock Evening Orchard. Steer with arrows, A/D, or the on-screen controls.

## Run and export

Open this folder in Godot. The download already has the Playroom add-on. In the Playroom repository first run `node scripts/prepare-engine-starters.mjs`, which adds it, and open `artifacts/starters/petal-post`.

Use Godot 4.7.2 with matching Web templates. Export the included Web preset to `index.html` in a fresh folder outside the project. Keep the Compatibility renderer and leave thread support disabled. The preset loads the hosted SDK before startup. The Playroom autoload handles the bridge.

Include the matching Godot license and third-party notices in the Web package. Zip the export files with `index.html` at the archive root. Select Playroom cloud saves in the draft's Progress settings. In a room, each player starts on Clover Hill and earns their own progress.

The game stores its best score and medal for each route in one save slot. Test a signed-in result and route unlock after reload. Launch with two players from one room to verify the roster count and separate progress.
