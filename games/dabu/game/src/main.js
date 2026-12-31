// Starts the game, holds its state and answers every tap and key.
import { createGame, createLetters, dye, isLocked, isOver, play, score, seeded } from "../../rules/dabu.js";
import { colour, tile } from "./cloth.js";
import { createSlot, platform } from "./platform.js";
import { chooseMove } from "./rival.js";
import { joinRoom } from "./room.js";
import * as screens from "./screens.js";
import { sounds } from "./sound.js";
import { setLanguage, t } from "./strings.js";
import { isWord, loadWords } from "./words.js";

const SAVE = 1; // the shape of saved data
const root = document.querySelector("#game");
const $ = (selector) => root.querySelector(selector);
const show = (html) => { root.innerHTML = html; };

/* ---- saved data: 1 profile, 2 the unfinished solo game, 3 today's cloth ---- */

const newProfile = () => ({ v: SAVE, sound: true, helped: false, wins: 0, longest: "" });
const slots = {
  profile: createSlot(1, (theirs, ours) => ({
    ...ours,
    helped: ours.helped || theirs.helped,
    wins: Math.max(ours.wins, theirs.wins),
    longest: ours.longest.length >= theirs.longest.length ? ours.longest : theirs.longest,
  })),
  solo: createSlot(2, (theirs, ours) => (theirs.at > ours.at ? theirs : ours)),
  daily: createSlot(3, (theirs, ours) =>
    theirs.date > ours.date || (theirs.date === ours.date && theirs.state.log.length > ours.state.log.length) ? theirs : ours),
};
let profile = newProfile();
let solo = null;
let daily = null;

const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};
const validState = (s) =>
  /^[a-z]{25}$/.test(s?.letters) && s.owners?.length === 25 && s.owners.every((o) => [-1, 0, 1].includes(o)) &&
  [0, 1].includes(s.turn) && Array.isArray(s.log) && s.log.every((e) => typeof e.word === "string");
const localMatch = (kind, level, state, more) => ({
  kind, level, state, seat: 0, picked: [], note: "", over: isOver(state),
  names: [platform.player?.name ?? t("you"), t("rival")], ...more,
});
async function loadSaves() {
  const read = async (slot) => {
    const data = await slot.load().catch(() => null); // a failed load blocks overwriting, see createSlot
    return data?.v === SAVE ? data : null;
  };
  const [p, s, d] = await Promise.all([read(slots.profile), read(slots.solo), read(slots.daily)]);
  if (p) profile = { ...profile, ...p };
  if (s && validState(s.state) && ["easy", "medium", "hard"].includes(s.level) && !isOver(s.state)) solo = localMatch("solo", s.level, s.state);
  if (d && d.date === today() && validState(d.state)) daily = localMatch("daily", "medium", d.state, { date: d.date });
}
const saveProfile = (change) => slots.profile.save(Object.assign(profile, change));
function saveMatch(m) {
  if (m.kind === "solo") slots.solo.save({ v: SAVE, at: Date.now(), level: m.level, state: m.state });
  if (m.kind === "daily") slots.daily.save({ v: SAVE, date: m.date, state: m.state });
}
/* ---- ads: between two games, and for a hint when the player asks ---- */

let ad = false; // one is on its way or showing: the game waits
let finished = false; // a game ended since Dabu was opened
async function showAd(kind) {
  ad = true;
  const seen = await platform.showAd(kind).catch(() => false);
  ad = false;
  return seen;
}
/** Offers a hint for this turn if Playroom has an ad and there is a word to show. Not for today's cloth, which is the same for everyone. */
async function offerHint() {
  const m = match;
  const { state } = m;
  m.idea = null;
  if (m.kind !== "solo" || m.over || state.turn !== m.seat) return;
  if (!(await platform.adReady("reward").catch(() => false)) || match !== m || m.state !== state) return;
  const idea = chooseMove(state, m.seat, "medium");
  if (!idea.length) return;
  m.idea = idea;
  paint();
}

const flushSaves = () => Object.values(slots).forEach((slot) => void slot.flush());

/* ---- dialogs ---- */

