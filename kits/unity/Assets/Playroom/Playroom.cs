// Playroom SDK v1 for Unity — put this file anywhere under Assets/ and
// Playroom.jslib in Assets/Plugins/WebGL/. Docs: /developers/sdk#engine-sdk
//
//   Playroom.Connected += context => { ... };   // context is null outside Playroom
//   Playroom.Init();
//   Playroom.Ready();                           // when the player can act
//   Playroom.Load(1, r => { if (r.ok && r.found) Apply(r.data, r.version); });
//   Playroom.Save(1, JsonUtility.ToJson(progress), version, r => { ... });
//
// Outside a WebGL build (in the Editor) every call answers at once as if the
// game were opened outside Playroom: no context and code "unavailable".
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using UnityEngine;

public static class Playroom
{
    [Serializable] public class Player { public string id; public string name; public bool guest; }
    [Serializable] public class Member { public string id; public string name; public bool host; }
    [Serializable] public class Room
    {
        public string code;
        public Member[] members;
    }
    [Serializable] public class Capabilities { public bool saves; }
    [Serializable] public class Context
    {
        public string game;
        public int release;
        public Player player;
        public Room room;
        public Capabilities capabilities;
        /// <summary>The page's language, such as "en".</summary>
        public string language;
        /// <summary>"light" or "dark", as the player sees Playroom.</summary>
        public string theme;
        /// <summary>True when the game was opened for a multiplayer round.</summary>
        public bool round;
        /// <summary>False for a signed-out visitor.</summary>
        public bool HasPlayer => player != null && !string.IsNullOrEmpty(player.id);
        /// <summary>True when the game was started from a Playroom room.</summary>
        public bool InRoom => room != null && !string.IsNullOrEmpty(room.code);
    }
    [Serializable] public class SlotInfo { public int slot; public int bytes; public int version; public string updatedAt; }
    /// <summary>
    /// The answer to Session, Load, Save, Delete or List. When ok is false, code says why
    /// (not_signed_in, conflict, rate_limited, quota_full, too_large, timeout,
    /// unavailable, ...) and, for a conflict, currentVersion is the newer version.
    /// </summary>
    [Serializable] public class Result
    {
        public bool ok;
        public string code;
        public bool found;
        public int slot;
        public int version;
        public int bytes;
        public string updatedAt;
        public string data;
        public int currentVersion = -1;
        public SlotInfo[] slots;
        // Session only. Keep launch credentials out of saves and logs.
        public string game;
        public int release;
        public string session;
        public bool recovery;
        public string serverUrl;
        public string ticket;
        public int id;
    }

    /// <summary>The launch context, or null outside Playroom (and before Init answers).</summary>
    public static Context Current { get; private set; }
    public static bool CanSave => Current != null && Current.capabilities != null && Current.capabilities.saves;
    /// <summary>Raised once Init has an answer; the context is null outside Playroom.</summary>
    public static event Action<Context> Connected;
    /// <summary>Raised when someone joins or leaves the room (null if the player left it).</summary>
    public static event Action<Room> RoomChanged;
    /// <summary>
    /// "pause" when the player looks away, "resume" when they return, "theme" when they
    /// change colours, and "leaving" just before the game closes: save now.
    /// </summary>
    public static event Action<string> Lifecycle;
    /// <summary>Text the player pasted with Ctrl+V or Cmd+V. Add it to your focused input field.</summary>
    public static event Action<string> Pasted
    {
        add
        {
            pasted += value;
#if UNITY_WEBGL && !UNITY_EDITOR
            Playroom_ListenPaste(EnsureReceiver());
#endif
        }
        remove { pasted -= value; }
    }
    static Action<string> pasted;

#if UNITY_WEBGL && !UNITY_EDITOR
    [DllImport("__Internal")] static extern int Playroom_Match(int action, string payload);
    [DllImport("__Internal")] static extern void Playroom_Init(string receiver, int timeoutMs);
    [DllImport("__Internal")] static extern void Playroom_Ready();
    [DllImport("__Internal")] static extern void Playroom_Copy(string text);
    [DllImport("__Internal")] static extern void Playroom_ListenPaste(string receiver);
    [DllImport("__Internal")] static extern void Playroom_Loading(float progress);
    [DllImport("__Internal")] static extern void Playroom_Error(string code);
    [DllImport("__Internal")] static extern void Playroom_Crash(string message, string stack);
    [DllImport("__Internal")] static extern void Playroom_Request(int id, string op, int slot, string data, int expect);
#endif

