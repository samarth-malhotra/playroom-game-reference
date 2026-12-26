import { test } from "node:test";
import assert from "node:assert/strict";
import * as r from "./dabu.js";

const any = () => true;
const game = () => r.createGame("abcdefghijklmnopqrstuvwxy");

test("corners, edges and the middle have the right neighbours", () => {
  assert.deepEqual([...r.neighbours(0)].sort((a, b) => a - b), [1, 5]);
  assert.deepEqual([...r.neighbours(4)].sort((a, b) => a - b), [3, 9]);
  assert.deepEqual([...r.neighbours(12)].sort((a, b) => a - b), [7, 11, 13, 17]);
});
test("a surrounded tile is locked and the rival cannot take it", () => {
  let { state } = r.play(game(), 0, [0, 1, 5], any);
  assert.ok(r.isLocked(state.owners, 0));
  assert.ok(!r.isLocked(state.owners, 1));
  ({ state } = r.play(state, 1, [1, 0], any));
  assert.equal(state.owners[0], 0);
  assert.equal(state.owners[1], 1);
});
test("refuses words that are repeated, that start an earlier word, or are unknown", () => {
  const { state } = r.play(game(), 0, [0, 1, 2], any);
  assert.equal(r.play(state, 1, [0, 1, 2], any).error, "played");
  assert.equal(r.play(state, 1, [0, 1], any).error, "starts_played");
  assert.equal(r.play(state, 1, [3, 4], () => false).error, "unknown_word");
  assert.equal(r.play(state, 0, [3, 4], any).error, "not_your_turn");
});
test("refuses broken tile lists", () => {
  for (const bad of [[0, 0], [25, 1], [-1, 2], [1.5, 2], "ab", null, ["0", 1]])
    assert.equal(r.play(game(), 0, bad, any).error, "invalid");
});
test("ends when the cloth is full or both players pass", () => {
  const full = r.play(game(), 0, [...Array(25).keys()], any).state;
  assert.ok(r.isOver(full));
  let s = r.play(game(), 0, [], any).state;
  assert.ok(!r.isOver(s));
  s = r.play(s, 1, [], any).state;
  assert.ok(r.isOver(s));
  assert.equal(r.play(s, 0, [1, 2], any).error, "over");
});
test("the same seed gives the same letters, and q always comes with u", () => {
  assert.equal(r.createLetters(r.seeded("2026-12-25")), r.createLetters(r.seeded("2026-12-25")));
  assert.notEqual(r.createLetters(r.seeded("2026-12-25")), r.createLetters(r.seeded("2026-12-26")));
  for (let i = 0; i < 500; i++) {
    const l = r.createLetters(r.seeded("s" + i));
    assert.ok(!l.includes("q") || l.includes("u"));
  }
});
