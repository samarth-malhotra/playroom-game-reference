export function installPlayroom(
  win     ,
  origins          ,
  limits                                                        ,
) {
  if (win.Playroom) return win.Playroom;
  const VERSION = "1.8.0";
  let port                     = null,
    context      = null,
    waiting                      = null,
    next = 1;
  const pending = new Map 
           
                                                          
   ();
  const fail = (code        , extra      ) =>
    Object.assign(new Error("Playroom: " + code), { code }, extra || {});
  function send(op        , args      , ms         = limits.requestMs) {
    if (!port) return Promise.reject(fail("unavailable"));
    if (pending.size >= limits.pending)
      return Promise.reject(fail("rate_limited"));
    const id = next++;
    return new Promise((ok, no) => {
      const t = setTimeout(() => {
        pending.delete(id);
        no(fail("timeout"));
      }, ms);
      pending.set(id, { ok, no, t });
      port .postMessage({ id, op, args: args || {} });
    });
  }
  function notify(op        , args      ) {
    if (port) port.postMessage({ op, args: args || {} });
  }
  function dispatch(name        , data     ) {
    for (const f of listeners.get(name) || []) {
      try {
        f(data);
      } catch (error     ) {
        // The game's own error. The other listeners still hear about it, and
        // the developer sees it under Crashes.
        crash("error", describe(error), "", error?.stack);
      }
    }
  }
  function bind(p             , ctx     ) {
    if (port) port.close();
    // Answers to these can only have come over the channel just replaced.
    for (const w of pending.values()) {
      clearTimeout(w.t);
      w.no(fail("unavailable"));
    }
    pending.clear();
    port = p;
    context = ctx;
    p.onmessage = (event) => {
      const m = event.data || {};
      if (m.type === "event" && typeof m.name === "string") {
        // Playroom.context is already current when a listener looks at it.
        if (["room", "theme", "join", "chat"].includes(m.name))
          context = { ...context, [m.name]: m.data };
        dispatch(m.name, m.data);
        return;
      }
      const w = pending.get(m.id);
      if (!w) return;
      pending.delete(m.id);
      clearTimeout(w.t);
      if (m.ok) w.ok(m.result);
      else
        w.no(
          fail(
            String(m.error || "unavailable"),
            m.current !== undefined ? { current: m.current } : undefined,
          ),
        );
    };
    p.start();
    if (listeners.get("join")?.size) notify("listens", { name: "join" });
  }
  const listeners = new Map                                  ();
  // Every welcome binds, not only the first: if the shell reconnects, the
  // newest channel replaces the old one, so the game talks on the live one.
  let settle                                = null;
  function receive(event              ) {
    const d = event.data;
    if (event.source !== win.parent || !origins.includes(event.origin)) return;
    if (!d || d.playroom !== 1 || d.type !== "welcome" || !event.ports[0])
      return;
    bind(event.ports[0], d.context);
    // A welcome after init() gave up still connects: tell whoever listens.
    if (settle) settle(context);
    else dispatch("connected", context);
  }
  if (win.parent !== win) win.addEventListener("message", receive);
  // Resolves with the launch context, or with null when the game is not
  // running inside Playroom (opened directly, or the handshake timed out).
  function init(options                       )               {
    if (context) return Promise.resolve(context);
    if (waiting) return waiting;
    if (win.parent === win) return Promise.resolve(null);
    waiting = new Promise((done) => {
      const hello = () =>
        win.parent.postMessage(
          {
            playroom: 1,
            type: "hello",
            sdk: VERSION,
          },
          "*",
        );
      hello();
      const timer = setInterval(hello, limits.helloMs);
      const limit = setTimeout(
        () => settle?.(null),
        Math.max(
          limits.initMinMs,
          Math.min(limits.initMaxMs, options?.timeout ?? limits.initDefaultMs),
        ),
      );
      settle = (value     ) => {
        clearInterval(timer);
        clearTimeout(limit);
        settle = null;
        waiting = null;
        done(value);
      };
    });
    return waiting;
  }
  const slot = (n     ) => {
    if (!Number.isInteger(n) || n < 1 || n > limits.slots)
      throw fail("slot_invalid");
    return n;
  };
  // The game runs its own rooms and says which one this player is in, so that
  // Playroom can offer chat, faces and invitations around it. Saying the same
  // thing again costs nothing, so a game may call set whenever it likes.
  let said = "",
    answer                      = null;
  const lobby = {
    set(id     , options      ) {
      const room = String(id ?? ""),
        o = options || {};
      if (!room || room.length > limits.lobbyId)
        return Promise.reject(fail("lobby_invalid"));
      const args = {
        id: room,
        max: Number.isInteger(o.max) ? o.max : null,
        joinable: typeof o.joinable === "boolean" ? o.joinable : null,
        data: o.data ?? null,
        key: typeof o.key === "string" ? o.key : null,
      };
      const words = JSON.stringify(args);
      if (new TextEncoder().encode(words).length > limits.lobbyBytes)
        return Promise.reject(fail("too_large"));
      if (words === said && answer) return answer;
      said = words;
      // A player without an account plays on, without what Playroom adds.
      const mine               = send("lobby.set", args).then(
        (v     ) => {
          // Asked before the player left. The next one is sent again.
          if (v?.reason === "left" && answer === mine) said = "";
          return v;
        },
        (e     ) => {
          if (answer === mine) said = "";
          if (["not_signed_in", "unavailable", "timeout"].includes(e.code))
            return { member: false, reason: e.code };
          throw e;
        },
      );
      return (answer = mine);
    },
    leave() {
      said = "";
      answer = null;
      return send("lobby.leave").catch(() => null);
    },
    /** Opens Playroom's invite list. Resolves with whether it could. */
    invite: () =>
      send("lobby.invite").then(
        (v) => v === true,
        () => false,
      ),
    pauseInvites(on          ) {
      notify("lobby.pause", { on: on !== false });
    },
  };
  // Playroom decides whether an ad comes. Neither call ever fails: false is
  // the answer without ads, during a round with others, or too soon.
  const ads = {
    ready: (kind      ) =>
      send("ads.ready", { kind }).then(
        (v) => v === true,
        () => false,
      ),
    show: (kind      ) =>
      send("ads.show", { kind }, limits.adMs).then(
        (v) => v === true,
        () => false,
      ),
  };
  // Optional reference protocol. Game messages stay opaque to the platform.
  // The server may say how long it holds a dropped player's seat (holdMs).
  function connectMatch(listener                                       ) {
    let peer                   = null,
      retry                    ,
      deadline = 0,
      hold         = limits.matchHoldMs,
      attempts = 0;
    let stopped = false,
      key = "",
      url = "",
      admitted = false;
    const emit = (event        , text = "") => {
      try {
        listener(event, text);
      } catch (error     ) {
        // The game's own error. The connection goes on, and the developer
        // sees it under Crashes.
        crash("error", describe(error), "", error?.stack);
      }
    };
    function close(reason = "closed") {
      if (stopped) return;
      stopped = true;
      win.clearTimeout(retry);
      key = "";
      peer?.close(1000);
      peer = null;
      emit("closed", reason);
    }
    function dial() {
      if (stopped) return;
      const remaining = deadline - Date.now();
      if (remaining <= 0) return close("timeout");
      let socket           ;
      try {
        socket = new win.WebSocket(url);
      } catch {
        return close("invalid_server");
      }
      peer = socket;
      retry = win.setTimeout(
        () => {
          if (peer === socket) socket.close(4001);
        },
        Math.min(remaining, 5000),
      );
      socket.onopen = () => {
        if (peer === socket) socket.send(key);
      };
      socket.onmessage = ({ data }) => {
        if (peer !== socket) return;
        if (typeof data !== "string") return close("invalid_message");
        if (!admitted) {
          let seat;
          try {
            seat = JSON.parse(data);
          } catch {
            return close("invalid_admission");
          }
          if (
            !Number.isInteger(seat?.seat) ||
            typeof seat.resume !== "string" ||
            !seat.resume
          )
            return close("invalid_admission");
          win.clearTimeout(retry);
          if (seat.holdMs > 0)
            hold = Math.min(seat.holdMs, limits.matchHoldMaxMs);
          key = "resume:" + seat.resume;
          admitted = true;
          attempts = deadline = 0;
          emit("connected", String(seat.seat));
          return;
        }
        emit("message", data);
      };
      socket.onclose = ({ code }) => {
        if (peer !== socket) return;
        peer = null;
        admitted = false;
        win.clearTimeout(retry);
        if (code === 1000 || code === 1005) return close("ended");
        if (
          code === 1008 ||
          (!key.startsWith("resume:") && !key.startsWith("recover:"))
        )
          return close(code === 1008 ? "denied" : "admission_lost");
        if (!deadline) deadline = Date.now() + hold;
        const wait = Math.min(2000, 250 * 2 ** attempts++);
        if (Date.now() + wait >= deadline) return close("timeout");
        retry = win.setTimeout(dial, wait);
        emit("reconnecting");
      };
    }
    void send("session", { recover: true }).then(
      (value     ) => {
        if (stopped) return;
        if (!value?.ticket) return close("no_seat");
        if (
          typeof value.serverUrl !== "string" ||
          !value.serverUrl.startsWith("wss://")
        )
          return close("invalid_server");
        url = value.serverUrl;
        key = (value.recovery ? "recover:" : "") + value.ticket;
        deadline = Date.now() + limits.matchHoldMs;
        dial();
      },
      () => close("session_unavailable"),
    );
    return {
      send(text        ) {
        if (
          !admitted ||
          peer?.readyState !== 1 ||
          typeof text !== "string" ||
          peer.bufferedAmount > 65536
        )
          return false;
        peer.send(text);
        return true;
      },
      close: () => close(),
    };
  }
  // Unity and Godot cancel every key press, and a cancelled Ctrl+V never
  // becomes a paste. While the game listens for pastes, keep that one shortcut
  // from the engine. Registered now, so it runs before the engine's own.
  const editable = (target     ) =>
    !!target?.closest?.("input, textarea, [contenteditable]");
  win.addEventListener(
    "keydown",
    (event     ) => {
      if (
        listeners.get("paste")?.size &&
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        String(event.key).toLowerCase() === "v" &&
        !editable(event.target)
      )
        event.stopImmediatePropagation();
    },
    true,
  );
  win.addEventListener("paste", (event     ) => {
    if (!listeners.get("paste")?.size || editable(event.target)) return;
    const text = event.clipboardData?.getData("text/plain");
    if (text) dispatch("paste", text.slice(0, limits.pasteLength));
  });
  // Call it from a click or key press. Resolves with whether it worked.
  async function copy(value     )                   {
    const text = String(value ?? "");
    try {
      await win.navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Older browsers, and pages that do not hand the permission on.
    }
    const doc = win.document,
      before = doc.activeElement,
      box = doc.createElement("textarea");
    box.value = text;
    box.readOnly = true;
    box.style.cssText = "position:fixed;top:0;opacity:0";
    doc.body.appendChild(box);
    box.select();
    let done = false;
    try {
      done = doc.execCommand("copy");
    } catch {
      /* not supported */
    }
    box.remove();
    before?.focus?.({ preventScroll: true });
    return done;
  }
  // Crash reports. The page around the game cleans them, leaves out who should
  // not be counted, and shows them to the developer. They do not wait for
  // init(), because a game can break before it gets there.
  const crashes = new Set        ();
  const cut = (value     , most        ) =>
    typeof value === "string" ? value.slice(0, most) : "";
  function crash(kind        , message     , place      , stack      ) {
    const text = cut(message, limits.crashMessage).replace(/^Uncaught /, ""),
      at = cut(place, limits.crashMessage);
    if (!text || win.parent === win) return;
    if (crashes.size >= limits.crashes || crashes.has(text + at)) return;
    crashes.add(text + at);
    win.parent.postMessage(
      {
        playroom: 1,
        type: "crash",
        crash: {
          kind,
          message: text,
          place: at,
          stack: cut(stack, limits.crashStack),
        },
      },
      "*",
    );
  }
  // Anything can be thrown, also a value that cannot be read.
  const describe = (value     ) => {
    try {
      return value?.message
        ? `${value.name || "Error"}: ${value.message}`
        : String(value);
    } catch {
      return "Unknown error";
    }
  };
  if (win.parent !== win) {
    win.addEventListener("error", (event     ) => {
      // Harmless: the browser says it draws some changes a frame later.
      if (/^ResizeObserver loop/.test(event.message)) return;
      crash(
        "error",
        event.message || describe(event.error),
        event.filename &&
          `${event.filename}:${event.lineno || 0}:${event.colno || 0}`,
        event.error?.stack,
      );
    });
    win.addEventListener("unhandledrejection", (event     ) => {
      const why = event.reason;
      // A stopped download, or sound before the first click.
      if (why?.name === "AbortError" || why?.name === "NotAllowedError") return;
      crash("promise", describe(why), "", why?.stack);
    });
    win.addEventListener(
      "webglcontextlost",
      () => {
        if (!win.document.hidden)
          crash("graphics", "The browser stopped the game's graphics");
      },
      true,
    );
    // Godot says what broke on the console, in lines: what, then where. It does
    // so for push_error() in every build, and for a broken script in debug
    // exports only. Its other errors are the engine's own and often harmless.
    const write = win.console?.error;
    let lines           = [],
      wait     ;
    const flush = () => {
      win.clearTimeout(wait);
      const [what = "", ...rest] = lines,
        where = rest.join("\n");
      lines = [];
      if (/SCRIPT ERROR/.test(what) || /^at: push_error/.test(where))
        crash(
          "engine",
          what.replace(/^.*?ERROR: /, ""),
          /\((res:.+?)\)/.exec(where)?.[1],
          where.replace(/^at: push_error.*\n?/, ""),
        );
    };
    if (write)
      win.console.error = function (...said       ) {
        write.apply(this, said);
        try {
          for (const line of said.map(String).join(" ").split("\n")) {
            if (/^\s*([A-Z]+ )*ERROR: /.test(line)) {
              flush();
              lines = [line];
              wait = win.setTimeout(flush, 50);
            } else if (lines.length && /^\s+\S/.test(line) && lines.length < 12)
              lines.push(line.trim());
          }
        } catch {
          /* the game's own output matters more */
        }
      };
  }
  const api = {
    connectMatch,
    copy,
    crash(what     , stack      ) {
      if (typeof what === "string") crash("engine", what, "", stack);
      else crash("error", describe(what), "", what?.stack);
    },
    // Did what crash reports do now. Kept so that older games still run.
    observeErrors: () => () => {},
    version: VERSION,
    init,
    get context() {
      return context;
    },
    get player() {
      return context ? context.player : null;
    },
    get room() {
      return context ? context.room : null;
    },
    get available() {
      return !!port;
    },
    on(name        , f                     ) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name) .add(f);
      if (name === "join") notify("listens", { name });
      return () => listeners.get(name) .delete(f);
    },
    loading(progress        ) {
      if (typeof progress === "number" && progress >= 0 && progress <= 1)
        notify("loading", { progress });
    },
    ready() {
      notify("ready");
    },
    error(code        ) {
      notify("error", {
        code: String(code || "").slice(0, limits.errorCodeLength),
      });
    },
    session: (options                        ) =>
      options?.recover === true
        ? send("session", { recover: true })
        : send("session"),
    lobby,
    // Only where the studio asked for its own friends screen, and the player
    // said yes. Ids are the game's own, never a Playroom account.
    friends: {
      list: () => send("friends.list", {}, limits.askMs),
      invite: (id     ) => send("friends.invite", { id: String(id ?? "") }),
    },
    auth: {
      // For a server that signs players in with OpenID Connect.
      token: () => send("auth.token"),
    },
    ads,
    saves: {
      list: () => send("saves.list"),
      // Unity and Godot ask for the text: parsing and writing JSON again
      // changes long numbers.
      async load(n        , options                     ) {
        const s      = await send("saves.load", { slot: slot(n) });
        if (!s || options?.text) return s || null;
        let data = s.data;
        try {
          data = JSON.parse(s.data);
        } catch {
          /* saved as plain text */
        }
        return { ...s, data };
      },
      async save(n        , value     , options                      ) {
        const data = typeof value === "string" ? value : JSON.stringify(value);
        if (data === undefined) throw fail("save_invalid");
        if (new TextEncoder().encode(data).length > limits.slotBytes)
          throw fail("too_large");
        const expect = options?.expect;
        return send("saves.save", {
          slot: slot(n),
          data,
          expect: Number.isInteger(expect) ? expect : null,
        });
      },
      delete: async (n        ) => send("saves.delete", { slot: slot(n) }),
    },
  };
  win.Playroom = api;
  return api;
}
export const sdkLimits = {"slotBytes":262144,"slots":3,"errorCodeLength":64,"crashMessage":300,"crashStack":2000,"crashes":10,"pasteLength":100000,"pending":16,"requestMs":10000,"helloMs":500,"initMinMs":1000,"initDefaultMs":8000,"initMaxMs":60000,"lobbyId":200,"lobbyBytes":4096,"lobbyPlayers":32,"askMs":300000,"adMs":200000,"matchHoldMs":15000,"matchHoldMaxMs":600000};
