# Playroom SDK v1 for Godot 4 — part of addons/playroom/ (the plugin adds this
# as the Playroom autoload). In the Web export preset set HTML → Head Include
# to <script src="/sdk/v1/playroom.js"></script>. Docs: /developers/sdk#engine-sdk
#
#   var context = await Playroom.init()        # {} outside Playroom
#   Playroom.ready_to_play()                   # when the player can act
#   var r = await Playroom.load_slot(1)        # {ok, found, data, version, ...}
#   r = await Playroom.save_slot(1, JSON.stringify(progress), r.version)
#   Playroom.room_changed.connect(_on_room)    # someone joined or left
#
# A game that runs its own rooms:
#
#   Playroom.join_requested.connect(func(to): join_my_room(to.room))
#   await Playroom.set_lobby(my_room_id, {"max": 4})  # friends can come now
#   Playroom.leave_lobby()
#
# Every save call returns a Dictionary with "ok". When "ok" is false, "code"
# says why (not_signed_in, conflict, rate_limited, quota_full, too_large,
# timeout, unavailable, ...) and, for a conflict, "current_version" holds the
# newer version.
extends Node

signal match_changed(kind: String, text: String)
signal connected(context: Dictionary)
signal room_changed(room: Variant)
## "pause" when the player looks away, "resume" when they return, "theme" when
## they change colours (context.theme is "light" or "dark"), and "leaving" just
## before the game closes: save now.
signal lifecycle(kind: String)
## Text the player pasted with Ctrl+V or Cmd+V. Call listen_for_paste() first.
signal pasted(text: String)
## The player accepted an invitation while the game runs: {room, data, key}.
## Leave your room and join this one.
signal join_requested(to: Dictionary)
## Playroom's chat was turned on or off.
signal chat_changed(on: bool)
signal _answered(id: int, result: Dictionary)

## The launch context, or {} outside Playroom (and before init answers).
var context: Dictionary = {}

var _match_connection: JavaScriptObject
var _match_callback: JavaScriptObject
var _sdk: JavaScriptObject
var _json: JavaScriptObject
var _held: Dictionary = {} # callbacks kept alive while their promise waits
var _next_id := 1
var _pasting := false
var _room_callback: JavaScriptObject
var _event_callbacks: Array[JavaScriptObject] = []


func _ready() -> void:
	if OS.has_feature("web"):
		_sdk = JavaScriptBridge.get_interface("Playroom")
		_json = JavaScriptBridge.get_interface("JSON")


## Connects to Playroom. Resolves with the context, or {} outside Playroom.
func init(timeout_ms: int = 8000) -> Dictionary:
	if _sdk == null:
		connected.emit({})
		return {}
	var options = JavaScriptBridge.create_object("Object")
	options.timeout = timeout_ms
	var id := _call(_sdk.init(options), "context")
	var result: Dictionary = await _wait(id)
	context = result.get("value", {}) if result.get("ok", false) else {}
	if _room_callback == null:
		_room_callback = JavaScriptBridge.create_callback(_on_room)
		_sdk.on("room", _room_callback)
		_listen("connected", _on_late_context)
		_listen("theme", _on_theme)
		_listen("join", _on_join)
		_listen("chat", _on_chat)
		for kind in ["pause", "resume", "leaving"]:
			_listen(kind, func(_args): lifecycle.emit(kind))
	connected.emit(context)
	return context


func has_player() -> bool:
	return context.get("player") is Dictionary


func in_room() -> bool:
	return context.get("room") is Dictionary


## True when the game was opened for a multiplayer round.
func in_round() -> bool:
	return context.get("round", false) == true


func can_save() -> bool:
	var capabilities = context.get("capabilities", {})
	return capabilities is Dictionary and capabilities.get("saves", false)


## Call once, when the player can first interact.
func ready_to_play() -> void:
	if _sdk != null:
		_sdk.ready()


## Optional loading progress from 0 to 1.
func loading(progress: float) -> void:
	if _sdk != null:
		_sdk.loading(clampf(progress, 0.0, 1.0))


## The game cannot continue: a short code of your own, no player data.
func report_error(code: String) -> void:
	if _sdk != null:
		_sdk.error(code)


