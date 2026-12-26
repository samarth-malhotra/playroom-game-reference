import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { WebSocket } from "ws";
import { fixture } from "./fixture.js";
function play(url, ticket, correct = true) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    let last;
    socket.on("open", () => socket.send(ticket));
    socket.on("error", reject);
    socket.on("message", (data) => {
      last = JSON.parse(data);
      if (last.phase === "racing") {
        const { gate, lane } = last;
        socket.send(JSON.stringify({ gate: gate - 1, lane, score: 99999 }));
        socket.send(
          JSON.stringify({ gate, lane: correct ? lane : (lane + 1) % 3 }),
        );
        socket.send(JSON.stringify({ gate, lane }));
      }
    });
    socket.on("close", (code) =>
      resolve(code === 1008 ? "denied" : last?.phase),
    );
  });
}
test(
  "signed allocation, admission, scoring and identical delivery retry",
  { timeout: 10000 },
  async (t) => {
    const f = await fixture(t);
    assert.deepEqual(
      await (await fetch(f.host + "/race/playroom/health")).json(),
      { ok: true },
    );
    assert.equal(await f.allocate(1, false), 401);
    assert.equal(await f.allocate(), 200);
    assert.equal(await f.allocate(), 200);
    assert.equal(await f.allocate(2), 409);
    const [a, b] = f.players;
    for (const bad of [
      await f.ticket(a, 2),
      await f.ticket(randomUUID()),
      await f.ticket(a, 1, 1),
      "bad",
    ])
      assert.equal(await play(f.url, bad), "denied");
    assert.equal(f.used.size, 0);
    const first = await f.ticket(a);
    const states = await Promise.all([
      play(f.url, first),
      play(f.url, first),
      play(f.url, await f.ticket(b), false),
    ]);
    assert.deepEqual(states.sort(), ["denied", "recorded", "recorded"]);
    assert.equal(f.reports.length, 2);
    assert.equal(f.reports[1], f.reports[0]);
    assert.deepEqual(
      JSON.parse(f.reports[0]).results.sort(
        (x, y) => x.placement - y.placement,
      ),
      [
        { player: a, score: 12, placement: 1 },
        { player: b, score: 0, placement: 2 },
      ],
    );
  },
);
test(
  "a departure ends the round without recording invented scores",
  { timeout: 8000 },
  async (t) => {
    const f = await fixture(t, 4);
    await f.allocate();
    const clients = await Promise.all(
      f.players.map(async (player) => {
        const ticket = await f.ticket(player);
        const socket = new WebSocket(f.url);
        socket.on("open", () => socket.send(ticket));
        return socket;
      }),
    );
    const done = once(clients[1], "close");
    clients[0].on("message", (data) => {
      if (JSON.parse(data).phase === "racing") clients[0].close();
    });
    await done;
    assert.equal(f.used.size, 4);
    assert.equal(f.reports.length, 0);
  },
);
