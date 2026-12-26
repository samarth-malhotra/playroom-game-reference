import { test } from "node:test";
import assert from "node:assert/strict";
import { openRound, update } from "./page.js";

const playing = async (t) => {
  const page = await openRound(t);
  page.server.connect();
  page.server.say(update(0));
  await page.until(() => page.$(".match"), "the board");
  return page;
};
const openHelp = (page) => {
  page.click("[data-do=pause]");
  page.click("[data-do=how]");
  assert.ok(page.$(".how"));
};

test("the match stays current behind How to play, and the next move counts", async (t) => {
  const page = await playing(t);
  openHelp(page);
  page.server.say(update(1, [[0, "word"]], { mine: [0, 1, 2, 3] }));
  page.server.say({ refused: { error: "played" }, revision: 1 });
  page.server.say(update(2, [[0, "word"], [1, "cab"]], { mine: [0, 1, 2, 3], theirs: [5, 6, 7] }));
  assert.deepEqual(page.errors, []);
  assert.ok(page.$(".how"), "the help stays open");

  page.click("[data-do=resume]");
  assert.equal(page.$("#pl1 .sc span").textContent, "4");
  assert.equal(page.$("#pl2 .sc span").textContent, "3");
  assert.match(page.$(".log").textContent, /cab.*word/s);
  page.click('[data-tile="8"]');
  page.click('[data-tile="9"]');
  page.click("[data-do=submit]");
  assert.deepEqual(page.server.sent.at(-1), { revision: 2, move: { tiles: [8, 9] } });
  assert.deepEqual(page.errors, []);
});

test("a drop behind How to play shows on Resume, and Pause does not hide it", async (t) => {
  const page = await playing(t);
  openHelp(page);
  page.server.say(update(0, [], { phase: "paused", connected: [true, false], remainingMs: 100_000 }));
  if (page.$(".how [data-do=resume]")) page.click(".how [data-do=resume]");
  assert.equal(page.title(), "Kabir lost connection");
  page.click("[data-do=ask-leave]");
  page.click("[data-do=resume]");
  assert.equal(page.title(), "Kabir lost connection");
  page.server.say(update(0));
  assert.equal(page.$(".sheet"), null);
  assert.deepEqual(page.errors, []);
});

test("a match that ends behind How to play shows its result", async (t) => {
  const page = await playing(t);
  openHelp(page);
  page.server.say(update(1, [[0, "word"]], { mine: [0, 1, 2, 3], phase: "recorded", scores: [4, 0], left: 1 }));
  await page.until(() => page.$(".result"), "the result");
  assert.equal(page.title(), "Kabir left, so you win");
  assert.deepEqual(page.errors, []);
});

test("a player who was away gets the final board and score", async (t) => {
  const page = await playing(t);
  page.server.reconnecting();
  assert.equal(page.title(), "Connection lost");
  page.server.connect();
  const log = [[0, "word"], [1, "cab"], [0, ""], [1, ""]];
  page.server.say(update(4, log, { mine: [0, 1, 2, 3], theirs: [5, 6, 7], phase: "recorded", scores: [4, 3], left: null }));
  page.server.close("ended");
  await page.until(() => page.$(".result"), "the result");
  assert.equal(page.title(), "You won, 4 to 3");
  assert.deepEqual(page.errors, []);
});

test("an outcome nobody can tell is called unknown, never uncounted", async (t) => {
  const page = await playing(t);
  page.server.reconnecting();
  page.server.close("denied");
  assert.equal(page.links.length, 2, "asks Playroom for the seat once more");
  page.server.close("no_seat");
  assert.equal(page.title(), "We lost track of this match");
  assert.match(page.text(), /your room shows the score/);
  assert.doesNotMatch(page.text(), /did not count/);
  assert.equal(page.$("[data-do=rejoin]"), null);
});

test("a refused resume goes on when Playroom still has the seat", async (t) => {
  const page = await playing(t);
  page.server.reconnecting();
  page.server.close("denied");
  page.server.connect();
  page.server.say(update(1, [[0, "word"]], { mine: [0, 1, 2, 3] }));
  assert.equal(page.$(".sheet"), null);
  assert.equal(page.$("#pl1 .sc span").textContent, "4");
});

test("only the server can say that a match did not count", async (t) => {
  const page = await playing(t);
  page.server.say({ phase: "abandoned", revision: 0, players: ["me", "friend"], state: update(0).state });
  assert.match(page.text(), /did not count/);
});

test("a time-out during a match offers Rejoin", async (t) => {
  const page = await playing(t);
  page.server.close("timeout");
  assert.equal(page.title(), "Connection lost");
  page.click("[data-do=rejoin]");
  page.server.connect();
  page.server.say(update(0));
  assert.equal(page.$(".sheet"), null);
});

for (const reason of ["timeout", "admission_lost", "denied", "session_unavailable"])
  test(`failing to join with ${reason} offers Rejoin`, async (t) => {
    const page = await openRound(t);
    page.server.close(reason);
    assert.equal(page.title(), "Could not join the match");
    assert.doesNotMatch(page.text(), /ended|did not count/);
    page.click("[data-do=rejoin]");
    assert.equal(page.title(), "Waiting for Kabir");
    page.server.connect();
    page.server.say(update(0));
    assert.ok(page.$(".match"));
    assert.equal(page.$(".sheet"), null);
    assert.deepEqual(page.errors, []);
  });

test("a quiet player pings, and the answer changes nothing", async (t) => {
  const page = await openRound(t, { fastPing: true });
  page.server.connect();
  page.server.say(update(0));
  await page.until(() => page.server.sent.some((m) => m.ping), "a ping");
  page.server.say({ pong: true });
  assert.ok(page.$(".match"));
  assert.equal(page.$(".sheet"), null);
  page.click("[data-do=pause]");
  page.click("[data-do=ask-leave]");
  page.click("[data-do=leave]");
  const sent = page.server.sent.length;
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(page.server.sent.length, sent, "stops after leaving");
  assert.deepEqual(page.errors, []);
});

test("a round without a seat says so", async (t) => {
  const page = await openRound(t);
  page.server.close("no_seat");
  assert.equal(page.title(), "No seat in this match");
});

test("a round starts without waiting for the saves", async (t) => {
  const page = await openRound(t, { slowSaves: true }); // resolves once the game connects
  page.server.connect();
  page.server.say(update(0));
  await page.until(() => page.$(".match"), "the board");
  assert.deepEqual(page.errors, []);
});
