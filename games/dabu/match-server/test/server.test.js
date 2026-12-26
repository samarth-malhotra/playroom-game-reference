import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { setTimeout as delay } from "node:timers/promises";
import { WebSocket } from "ws";
import { fixture } from "./fixture.js";

const list = gunzipSync(readFileSync(new URL("../../data/common.bin", import.meta.url))).toString().split("\n");
/** Tiles for a playable word on this cloth. */
function find({ letters, log }, longest = 6) {
  for (const word of list) {
    if (word.length > longest || log.some((e) => e.word.startsWith(word))) continue;
    const tiles = [];
    for (const l of word) {
      const i = [...letters].findIndex((x, n) => x === l && !tiles.includes(n));
      if (i < 0) break;
      tiles.push(i);
    }
    if (tiles.length === word.length) return tiles;
  }
}
const phase = (name) => (m) => m.phase === name;
const options = { timeout: 40_000 };

test("answers the health check and nothing else", options, async (t) => {
  const f = await fixture(t);
  assert.deepEqual(await (await fetch(`http://${f.host}/dabu/playroom/health`)).json(), { ok: true });
  for (const path of ["/", "/dabu", "/other/playroom/health"])
    assert.equal((await fetch(`http://${f.host}${path}`)).status, 404);
});

test("answers the health check with only a server key, and says when that is missing", options, async (t) => {
  const f = await fixture(t, { setUp: false });
  const response = await fetch(`http://${f.host}/dabu/playroom/health`);
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { ok: false, error: "not_set_up" });
  assert.equal(await f.allocate(), 503);
});

test("refuses tickets for another game", options, async (t) => {
  const f = await fixture(t);
  await f.allocate();
  const [a, b] = f.players;
  const other = randomUUID();
  assert.equal(await f.connect(await f.ticket(a, { audience: other })).closed, 1008);
  assert.equal(await f.connect(await f.ticket(a, { game: other })).closed, 1008, "Playroom says no");
  await f.connect(await f.ticket(a)).until((m) => m.seat === 0);
  assert.equal(await f.connect("recover:" + (await f.ticket(b, { game: other, recovery: true }))).closed, 1008);
});

test("only accepts allocations Playroom signed", options, async (t) => {
  const f = await fixture(t);
  assert.equal(await f.allocate({}, false), 401);
  assert.equal(await f.allocate({ players: [randomUUID()] }), 400);
  assert.equal(await f.allocate(), 200);
  assert.equal(await f.allocate(), 200, "an identical retry is fine");
  assert.equal(await f.allocate({ release: 2 }), 409);
});

test("refuses bad tickets and a used seat", options, async (t) => {
  const f = await fixture(t);
  await f.allocate();
  const [a] = f.players;
  const bad = ["nonsense", "resume:guess", await f.ticket(randomUUID()), await f.ticket(a, { release: 2 }),
    await f.ticket(a, { age: 300 }), "recover:" + (await f.ticket(a))];
  for (const first of bad) assert.equal(await f.connect(first).closed, 1008);
  assert.equal(f.used.size, 0);
  await f.connect(await f.ticket(a)).until((m) => m.seat === 0);
  assert.equal(await f.connect(await f.ticket(a)).closed, 1008);
});