    static readonly Dictionary<int, Action<Result>> pending = new Dictionary<int, Action<Result>>();
    static int nextId = 1;
    [Serializable] public class MatchEvent { public string kind; public string text; }
    public static event Action<MatchEvent> MatchChanged;
    public static bool ConnectMatch() => MatchCall(0, "");
    public static bool SendMatch(string text) => text != null && MatchCall(1, text);
    public static void CloseMatch() => MatchCall(2, "");
    static bool MatchCall(int action, string payload)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        return Playroom_Match(action, payload) == 1;
#else
        return false;
#endif
    }
    static void DispatchMatch(string json) => MatchChanged?.Invoke(JsonUtility.FromJson<MatchEvent>(json));
    static Receiver receiver;

    /// <summary>Connects to Playroom. Call once, early; Connected fires with the answer.</summary>
    public static void Init(int timeoutMs = 8000)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        Playroom_Init(EnsureReceiver(), timeoutMs);
#else
        Connected?.Invoke(null);
#endif
    }
    /// <summary>Call once, when the player can first interact.</summary>
    public static void Ready()
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        Playroom_Ready();
#endif
    }
    /// <summary>Copies text to the player's clipboard. Call it from a button or key press.</summary>
    public static void Copy(string text)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        Playroom_Copy(text ?? "");
#else
        GUIUtility.systemCopyBuffer = text ?? "";
#endif
    }
    /// <summary>Optional loading progress from 0 to 1 (the Playroom template already reports the engine's own loading).</summary>
    public static void Loading(float progress)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        Playroom_Loading(Mathf.Clamp01(progress));
#endif
    }
    /// <summary>The game cannot continue. A short code of your own, no player data.</summary>
    public static void Error(string code)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        Playroom_Error(code ?? "");
#endif
    }

    /// <summary>
    /// Adds something to your game's Crashes list, such as an exception you caught.
    /// Uncaught exceptions get there by themselves. No player data.
    /// </summary>
    public static void Crash(string message, string stack = "")
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        Playroom_Crash(message ?? "", stack ?? "");
#endif
    }
#if UNITY_WEBGL && !UNITY_EDITOR
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.BeforeSceneLoad)]
    static void WatchExceptions()
    {
        Application.logMessageReceived += (message, stack, type) =>
        {
            if (type == LogType.Exception) Playroom_Crash(message ?? "", stack ?? "");
        };
    }
#endif

    /// <summary>After Connected, request the round once. Use the ticket only when ok and found are true.</summary>
    public static void RecoverSession(Action<Result> done) => Request("recover", 0, null, -1, done);
    public static void Session(Action<Result> done) => Request("session", 0, null, -1, done);

    public static void List(Action<Result> done) => Request("list", 0, null, -1, done);
    public static void Load(int slot, Action<Result> done) => Request("load", slot, null, -1, done);
    /// <summary>
    /// Saves text (usually your own JSON). expect is the version you last loaded or
    /// saved (0 for an empty slot); pass -1 to overwrite whatever is there.
    /// </summary>
    public static void Save(int slot, string data, int expect, Action<Result> done) => Request("save", slot, data ?? "", expect, done);
    public static void Delete(int slot, Action<Result> done) => Request("delete", slot, null, -1, done);

    static void Request(string op, int slot, string data, int expect, Action<Result> done)
    {
#if UNITY_WEBGL && !UNITY_EDITOR
        if (receiver == null)
        {
            done?.Invoke(new Result { ok = false, code = "unavailable" });
            return;
        }
        int id = nextId++;
        if (done != null) pending[id] = done;
        Playroom_Request(id, op, slot, data ?? "", expect);
#else
        done?.Invoke(new Result { ok = false, code = "unavailable" });
#endif
    }

    static string EnsureReceiver()
    {
        if (receiver == null)
        {
            var go = new GameObject("PlayroomReceiver");
            UnityEngine.Object.DontDestroyOnLoad(go);
            receiver = go.AddComponent<Receiver>();
        }
        return receiver.gameObject.name;
    }

    // JavaScript calls these by name through SendMessage.
    sealed class Receiver : MonoBehaviour
    {
        void OnPlayroomMatch(string json) => DispatchMatch(json);
        void OnPlayroomContext(string json)
        {
            Current = string.IsNullOrEmpty(json) || json == "null" ? null : JsonUtility.FromJson<Context>(json);
            Connected?.Invoke(Current);
        }
        void OnPlayroomTheme(string theme)
        {
            if (Current != null) Current.theme = theme;
            Lifecycle?.Invoke("theme");
        }
        void OnPlayroomPaste(string text) => pasted?.Invoke(text);
        void OnPlayroomLifecycle(string name) => Lifecycle?.Invoke(name);
        void OnPlayroomRoom(string json)
        {
            var room = string.IsNullOrEmpty(json) || json == "null" ? null : JsonUtility.FromJson<Room>(json);
            if (Current != null) Current.room = room;
            RoomChanged?.Invoke(room);
        }
        void OnPlayroomResult(string json)
        {
            var result = JsonUtility.FromJson<Result>(json);
            if (result != null && pending.TryGetValue(result.id, out var done))
            {
                pending.Remove(result.id);
                done(result);
            }
        }
    }
}