let open = null; // the name of the open dialog
function dialog(name, ...values) {
  closeDialog();
  open = name;
  root.insertAdjacentHTML("beforeend", `<div class="veil"><div class="sheet" role="dialog" aria-modal="true">${screens.dialog[name](...values)}</div></div>`);
  [...root.children].slice(0, -1).forEach((el) => (el.inert = true));
  if (document.hasFocus()) $(".sheet .btn, .sheet .sw")?.focus({ preventScroll: true });
}
function closeDialog() {
  open = null;
  $(".veil")?.remove();
  [...root.children].forEach((el) => (el.inert = false));
}

/* ---- the match on screen ---- */

let match = null;
let room = null;
let run = 0; // changes with every screen, so old timers stop
const after = (ms, action) => {
  const mine = run;
  setTimeout(() => mine === run && action(), ms);
};
const sound = (name) => profile.sound && sounds[name]();
const myTurn = () => match && !match.over && match.state.turn === match.seat && !match.sent;

function goHome() {
  run++;
  match = null;
  if (daily && daily.date !== today()) daily = null;
  const members = platform.room?.members ?? [];
  open = null;
  show(screens.home({
    player: platform.player, solo, daily, profile, canSave: platform.canSave,
    inRoom: Boolean(platform.room), others: members.filter((m) => m.id !== platform.player?.id),
  }));
}
const boardOpen = () => Boolean($(".match"));
function openMatch(next) {
  run++;
  match = next;
  open = null;
  if (match.counted) return show(screens.result(match)); // it ended while another screen was open
  match.note = "";
  if (match.state.turn !== match.seat) match.picked = [];
  show(screens.match(match));
  paint();
  roomDialog();
  if (match.kind !== "room" && !match.over && match.state.turn !== match.seat) rivalTurn();
  else void offerHint();
}
const secondsLeft = () => Math.max(0, Math.ceil((match.deadline - performance.now()) / 1000));

function paintStatus() {
  for (const c of [1, 2]) {
    const seat = c === 1 ? match.seat : 1 - match.seat;
    const active = match.state.turn === seat && !match.over;
    let text = active ? t(c === 1 ? "turn.you" : "turn.them") : c === 2 && match.kind !== "room" ? t(match.level) : t("turn.wait");
    if (match.kind === "room" && active) text = t("seconds", { text, n: match.phase === "playing" ? secondsLeft() : match.clock });
    const panel = $("#pl" + c);
    panel.classList.toggle("on", active);
    panel.querySelector("em").textContent = text;
  }
}
function paint() {
  if (!boardOpen()) return;
  const { state, seat, picked, note } = match;
  const letter = (i) => state.letters[i].toUpperCase();
  const next = picked.length ? dye(state.owners, picked, state.turn) : state.owners;
  for (const c of [1, 2]) {
    const owner = c === 1 ? seat : 1 - seat;
    const now = score(state.owners, owner);
    const change = score(next, owner) - now;
    $(`#pl${c} .sc span`).textContent = now;
    $(`#pl${c} .sc small`).textContent = change ? (change > 0 ? "+" : "−") + Math.abs(change) : "";
  }
  paintStatus();
  const mine = state.turn === seat;
  const tray = $(".tray");
  tray.innerHTML = note ? "<p></p>"
    : picked.length ? picked.map((i, n) => (mine ? `<button data-picked="${n}" aria-label="${t("remove", { letter: letter(i) })}">${letter(i)}</button>` : `<span class="r">${letter(i)}</span>`)).join("")
    : "<p></p>";
  if (tray.firstChild.tagName === "P") tray.firstChild.textContent = note || (match.over ? "" : mine ? t("prompt") : t("prompt.them", { name: match.names[1] }));
  root.querySelectorAll(".match .t").forEach((el, i) => el.classList.toggle("pick", picked.includes(i)));
  $("[data-do=submit]").disabled = !myTurn() || picked.length < 2;
  $("[data-do=clear]").disabled = !myTurn() || !picked.length;
  $("[data-do=pass]").disabled = !myTurn();
  $("[data-do=hint]").hidden = !match.idea || !myTurn();
  $(".log ol").innerHTML = screens.log(match);
}
const COLOURS = ["var(--cloth)", "var(--indigo)", "var(--haldi)"];
/** Shows a new state, dyeing the tiles that changed in the order they were played. */
function applyState(state, order = []) {
  const before = match.state;
  const focused = document.activeElement?.dataset?.tile;
  match.state = state;
  match.picked = [];
  match.note = "";
  match.over = isOver(state);
  if (!boardOpen()) return;
  const tiles = root.querySelectorAll(".match .t");
  state.owners.forEach((owner, i) => {
    const changed = owner !== before.owners[i];
    if (!changed && isLocked(state.owners, i) === isLocked(before.owners, i)) return;
    const holder = document.createElement("div");
    holder.innerHTML = tile(state, i, match.seat);
    const el = holder.firstChild;
    if (changed) {
      el.style.setProperty("--was", COLOURS[colour(before.owners[i], match.seat)]);
      el.style.setProperty("--d", Math.max(0, order.indexOf(i)) * 0.06 + "s");
      el.classList.add("dyed");
    }
    tiles[i].replaceWith(el);
  });
  if (focused) $(`[data-tile="${focused}"]`)?.focus({ preventScroll: true });
  if (state.log.at(-1)?.word) sound("print");
  paint();
}
function showRefusal({ error, word, other }) {
  const known = ["played", "starts_played", "unknown_word"].includes(error);
  const note = t(known ? "error." + error : "error.other", { word, other });
  if (!boardOpen()) return;
  sound("refuse");
  match.note = note;
  paint();
  $(".tray").classList.add("no");
  after(400, () => $(".tray")?.classList.remove("no"));
  after(1900, () => {
    if (match?.note !== note) return;
    match.note = "";
    paint();
  });
}

