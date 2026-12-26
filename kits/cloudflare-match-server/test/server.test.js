// The whole server in Cloudflare's own runtime on this computer, with a pretend
// Playroom. No Cloudflare account is needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { GAME, fixture } from "./fixture.js";

const phase = (name) => (m) => m.phase === name;
const at = (revision) => (m) =>
  m.phase === "playing" && m.revision === revision;
const options = { timeout: 40_000 };
/** The two players, whoever starts first. */
const inTurn = (both) =>
  both[0].last().state.turn === 0 ? both : [...both].reverse();
async function moves(both, cells) {
  const order = inTurn(both);
  for (const [i, cell] of cells.entries()) {
    const player = order[i % 2];
    await player.until(at(i));
    player.play(cell);
  }
  return order;
}

test(
  "answers Playroom's check, and says when the key is missing",
  options,
  async (t) => {
    const ready = await fixture(t);
    const check = (f, path = `/${GAME}/playroom/health`) =>
      fetch(`http://${f.host}${path}`);
    assert.deepEqual(await (await check(ready)).json(), { ok: true });
    assert.equal((await check(ready, "/other/playroom/health")).status, 404);
    const missing = await check(await fixture(t, { setUp: false }));
    assert.equal(missing.status, 503);
    assert.deepEqual(await missing.json(), { ok: false, error: "not_set_up" });
  },
);

test(
  "only takes matches Playroom signed and players it let in",
  options,
  async (t) => {
    const f = await fixture(t);
    assert.equal(await f.allocate({}, false), 401);
    assert.equal(await f.allocate({ players: [randomUUID()] }), 400);
    assert.equal(await f.allocate(), 200);
    assert.equal(await f.allocate(), 200, "an identical retry is fine");
    const [a] = f.players;
    const bad = [
      "nonsense",
      "resume:guess",
      await f.ticket(randomUUID()),
      await f.ticket(a, { age: 300 }),
      await f.ticket(a, { audience: randomUUID() }),
    ];
    for (const first of bad) assert.equal(await f.connect(first).closed, 1008);
    await f.connect(await f.ticket(a)).until((m) => m.seat === 0);
    assert.equal(
      await f.connect(await f.ticket(a)).closed,
      1008,
      "the seat is taken",
    );
  },
);

test(
  "checks every move and reports the result, again if Playroom did not answer",
  options,
  async (t) => {
    const f = await fixture(t, { resultStatus: (n) => (n === 1 ? 503 : 200) });
    const both = await f.pair();
    const [first, second] = inTurn(both);
    second.play(0);
    assert.equal(
      (await second.until((m) => m.refused)).refused.error,
      "not_your_turn",
    );
    await moves(both, [0, 3, 1, 4, 2]);
    const won = await first.until(phase("recorded"));
    const seat = both.indexOf(first);
    assert.equal(won.scores[seat], 1);
    await second.closed;
    assert.equal(f.reports.length, 2);
    assert.equal(f.reports[0], f.reports[1], "a retry repeats the same result");
    const { results } = JSON.parse(f.reports[0]);
    assert.deepEqual(results[seat], {
      player: f.players[seat],
      score: 1,
      placement: 1,
    });
    assert.equal(results[1 - seat].placement, 2);
    assert.equal(await f.allocate(), 409, "a finished match cannot restart");
  },
);

test("plays for a player whose time runs out", options, async (t) => {
  const f = await fixture(t, { limits: { turnMs: 200 } });
  const [a] = await f.pair();
  assert.ok((await a.until(phase("recorded"))).scores);
});

test(
  "waits for a dropped player, who gets the seat back",
  options,
  async (t) => {
    const f = await fixture(t);
    const [a, b] = await f.pair();
    b.socket.terminate();
    assert.deepEqual((await a.until(phase("paused"))).connected, [true, false]);
    const back = f.connect("resume:" + b.seen[0].resume);
    await back.until(phase("playing"));
    assert.equal(
      await f.connect("resume:" + b.seen[0].resume).closed,
      1008,
      "the text works once",
    );
  },
);

test(
  "leaving loses once both have played, and does not count before",
  options,
  async (t) => {
    const early = await fixture(t);
    const [a, b] = await early.pair();
    b.send({ leave: true });
    await a.until(phase("abandoned"));
    assert.equal(early.reports.length, 0);
    const late = await fixture(t);
    const both = await late.pair();
    await moves(both, [0, 1]);
    await both[0].until(at(2));
    both[0].send({ leave: true });
    assert.deepEqual((await both[1].until(phase("recorded"))).scores, [0, 1]);
  },
);

test(
  "a match goes on after the server slept or restarted",
  options,
  async (t) => {
    const f = await fixture(t);
    const both = await f.pair();
    await f.sleep();
    await moves(both, [4]);
    const before = await both[0].until(at(1));
    await f.restart();
    await Promise.all(both.map((p) => p.closed));
    const back = both.map((p) => f.connect("resume:" + p.seen[0].resume));
    const after = await back[0].until(
      (m) => m.phase === "playing" && m.connected.every(Boolean),
    );
    assert.deepEqual(after.state, before.state);
  },
);

test("has Playroom's keys before the players arrive", options, async (t) => {
  const f = await fixture(t);
  await f.allocate();
  for (let i = 0; i < 50 && !f.keyReads.count; i++)
    await new Promise((r) => setTimeout(r, 100));
  assert.equal(f.keyReads.count, 1);
  await f.connect(await f.ticket(f.players[0])).until((m) => m.seat === 0);
  assert.equal(f.keyReads.count, 1, "the ticket did not fetch them again");
});
