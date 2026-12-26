// The rules of Dabu. Pure functions, shared by the game and the match server.
// A seat is 0 or 1. A tile is owned by EMPTY, or by seat 0 or 1.
export const SIZE = 5;
export const TILES = SIZE * SIZE;
export const EMPTY = -1;

const BAG =
  "eeeeeeeeaaaaaaaiiiiiioooooottttttnnnnnssssrrrrrlllldddhhccuuummmppggbbffwwyyvkjxzq";
const VOWELS = "aeiou";

/** Letters that always give plenty of words. `random` returns 0 up to 1. */
export function createLetters(random) {
  for (;;) {
    const letters = Array.from({ length: TILES }, () => BAG[Math.floor(random() * BAG.length)]);
    const count = (letter) => letters.filter((l) => l === letter).length;
    const vowels = letters.filter((l) => VOWELS.includes(l)).length;
    if (vowels < 7 || vowels > 10) continue;
    if (letters.some((l) => count(l) > 4) || new Set(letters).size < 13) continue;
    if (letters.includes("q") && !letters.includes("u")) continue;
    return letters.join("");
  }
}

/** Repeatable random numbers from a text seed, for the daily cloth. */
export function seeded(seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const createGame = (letters) => ({
  letters,
  owners: Array(TILES).fill(EMPTY),
  turn: 0,
  log: [],
});

const NEIGHBOURS = Array.from({ length: TILES }, (_, i) =>
  [
    i >= SIZE && i - SIZE,
    i < TILES - SIZE && i + SIZE,
    i % SIZE > 0 && i - 1,
    i % SIZE < SIZE - 1 && i + 1,
  ].filter((n) => n !== false),
);
export const neighbours = (i) => NEIGHBOURS[i];

/** A tile is locked when it and every tile beside it have the same owner. */
export const isLocked = (owners, i) =>
  owners[i] !== EMPTY && NEIGHBOURS[i].every((n) => owners[n] === owners[i]);

/** The owners after a seat uses these tiles. The rival's locked tiles stay. */
export function dye(owners, tiles, seat) {
  const next = [...owners];
  for (const i of tiles)
    if (owners[i] === seat || !isLocked(owners, i)) next[i] = seat;
  return next;
}

export const score = (owners, seat) => owners.filter((o) => o === seat).length;

export function isOver({ owners, log }) {
  if (!owners.includes(EMPTY)) return true;
  return log.length > 1 && !log.at(-1).word && !log.at(-2).word;
}

const validTiles = (tiles) =>
  Array.isArray(tiles) &&
  tiles.length <= TILES &&
  new Set(tiles).size === tiles.length &&
  tiles.every((i) => Number.isInteger(i) && i >= 0 && i < TILES);

/**
 * Plays a word made from tiles, or passes with an empty list.
 * Returns { state } or { error, word, other }.
 */
export function play(state, seat, tiles, isWord) {
  if (isOver(state)) return { error: "over" };
  if (state.turn !== seat) return { error: "not_your_turn" };
  if (!validTiles(tiles)) return { error: "invalid" };
  const word = tiles.map((i) => state.letters[i]).join("");
  if (word) {
    if (word.length < 2) return { error: "too_short", word };
    const earlier = state.log.find((entry) => entry.word.startsWith(word));
    if (earlier)
      return { error: earlier.word === word ? "played" : "starts_played", word, other: earlier.word };
    if (!isWord(word)) return { error: "unknown_word", word };
  }
  return {
    state: {
      ...state,
      owners: dye(state.owners, tiles, seat),
      turn: 1 - seat,
      log: [...state.log, { seat, word }],
    },
  };
}