## Adds something to your game's Crashes list, such as a failure you handled.
## push_error() gets there by itself, script errors only from a debug export.
## No player data.
func report_crash(message: String, stack: String = "") -> void:
	if _sdk != null and _sdk.crash != null:
		_sdk.crash(message, stack)


## Copies text. Call it from a button press or a key press.
func copy_text(text: String) -> void:
	if _sdk != null:
		_sdk.copy(text)
	else:
		DisplayServer.clipboard_set(text)


## Call once. From then on every paste arrives through the pasted signal.
func listen_for_paste() -> void:
	if _sdk != null and not _pasting:
		_pasting = true
		_listen("paste", func(args): pasted.emit(str(args[0])))


## Says which of your rooms the player is in, so friends can be invited to it.
## options: max, joinable, data (anything JSON can hold) and key. The first
## player gets the key back; send it to the others through your own room.
func set_lobby(id: String, options: Dictionary = {}) -> Dictionary:
	if _sdk == null or not _sdk.available or _sdk.lobby == null:
		return {"ok": false, "code": "unavailable"}
	var value = _json.parse(JSON.stringify(options))
	return await _wait(_call(_sdk.lobby.set(id, value), "value"))


## The player left your room.
func leave_lobby() -> void:
	if _sdk != null and _sdk.lobby != null:
		_sdk.lobby.leave()


## Opens Playroom's invite list, for an Invite button of your own.
func invite_friends() -> void:
	if _sdk != null and _sdk.lobby != null:
		_sdk.lobby.invite()


## No invitations over the game, for example during a race.
func pause_invites(on: bool) -> void:
	if _sdk != null and _sdk.lobby != null:
		_sdk.lobby.pauseInvites(on)


## Friends for a screen of your own, in "friends". The player is asked first;
## "code" is "denied" when they say no.
func friends() -> Dictionary:
	if _sdk == null or not _sdk.available or _sdk.friends == null:
		return {"ok": false, "code": "unavailable"}
	return await _wait(_call(_sdk.friends.list(), "friends"))


func invite_friend(id: String) -> Dictionary:
	if _sdk == null or not _sdk.available or _sdk.friends == null:
		return {"ok": false, "code": "unavailable"}
	return await _wait(_call(_sdk.friends.invite(id), "value"))


## An OpenID Connect token in "token", for your own sign-in. Ask again when it
## expires (10 minutes). Never log or save it.
func sign_in_token() -> Dictionary:
	if _sdk == null or not _sdk.available or _sdk.auth == null:
		return {"ok": false, "code": "unavailable"}
	return await _wait(_call(_sdk.auth.token(), "token"))


## Whether to offer the button for a reward ("reward") or an ad between levels
## ("break") now. Playroom decides; false when there are no ads.
func ad_ready(kind: String = "reward") -> bool:
	return await _ad("ready", kind)


## Shows an ad if there is one. For "reward", true means it was seen to its end:
## give the reward. While it shows, lifecycle says "pause", then "resume": stop
## time and sound.
func show_ad(kind: String = "reward") -> bool:
	return await _ad("show", kind)


func _ad(what: String, kind: String) -> bool:
	if _sdk == null or not _sdk.available or _sdk.ads == null:
		return false
	var promise = _sdk.ads.ready(kind) if what == "ready" else _sdk.ads.show(kind)
	return (await _wait(_call(promise, "ad"))).get("found", false)


## After init, request the round once. Never log or persist the ticket.
func session(recover: bool = false) -> Dictionary:
	if _sdk == null or not _sdk.available:
		return {"ok": false, "code": "unavailable"}
	if recover:
		var options = JavaScriptBridge.create_object("Object")
		options.recover = true
		return await _wait(_call(_sdk.session(options), "session"))
	return await _wait(_call(_sdk.session(), "session"))


func list_slots() -> Dictionary:
	return await _save_call("list", 0)


func load_slot(slot: int) -> Dictionary:
	return await _save_call("load", slot)


## Saves text (usually JSON). expect is the version you last loaded or saved
## (0 for an empty slot); -1 overwrites whatever is there.
func save_slot(slot: int, data: String, expect: int) -> Dictionary:
	return await _save_call("save", slot, data, expect)


func delete_slot(slot: int) -> Dictionary:
	return await _save_call("delete", slot)


