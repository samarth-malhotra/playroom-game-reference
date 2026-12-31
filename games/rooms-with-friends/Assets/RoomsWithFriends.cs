// Unity sessions with Playroom around them. The rooms are Unity's; Playroom
// adds the invite list, invitations and the chat. Three calls connect the two:
// JoinRequested, SetLobby and LeaveLobby. Everything else here is a small game
// around them.
using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Unity.Services.Authentication;
using Unity.Services.Core;
using Unity.Services.Multiplayer;
using UnityEngine;

public class RoomsWithFriends : MonoBehaviour
{
    const int MaxPlayers = 4;
    // Where the players of a session keep Playroom's key for their room.
    const string KeyName = "playroomKey";
    const string NameName = "name";

    ISession session;
    Playroom.Arrival next;
    string status = "Connecting…", player = "Player";
    bool signedIn, busy;

    void Start()
    {
        // 1. Where an invitation leads, also while the game runs.
        Playroom.JoinRequested += GoTo;
        Playroom.Connected += Connected;
        Playroom.Lifecycle += kind =>
        {
            if (kind == "leaving" && session != null) _ = session.LeaveAsync();
        };
        Playroom.Init();
    }

    async void Connected(Playroom.Context context)
    {
        if (context != null && context.HasPlayer) player = context.player.name;
        try
        {
            await UnityServices.InitializeAsync();
            await SignIn(context);
            signedIn = true;
            status = "Ready";
        }
        catch (Exception error)
        {
            Debug.LogException(error);
            status = "Unity's services did not answer. Is the project linked?";
        }
        Playroom.Ready();
        if (!signedIn || context == null) return;
        if (context.HasJoin) GoTo(context.join);
        // Friends wait in a Playroom room for one of ours. Its code is a good
        // name, because everybody there already knows it.
        else if (context.party && context.InRoom) GoTo(new Playroom.Arrival { room = context.room.code });
        else if (next != null) GoTo(next);
    }

    // With Player sign-in on, a player keeps the same Unity account on every
    // device. Without it, or outside Playroom, Unity makes a guest.
    static async Task SignIn(Playroom.Context context)
    {
        if (AuthenticationService.Instance.IsSignedIn) return;
        if (context != null && context.capabilities != null && context.capabilities.auth)
        {
            var asked = new TaskCompletionSource<Playroom.Result>();
            Playroom.Token(asked.SetResult);
            var token = await asked.Task;
            if (token.ok)
            {
                await AuthenticationService.Instance.SignInWithOpenIdConnectAsync("oidc-playroom", token.data);
                return;
            }
        }
        await AuthenticationService.Instance.SignInAnonymouslyAsync();
    }

    SessionOptions Options() => new SessionOptions
    {
        MaxPlayers = MaxPlayers,
        PlayerProperties = new Dictionary<string, PlayerProperty>
        {
            { NameName, new PlayerProperty(player, VisibilityPropertyOptions.Member) }
        }
    };

    void GoTo(Playroom.Arrival to)
    {
        // One move at a time. The newest invitation is the one that counts.
        next = to;
        if (busy || !signedIn) return;
        next = null;
        Enter(to.key, () => MultiplayerService.Instance.CreateOrJoinSessionAsync(to.room, Options()));
    }

    async void Enter(string key, Func<Task<ISession>> find)
    {
        busy = true;
        status = "Joining…";
        try
        {
            await LeaveSession();
            session = await find();
            session.SessionPropertiesChanged += TellPlayroom;
            session.RemovedFromSession += Left;
            session.Deleted += Left;
            status = "In a room";
            // 2. The player is in a room, and friends can come.
            TellPlayroom(key);
        }
        catch (Exception error)
        {
            Debug.LogException(error);
            status = "That room is not there any more.";
            Playroom.LeaveLobby();
        }
        busy = false;
        if (next != null) GoTo(next);
    }

    void TellPlayroom() => TellPlayroom("");
    void TellPlayroom(string key)
    {
        var here = session;
        if (here == null) return;
        // The first player got the key and put it into the session. Whoever
        // comes by quick match needs it for the chat; an invited friend does not.
        if (string.IsNullOrEmpty(key) && here.Properties.TryGetValue(KeyName, out var kept)) key = kept.Value;
        Playroom.SetLobby(here.Id, MaxPlayers, true, "", key ?? "", result =>
        {
            if (result.ok && result.found && here == session && here.IsHost && !here.Properties.ContainsKey(KeyName))
                ShareKey(here.AsHost(), result.data);
        });
    }

    static async void ShareKey(IHostSession host, string key)
    {
        try
        {
            host.SetProperty(KeyName, new SessionProperty(key, VisibilityPropertyOptions.Member));
            await host.SavePropertiesAsync();
        }
        catch (Exception error) { Debug.LogException(error); }
    }

    async Task LeaveSession()
    {
        var old = session;
        session = null;
        if (old == null) return;
        old.SessionPropertiesChanged -= TellPlayroom;
        old.RemovedFromSession -= Left;
        old.Deleted -= Left;
        try { await old.LeaveAsync(); }
        catch (Exception error) { Debug.LogException(error); }
    }

    async void Leave()
    {
        busy = true;
        // 3. The player left the room.
        Playroom.LeaveLobby();
        await LeaveSession();
        busy = false;
        status = "Ready";
        if (next != null) GoTo(next);
    }

    // The session ended, or its host removed this player.
    void Left()
    {
        session = null;
        status = "The room is over";
        Playroom.LeaveLobby();
    }

    void OnGUI()
    {
        // Drawn for a screen 400 high, whatever size Playroom gives the game.
        float scale = Mathf.Max(.5f, Mathf.Min(Screen.height / 400f, Screen.width / 320f));
        GUI.matrix = Matrix4x4.Scale(new Vector3(scale, scale, 1));
        GUILayout.BeginArea(new Rect(20, 20, Screen.width / scale - 40, Screen.height / scale - 40));
        GUILayout.Label("Rooms with friends");
        GUILayout.Label(status);
        GUI.enabled = signedIn && !busy;
        if (session == null)
        {
            if (Button("New room")) GoTo(new Playroom.Arrival { room = Guid.NewGuid().ToString("N") });
            if (Button("Quick match"))
                Enter("", () => MultiplayerService.Instance.MatchmakeSessionAsync(
                    new QuickJoinOptions { CreateSession = true, Timeout = TimeSpan.FromSeconds(5) }, Options()));
        }
        else
        {
            foreach (var member in session.Players)
                GUILayout.Label("• " + (member.Properties.TryGetValue(NameName, out var shown) ? shown.Value : "Player"));
            GUILayout.Label(session.PlayerCount + " of " + MaxPlayers + " players");
            // Playroom's own list, opened from a button of the game.
            if (Button("Invite friends")) Playroom.InviteFriends();
            if (Button("Leave")) Leave();
        }
        GUI.enabled = true;
        GUILayout.EndArea();
    }
    static bool Button(string text) => GUILayout.Button(text, GUILayout.Height(44));
}
