// Draws tiles, boards and the printed cloths. Returns HTML text.
// Colour 1 (indigo) is always the player on this device, colour 2 (turmeric) the rival.
import { EMPTY, isLocked } from "../../rules/dabu.js";
import { t } from "./strings.js";

export const escape = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`);
export const colour = (owner, seat) => (owner === EMPTY ? 0 : owner === seat ? 1 : 2);
const OWNER = ["owner.none", "owner.you", "owner.them"];

export function tile({ letters, owners }, i, seat, tag = "button") {
  const c = colour(owners[i], seat);
  const locked = isLocked(owners, i);
  const letter = letters[i].toUpperCase();
  const label = t(locked ? "tile.locked" : "tile", { letter, owner: t(OWNER[c]) });
  const print = c ? `<svg aria-hidden="true"><use href="#${locked ? "j1" : "p" + c}"/></svg>` : "";
  return `<${tag} class="t o${c}${locked ? " lock" : ""}" data-tile="${i}"${tag === "button" ? ` aria-label="${label}"` : ""}><i></i>${print}<b>${letter}</b></${tag}>`;
}
export const board = (state, seat, tag) =>
  `<div class="board"${tag === "div" ? ' aria-hidden="true"' : ""}>${[...state.letters].map((_, i) => tile(state, i, seat, tag)).join("")}</div>`;

const range = (n) => Array.from({ length: n }, (_, i) => i);
const lattice = (rows) =>
  range(rows * 3).map((n) => `<use href="#j1" x="${(n % 3) * 40}" y="${Math.floor(n / 3) * 40}" width="40" height="40"/>`).join("");
const flower = (x, y) =>
  `<g transform="translate(${x} ${y})" fill="currentColor">${range(5).map((n) => `<ellipse cy="-8" rx="3.6" ry="6.5" transform="rotate(${n * 72})"/>`).join("")}<path d="M-1 8h2v9h-2z"/></g>`;
const flowers = (rows) =>
  range(rows).map((y) => (y % 2 ? [0, 40, 80, 120] : [20, 60, 100]).map((x) => flower(x, y * 40 + 20)).join("")).join("");
const waves = (rows) =>
  range(Math.ceil(rows * 2.5)).map((y) => `<path d="M0 ${y * 16}l15 9 15-9 15 9 15-9 15 9 15-9 15 9 15-9" fill="none" stroke="currentColor" stroke-width="${y % 3 ? 2 : 5}"/>`).join("");

function length(letter, c, rows, print) {
  const h = rows * 40;
  const hem = `<path d="M0 ${h - 20}h120v20H0z" fill="currentColor"/><path d="M0 ${h - 10}h120" stroke-width="8" style="stroke:var(--c)" stroke-dasharray="8 4"/>`;
  return `<div class="cl o${c}" style="--h:${rows}"><svg viewBox="0 0 120 ${h}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${print(rows)}${hem}</svg><b>${letter}</b></div>`;
}
/** The name of the game, on four cloths hung out to dry. */
export const washingLine = () =>
  `<div class="line" role="img" aria-label="Dabu">${length("D", 1, 9, lattice)}${length("A", 2, 7, flowers)}${length("B", 1, 8, waves)}${length("U", 2, 10, lattice)}</div>`;

export const loadingArch = () => `<svg viewBox="0 0 200 240" aria-hidden="true"><defs><clipPath id="arch"><path id="outline" d="M20 236V110q0-14 12-16-4-16 12-20-1-16 16-18 2-15 18-15 6-14 22-23 16 9 22 23 16 0 18 15 17 2 16 18 16 4 12 20 12 2 12 16v126z"/></clipPath></defs><g clip-path="url(#arch)"><path fill="var(--cloth)" d="M0 0h200v240H0z"/><g id="fill" class="o1" style="transform:translateY(240px);transition:transform .3s;--c2:var(--indigo);color:var(--k)"><path fill="var(--indigo)" d="M0 0h200v240H0z"/>${range(30).map((i) => `<use href="#j1" x="${(i % 5) * 40}" y="${Math.floor(i / 5) * 40}" width="40" height="40"/>`).join("")}</g></g><use href="#outline" fill="none" stroke="var(--ink)" stroke-width="5"/></svg>`;