func _save_call(op: String, slot: int, data: String = "", expect: int = -1) -> Dictionary:
	if _sdk == null or not _sdk.available:
		return {"ok": false, "code": "unavailable"}
	var saves = _sdk.saves
	var promise: JavaScriptObject
	match op:
		"list":
			promise = saves.list()
		"load":
			# As text: parsing and writing JSON again changes long numbers.
			var options = JavaScriptBridge.create_object("Object")
			options.text = true
			promise = saves.load(slot, options)
		"save":
			if expect >= 0:
				var options = JavaScriptBridge.create_object("Object")
				options.expect = expect
				promise = saves.save(slot, data, options)
			else:
				promise = saves.save(slot, data)
		"delete":
			promise = saves.delete(slot)
	return await _wait(_call(promise, op))


# Wires a promise to callbacks and returns the request id to wait for.
func _call(promise: JavaScriptObject, op: String) -> int:
	var id := _next_id
	_next_id += 1
	var resolve := JavaScriptBridge.create_callback(func(args): _finish(id, op, true, args[0]))
	var reject := JavaScriptBridge.create_callback(func(args): _finish(id, op, false, args[0]))
	_held[id] = [resolve, reject]
	promise.then(resolve, reject)
	return id


func _wait(id: int) -> Dictionary:
	while true:
		var answer: Array = await _answered
		if answer[0] == id:
			return answer[1]
	return {}


func _finish(id: int, op: String, ok: bool, value) -> void:
	_held.erase(id)
	var result := {"ok": ok}
	if not ok:
		result["code"] = str(value.code) if value != null and value.code != null else "unavailable"
		var current = value.current if value != null else null
		result["current_version"] = int(current.version) if current != null else -1
	elif op == "context":
		var parsed = _parse(value)
		result["value"] = parsed if parsed is Dictionary else {}
	elif op == "ad":
		result["found"] = value == true
	elif op == "token":
		result["token"] = str(value)
	elif op == "friends":
		var list = _parse(value)
		result["friends"] = list if list is Array else []
	elif op == "session":
		result["found"] = value != null
		if value != null:
			result.merge({
				"game": value.game,
				"release": int(value.release),
				"session": value.session,
				"recovery": value.recovery == true,
				"serverUrl": value.serverUrl,
				"ticket": value.ticket,
			})
	elif op == "list":
		var slots = _parse(value)
		result["slots"] = slots if slots is Array else []
	elif value == null:
		result.merge({"found": false, "version": 0})
	else:
		var info = _parse(value)
		if info is Dictionary:
			result.merge(info)
		result["found"] = true
	_answered.emit.call_deferred(id, result)


func _listen(event: String, handler: Callable) -> void:
	var callback := JavaScriptBridge.create_callback(handler)
	_event_callbacks.append(callback)
	_sdk.on(event, callback)


# A connection that arrives after init gave up.
func _on_late_context(args: Array) -> void:
	var late = _parse(args[0])
	context = late if late is Dictionary else {}
	connected.emit(context)


func _on_theme(args: Array) -> void:
	context["theme"] = str(args[0])
	lifecycle.emit("theme")


func _on_join(args: Array) -> void:
	var to = _parse(args[0])
	if to is Dictionary:
		context["join"] = to
		join_requested.emit(to)


func _on_chat(args: Array) -> void:
	context["chat"] = args[0] == true
	chat_changed.emit(args[0] == true)


func _on_room(args: Array) -> void:
	var room = _parse(args[0])
	context["room"] = room if room is Dictionary else null
	room_changed.emit(context["room"])


func _parse(value) -> Variant:
	if value == null:
		return null
	return JSON.parse_string(str(_json.stringify(value)))


func connect_match() -> bool:
	if _sdk == null or not _sdk.available or _sdk.connectMatch == null:
		return false
	close_match()
	_match_callback = JavaScriptBridge.create_callback(_on_match)
	_match_connection = _sdk.connectMatch(_match_callback)
	return _match_connection != null


func _on_match(args: Array) -> void:
	match_changed.emit(str(args[0]), str(args[1]))


func send_match(text: String) -> bool:
	return _match_connection != null and _match_connection.send(text)


func close_match() -> void:
	if _match_connection != null:
		_match_connection.close()
		_match_connection = null
