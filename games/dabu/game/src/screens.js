// Whole screens and dialogs as HTML text. No state and no events here.
import { EMPTY, createGame, score } from "../../rules/dabu.js";
import { board, colour, escape, loadingArch, washingLine } from "./cloth.js";
import { t } from "./strings.js";

const button = (action, label, style = "", more = "") =>
  `<button class="btn ${style}" data-do="${action}" ${more}>${label}</button>`;
const initial = (name) => escape([...name][0]?.toUpperCase() ?? "?");

export const tally = ({ state, seat }) => [score(state.owners, seat), score(state.owners, 1 - seat)];
export function standing(match) {
  const [a, b] = tally(match);
  return t(a > b ? "lead" : a < b ? "trail" : "level", { a, b });
}
const longestWord = ({ state, seat }) =>
  state.log.filter((e) => e.seat === seat).reduce((best, e) => (e.word.length > best.length ? e.word : best), "");
export { longestWord };

export const loading = () => `<div class="load">${loadingArch()}<p>${t("loading")}</p></div>`;
export const failed = () =>
  `<div class="load"><h2>${t("failed.title")}</h2><p>${t("failed.text")}</p>${button("reload", t("failed.retry"))}</div>`;

export function home({ player, others, inRoom, solo, daily, profile, canSave }) {
  const row = (action, title, hint, main) =>
    `<button class="go ${main ? "main" : ""}" data-do="${action}"><strong>${title}</strong><span>${hint}</span></button>`;
  const party = others.length === 1 ? t("party.one", { name: escape(others[0].name) })
    : others.length ? t("party.many", { n: others.length }) : t("party.alone");
  const faces = others.length
    ? `<span class="av o1">${initial(player?.name ?? t("you"))}</span><span class="av o2">${initial(others[0].name)}</span>` : "";
  return `<div class="home">${washingLine()}<div class="menu">
    <p class="hi">${player ? t("hello", { name: escape(player.name) }) : t("hello.guest")}</p>
    ${solo ? row("continue", t("continue"), `${t(solo.level)}, ${standing(solo)}`, true) : ""}
    ${row("new", t("new"), t("new.hint"), !solo)}
    ${row("daily", t("daily"), daily ? (daily.over ? t("daily.done", { n: tally(daily)[0] }) : standing(daily)) : t("daily.fresh"))}
    ${row("how", t("how"), t("how.hint"))}
    ${inRoom ? `<div class="party">${faces}<p>${party}</p></div>` : ""}
    ${profile.wins ? `<p class="stat"><span><b>${profile.wins}</b> ${t(profile.wins === 1 ? "win" : "wins")}</span>${profile.longest ? `<span>${t("longest")} <b>${escape(profile.longest)}</b></span>` : ""}</p>` : ""}
    ${canSave ? "" : `<p class="note">${t("unsaved")}</p>`}
  </div></div>`;
}

export function match({ state, seat, names }) {
  const player = (c) => `<section class="pl" id="pl${c}"><span class="av o${c}">${initial(names[c - 1])}</span><div><strong>${c === 1 ? t("you") : escape(names[1])}</strong><em></em></div><div class="sc"><span></span><small></small></div></section>`;
  return `<button class="icon pause" data-do="pause" aria-label="${t("pause")}"><svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg></button>
  <div class="match"><div class="side">${player(2)}${player(1)}</div><div class="tray" aria-live="polite"></div>${board(state, seat)}
  <div class="act">${button("submit", t("play"))}${button("clear", t("clear"), "alt")}${button("pass", t("pass"), "alt")}${button("hint", t("hint"), "alt", "hidden")}</div>
  <section class="log"><h3>${t("log")}</h3><ol></ol></section></div>`;
}
export const log = ({ state, seat }) =>
  state.log.length
    ? state.log.slice(-12).reverse().map((e) => `<li class="o${colour(e.seat, seat)}">${e.word || t("passed")}</li>`).join("")
    : `<li style="--c:transparent">${t("log.empty")}</li>`;