/* ---- playing ---- */

function commit(tiles) {
  if (!myTurn()) return;
  if (match.kind === "room") {
    if (!room.play(match.revision, tiles)) return void ((match.note = t("error.offline")), paint());
    match.sent = true;
    return paint();
  }
  playLocal(tiles);
}
function playLocal(tiles) {
  const { state, ...refusal } = play(match.state, match.state.turn, tiles, isWord);
  if (!state) return showRefusal(refusal);
  applyState(state, tiles);
  saveMatch(match);
  if (match.over) return finish();
  if (state.turn !== match.seat) rivalTurn();
  else void offerHint();
}
function rivalTurn() {
  after(1300, () => {
    const tiles = chooseMove(match.state, match.state.turn, match.level);
    const step = () => {
      if (open) return after(400, step); // wait while the game is paused
      if (match.picked.length < tiles.length) {
        match.picked.push(tiles[match.picked.length]);
        sound("rival");
        paint();
        return after(170, step);
      }
      after(450, () => playLocal(tiles));
    };
    step();
  });
}
function finish() {
  const m = match;
  if (m.counted) return;
  m.counted = true;
  finished = true;
  const [a, b] = screens.tally(m);
  const word = screens.longestWord(m);
  saveProfile({
    wins: profile.wins + (m.left === 1 - m.seat || (m.left == null && a > b) ? 1 : 0),
    longest: word.length > profile.longest.length ? word : profile.longest,
  });
  if (m.kind === "solo") solo = null;
  flushSaves();
  after(m.left == null ? 1500 : 0, () => {
    run++;
    open = null;
    show(screens.result(m));
  });
}
function togglePick(i) {
  if (!myTurn()) return;
  const at = match.picked.indexOf(i);
  if (at < 0) match.picked.push(i);
  else match.picked.splice(at, 1);
  match.note = "";
  sound(at < 0 ? "pick" : "drop");
  paint();
}

/* ---- a match with a friend ---- */

