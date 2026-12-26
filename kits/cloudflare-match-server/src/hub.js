// Runs every match: seats, turns, pauses, recovery and results.
// One Durable Object holds them all. It sleeps between messages, so nothing may live only
// in memory: matches are in the store, connections carry their own seat, and one alarm wakes
// it for whatever is due next. A game is a `rules` object (see README, "Write your own game").
import { DurableObject } from "cloudflare:workers";
import { createHash, randomBytes } from "node:crypto";
import { games } from "../games/index.js";
import { CLOSE, openConnections } from "./connections.js";
import { limits as defaults } from "./limits.js";
import { connectPlayroom, isUuid } from "./playroom.js";
import { openStore } from "./store.js";
import { settings } from "./settings.js";

const digest = (secret) => createHash("sha256").update(secret).digest("hex");
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const REFUSED = [400, 409, 410, 422]; // sending the same result again cannot help
const LIVE = ["waiting", "playing", "paused"];
const isLive = (match) => LIVE.includes(match.phase);

export class MatchHub extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.limits = { ...defaults, ...env.TEST_LIMITS };
    this.store = openStore(ctx.storage);
    this.sockets = openConnections(ctx);
    this.playrooms = new Map();
    this.budgets = new WeakMap(); // message allowance of each socket
    this.admitting = new WeakSet();
    this.admissions = new WeakMap(); // the time limit of each socket without a seat
    this.sending = new Set(); // sessions whose result is on its way
    this.alarmAt = null;
    ctx.blockConcurrencyWhile(async () => {
      this.alarmAt = await ctx.storage.getAlarm();
      await Promise.all(Object.values(games).map((game) => game.load?.()));
    });
  }
  playroom(game) {
    if (!this.playrooms.has(game)) {
      this.playrooms.set(
        game,
        connectPlayroom({
          ...settings(this.env, game),
          callbackMs: this.limits.callbackMs,
        }),
      );
    }
    return this.playrooms.get(game);
  }
  rules(match) {
    const rules = games[match.game];
    return this.limits.turnMs
      ? { ...rules, turnMs: this.limits.turnMs }
      : rules;
  }
  log(match, text) {
    console.warn(`[${match.game}] ${text}`);
  }

  /* ---- entry points ---- */

  /** The worker sends two kinds of request here: a player's WebSocket and Playroom's allocation. */
  async fetch(request) {
    const [, game, action] = new URL(request.url).pathname.split("/");
    if (action === "allocate")
      return new Response(null, {
        status: this.allocate(game, request.headers, await request.text()),
      });
    if (this.sockets.count() >= this.limits.connections)
      return new Response(null, { status: 503 });
    const { client, socket } = this.sockets.accept(game);
    // Cleared on admission: a running timer keeps the object awake.
    const refuse = () =>
      this.sockets.close(socket, CLOSE.denied, "Admission denied");
    this.admissions.set(socket, setTimeout(refuse, this.limits.admissionMs));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, text) {
    if (
      typeof text !== "string" ||
      text.length > this.limits.messageLength ||
      !this.allowed(socket)
    )
      return this.sockets.close(socket, CLOSE.denied);
    const { game, session, seat, replaced } = this.sockets.about(socket);
    if (replaced) return;
    if (session) {
      this.sockets.heard(socket);
      const match = this.current(session);
      if (match) await this.receive(match, seat, text);
      return;
    }
    if (this.admitting.has(socket)) return;
    this.admitting.add(socket);
    try {
      await this.admit(game, socket, text);
    } catch {
      this.sockets.close(socket, CLOSE.denied, "Admission denied");
    } finally {
      clearTimeout(this.admissions.get(socket));
    }
  }
  async webSocketClose(socket, code) {
    clearTimeout(this.admissions.get(socket));
    this.sockets.close(socket, code === CLOSE.done ? code : undefined);
    await this.gone(socket);
  }
  webSocketError(socket) {
    return this.gone(socket);
  }
  async gone(socket) {
    const { session, seat, replaced } = this.sockets.about(socket);
    if (!session || replaced || this.sockets.at(session, seat)) return;
    const match = this.store.get(session);
    if (match?.phase === "playing") this.pause(match);
    else if (match && isLive(match)) this.broadcast(match);
  }

  async alarm() {
    this.alarmAt = null;
    for (const { session, next, phase } of this.store.all()) {
      // One broken match must not stop the others.
      try {
        if (next <= Date.now()) await this.attend(this.current(session));
        else if (phase === "playing") this.checkSeats(this.store.get(session));
      } catch (error) {
        const match = this.store.get(session);
        this.log(match, "a match failed: " + error.message);
        this.end(match, "failed");
      }
    }
    const left = this.store.all();
    const check = left.some((match) => match.phase === "playing")
      ? Date.now() + this.limits.checkMs
      : Infinity;
    this.schedule(Math.min(check, ...left.map((match) => match.next)));
  }

  allowed(socket) {
    const now = Date.now();
    const { left, at } = this.budgets.get(socket) ?? {
      left: this.limits.burst,
      at: now,
    };
    const budget = {
      left:
        Math.min(
          this.limits.burst,
          left + ((now - at) / 1000) * this.limits.perSecond,
        ) - 1,
      at: now,
    };
    this.budgets.set(socket, budget);
    return budget.left >= 0;
  }

  /* ---- a match and its clock ---- */

  /** Saves a match and makes sure the alarm rings in time for it. */
  save(match) {
    if (isLive(match)) match.next = match.deadline;
    else match.next = match.result ? match.result.due : match.forgetAt;
    this.store.save(match);
    this.schedule(
      match.phase === "playing"
        ? Math.min(match.next, Date.now() + this.limits.checkMs)
        : match.next,
    );
  }
  /** An alarm that rings early costs less than moving it after every move. */
  schedule(next) {
    if (next === Infinity || (this.alarmAt !== null && this.alarmAt <= next))
      return;
    this.alarmAt = next;
    this.ctx.storage.setAlarm(next);
  }
  /** The match as it is now: a turn or a wait that ran out is settled first. */
  current(session) {
    const match = this.store.get(session);
    if (!match || !isLive(match) || Date.now() < match.deadline) return match;
    if (match.phase === "playing")
      this.settle(match, this.rules(match).timeout(match.state));
    else if (match.phase === "paused") this.giveUp(match);
    else this.end(match, "expired");
    return this.store.get(session);
  }
  /** Pauses a match when a player is missing or has gone silent. Saves nothing when all is well. */
  checkSeats(match) {
    const missing = match.players.filter((_, seat) => {
      const socket = this.sockets.at(match.session, seat);
      if (
        socket &&
        Date.now() - this.sockets.lastHeard(socket) < this.limits.silentMs
      )
        return false;
      if (socket) this.sockets.drop(socket, 1001);
      return true;
    });
    if (missing.length) this.pause(match);
  }
  /** What the alarm does for a match that is due and settled. */
  async attend(match) {
    if (isLive(match)) return;
    if (this.sending.has(match.session)) {
      match.result.due = Date.now() + this.limits.resultRetryMs; // look again once that try is over
      return this.save(match);
    }
    if (match.result) return this.deliver(match.session, [0]);
    if (match.forgetAt <= Date.now()) this.store.remove(match.session);
    else this.save(match);
  }

  timeLeft = (match) => Math.max(0, match.deadline - Date.now());
  connected = (match) =>
    match.players.map((_, seat) =>
      Boolean(this.sockets.at(match.session, seat)),
    );

  broadcast(match) {
    const rules = this.rules(match);
    const left = this.timeLeft(match);
    const connected = this.connected(match);
    match.players.forEach((_, seat) =>
      this.sockets.send(this.sockets.at(match.session, seat), {
        phase: match.phase,
        revision: match.revision,
        players: match.players,
        connected,
        // The turn clock while playing, otherwise the time left to wait.
        remainingMs: left,
        clockMs: match.phase === "playing" ? left : match.clockMs,
        turnMs: rules.turnMs,
        state: match.state && rules.view(match.state, seat),
      }),
    );
  }
  runTurn(match, ms) {
    match.phase = "playing";
    match.deadline = Date.now() + ms;
    this.save(match);
    this.broadcast(match);
  }
  /** Takes the state after a move or a timeout. */
  settle(match, state) {
    const rules = this.rules(match);
    match.state = state;
    match.revision++;
    const scores = rules.scores(state);
    if (scores) this.finish(match, scores);
    else this.runTurn(match, rules.turnMs);
  }
  pause(match) {
    match.clockMs = this.timeLeft(match);
    match.phase = "paused";
    match.deadline = Date.now() + match.pauseMs;
    this.save(match);
    this.broadcast(match);
  }
  giveUp(match) {
    this.leave(
      match,
      this.connected(match).flatMap((here, seat) => (here ? [] : [seat])),
    );
  }
  /** One player leaving can lose the match. Everyone missing means the connection failed, not a player. */
  leave(match, seats) {
    const scores =
      seats.length === 1 && match.state
        ? this.rules(match).forfeit(match.state, seats[0])
        : null;
    if (scores) this.finish(match, scores, seats[0]);
    else this.end(match, "abandoned");
  }
  finish(match, scores, left = null) {
    const worse = (a, b) =>
      (a === left) - (b === left) || scores[b] - scores[a];
    const now = Date.now();
    match.phase = "reporting";
    match.deadline = now;
    match.outcome = { scores, left };
    match.result = {
      due: now + this.limits.resultRetryMs, // if this process stops before the quick tries are done
      until: now + this.limits.resultLifetimeMs,
      retries: 0,
      body: JSON.stringify({
        idempotencyKey: match.session,
        results: match.players.map((player, seat) => ({
          player,
          score: scores[seat],
          placement:
            1 + scores.filter((_, other) => worse(other, seat) < 0).length,
        })),
      }),
    };
    this.save(match);
    this.broadcast(match);
    this.ctx.waitUntil(this.deliver(match.session, this.limits.resultTries));
  }
  end(match, phase) {
    match.phase = phase;
    match.outcome = { ...match.outcome, phase };
    match.forgetAt = Date.now() + this.limits.endedMs;
    this.save(match);
    match.players.forEach((_, seat) => {
      const socket = this.sockets.at(match.session, seat);
      if (socket) this.tellOutcome(match, seat, socket);
    });
  }
  /** Also for a player who was away when the match ended. */
  tellOutcome(match, seat, socket) {
    this.sockets.send(socket, {
      ...match.outcome,
      revision: match.revision,
      players: match.players,
      state: match.state && this.rules(match).view(match.state, seat),
    });
    this.sockets.drop(socket, CLOSE.done);
  }

  /** Sends a stored result to Playroom. It stays stored until Playroom answers, for a day at most. */
  async deliver(session, waits) {
    if (this.sending.has(session)) return;
    this.sending.add(session);
    let done = null; // true: recorded, false: refused, null: no answer
    try {
      for (const ms of waits) {
        if (ms) await wait(ms);
        done = await this.report(this.store.get(session));
        if (done !== null) break;
      }
    } finally {
      this.sending.delete(session);
    }
    const match = this.store.get(session);
    if (!match?.result) return;
    const { result } = match;
    if (done === null && Date.now() < result.until) {
      const { resultRetryMs, resultRetryMaxMs } = this.limits;
      result.due =
        Date.now() +
        Math.min(resultRetryMaxMs, resultRetryMs * 2 ** result.retries++);
    } else {
      if (done === null) this.log(match, "a result expired unconfirmed");
      match.result = null;
    }
    const phase = done ? "recorded" : "unconfirmed";
    if (match.phase === "reporting") return this.end(match, phase);
    if (done) match.phase = match.outcome.phase = phase; // confirmed later, for who still asks
    this.save(match);
  }
  async report(match) {
    try {
      const response = await this.playroom(match.game).call(
        match.session,
        "result",
        match.result.body,
      );
      if (REFUSED.includes(response.status)) {
        await response.body?.cancel();
        this.log(match, `result refused with ${response.status}`);
        return false;
      }
      const answer =
        response.status === 200
          ? await response.json()
          : (await response.body?.cancel(), null);
      return answer?.recorded === true || answer?.duplicate === true
        ? true
        : null;
    } catch {
      return null; // Playroom could not be reached
    }
  }

  /* ---- players ---- */

  attach(match, seat, socket) {
    // New private text to come back with. It starts with where the seat is.
    const secret = `${match.session}.${seat}.${randomBytes(32).toString("base64url")}`;
    match.tokens[seat] = digest(secret);
    this.sockets.seat(socket, match.session, seat);
    // The SDK keeps reconnecting for this long: the longest this server ever holds a seat.
    this.sockets.send(socket, {
      seat,
      resume: secret,
      holdMs: this.limits.pauseMs,
    });
    if (match.outcome?.phase) {
      this.save(match);
      return this.tellOutcome(match, seat, socket);
    }
    match.joined[seat] = true;
    const ready = this.connected(match).every(Boolean);
    if (match.phase === "waiting" && ready) {
      match.state = this.rules(match).setup(random, match.players.length);
      return this.runTurn(match, match.clockMs);
    }
    if (match.phase === "paused" && ready) {
      match.pauseMs = this.timeLeft(match);
      return this.runTurn(match, match.clockMs);
    }
    this.save(match);
    this.broadcast(match);
  }

  async receive(match, seat, text) {
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return this.sockets.close(
        this.sockets.at(match.session, seat),
        CLOSE.denied,
      );
    }
    if (message?.leave === true && isLive(match))
      return this.leave(match, [seat]);
    // A move made for an earlier turn, or after time ran out, is ignored.
    if (match.phase !== "playing" || message?.revision !== match.revision)
      return;
    const { state, ...refusal } = this.rules(match).move(
      match.state,
      seat,
      message.move,
    );
    if (state) this.settle(match, state);
    else
      this.sockets.send(this.sockets.at(match.session, seat), {
        refused: refusal,
        revision: match.revision,
      });
  }

  /** The first message on a socket: a ticket, `resume:<text>` or `recover:<proof>`. */
  async admit(game, socket, text) {
    if (text.startsWith("resume:")) {
      const secret = text.slice(7);
      const [session, seat] = secret.split(".");
      const match = this.current(session);
      if (match?.game !== game || match.tokens[seat] !== digest(secret))
        throw Error("Nothing to resume");
      return this.attach(match, Number(seat), socket);
    }
    const playroom = this.playroom(game);
    const recovery = text.startsWith("recover:");
    const claims = await playroom.verify(
      recovery ? text.slice(8) : text,
      recovery,
    );
    const find = () => {
      const match = this.current(claims.session);
      const seat = match?.players.indexOf(claims.sub) ?? -1;
      if (
        seat < 0 ||
        match.game !== game ||
        match.release !== claims.release ||
        socket.readyState !== WebSocket.OPEN
      )
        throw Error("No seat");
      if (match.gameId && match.gameId !== claims.game)
        throw Error("Another game");
      if (!recovery && (match.phase !== "waiting" || match.joined[seat]))
        throw Error("Seat taken");
      return { match, seat };
    };
    const { match, seat } = find();
    if (recovery) {
      // Playroom only signs a proof for a player it has let in, even one who dropped before being seated here.
      if (
        match.proofs.includes(claims.jti) ||
        match.proofs.length >= this.limits.proofs
      )
        throw Error("Proof refused");
      match.proofs.push(claims.jti);
      match.gameId = claims.game;
      return this.attach(match, seat, socket);
    }
    const response = await playroom.call(
      match.session,
      "joined",
      JSON.stringify({ game: claims.game, ticket: text }),
    );
    if (response.status !== 200 || (await response.json()).joined !== true)
      throw Error("Playroom refused");
    const now = find(); // things may have changed while Playroom answered
    now.match.gameId = claims.game;
    this.attach(now.match, now.seat, socket);
  }

  /* ---- Playroom's allocation request ---- */

  allocate(game, headers, body) {
    if (body.length > this.limits.messageLength) return 413;
    if (!this.playroom(game).signed(headers, Buffer.from(body))) return 401;
    let request;
    try {
      request = JSON.parse(body);
    } catch {
      return 400;
    }
    const { session, release, players } = request ?? {};
    const rules = games[game];
    if (
      !isUuid(session) ||
      session !== headers.get("idempotency-key") ||
      !Number.isSafeInteger(release) ||
      release < 1 ||
      !Array.isArray(players) ||
      players.length < rules.players.min ||
      players.length > rules.players.max ||
      new Set(players).size !== players.length ||
      !players.every(isUuid)
    )
      return 400;
    const existing = this.current(session);
    if (existing) {
      const same =
        existing.game === game &&
        existing.release === release &&
        String(existing.players) === String(players);
      return same && isLive(existing) ? 200 : 409;
    }
    if (this.store.all().filter(isLive).length >= this.limits.matches)
      return 503;
    const match = {
      session,
      game,
      release,
      players,
      phase: "waiting",
      state: null,
      revision: 0,
      deadline: Date.now() + this.limits.joinMs,
      pauseMs: this.limits.pauseMs,
      tokens: players.map(() => null),
      joined: players.map(() => false),
      proofs: [],
    };
    match.clockMs = this.rules(match).turnMs;
    this.save(match);
    // The players arrive in a few seconds: have the keys for their tickets ready.
    this.ctx.waitUntil(this.playroom(game).warm());
    return 200;
  }
}
