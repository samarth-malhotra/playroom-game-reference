// The rules of one game. This is the file to replace with your own: the rest of
// the server never looks inside `state`. See README.md, "Write your own game".
const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
const EMPTY = -1;

const winner = ({ cells }) => {
  const line = LINES.find(
    ([a, b, c]) =>
      cells[a] !== EMPTY && cells[a] === cells[b] && cells[a] === cells[c],
  );
  return line ? cells[line[0]] : null;
};
const point = (seat) => [0, 1].map((other) => (other === seat ? 1 : 0));
const place = ({ cells, turn }, cell) => ({
  cells: cells.with(cell, turn),
  turn: 1 - turn,
});

export const ticTacToe = {
  players: { min: 2, max: 2 },
  turnMs: 20_000,
  /** `random()` gives a number from 0 up to 1. Everything random belongs on the server. */
  setup: (random) => ({
    cells: Array(9).fill(EMPTY),
    turn: random() < 0.5 ? 0 : 1,
  }),
  /** Never trust `move`: a player can send anything. */
  move(state, seat, move) {
    if (seat !== state.turn) return { error: "not_your_turn" };
    const cell = move?.cell;
    if (!Number.isInteger(cell) || state.cells[cell] !== EMPTY)
      return { error: "not_free" };
    return { state: place(state, cell) };
  },
  /** Time ran out: the first free cell is taken, so a match always ends. */
  timeout: (state) => place(state, state.cells.indexOf(EMPTY)),
  /** One score for each seat when the match is over, otherwise null. */
  scores(state) {
    const won = winner(state);
    if (won !== null) return point(won);
    return state.cells.includes(EMPTY) ? null : [0, 0];
  },
  /** Somebody left. Before both have played it does not count. */
  forfeit: (state, seat) =>
    state.cells.filter((cell) => cell !== EMPTY).length < 2
      ? null
      : point(1 - seat),
  /** What this seat may see. Hide other players' cards here. */
  view: (state) => state,
};