/** Shows what holds this match up, if anything, or closes that dialog when it is over. */
function roomDialog() {
  if (match?.kind !== "room") return;
  const away = match.phase === "paused" && !match.friendHere;
  const wanted = match.over ? null : match.lost ? "lost" : away ? "gone" : null;
  if (!wanted) {
    if (["gone", "lost", "dropped"].includes(open)) closeDialog();
  } else if (open !== wanted && open !== "leave") dialog(wanted, match.names[1], secondsLeft());
}
function startRoom({ again = false } = {}) {
  let seat = 0;
  const members = platform.room?.members ?? [];
  const nameOf = (id) => members.find((m) => m.id === id)?.name ?? t("friend");
  const guess = members.find((m) => m.id !== platform.player?.id)?.name ?? t("friend");
  const current = () => (match?.kind === "room" ? match : null);
  const alone = (name, ...values) => {
    if (open === name) return;
    show("");
    dialog(name, ...values);
  };
  /** Keeps the match current whatever screen is open. Drawing waits until the board is back. */
  function take(m) {
    const over = isOver(m.state);
    if (!current()) {
      const names = [platform.player?.name ?? t("you"), nameOf(m.players[1 - seat])];
      openMatch({ kind: "room", state: m.state, revision: m.revision, seat, picked: [], note: "", names, over });
    } else if (m.revision !== match.revision) {
      if (m.state.log.length !== match.state.log.length) applyState(m.state, match.picked);
      match.revision = m.revision;
    }
    match.sent = false;
    match.lost = false;
  }
  if (current()) {
    match.lost = true;
    roomDialog();
  } else alone("joining", guess);
  room = joinRoom({
    seat: (index) => {
      seat = index;
    },
    update(m) {
      if (!m.state) return alone("joining", guess);
      again = false;
      take(m);
      match.phase = m.phase;
      match.friendHere = m.connected[1 - seat];
      match.deadline = performance.now() + m.remainingMs;
      match.clock = Math.ceil(m.clockMs / 1000);
      roomDialog();
      paint();
    },
    refused(m) {
      if (!current()) return;
      match.sent = false;
      showRefusal(m.refused);
    },
    reconnecting() {
      if (!current()) return alone("joining", guess);
      match.sent = false;
      match.lost = true;
      roomDialog();
    },
    ended(m) {
      if (!m.scores) {
        match = null;
        return alone("over"); // the server says that it did not count
      }
      take(m);
      closeDialog();
      Object.assign(match, { over: true, left: m.left, unconfirmed: m.phase === "unconfirmed" });
      paint();
      finish();
    },
    closed(reason) {
      const gone = ["denied", "no_seat", "ended"].includes(reason);
      if (!current()) {
        if (reason === "no_seat") return alone("full");
        return alone(reason === "ended" ? "unknown" : "dropped", false);
      }
      if (!gone) return dialog("dropped", true);
      // The private text can be out of date while the match goes on. Playroom knows if there is still a seat.
      if (reason === "denied" && !again) return startRoom({ again: true });
      match = null;
      alone("unknown");
    },
  });
}

/* ---- buttons and keys ---- */

