# Analytics for published games

Developers can publish a game and receive basic analytics in the Playroom dashboard without installing any Playroom SDK. This applies even when the developer manages authentication, multiplayer and storage independently.

## What Playroom can measure

| Source | Examples | What the data establishes |
| --- | --- | --- |
| Playroom website | Cover impressions, page views, Play clicks and launches | How players discover and open a game |
| Playroom account activity | Unique signed-in players and returning players | Whether the same account returns across visits |
| Game frame visibility and session activity | Estimated playtime and concurrent sessions | How long the game appears open and visible |
| Game lifecycle reports | Readiness, startup time and reported crashes | Whether the game reported becoming interactive or encountered an error |
| Game or multiplayer service | Match completion, level completion and scores | What happened inside the game when the relevant service reports it |

The first three rows can be measured by the platform alone. The last two depend on signals from the game or a service that observes the event.

## Interpreting a play

A player can click Play and close the tab while Unity is still loading. Playroom can observe the launch. It cannot infer that the main menu became interactive, that a match started or that the player completed a level.

The existing SDK's `ready()` signal reports when the player can first interact. For games without that signal, readiness is unknown. Missing readiness data alone does not establish a failed launch. Visible session time is an estimate of playtime because a player can leave the game open while idle.

The [developer guide](../docs/developer-guide.md#8-after-launch) describes the current dashboard, team exclusions and reporting thresholds. It does not specify the exact formula for the public play count.

## SDK responsibilities

The [package plan](SDK-Distribution.md) keeps basic reporting on the platform. Core handles readiness and crash diagnostics. A future optional Analytics SDK will cover developer-defined gameplay events and funnels, such as how many players start and finish a tutorial.
