# Existing Unity integration

The Unity game uses UGS and already implements anonymous login and matchmaking. The developer wants players to invite Playroom friends from inside the game while retaining the option to use the game's existing multiplayer implementation.

The [current Playroom round protocol](../docs/developer-guide.md#multiplayer) identifies admitted players by a game-scoped ID. The server verifies the signed launch ticket and confirms admission with Playroom.

See the [cross-device progression requirement](Game-Owned-Matchmaking.md#progression).

## Social access with anonymous UGS login

Under the [optional linking policy](SDK-Distribution.md#optional-account-linking), the game can keep anonymous UGS login and offer Playroom friends, invitations and room chat. A session association alone cannot recover UGS progression on another device.

## Cross-device example

A player reaches level 50 on a laptop and signs into the same Playroom account on a second device. The game must restore level 50. The storage location determines what the game needs to recover.

- **Playroom Cloud Saves.** Load the progress saved for that Playroom account and game. This recovers only the data the game stored there.
- **UGS account storage.** Restore access to the original UGS account before loading its data. A fresh anonymous login on a second device can create a different account. Knowing the original player ID alone does not grant access.

Unity documents the recovery limits of [anonymous sign-in](https://docs.unity.com/en-us/authentication/use-anon-sign-in). The Playroom round ticket described above establishes a multiplayer seat, not ownership of a previous UGS account.

## Planned UGS account recovery

With [Playroom OIDC](SDK-Distribution.md#openid-connect) configured in Unity Authentication, a player can link Playroom while signed into the original anonymous UGS account. On another device, signing in through the same Playroom identity restores access to the linked UGS account. The game then loads its saved progression. See [Unity’s OIDC integration](https://docs.unity.com/en-us/authentication/openid-connect).

If the second device already has anonymous progress and linking conflicts with an existing UGS account, the game handles the [account-linking conflict](SDK-Distribution.md#account-linking-conflicts). The developer decides how to handle saves, inventory, purchases and rank.

## Package selection

Under the [planned SDK split](SDK-Distribution.md), this game uses **Core, Social, Rooms and Chat**. It keeps UGS login, its own matchmaking and existing gameplay networking. Add CloudSave only if Playroom will store progression. Playroom Matchmaking and Sessions are unnecessary when the game handles those steps.

1. Core establishes Playroom identity alongside the existing game login.
2. The game creates a lobby and associates it with Rooms in external mode.
3. The game displays eligible friends using Social data and sends an invitation with the UGS lobby ID.
4. On acceptance, Social passes the payload to the recipient’s game. The game checks eligibility and attempts to join through UGS. A full or closed lobby grants no chat access.
5. After a successful lobby join, the game reports membership through Rooms and Chat admits the player. The game reports a leave or kick to revoke chat access.
6. The game applies level and skill rules before queueing the party. It can keep the party together between rounds.

Step 5 uses [game-reported membership](SDK-Distribution.md#external-room-membership). Playroom does not query UGS to verify the report.
