// The computer player. Looks one move ahead over everyday words.
import { EMPTY, TILES, dye, isLocked, isOver, neighbours, score } from "../../rules/dabu.js";
import { common } from "./words.js";

const LEVELS = {
  easy: { longest: 4, choices: 60 },
  medium: { longest: 6, choices: 12 },
  hard: { longest: 12, choices: 1 },
};
const fits = new Map(); // letters -> the everyday words they can spell

function wordsFor(letters) {
  if (!fits.has(letters)) {
    fits.clear();
    fits.set(letters, common.filter((word) => {
      const left = [...letters];
      return [...word].every((l) => {
        const i = left.indexOf(l);
        if (i >= 0) left[i] = "";
        return i >= 0;
      });
    }));
  }
  return fits.get(letters);
}

/** The tiles to play, or an empty list to pass. */
export function chooseMove(state, seat, level) {
  const { letters, owners, log } = state;
  const { longest, choices } = LEVELS[level];
  const worth = owners.map((owner, i) => {
    const edge = (4 - neighbours(i).length) * 0.15; // edges are easier to lock
    if (owner === EMPTY) return 1.6 + edge;
    return owner === seat || isLocked(owners, i) ? 0 : 2 + edge;
  });
  const places = {};
  for (let i = 0; i < TILES; i++) (places[letters[i]] ??= []).push(i);
  for (const list of Object.values(places)) list.sort((a, b) => worth[b] - worth[a]);

  const moves = [];
  for (const word of wordsFor(letters)) {
    if (word.length > longest || log.some((entry) => entry.word.startsWith(word))) continue;
    const used = {};
    const tiles = [...word].map((l) => places[l][(used[l] = (used[l] ?? -1) + 1)]);
    const after = dye(owners, tiles, seat);
    let value = score(after, seat) - score(after, 1 - seat);
    for (let i = 0; i < TILES; i++) if (isLocked(after, i)) value += after[i] === seat ? 0.7 : -0.7;
    if (isOver({ owners: after, log: [] })) value += score(after, seat) > TILES / 2 ? 50 : -50;
    moves.push([value, tiles]);
  }
  moves.sort((a, b) => b[0] - a[0]);
  return moves[Math.floor(Math.random() * Math.min(choices, moves.length))]?.[1] ?? [];
}
