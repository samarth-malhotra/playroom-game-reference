# Playroom SDK distribution

Playroom will distribute **eight independently installable SDKs** initially. A ninth package, Analytics, is planned for later. This document defines the target architecture. For the interfaces available today, see the [developer guide](../docs/developer-guide.md).

Games can publish without any SDK and receive [basic platform analytics](Analytics.md). Games that integrate Playroom services share one Core dependency. Developers choose services independently of their engine, networking provider and progression store.

## Package responsibilities

| SDK | Responsibilities | Why this boundary |
| --- | --- | --- |
| **Core** | Initialization, game context, capabilities, lifecycle events, diagnostics, Playroom authentication, game-scoped identity, identity tokens and optional account linking | All services need a consistent identity and lifecycle. A game can keep its own authentication. |
| **Social** | Friends, friend requests, removal, blocking, invitations, online status, current activity and joinability | A friends list needs to show what friends are doing and which actions are available. These features share [basic privacy controls](Game-Owned-Matchmaking.md#basic-privacy-controls). |
| **Rooms** | Managed lobbies, external room associations, membership, capacity, readiness, kicks, host changes, disconnects and closure | Chat and Social need the same view of membership regardless of who runs the lobby. |
| **Chat** | One shared channel per room at launch, live delivery without history replay, muting, moderation, reporting and the Playroom overlay as the sole chat interface | Strangers can chat in a match without becoming friends. Games can also use Social with their own chat. |
| **CloudSave** | Save slots, loading, writing, deletion, version conflicts and cross-device synchronization | Single-player games can use storage without multiplayer. |
| **Matchmaking** | Public queues, party requests, level and skill restrictions, regions, team balance, cancellation and match assignment | A game can keep its own search rules or use a different lobby provider. |
| **Sessions** | Server allocation and discovery, signed tickets, admission, seat management, reconnection, results and rematches | Private groups can start a round without searching for players. Gameplay networking remains a separate choice. |
| **Leaderboards** | Score submission, validation and rankings | Competitive scores may need trusted verification even when players can write their own saves. |
| **Analytics** (future) | Developer-defined events, gameplay funnels, level completion and progression analysis | Basic metrics remain available without installation. Core covers readiness and crash diagnostics. |

## Optional account linking

Players signed in to Playroom can use friends, invitations and room chat while the game uses anonymous or independent authentication. Core can associate the two identities for the current session without permanently linking accounts. Chat still requires authorized room membership.

Permanent linking is optional. Games that use Playroom to recover an external account need a verified link to that account. Games can also use their own recovery method. Playroom Cloud Saves follow the Playroom account without requiring an external link.

## OpenID Connect

For the initial release, Playroom will act as an OpenID Connect (OIDC) provider. Core will expose optional OIDC sign-in for games using compatible authentication services. Developers can keep their existing login. Social features and Playroom Cloud Saves do not require OIDC.

## Account-linking conflicts

If a Playroom identity is already linked to another account for the same game, Core will surface the conflict to the game. The developer chooses how to resolve it, including account selection, merging where supported or a separate recovery flow. Playroom will not automatically overwrite the link or merge progression.

## How the packages fit together

Every optional package depends on Core. The combinations below apply only when a game uses the corresponding feature. A developer can display friends with Core and Social alone.

| Feature | Packages beyond Core | Handoff |
| --- | --- | --- |
| Invite a friend to a room | Social + Rooms | Social delivers [developer-provided data](Game-Owned-Matchmaking.md#external-game-invitations) on acceptance. The room authority decides admission. Social applies the [invitation expiration rules](Game-Owned-Matchmaking.md#invitation-expiration). |
| Synchronize room chat | Rooms + Chat | Rooms supplies the roster. Chat grants and revokes channel access. |
| Queue a party | Rooms + Matchmaking | Rooms supplies the roster. Matchmaking applies the game's eligibility rules. |
| Start a matched round | Matchmaking + Sessions | The match assignment identifies the players for session allocation. |
| Rank multiplayer results | Sessions + Leaderboards | Sessions reports the completed round. Leaderboards applies the score policy. |

An external provider can own a step when a compatible integration exists. This design does not assume every provider combination already works.

## Social and Chat interfaces

Social provides [privacy-controlled full presence](Game-Owned-Matchmaking.md#friend-information) and invitation actions for developer-built screens only. Chat uses the Playroom overlay exclusively. See the [friends and invitations UI requirements](Game-Owned-Matchmaking.md#friends-and-invitations-ui).

## Rooms and Sessions

A room represents a group of players. A session represents one gameplay round. Friends can stay in the same room across several rematches, each with its own session. Keeping these packages separate lets a game synchronize room chat while its existing backend runs every match.

| Responsibility | Managed room | External room |
| --- | --- | --- |
| Creation, admission, capacity and removal | Playroom | Game or multiplayer provider |
| Membership visible to Playroom services | Rooms manages the roster | Rooms follows membership callbacks from the game |
| Chat access | Chat follows room membership | Chat follows game-reported membership |
| Invitations and presence | Social uses the room reference and permitted status | Social uses the same interface through the external integration |

### External room membership

Playroom trusts the developer’s SDK callbacks. After successful admission, the game reports the local player joining the room. On leave or removal, it reports departure and Playroom revokes chat access. Accepting an invitation alone does not trigger chat access.

This flow requires no developer-operated verification backend. Playroom authenticates the caller but does not independently verify external membership. A modified client could falsely report a join or suppress a departure and gain or retain unauthorized chat access.

### Disconnects

Apply the [room chat policy](Game-Owned-Matchmaking.md#room-chat) as soon as the game reports a disconnect or Playroom detects connection loss. After reconnection, external games must report a successful room rejoin before Chat restores access. A silent network failure can take time to detect. No grace period applies after detection.

## Package selection examples

| Game | Playroom packages |
| --- | --- |
| Independent game with platform analytics only | None |
| Single-player game with cross-device Playroom saves | Core, CloudSave |
| Game with in-game friends and its own chat | Core, Social |
| External lobby with Playroom room chat | Core, Rooms, Chat |
| Existing UGS game with friends, invitations and room chat | Core, Social, Rooms, Chat |
| Private Playroom lobby with a direct round | Core, Rooms, Sessions |
| Playroom-managed party search and rounds | Core, Rooms, Matchmaking, Sessions |

## Implementation decisions still open

- How will each engine install Core, resolve compatible versions and expose optional features? Registry names and adapter packaging remain undecided.
- How should Playroom detect silent connection loss and handle missed callbacks or host migration?
- Which provider integrations will ship first, and how will hosted builds reach the required external services?

## Open discussion

### Chat moderation records

**Deferred. No retention policy has been selected.** The [room chat policy](Game-Owned-Matchmaking.md#room-chat) already rules out player-visible history on join or rejoin. The question here is what evidence Playroom keeps for abuse investigations.

| Option | Proposed behavior |
| --- | --- |
| A. No retention | Discard messages after delivery. Moderators cannot retrieve past chat from the server. |
| B. Temporary retention | Keep messages privately for seven days. Restrict investigative access to authorized moderators and automatically delete unreported messages after that period. |
| C. Report-based retention | Keep only reported messages and limited surrounding context submitted with a report. |

For B or C, the deletion deadline for evidence attached to a report remains open.
