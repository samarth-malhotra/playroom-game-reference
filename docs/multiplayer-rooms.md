<!-- Made from Playroom's own files. Do not edit here: the next export replaces it. -->

# Add Playroom to a multiplayer game

For a game that already has rooms, with Unity, Photon or your own server. You keep your rooms, your matchmaking and your sign-in. Playroom adds an Invite button, the friends who are online, invitations inside other games, and a chat.

<a id="steps"></a>

## What to do

1. [Add the SDK](https://joinplayroom.in/developers/sdk#engine-sdk) to your game.
2. Make the three calls below.
3. Run the game on your computer and open [Test on your computer](https://joinplayroom.in/developers/test). It lists the calls your game made and can send it an invitation.
4. Upload the build to a draft. In the Multiplayer step choose **The game runs its own rooms**, with the player counts and who may invite.
5. Try the private preview, and submit.

Without that choice in the Multiplayer step, players of the published game can play but cannot invite friends. You get a notification when that happens.

<a id="calls"></a>

## The three calls

JavaScript · your own rooms

```
const context = await Playroom.init();

// 1. Where an invitation leads.
Playroom.on("join", (to) => enterRoom(to.room, to.key));
if (context?.join) enterRoom(context.join.room, context.join.key);
else if (context?.party) enterRoom(context.room.code);

async function enterRoom(id, key) {
  await myServer.join(id);
  // 2. The player is in a room, and friends can come.
  const mine = await Playroom.lobby.set(id, { max: 4, joinable: true, key });
  if (mine.key) myServer.shareWithRoom({ playroomKey: mine.key });
}
function leaveRoom() {
  myServer.leave();
  // 3. The player left it.
  Playroom.lobby.leave();
}
```

- **Join.** `context.join` is set when an invitation opened the game. The `join` event comes when the player accepts one while your game runs: your game stays open, so leave your room and go to the new one.
- **Party.** `context.party` is true for the host of a room made with Play together. Make one of your rooms and call `lobby.set()`; the others then get `join` by themselves. Using `context.room.code` as your room's name is the shortest way.

<a id="engines"></a>

## In your engine

The whole project for Unity, ready to open: [Rooms with friends](https://joinplayroom.in/sdk/v1/kits/playroom-unity-rooms.zip).

Unity · with Unity Gaming Services sessions

```
// Needs the Multiplayer Services package. On the web, turn on
// Use WebSockets in Unity Transport.
Playroom.JoinRequested += to => Enter(to.room);
Playroom.Connected += async context => {
    if (context == null) return;            // opened outside Playroom
    if (context.HasJoin) await Enter(context.join.room);
    else if (context.party) await Enter(context.room.code);
};

async Task Enter(string id) {
    if (session != null) await session.LeaveAsync();
    var options = new SessionOptions { MaxPlayers = 4 }.WithRelayNetwork();
    session = await MultiplayerService.Instance.CreateOrJoinSessionAsync(id, options);
    Playroom.SetLobby(id, 4);               // friends can come now
}
async void Leave() {
    await session.LeaveAsync();
    Playroom.LeaveLobby();
}
```

Godot

```
func _ready() -> void:
    Playroom.join_requested.connect(func(to): enter(to.room))
    var context := await Playroom.init()
    if context.get("join") is Dictionary:
        enter(context.join.room)
    elif context.get("party", false):
        enter(context.room.code)

func enter(id: String) -> void:
    await my_server.join(id)
    await Playroom.set_lobby(id, {"max": 4})
```

<a id="details"></a>

## Good to know

- **Key.** The first player gets a `key` back from `lobby.set()`. Send it to the others through your own room and pass it in their `lobby.set()`. Without it they still play, but do not see the chat: a room's name can be public, its chat is not. People who came by invitation need no key.
- **Closed rooms.** Set `joinable: false` while nobody can come in, for example during a race. Waiting invitations go away, and links say why.
- **Invite button.** Your own button can call `lobby.invite()`. Playroom's list opens over the game, also in full screen.
- **Chat.** You can turn Playroom's chat off in the Multiplayer step at any time, without a review. The `chat` event tells your game.

<a id="friends-screen"></a>

## Friends on a screen of your own (optional)

Playroom's invite list is always there. If you also want friends inside your game, turn it on in the Multiplayer step and call `friends.list()`. The player is asked once per game. You get each friend's name, picture and ID for your game, whether they are online or in your game, and whether they can be invited with `friends.invite(id)`. You never learn what else a friend plays, when they were last online, or that somebody appears offline. When the player says no, the call fails with `denied`.

<a id="sign-in"></a>

## Sign players in to your own server (optional)

A game with accounts of its own can use Playroom as an OpenID Connect provider. Turn on Player sign-in in the Multiplayer step, and enter the issuer and client ID it shows in your service. `await Playroom.auth.token()` gives an ID token for ten minutes.

| Claim | Meaning |
| --- | --- |
| `iss` | This Playroom, https://joinplayroom.in. Keys are found through /.well-known/openid-configuration (RS256). |
| `aud` | Your game's client ID. |
| `sub` | The player's ID in your game, the same as player.id. Never a Playroom account. |
| `name, guest` | A display name, and whether they play as a guest. |

Unity Authentication

```
// In Unity's dashboard add an OpenID Connect provider, "oidc-playroom",
// with the issuer and client ID from the Multiplayer step.
Playroom.Token(async r => {
    if (r.ok)
        await AuthenticationService.Instance
            .SignInWithOpenIdConnectAsync("oidc-playroom", r.data);
});
```

Check the signature, `iss`, `aud` and `exp` on your server with an OpenID library, and never accept a player ID that your game sends without a token.

<a id="not"></a>

## What Playroom does not do

Playroom does not run your game server, change your matchmaking or see what your players send each other in the game. A published game may reach your servers over https and wss. [What a game can do](https://joinplayroom.in/developers/sdk#sandbox)
