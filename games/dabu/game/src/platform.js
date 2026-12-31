// The only file that talks to Playroom. Everything works without it, apart from saves and rooms.
const sdk = window.Playroom;
const WRITE_GAP_MS = 2500; // Playroom allows 30 saves a minute

export const platform = {
  init: () => sdk?.init() ?? Promise.resolve(null),
  loading: (part) => sdk?.loading(part),
  ready: () => sdk?.ready(),
  fail: (code) => sdk?.error(code),
  crash: (error) => sdk?.crash(error),
  on: (event, callback) => sdk?.on(event, callback),
  connectMatch: (callback) => sdk.connectMatch(callback),
  get room() { return sdk?.room ?? null; },
  get player() { return sdk?.player ?? null; },
  get canSave() { return Boolean(sdk?.context?.capabilities?.saves); },
  // Ads (SDK 1.8). Playroom decides whether one comes: never in a room, and never too soon. Both answer false without.
  adReady: async (kind) => (await sdk?.ads?.ready(kind)) === true,
  showAd: async (kind) => (await sdk?.ads?.show(kind)) === true,
  copy: async (text) => {
    if (sdk?.available) return sdk.copy(text);
    return navigator.clipboard.writeText(text).then(() => true, () => false);
  },
};

/**
 * One cloud save slot. Writes are joined together and never overlap.
 * `merge(theirs, ours)` settles a save made on another device.
 */
export function createSlot(number, merge) {
  let version = null; // unknown until a load works, so nothing newer is overwritten
  let waiting = null;
  let busy = null;
  let timer = null;

  async function load() {
    if (!platform.canSave) return null;
    const saved = await sdk.saves.load(number);
    version = saved?.version ?? 0;
    return saved?.data ?? null;
  }
  async function write() {
    const { data } = waiting;
    waiting = null;
    let next = data;
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        if (version === null) {
          const theirs = await load();
          if (theirs) next = merge(theirs, data);
        }
        try {
          version = (await sdk.saves.save(number, next, { expect: version })).version;
          return;
        } catch (error) {
          version = null; // a conflict, or an answer that never came: read it again
          if (error.code !== "conflict") throw error;
        }
      }
    } catch (error) {
      waiting ??= { data }; // kept for the next save
      if (!["timeout", "unavailable", "rate_limited", "not_signed_in"].includes(error.code)) platform.crash(error);
    }
  }
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!waiting || !platform.canSave) return busy;
    busy = (busy ?? Promise.resolve()).then(() => waiting && write());
    return busy;
  }
  return {
    load,
    flush,
    save(data) {
      waiting = { data: structuredClone(data) };
      timer ??= setTimeout(flush, WRITE_GAP_MS);
    },
  };
}
