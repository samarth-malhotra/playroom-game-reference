// The real game, bundled as for release, in a simulated browser page with a pretend Playroom.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { JSDOM } from "jsdom";

const path = (name) => fileURLToPath(new URL("../../" + name, import.meta.url));
const bundle = await build({ entryPoints: [path("game/src/main.js")], bundle: true, format: "iife", write: false });
const html = (await readFile(path("game/index.html"), "utf8")).replace(/<script.*?<\/script>|<link[^>]*>/g, "");

export const PLAYERS = ["me", "friend"];
export const LETTERS = "wordsabcdefghijklmnopqrst";

/** Opens the game in a round, or for solo play. `server` plays the match server's side of each connection. */
export async function openRound(t, { fastPing = false, slowSaves = false, round = true, ads } = {}) {
  const errors = [];
  const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true, url: "https://game.test/" });
  const { window } = dom;
  t.after(() => window.close());
  window.addEventListener("error", (event) => errors.push(event.message));
  const context = {
    player: { id: "me", name: "Meera" },
    room: { code: "r", members: PLAYERS.map((id) => ({ id, name: id === "me" ? "Meera" : "Kabir" })) },
    round,
    capabilities: { saves: slowSaves },
  };
  const links = [];
  const listeners = {};
  const { setInterval } = window;
  if (fastPing) window.setInterval = (action, ms) => setInterval(action, ms === 10_000 ? 20 : ms);
  Object.assign(window, {
    structuredClone, DecompressionStream, Response, Blob, TextDecoder,
    matchMedia: () => ({ matches: false }),
    fetch: async (name) => new Response(await readFile(path("data/" + name))),
    Playroom: {
      available: true, context, player: context.player, room: context.room,
      init: async () => context,
      loading() {}, ready() {}, error: (code) => errors.push(code), crash: (error) => errors.push(error.message),
      on: (event, callback) => (listeners[event] = callback),
      ads,
      saves: { load: () => new Promise(() => {}), save: () => new Promise(() => {}) },
      connectMatch(callback) {
        const link = { sent: [], open: true };
        // As in the SDK, an error in the game's callback does not stop the connection.
        const emit = (kind, text = "") => {
          try {
            callback(kind, text);
          } catch (error) {
            errors.push(error.message);
          }
        };
        link.connect = () => emit("connected", "0");
        link.say = (message) => emit("message", JSON.stringify(message));
        link.reconnecting = () => emit("reconnecting");
        link.close = (reason) => emit("closed", reason);
        links.push(link);
        return { send: (text) => link.open && link.sent.push(JSON.parse(text)) > 0, close() {} };
      },
    },
  });
  window.eval(bundle.outputFiles[0].text);
  const $ = (selector) => window.document.querySelector(selector);
  const until = async (test, what = test) => {
    for (let i = 0; i < 300; i++) {
      if (test()) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw Error(`Never happened: ${what}. Page: ${$("#game").textContent.slice(0, 200)}. Errors: ${errors}`);
  };
  await until(() => (round ? links.length : $(".how, .home")));
  return {
    $, until, errors, links, window,
    /** An event from Playroom, such as pause. */
    says: (event) => listeners[event]?.(),
    get server() { return links.at(-1); },
    text: () => $("#game").textContent,
    title: () => $(".sheet h2")?.textContent ?? $("h2")?.textContent,
    click(selector) {
      const el = $(selector);
      if (!el) throw Error("Nothing to click: " + selector);
      el.click();
    },
  };
}

/** A message from the match server. `log` holds [seat, word] pairs. */
export function update(revision, log = [], { mine = [], theirs = [], ...more } = {}) {
  const owners = [...LETTERS].map((_, i) => (mine.includes(i) ? 0 : theirs.includes(i) ? 1 : -1));
  return {
    phase: "playing", revision, players: PLAYERS, connected: [true, true], remainingMs: 90_000, clockMs: 90_000,
    state: { letters: LETTERS, owners, turn: revision % 2, log: log.map(([seat, word]) => ({ seat, word })) },
    ...more,
  };
}