test("checks every move and reports the final score once", options, async (t) => {
  const f = await fixture(t, { resultStatus: (n) => (n === 1 ? 503 : 200) });
  const both = await f.pair();
  const [a, b] = both;
  b.play([0, 1, 2]);
  assert.equal((await b.until((m) => m.refused)).refused.error, "not_your_turn");
  const word = find(a.last().state);
  a.play(word);
  await b.until((m) => m.revision === 1 && m.phase === "playing");
  a.send({ revision: 0, move: { tiles: word } }); // late: ignored
  b.play(word);
  assert.equal((await b.until((m) => m.refused?.error === "played")).refused.error, "played");
  b.send({ revision: 1, move: { tiles: "x" }, score: 99 });
  assert.equal((await b.until((m) => m.refused?.error === "invalid")).refused.error, "invalid");
  b.play([]);
  await a.until((m) => m.revision === 2 && m.phase === "playing");
  a.play([]);
  const last = await a.until(phase("recorded"));
  assert.deepEqual(last.scores, [word.length, 0]);
  assert.equal(await b.closed, 1000);
  assert.equal(f.reports.length, 2);
  assert.equal(f.reports[0], f.reports[1], "a retry repeats the same result");
  assert.deepEqual(JSON.parse(f.reports[0]).results, [
    { player: f.players[0], score: word.length, placement: 1 },
    { player: f.players[1], score: 0, placement: 2 },
  ]);
  assert.equal(await f.allocate(), 409, "a finished match cannot restart");
});

test("a turn that runs out is a pass", options, async (t) => {
  const f = await fixture(t, { limits: { turnMs: 300 } });
  const [a] = await f.pair();
  const end = await a.until(phase("recorded"));
  assert.deepEqual(end.scores, [0, 0]);
  assert.deepEqual(JSON.parse(f.reports[0]).results.map((r) => r.placement), [1, 1]);
});

test("a dropped player pauses the clock and can come back, also over a dead connection", options, async (t) => {
  const f = await fixture(t);
  const [a, b] = await f.pair();
  const { resume, holdMs } = b.seen[0];
  assert.equal(holdMs, 120_000);
  b.socket.terminate();
  assert.deepEqual((await a.until(phase("paused"))).connected, [true, false]);
  const again = f.connect("resume:" + resume);
  await again.until(phase("playing"));
  assert.equal(await f.connect("resume:" + resume).closed, 1008, "the old resume text is spent");
  const proof = "recover:" + (await f.ticket(f.players[1], { recovery: true }));
  const third = f.connect(proof); // `again` still looks connected
  await third.until(phase("playing"));
  await again.closed;
  assert.equal(await f.connect(proof).closed, 1008, "a proof works once");
  assert.equal(third.last().phase, "playing");
});

test("leaving late forfeits, leaving at once does not count", options, async (t) => {
  const early = await fixture(t);
  const [a, b] = await early.pair();
  b.send({ leave: true });
  await a.until(phase("abandoned"));
  assert.equal(early.reports.length, 0);

  const late = await fixture(t);
  const [c, d] = await late.pair();
  c.play([]);
  await d.until((m) => m.revision === 1);
  d.play(find(d.last().state)); // d now leads
  await c.until((m) => m.revision === 2);
  d.send({ leave: true });
  assert.equal((await c.until(phase("recorded"))).left, 1);
  assert.deepEqual(JSON.parse(late.reports[0]).results.map((r) => r.placement), [1, 2]);
});

test("a player who was away when the match ended gets the outcome, until it is forgotten", options, async (t) => {
  const f = await fixture(t, { limits: { pauseMs: 150, endedMs: 1500 } });
  const [a, b] = await f.pair();
  a.play(find(a.last().state));
  await b.until((m) => m.revision === 1);
  b.play([]);
  await a.until((m) => m.revision === 2);
  const { resume } = b.seen[0];
  b.socket.terminate(); // and stays away until the match is lost
  const told = await a.until(phase("recorded"));
  assert.equal(told.left, 1);

  const back = f.connect("resume:" + resume);
  const late = await back.until(phase("recorded"));
  assert.equal(back.seen[0].seat, 1, "the SDK needs the seat first");
  assert.deepEqual([late.scores, late.left], [told.scores, 1]);
  assert.deepEqual(late.state, told.state);
  assert.equal(await back.closed, 1000);
  const again = f.connect("recover:" + (await f.ticket(f.players[1], { recovery: true })));
  assert.deepEqual((await again.until(phase("recorded"))).scores, told.scores);
  assert.equal(f.reports.length, 1);

  await delay(2500);
  assert.equal(await f.connect("resume:" + again.seen[0].resume).closed, 1008);
});

