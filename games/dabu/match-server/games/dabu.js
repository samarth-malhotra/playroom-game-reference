import packedWords from "../../data/words.bin";
import { createGame, createLetters, isOver, play, score } from "../../rules/dabu.js";
import { unpackWords } from "./words.js";

const MOVES_BEFORE_FORFEIT = 2;
let isWord;
const scores = (state) => [0, 1].map((seat) => score(state.owners, seat));

export const dabu = {
  load: async () => {
    isWord ??= await unpackWords(packedWords);
  },
  players: { min: 2, max: 2 },
  turnMs: 90_000,
  setup: (random) => createGame(createLetters(random)),
  move: (state, seat, move) => play(state, seat, move?.tiles, isWord),
  timeout: (state) => play(state, state.turn, [], isWord).state, // a pass
  scores: (state) => (isOver(state) ? scores(state) : null),
  // Leaving before both have played costs nothing.
  forfeit: (state) => (state.log.length >= MOVES_BEFORE_FORFEIT ? scores(state) : null),
  view: (state) => state, // nothing is hidden in Dabu
};
