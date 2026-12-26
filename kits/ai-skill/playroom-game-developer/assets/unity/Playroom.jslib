// Playroom SDK v1 for Unity WebGL — put this file in Assets/Plugins/WebGL/.
// It forwards calls to window.Playroom (loaded by the Playroom WebGL template)
// and sends every result back to C# as JSON through SendMessage.
// Docs: /developers/sdk#engine-sdk
mergeInto(LibraryManager.library, {
  Playroom_Init: function (receiver, timeoutMs) {
    var target = UTF8ToString(receiver);
    var state = (window.__playroomUnity = window.__playroomUnity || {});
    state.target = target;
    var send = function (method, value) {
      SendMessage(state.target, method, JSON.stringify(value === undefined ? null : value));
    };
    var sdk = window.Playroom;
    if (!sdk) return send("OnPlayroomContext", null);
    sdk.init({ timeout: timeoutMs > 0 ? timeoutMs : 8000 }).then(
      function (context) {
        if (!state.listening) {
          state.listening = true;
          sdk.on("room", function (room) { send("OnPlayroomRoom", room); });
          // A connection that arrives after Init gave up.
          sdk.on("connected", function (late) { send("OnPlayroomContext", late); });
          sdk.on("theme", function (theme) {
            SendMessage(state.target, "OnPlayroomTheme", String(theme));
          });
          ["pause", "resume", "leaving"].forEach(function (name) {
            sdk.on(name, function () {
              SendMessage(state.target, "OnPlayroomLifecycle", name);
            });
          });
        }
        send("OnPlayroomContext", context);
      },
      function () { send("OnPlayroomContext", null); }
    );
  },
  Playroom_Match: function(action, payload) {
    var state = window.__playroomUnity;
    if (!state) return 0;
    if (action === 1) return state.match && state.match.send(UTF8ToString(payload)) ? 1 : 0;
    if (state.match) state.match.close();
    state.match = null;
    if (action === 2) return 1;
    if (!window.Playroom || !window.Playroom.connectMatch) return 0;
    state.match = window.Playroom.connectMatch(function(kind, text) {
      SendMessage(state.target, "OnPlayroomMatch", JSON.stringify({kind:kind, text:text}));
    });
    return 1;
  },
  Playroom_Copy: function (text) {
    if (window.Playroom) window.Playroom.copy(UTF8ToString(text));
  },
  Playroom_ListenPaste: function (receiver) {
    var state = (window.__playroomUnity = window.__playroomUnity || {});
    state.target = UTF8ToString(receiver);
    if (state.pasting || !window.Playroom) return;
    state.pasting = true;
    window.Playroom.on("paste", function (text) {
      SendMessage(state.target, "OnPlayroomPaste", text);
    });
  },
  Playroom_Ready: function () {
    if (window.Playroom) window.Playroom.ready();
  },
  Playroom_Loading: function (progress) {
    if (window.Playroom) window.Playroom.loading(progress);
  },
  Playroom_Error: function (code) {
    if (window.Playroom) window.Playroom.error(UTF8ToString(code));
  },
  Playroom_Crash: function (message, stack) {
    if (window.Playroom && window.Playroom.crash)
      window.Playroom.crash(UTF8ToString(message), UTF8ToString(stack));
  },
  // op: "list" | "load" | "save" | "delete". expect < 0 saves unconditionally.
  Playroom_Request: function (id, op, slot, data, expect) {
    var state = window.__playroomUnity || {};
    var name = UTF8ToString(op);
    var reply = function (value) {
      value.id = id;
      SendMessage(state.target, "OnPlayroomResult", JSON.stringify(value));
    };
    var fail = function (error) {
      var current = error && error.current && error.current.version;
      reply({
        ok: false,
        code: (error && error.code) || "unavailable",
        currentVersion: typeof current === "number" ? current : -1
      });
    };
    var sdk = window.Playroom;
    if (!sdk || !sdk.available) return fail({ code: "unavailable" });
    var call;
    try {
      if (name === "recover") call = sdk.session({recover:true});
      else if (name === "session") call = sdk.session();
      else if (name === "list") call = sdk.saves.list();
      else if (name === "load") call = sdk.saves.load(slot, { text: true });
      else if (name === "save")
        call = sdk.saves.save(slot, UTF8ToString(data), expect >= 0 ? { expect: expect } : undefined);
      else if (name === "delete") call = sdk.saves.delete(slot);
      else return fail({ code: "not_allowed" });
    } catch (error) {
      return fail(error);
    }
    call.then(function (result) {
      if (name === "session" || name === "recover") {
        if (!result) return reply({ ok: true, found: false });
        return reply({
          ok: true,
          found: true,
          game: result.game,
          release: result.release,
          session: result.session,
          recovery: result.recovery === true,
          serverUrl: result.serverUrl,
          ticket: result.ticket
        });
      }
      if (name === "list") return reply({ ok: true, slots: result || [] });
      if (!result) return reply({ ok: true, found: false, slot: slot, version: 0 });
      var out = {
        ok: true,
        found: true,
        slot: result.slot,
        version: result.version,
        bytes: result.bytes,
        updatedAt: result.updatedAt
      };
      if (name === "load")
        out.data = result.data;
      reply(out);
    }, fail);
  }
});