test("a player who returns while the result is being sent still gets it", options, async (t) => {
  const f = await fixture(t, { resultStatus: (n) => (n < 3 ? 503 : 200) });
  const [a, b] = await f.pair();
  a.play([]);
  await b.until((m) => m.revision === 1);
  b.play([]);
  await b.until(phase("reporting"));
  b.socket.terminate();
  const back = f.connect("resume:" + b.seen[0].resume);
  assert.deepEqual((await back.until(phase("recorded"))).scores, [0, 0]);
});

test("a match that does not count says so to a returning player", options, async (t) => {
  const f = await fixture(t);
  const [a, b] = await f.pair();
  b.socket.terminate();
  await a.until(phase("paused"));
  a.send({ leave: true });
  await a.until(phase("abandoned"));
  const back = f.connect("resume:" + b.seen[0].resume);
  assert.equal((await back.until(phase("abandoned"))).scores, undefined);
});

test("a player Playroom let in, but who dropped before being seated, can recover", options, async (t) => {
  const f = await fixture(t);
  await f.allocate();
  const a = f.connect(await f.ticket(f.players[0]));
  await a.until((m) => m.seat === 0);
  const b = f.connect("recover:" + (await f.ticket(f.players[1], { recovery: true })));
  await b.until(phase("playing"));
});

test("when nobody comes back, no score is reported", options, async (t) => {
  const f = await fixture(t, { limits: { pauseMs: 150 } });
  const [a, b] = await f.pair();
  a.play([]);
  await b.until((m) => m.revision === 1);
  b.play([1, 0, 1]);
  a.socket.terminate();
  b.socket.terminate();
  await delay(1200);
  assert.equal(f.reports.length, 0);
});

test("a match goes on while the server sleeps between messages", options, async (t) => {
  const f = await fixture(t);
  const [a, b] = await f.pair();
  await f.sleep();
  const word = find(a.last().state);
  a.play(word);
  const seen = await b.until((m) => m.revision === 1);
  assert.equal(seen.state.log[0].word.length, word.length);
  assert.deepEqual(seen.connected, [true, true]);
  await f.sleep();
  b.play([]);
  await a.until((m) => m.revision === 2);
  await f.sleep();
  b.socket.close(); // only a sleeping server hears this
  assert.deepEqual((await a.until(phase("paused"))).connected, [true, false]);
  assert.equal(a.code, null, "nobody was disconnected");
});

test("a server with seated players can sleep at once", options, async (t) => {
  const f = await fixture(t);
  await f.pair();
  const started = performance.now();
  await f.sleep();
  // Calls to Playroom have a four-second time limit, the only timer left after joining.
  assert.ok(performance.now() - started < 6500, "nothing else keeps it awake");
});

test("a connection that says nothing is refused", options, async (t) => {
  const f = await fixture(t, { limits: { admissionMs: 300 } });
  const socket = new WebSocket(`ws://${f.host}/dabu`);
  const [code] = await once(socket, "close");
  assert.equal(code, 1008);
});

test("a turn runs out while the server sleeps", options, async (t) => {
  const f = await fixture(t, { limits: { turnMs: 1500 } });
  const [a] = await f.pair();
  await f.sleep();
  await a.until((m) => m.revision === 1);
});

test("a match survives a restart of the server", options, async (t) => {
  const f = await fixture(t);
  const both = await f.pair();
  both[0].play(find(both[0].last().state));
  const before = await both[1].until((m) => m.revision === 1);
  await f.restart();
  await Promise.all(both.map((p) => p.closed));
  const back = both.map((p) => f.connect("resume:" + p.seen[0].resume));
  const after = await back[1].until((m) => m.phase === "playing" && m.connected.every(Boolean));
  assert.deepEqual(after.state, before.state);
  back[1].play([]);
  await back[0].until((m) => m.revision === 2);
});

