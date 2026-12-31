// Types for the Playroom SDK 1.8.0, loaded from /sdk/v1/playroom.js.
// Add this file to your project; no import is needed. window.Playroom is
// undefined when the script did not load, so keep the optional chaining.
// Guide: https://joinplayroom.in/developers/sdk

interface PlayroomMember {
  /** Stable for this player in this game only. */
  id: string;
  name: string;
  host: boolean;
}
interface PlayroomRoom {
  code: string;
  members: PlayroomMember[];
}
interface PlayroomPlayer {
  /** Stable for this player in this game only. */
  id: string;
  /** Show it as text. Never use it as an id. */
  name: string;
  guest: boolean;
}
interface PlayroomContext {
  game: string;
  release: number;
  /** Null for a signed-out visitor. */
  player: PlayroomPlayer | null;
  /** Null unless the game was started from a room. */
  room: PlayroomRoom | null;
  /** True when the game was opened for a multiplayer round. */
  round: boolean;
  capabilities: {
    saves: boolean;
    /** This release was approved with rooms of its own. */
    lobby?: boolean;
    friends?: boolean;
    auth?: boolean;
  };
  /** Set when an invitation opened the game: go to this room of yours. */
  join?: PlayroomArrival | null;
  /** Players wait for one of your rooms: make it, then call lobby.set(). */
  party?: boolean;
  /** Whether Playroom shows a chat beside the game now. */
  chat?: boolean;
  language?: string;
  theme?: "light" | "dark";
}
interface PlayroomArrival {
  /** Your own name for the room, as given to lobby.set(). */
  room: string;
  data?: unknown;
  /** Give it back to lobby.set() for the same room. */
  key?: string;
}
interface PlayroomLobbyOptions {
  /** The most players, 1 to 32. */
  max?: number;
  /** False while nobody else can come in, for example during a race. */
  joinable?: boolean;
  /** Up to 4 KB of JSON for whoever joins. */
  data?: unknown;
  /** What the first player got. Send it to the others through your room. */
  key?: string;
}
interface PlayroomFriend {
  /** The game's own id for them, the same as player.id in their game. */
  id: string;
  name: string;
  avatar: unknown;
  guest: boolean;
  online: boolean;
  /** Playing this game now. */
  here: boolean;
  canInvite: boolean;
}
interface PlayroomSlot {
  slot: 1 | 2 | 3;
  bytes: number;
  version: number;
  updatedAt: string;
}
interface PlayroomSeat {
  game: string;
  release: number;
  session: string;
  serverUrl: string;
  /** Single use, two minutes. Send it only to your server. Never store it. */
  ticket: string;
  /** True when ticket is a recovery proof. */
  recovery?: boolean;
}
type PlayroomErrorCode =
  | "not_signed_in"
  | "unavailable"
  | "timeout"
  | "rate_limited"
  | "slot_invalid"
  | "save_invalid"
  | "too_large"
  | "quota_full"
  | "conflict"
  | "not_allowed"
  | "lobby_invalid"
  | "room_full"
  | "room_removed"
  | "room_unavailable"
  | "friend_offline"
  | "denied";
/** What a failed call rejects with. */
interface PlayroomError extends Error {
  code: PlayroomErrorCode;
  /** On a conflict: the newer save. */
  current?: { version: number };
}
interface PlayroomEvents {
  room: PlayroomRoom | null;
  connected: PlayroomContext;
  theme: "light" | "dark";
  paste: string;
  /** The player accepted an invitation: leave your room, join this one. */
  join: PlayroomArrival;
  /** Playroom's chat beside the game was turned on or off. */
  chat: boolean;
  pause: null;
  resume: null;
  /** The game closes in about half a second: save now. */
  leaving: null;
}
type PlayroomMatchEvent = "connected" | "message" | "reconnecting" | "closed";
interface PlayroomMatch {
  /** False when the text could not be sent now. */
  send(text: string): boolean;
  close(): void;
}
interface PlayroomSDK {
  readonly version: string;
  /** True once connected to Playroom. */
  readonly available: boolean;
  readonly context: PlayroomContext | null;
  readonly player: PlayroomPlayer | null;
  readonly room: PlayroomRoom | null;
  /** Resolves with null outside Playroom. */
  init(options?: { timeout?: number }): Promise<PlayroomContext | null>;
  /** From 0 to 1. */
  loading(progress: number): void;
  /** Once, when the player can first interact. */
  ready(): void;
  /** The game cannot go on. A short code of your own, no player data. */
  error(code: string): void;
  on<K extends keyof PlayroomEvents>(
    event: K,
    callback: (value: PlayroomEvents[K]) => void,
  ): () => void;
  /** Call it from a click or a key press. */
  copy(text: string): Promise<boolean>;
  /** Null outside a round, or when no unused seat is left. */
  session(options?: { recover?: boolean }): Promise<PlayroomSeat | null>;
  /**
   * For servers that follow the reference protocol. After a drop it keeps
   * trying for as long as the server holds the seat, or 15 seconds.
   */
  connectMatch(
    callback: (event: PlayroomMatchEvent, text: string) => void,
  ): PlayroomMatch;
  /**
   * Adds something to your game's Crashes list, such as an error you caught.
   * Uncaught errors get there by themselves. No player data.
   */
  crash(error: unknown, stack?: string): void;
  /**
   * @deprecated Does nothing since 1.6: uncaught errors are reported by
   * themselves. Use error(code) when the game cannot go on.
   */
  observeErrors(): () => void;
  /** For a game that runs its own rooms. Free to call often. */
  lobby: {
    /** Which of your rooms the player is in. Friends can then be invited. */
    set(
      id: string,
      options?: PlayroomLobbyOptions,
    ): Promise<{ member: boolean; key?: string; reason?: string }>;
    leave(): Promise<unknown>;
    /** Opens Playroom's invite list. False when the player is in no room. */
    invite(): Promise<boolean>;
    /** No invitations over the game until called with false. */
    pauseInvites(on?: boolean): void;
  };
  /** For a friends screen of your own. The player is asked once. */
  friends: {
    list(): Promise<PlayroomFriend[]>;
    invite(id: string): Promise<unknown>;
  };
  auth: {
    /** An OpenID Connect token for your own sign-in. Lasts 10 minutes. */
    token(): Promise<string>;
  };
  /**
   * Playroom decides whether an ad comes. Neither call fails: the answer is
   * false when there are no ads, too soon, or during play with others. While
   * one shows the game gets "pause", then "resume": stop time and sound.
   */
  ads: {
    /** Whether to offer the button for a reward now. */
    ready(kind: "reward" | "break"): Promise<boolean>;
    /** "reward": true when seen to its end. "break": whether it was shown. */
    show(kind: "reward" | "break"): Promise<boolean>;
  };
  saves: {
    list(): Promise<PlayroomSlot[]>;
    load<T = unknown>(
      slot: number,
    ): Promise<(PlayroomSlot & { data: T }) | null>;
    /** The saved text exactly as it was written. */
    load(
      slot: number,
      options: { text: true },
    ): Promise<(PlayroomSlot & { data: string }) | null>;
    /** With expect, fails with "conflict" if another device saved first. */
    save(
      slot: number,
      data: unknown,
      options?: { expect?: number },
    ): Promise<PlayroomSlot>;
    delete(slot: number): Promise<unknown>;
  };
}
interface Window {
  Playroom?: PlayroomSDK;
}