export function result(m) {
  const [a, b] = tally(m);
  const name = escape(m.names[1]);
  const word = longestWord(m);
  const title = m.left === 1 - m.seat ? t("won.left", { name })
    : a > b ? t("won", { a, b }) : a < b ? t("lost", { name, a: b, b: a }) : t("draw", { a });
  const lines = [word && t("result.longest", { word }), m.unconfirmed && t("result.unconfirmed"),
    m.kind === "daily" && t("result.daily"), m.kind === "room" && t("result.room")].filter(Boolean);
  return `<div class="result">${board(m.state, m.seat, "div")}<div class="txt"><h2>${title}</h2><p>${lines.join(" ")}</p><div class="bs">${m.kind === "solo" ? button("new", t("new")) : ""}${button("copy", t("copy"), "alt")}${button("home", t("home"), "alt")}</div></div></div>`;
}

const EXAMPLE = "rtalesindowbagmupeyrothci";
const picture = (rows) => ({ ...createGame(EXAMPLE), owners: [...rows].map((c) => (c === "." ? EMPTY : Number(c))) });
export const how = (back) => {
  const steps = [["how.1", "."], ["how.2", "0.......000"], ["how.3", "000..000...0...11...11"]];
  return `<div class="how"><h2>${t("how")}</h2><div class="three">${steps
    .map(([key, rows]) => `<div>${board(picture(rows.padEnd(25, ".")), 0, "div")}<h3>${t(key)}</h3><p>${t(key + ".text")}</p></div>`)
    .join("")}</div><p class="end">${t("how.end")}</p><div class="bs">${button(back, back === "resume" ? t("resume") : t("how.play"))}${back === "resume" ? "" : button("home", t("home"), "alt")}</div></div>`;
};
/** Tiles that spell "word" in the first picture. */
export const EXAMPLE_PICK = [10, 9, 0, 8];

export const dialog = {
  pause: (m, sound) => `<h2>${t("paused")}</h2><div class="row"><span id="sound">${t("sound")}</span><button class="sw" role="switch" aria-labelledby="sound" aria-checked="${sound}" data-do="sound"></button></div>${button("resume", t("resume"))}${button("how", t("how"), "alt")}${m.kind === "room" ? button("ask-leave", t("leave"), "alt") : button("home", t("save.home"), "alt")}`,
  hint: () => `<h2>${t("hint.title")}</h2><p>${t("hint.text")}</p>${button("hint-watch", t("hint.watch"))}${button("close", t("stay"), "alt")}`,
  leave: (name) => `<h2>${t("leave.title")}</h2><p>${t("leave.text", { name: escape(name) })}</p>${button("resume", t("stay"))}${button("leave", t("leave"), "alt")}`,
  level: (replaces) => `<h2>${t("new")}</h2><p>${t("new.text")} ${replaces ? t("new.replace") : ""}</p>${["easy", "medium", "hard"].map((l) => button("level", t(l), l === "medium" ? "" : "alt", `data-level="${l}"`)).join("")}${button("close", t("cancel"), "alt plain")}`,
  joining: (name) => `<div class="spin"></div><h2>${t("join.title", { name: escape(name) })}</h2><p>${t("join.text")}</p>${button("leave", t("leave"), "alt")}`,
  lost: () => `<div class="spin"></div><h2>${t("lost.title")}</h2><p>${t("lost.text")}</p>${button("leave", t("leave"), "alt")}`,
  dropped: (joined) => `<h2>${t(joined ? "lost.title" : "unjoined.title")}</h2><p>${t("failed.text")}</p>${button("rejoin", t("rejoin"))}${button("home", t("home"), "alt")}`,
  unknown: () => `<h2>${t("unknown.title")}</h2><p>${t("unknown.text")}</p>${button("home", t("home"))}`,
  full: () => `<h2>${t("full.title")}</h2><p>${t("full.text")}</p>${button("home", t("home"))}`,
  gone: (name, n) => `<div class="spin"></div><h2>${t("gone.title", { name: escape(name) })}</h2><p data-gone>${t("gone.text", { n })}</p>${button("ask-leave", t("leave"), "alt")}`,
  over: () => `<h2>${t("over.title")}</h2><p>${t("over.text")}</p>${button("home", t("home"))}`,
};
