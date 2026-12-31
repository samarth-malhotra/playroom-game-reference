# Rooms with friends

A small Unity game whose rooms are Unity sessions. Playroom adds the invite list, the friends who are online, invitations and the chat. Read `Assets/RoomsWithFriends.cs`: the three calls that connect the two are marked 1, 2 and 3.

It shows who is in the room and nothing else. Add your own game with Netcode for GameObjects or anything else that works with sessions.

## Try it

Open this folder in Unity 6 with Web Build Support. The download already has the SDK files. In the Playroom repository first run `node scripts/prepare-engine-starters.mjs`, which adds them, and open `artifacts/starters/rooms-with-friends`.

1. In **Project Settings → Services** link the project to a Unity project of your own. Turn on **Authentication** and **Multiplayer** for it in Unity's dashboard. Check there what is free and what is not.
2. Choose **Playroom → Build for the web** in the menu. Zip the contents of the `Web` folder, with `index.html` at the top.
3. Upload the ZIP to a draft. In the **Multiplayer** step choose **The game runs its own rooms**, with 4 players.
4. Start the private preview. Press **New room**: the calls appear under the preview.

The rooms work between two people once the game is published. In the editor the game runs without Playroom, and **New room** and **Quick match** still work.

## Keep the player's account (optional)

Turn on **Player sign-in** in the Multiplayer step. In Unity's dashboard add an OpenID Connect provider named `oidc-playroom`, with the issuer and client ID that the step shows. The game then signs players in with it, and uses a guest when it cannot.

## Real-time play

This sample needs no relay. When you add Netcode for GameObjects, add `.WithRelayNetwork()` to the session options and turn on **Use WebSockets** in Unity Transport, because a browser has no other connection.
