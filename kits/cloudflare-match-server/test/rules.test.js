// The rules alone. Write one of these for your own game first: it runs at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ticTacToe as rules } from "../games/tic-tac-toe.js";

const play = (cells) =>
  cells.reduce(
    (state, cell) => rules.move(state, state.turn, { cell }).state,
    rules.setup(() => 0),
  );

test("refuses a wrong turn, a taken cell and nonsense", () => {
  const state = play([4]);
  assert.equal(rules.move(state, 0, { cell: 0 }).error, "not_your_turn");
  for (const move of [{ cell: 4 }, { cell: 9 }, { cell: "0" }, {}, null])
    assert.equal(rules.move(state, 1, move).error, "not_free");
});
test("knows a win, a draw and a match that goes on", () => {
  assert.equal(rules.scores(play([0, 3, 1, 4])), null);
  assert.deepEqual(rules.scores(play([0, 3, 1, 4, 2])), [1, 0]);
  assert.deepEqual(rules.scores(play([0, 1, 2, 4, 3, 5, 7, 6, 8])), [0, 0]);
});
test("ends even if nobody ever plays", () => {
  let state = rules.setup(() => 0.9);
  for (let i = 0; !rules.scores(state); i++) {
    assert.ok(i < 9);
    state = rules.timeout(state);
  }
});