const actions = {
  reload: () => location.reload(),
  home() {
    flushSaves();
    goHome();
  },
  continue: () => openMatch(solo),
  new: () => dialog("level", Boolean(solo)),
  async level(el) {
    closeDialog();
    if (finished) await showAd("break");
    solo = localMatch("solo", el.dataset.level, createGame(createLetters(Math.random)));
    saveMatch(solo);
    openMatch(solo);
  },
  daily() {
    const date = today();
    if (daily?.date !== date) daily = localMatch("daily", "medium", createGame(createLetters(seeded("dabu " + date))), { date });
    if (!daily.over) return openMatch(daily);
    match = daily;
    run++;
    show(screens.result(daily));
  },
  how() {
    const back = match ? "resume" : solo ? "continue" : "new";
    run++;
    open = null;
    show(screens.how(back));
    screens.EXAMPLE_PICK.forEach((i) => $(".how .board").children[i].classList.add("pick"));
    if (!profile.helped) saveProfile({ helped: true });
  },
  pause: () => match && !match.over && !open && dialog("pause", match, profile.sound),
  resume() {
    if (!boardOpen()) return openMatch(match);
    closeDialog();
    roomDialog();
  },
  close: closeDialog,
  sound(el) {
    saveProfile({ sound: !profile.sound });
    el.setAttribute("aria-checked", profile.sound);
  },
  hint: () => dialog("hint"),
  async "hint-watch"() {
    const m = match;
    const { idea } = m;
    const say = (note) => {
      m.note = note;
      paint();
    };
    m.idea = null;
    m.picked = [];
    closeDialog();
    say(t("hint.wait"));
    if (await showAd("reward")) {
      m.picked = [...idea];
      say("");
    } else {
      const none = t("hint.none");
      say(none);
      after(2500, () => m.note === none && say(""));
    }
    void offerHint();
  },
  submit: () => commit([...match.picked]),
  pass: () => commit([]),
  clear() {
    match.picked = [];
    match.note = "";
    paint();
  },
  "ask-leave": () => dialog("leave", match.names[1]),
  leave() {
    room.leave();
    goHome();
  },
  rejoin: () => startRoom(),
  async copy(el) {
    const { state, seat, kind, date } = match;
    const rows = [0, 5, 10, 15, 20].map((r) => state.owners.slice(r, r + 5).map((o) => ["⬜", "🟦", "🟨"][colour(o, seat)]).join(""));
    const title = kind === "daily" ? t("copy.daily", { date }) : t("copy.solo");
    const done = await platform.copy([`${title}: ${screens.tally(match).join("–")}`, ...rows].join("\n"));
    el.textContent = t(done ? "copied" : "copy.failed");
  },
};
root.addEventListener("click", (event) => {
  const el = event.target.closest("[data-do], [data-picked], .match [data-tile]");
  if (!el || el.disabled || ad) return;
  if (el.dataset.do) actions[el.dataset.do](el);
  else if (el.dataset.picked) togglePick(match.picked[el.dataset.picked]);
  else togglePick(Number(el.dataset.tile));
});
addEventListener("keydown", (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || ad || !boardOpen()) return;
  if (event.key === "Escape") {
    if (open === "pause") closeDialog();
    else if (!open) match.picked.length && myTurn() ? actions.clear() : actions.pause();
    return;
  }
  if (open || !myTurn()) return;
  const { state, picked, seat } = match;
  if (event.key === "Enter" && picked.length > 1) {
    event.preventDefault();
    commit([...picked]);
  } else if (event.key === "Backspace" && picked.length) {
    event.preventDefault();
    togglePick(picked.at(-1));
  } else if (/^[a-z]$/i.test(event.key)) {
    // The most useful free tile with this letter: the rival's, then plain, then the player's own.
    const use = (i) => (state.owners[i] === seat ? 1 : state.owners[i] === -1 ? 2 : isLocked(state.owners, i) ? 0 : 3);
    const free = [...state.letters].flatMap((l, i) => (l === event.key.toLowerCase() && !picked.includes(i) ? [i] : []));
    if (free.length) togglePick(free.sort((a, b) => use(b) - use(a))[0]);
  }
});
setInterval(() => {
  if (match?.kind !== "room" || match.over || !boardOpen()) return;
  if (match.phase === "playing") paintStatus();
  const gone = $("[data-gone]");
  if (gone) gone.textContent = t("gone.text", { n: secondsLeft() });
}, 500);

/* ---- start ---- */

const setTheme = (theme) => { root.dataset.t = theme === "dark" ? "dark" : "light"; };
async function start() {
  setTheme(matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  show(screens.loading());
  const progress = (part) => {
    platform.loading(part);
    const fill = $("#fill");
    if (fill) fill.style.transform = `translateY(${240 - 240 * part}px)`;
  };
  progress(0.1);
  const words = loadWords().then(() => progress(0.8));
  const connected = async (context) => {
    if (!context) return;
    setLanguage(context.language);
    if (context.theme) setTheme(context.theme);
    await loadSaves();
  };
  platform.on("theme", setTheme);
  platform.on("pause", () => {
    flushSaves();
    if (match && match.kind !== "room" && !ad) actions.pause();
  });
  platform.on("leaving", flushSaves);
  platform.on("room", () => !match && !open && $(".home") && goHome());
  platform.on("connected", async (context) => {
    await connected(context);
    if (!match && !open && $(".home")) goHome();
  });
  const [context] = await Promise.all([platform.init().then(async (c) => {
    const saves = connected(c);
    // A friend is waiting in a round, and it does not use the saves: they come in meanwhile.
    if (!c?.round) await saves;
    return c;
  }), words]);
  progress(1);
  if (context?.round) startRoom();
  else if (profile.helped || !context) goHome();
  else actions.how();
  platform.ready();
}
start().catch((error) => {
  platform.crash(error);
  platform.fail("boot_failed");
  show(screens.failed());
});