test("a match nobody returns to after a restart ends by itself", options, async (t) => {
  const f = await fixture(t, { limits: { checkMs: 300, pauseMs: 500, endedMs: 500 } });
  await f.pair();
  await f.restart();
  await delay(4000);
  assert.deepEqual(await f.stored(), []);
  assert.equal(f.reports.length, 0);
});

test("a flood of messages is cut off", options, async (t) => {
  const f = await fixture(t);
  const [a] = await f.pair();
  for (let i = 0; i < 40; i++) a.send({ revision: -1 });
  assert.equal(await a.closed, 1008);
});

test("a result Playroom did not confirm is sent again, also after a restart", options, async (t) => {
  let down = true;
  const f = await fixture(t, { limits: { resultTries: [0], resultRetryMs: 1500, endedMs: 300 }, resultStatus: () => (down ? 503 : 200) });
  const [a, b] = await f.pair();
  a.play([]);
  await b.until((m) => m.revision === 1);
  b.play([]);
  assert.deepEqual((await a.until(phase("unconfirmed"))).scores, [0, 0]);
  assert.equal(f.reports.length, 1);
  await f.restart();
  assert.equal(await f.allocate(), 409, "it cannot be played again");
  const before = f.reports.length;
  down = false;
  await delay(7000);
  assert.equal(f.reports.length, before + 1, "sent once more, then confirmed");
  assert.equal(new Set(f.reports).size, 1);
  assert.deepEqual(await f.stored(), [], "nothing is kept after that");
});

test("a slow answer to a result does not keep waking the server", options, async (t) => {
  const f = await fixture(t, { limits: { resultRetryMs: 200, resultTries: [0, 1500] }, resultStatus: (n) => (n === 1 ? 503 : 200) });
  const [a, b] = await f.pair();
  a.play([]);
  await b.until((m) => m.revision === 1);
  b.play([]);
  await a.until(phase("recorded"));
  assert.equal(f.reports.length, 2);
});

test("a player who goes silent pauses the match, and pings keep a quiet one in", options, async (t) => {
  const f = await fixture(t, { limits: { silentMs: 1200, checkMs: 300 } });
  const [a, b] = await f.pair();
  const ping = setInterval(() => a.send({ ping: true }), 300);
  t.after(() => clearInterval(ping));
  const paused = await a.until(phase("paused"));
  assert.deepEqual(paused.connected, [true, false], "only the silent one");
  assert.ok(a.seen.some((m) => m.pong), "Cloudflare answers pings");
  const back = f.connect("resume:" + b.seen[0].resume);
  await back.until(phase("playing"));
  await b.closed; // the old connection closing late must not free the seat
  await delay(300);
  assert.deepEqual(a.last().connected, [true, true]);
});

test("matches are kept apart", options, async (t) => {
  const f = await fixture(t);
  const [a] = await f.pair();
  assert.equal(await f.allocate({ session: randomUUID(), players: [randomUUID(), randomUUID()] }), 200);
  const other = a.seen[0].resume.replace(/^[^.]+/, randomUUID());
  assert.equal(await f.connect("resume:" + other).closed, 1008);
  assert.equal(await f.connect("resume:" + a.seen[0].resume.replace(".0.", ".1.")).closed, 1008);
  assert.equal(a.last().phase, "playing");
});

test("private text and keys are not stored", options, async (t) => {
  const f = await fixture(t);
  const [a] = await f.pair();
  const text = JSON.stringify(await f.stored());
  assert.ok(text.includes(f.session));
  assert.ok(!text.includes(a.seen[0].resume.split(".")[2]));
});

test("has Playroom's keys before the players arrive", options, async (t) => {
  const f = await fixture(t);
  await f.allocate();
  for (let i = 0; i < 50 && !f.keyReads.count; i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(f.keyReads.count, 1);
  await f.connect(await f.ticket(f.players[0])).until((m) => m.seat === 0);
  assert.equal(f.keyReads.count, 1, "the ticket did not fetch them again");
});
