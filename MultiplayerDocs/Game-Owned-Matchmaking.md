# Confirmed multiplayer and progression requirements

These requirements describe the intended experience across engines. They do not specify an SDK design or describe features already shipped.

## Guest access

Playroom guests can play games, join rooms, read and send chat messages, add friends, send invitations, use Cloud Saves and enter public matchmaking. The same privacy, room, moderation and eligibility rules apply to guests. To recover Playroom guest saves on another device, players must first upgrade their guest account to a persistent account.

## Multiplayer and invitations

- Developers can choose Playroom-managed multiplayer or retain their own multiplayer implementation.
- Games that manage their own multiplayer must still be able to offer in-game invitations to Playroom friends.
- Games must be able to enforce their own matchmaking eligibility rules, including level restrictions.
- Players can see their Playroom friends inside the game.

## Friends and invitations UI

Developers build the in-game friends list and invitation screens using the Social SDK. Playroom supplies permitted friend IDs, usernames and presence information through the SDK. There is no built-in Playroom friends or invitation overlay.

### Basic privacy controls

Players can block and unblock other players and choose to appear offline. Playroom enforces these preferences before returning Social SDK data to developer-built interfaces. Appearing offline hides live activity and joinability from friends and makes the player unavailable for invitations. It does not disconnect the player from their current room or chat.

### Friend information

The Social SDK supports full presence, subject to each friend's privacy settings and Playroom permissions.

- Profile includes a game-scoped friend ID, username and avatar URL.
- Availability includes online status, last online timestamp, whether the friend is playing the current game, whether the player can join them and whether they can receive an invitation.
- Activity includes the current status, other games currently being played, party size and capacity, and any additional activity the friend permits sharing.

A visible activity does not grant permission to join a room or send an invitation.

### External game invitations

The developer supplies custom invitation data through Social. Playroom delivers that data to the recipient’s game when the recipient accepts. The game interprets the data, checks current eligibility and attempts to join through its own multiplayer provider.

For example, a game could send the following fields. The payload format belongs to the game.

```json
{
  "lobbyId": "ABC123",
  "gameMode": "Ranked",
  "region": "Asia"
}
```

Treat the payload as a destination hint. Keep credentials and private access tokens out of it. Acceptance alone grants neither lobby admission nor chat access.

### Who can invite

Developers can set the invitation policy for the game or an individual room. A room-specific policy overrides the game default.

- **All members** (default) allows every room member to invite eligible friends.
- **Host only** limits invitations to the current room host.
- **Disabled** prevents all room members from sending invitations.

### Online recipients only

Players can send invitations only to online friends. The game disables the invite button for offline friends. Playroom rejects new invitations to offline recipients and does not queue them for later delivery.

### Cross-game invitations

Online friends playing another game can receive a Playroom platform notification. Accepting prompts the recipient to confirm leaving the current game and launching the invited game. Playroom delivers the developer-provided invitation data to the destination game on launch. The destination game checks eligibility and handles admission.

### Incoming invitations during gameplay

The developer of the game the recipient is currently playing controls whether they can receive new invitations in each gameplay state. For example, a game can allow invitations in the lobby and pause them during a ranked match. This applies to same-game and cross-game invitations. Social reflects this restriction in the recipient’s invitation availability, even while the recipient is online.

### Switching rooms in the same game

Players already in a room can receive invitations to another room when incoming invitations are enabled. On acceptance, the game asks the player to confirm leaving the current room. Declining the switch keeps the player in the current room and chat. After confirmation, the player leaves the current room and its chat before attempting to join the destination. Destination chat access begins only after a successful join.

If joining the destination fails, Playroom surfaces any failure it can detect through the SDK. The game handles errors from its multiplayer provider and chooses whether to retry, attempt to rejoin the previous room or return to a lobby or menu. Chat access resumes only after a successful room join.

### Duplicate invitations

Playroom allows one pending invitation per room and recipient, regardless of sender. While it is pending, the game displays “Invited” and disables the invite button for every room member who could otherwise invite that recipient. Playroom rejects repeat requests without sending another notification or resetting the timeout. Once the invitation expires, is declined or is cancelled, any eligible room member can send a new invitation if the room and recipient remain eligible. If the original sender leaves, the invitation is cancelled rather than transferred.

### Invitation expiration

Developers configure the invitation timeout. A pending invitation becomes invalid as soon as the first of these events occurs:

- The configured timeout expires.
- The recipient’s current game disables incoming invitations. Playroom immediately cancels all pending incoming invitations for that player, including cross-game invitations. Re-enabling invitations allows new ones without restoring cancelled ones.
- The recipient goes offline. Playroom immediately cancels the invitation. Reconnecting does not restore it. An eligible sender can send a new invitation once the recipient is online again.
- The room closes.
- The room becomes full. Playroom cancels all pending invitations for that room. If a slot opens later, players must send new invitations.
- The original sender or current room host cancels the invitation. Only the host can cancel invitations sent by other members.
- The sender leaves without a host change. Only that sender’s pending invitations for the room are cancelled.
- The room host changes, even if the previous host stays in the room. Playroom cancels all pending invitations for that room, regardless of sender.

For externally managed rooms, the game reports host changes, full capacity, room closure and player departures through Rooms so Social can invalidate pending invitations.

## Room chat

The initial release supports one shared chat channel per in-game room. All room members share that channel. Separate party, team, match and custom channels are outside the initial scope.

- Players join room chat when they enter the in-game room. Leaving that room also ends their access to its chat.

The current host can mute and unmute players, delete inappropriate messages from the current room chat and report players to Playroom. A muted player can read the chat but cannot send messages. A room mute survives leaving and rejoining, reconnecting and host migration. It ends when the current host unmutes the player or the room closes.

When the host changes, connected members stay in the same chat without a reset. Host moderation permissions transfer to the new host. The change still cancels all pending invitations for the room.

On a leave, kick or detected disconnect, Playroom immediately removes the player from room chat and stops message delivery. There is no grace period. Reconnecting to Playroom alone does not restore access. The player must rejoin the game room before rejoining chat.

Players read and send messages only through the Playroom chat overlay. Developers integrate room membership without building a chat interface. The Chat SDK does not expose message APIs for custom chat interfaces.

Every join or rejoin starts with an empty chat. Players see only messages sent during their current membership. Playroom does not replay earlier messages, including those from a previous visit or sent during a disconnect. This policy covers player-visible history only. Moderation retention is a separate decision.

## Progression

- Games can store progression in Playroom Cloud Saves or their own backend.
- Players who sign in to the same Playroom account on another device must be able to resume their existing game progression.
