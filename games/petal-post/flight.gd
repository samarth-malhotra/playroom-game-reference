extends Node2D

const SIZE := Vector2(800, 480)
const PLANE_Y := 354.0
const RUN_TIME := 60.0
const SCROLL := 125.0
const CREAM := Color("#fff1cd")
const DARK := Color("#132f37")
const GOLD := Color("#ffd67b")
const PINK := Color("#ff9b9a")
const MINT := Color("#b6e7bd")
const NOTES := [392.0, 440.0, 523.25, 587.33, 659.26]
const ROUTES := ["Clover Hill", "Evening Orchard"]

var font := ThemeDB.fallback_font
var rng := RandomNumberGenerator.new()
var glider_x := 400.0
var velocity := 0.0
var elapsed := 0.0
var idle_time := 0.0
var route := 0
var points := 0
var streak := 0
var deliveries := 0
var flying := false
var finished := false
var muted := false
var next_note := 0
var route_objects: Array[Dictionary] = []
var petals: Array[Dictionary] = []
var best := [0, 0]
var medals := [0, 0]
var held_left := false
var held_right := false
var audio := AudioStreamPlayer.new()
var slot_version := -1
var saving := false
var cloud_label := "Session only"
var party_label := ""
var in_room := false
var hud := CanvasLayer.new()
var action := Button.new()
var orchard := Button.new()
var mute := Button.new()
var left := Button.new()
var right := Button.new()

func _ready() -> void:
	add_child(audio)
	add_child(hud)
	_add_button(action, "Take flight", Vector2(288, 294), Vector2(224, 44))
	_add_button(orchard, "Evening Orchard", Vector2(288, 347), Vector2(224, 40))
	_add_button(mute, "Mute", Vector2(704, 16), Vector2(80, 38))
	_add_button(left, "Left", Vector2(18, 390), Vector2(92, 65))
	_add_button(right, "Right", Vector2(690, 390), Vector2(92, 65))
	action.pressed.connect(func(): _start(0 if not finished else route))
	orchard.pressed.connect(func(): _start(1 if route == 0 else 0))
	mute.pressed.connect(func():
		muted = not muted
		mute.text = "Sound on" if muted else "Mute"
		if muted:
			audio.stop()
	)
	left.button_down.connect(func(): held_left = true)
	left.button_up.connect(func(): held_left = false)
	right.button_down.connect(func(): held_right = true)
	right.button_up.connect(func(): held_right = false)
	_update_buttons()
	Playroom.room_changed.connect(_room_changed)
	var context: Dictionary = await Playroom.init()
	_room_changed(context.get("room"))
	Playroom.ready_to_play()
	if Playroom.can_save():
		cloud_label = "Checking cloud saves…"
		cloud_label = "Cloud saves on" if await _load_progress() else "Cloud save unavailable"

func _add_button(button: Button, label: String, pos: Vector2, dimensions: Vector2) -> void:
	button.text = label
	button.position = pos
	button.size = dimensions
	button.add_theme_font_size_override("font_size", 19)
	for state in ["normal", "hover", "pressed", "disabled"]:
		var style := StyleBoxFlat.new()
		style.bg_color = Color("#29545b") if state == "normal" else Color("#3b6c70")
		if state == "disabled":
			style.bg_color = Color("#263d45")
		style.set_corner_radius_all(10)
		style.set_border_width_all(1)
		style.border_color = Color("#83a99d")
		button.add_theme_stylebox_override(state, style)
	hud.add_child(button)

func _update_buttons() -> void:
	action.visible = not flying
	orchard.visible = not flying
	orchard.disabled = in_room or medals[0] == 0
	orchard.text = "Clover Hill" if route == 1 else ("Evening Orchard" if medals[0] > 0 else "Orchard locked")
	left.visible = flying
	right.visible = flying
	action.text = "Fly again" if finished else "Take flight"

func _room_changed(room: Variant) -> void:
	in_room = room is Dictionary
	party_label = ""
	if in_room:
		var members: Array = room.get("members", [])
		party_label = "%d in your room" % members.size()
	_update_buttons()

func _load_progress() -> bool:
	var result: Dictionary = await Playroom.load_slot(1)
	if not result.get("ok", false):
		return false
	if result.get("found", false):
		var data = JSON.parse_string(result.data)
		if not data is Dictionary or not data.get("routes") is Array:
			return false
		for i in range(mini(2, data.routes.size())):
			var record = data.routes[i]
			if not record is Dictionary:
				return false
			var score = record.get("best", 0)
			var medal = record.get("medal", 0)
			if not (score is float or score is int) or not (medal is float or medal is int):
				return false
			best[i] = maxi(best[i], int(score))
			medals[i] = maxi(medals[i], clampi(int(medal), 0, 3))
	slot_version = int(result.version)
	_update_buttons()
	return true

func _save_progress() -> void:
	if not Playroom.can_save() or saving:
		return
	saving = true
	cloud_label = "Saving progress…"
	for attempt in range(3):
		if slot_version < 0 and not await _load_progress():
			break
		var routes := []
		for i in range(2):
			routes.append({"best": best[i], "medal": medals[i]})
		var result: Dictionary = await Playroom.save_slot(1, JSON.stringify({"routes": routes}), slot_version)
		if result.get("ok", false):
			slot_version = int(result.version)
			cloud_label = "Progress saved"
			saving = false
			return
		slot_version = -1
		if result.get("code") != "conflict":
			break
	saving = false
	cloud_label = "Cloud save unavailable"

func _start(index: int) -> void:
	route = 0 if in_room else index
	flying = true
	finished = false
	glider_x = 400.0
	velocity = 0.0
	elapsed = 0.0
	points = 0
	streak = 0
	deliveries = 0
	held_left = false
	held_right = false
	next_note = 0
	route_objects.clear()
	petals.clear()
	rng.seed = 1836 + route * 97
	for gate in range(10):
		var time := 5.0 + 5.45 * gate
		var lane := 400.0 + sin(float(gate) * 1.38 + route * 1.8) * (185.0 + 56.0 * route)
		for n in range(4):
			var bend := sin(float(n) * 0.65 + gate) * 48.0
			route_objects.append({"time": time - 1.8 + n * 0.38, "x": lane + bend, "gate": false})
		route_objects.append({"time": time, "x": lane, "gate": true})
	_update_buttons()

func _physics_process(delta: float) -> void:
	idle_time += delta
	if flying:
		elapsed += delta
		var steering := float(Input.is_physical_key_pressed(KEY_RIGHT) or Input.is_physical_key_pressed(KEY_D) or held_right)
		steering -= float(Input.is_physical_key_pressed(KEY_LEFT) or Input.is_physical_key_pressed(KEY_A) or held_left)
		var gust := sin(elapsed * 0.91 + route) * (17.0 + route * 14.0)
		velocity = move_toward(velocity, steering * 365.0 + gust, delta * 1800.0)
		glider_x = clampf(glider_x + velocity * delta, 46.0, 754.0)
		for item in route_objects:
			if not item.has("hit") and elapsed >= float(item.time):
				_resolve(item)
		if elapsed >= RUN_TIME:
			_finish()
	for petal in petals:
		petal.position += petal.speed * delta
		petal.life -= delta
	petals = petals.filter(func(petal: Dictionary): return petal.life > 0.0)
	queue_redraw()

func _resolve(item: Dictionary) -> void:
	var gate: bool = item.gate
	var radius := 55.0 if gate else 31.0
	item.hit = absf(glider_x - float(item.x)) <= radius
	if not item.hit:
		if gate:
			streak = 0
		return
	if gate:
		deliveries += 1
		points += 100 + 20 * mini(streak, 8)
		_bloom(Vector2(item.x, PLANE_Y), 22, PINK)
		_tone(NOTES[next_note % NOTES.size()], 0.30)
		next_note += 1
	else:
		streak += 1
		points += 10
		_bloom(Vector2(item.x, PLANE_Y), 5, GOLD)
		_tone(523.25 + 45.0 * (streak % 4), 0.11)

func _finish() -> void:
	flying = false
	finished = true
	var medal := 3 if deliveries >= 9 else (2 if deliveries >= 7 else (1 if deliveries >= 4 else 0))
	best[route] = maxi(best[route], points)
	medals[route] = maxi(medals[route], medal)
	_update_buttons()
	_save_progress()

func _bloom(origin: Vector2, count: int, color: Color) -> void:
	for index in range(count):
		var angle := TAU * index / count
		petals.append({"position": origin, "speed": Vector2.from_angle(angle) * rng.randf_range(40.0, 155.0), "color": color, "life": rng.randf_range(0.3, 0.85)})

func _tone(hz: float, duration: float) -> void:
	if muted:
		return
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = 22050
	var bytes := PackedByteArray()
	var count := int(duration * stream.mix_rate)
	bytes.resize(count * 2)
	for index in range(count):
		var time := float(index) / stream.mix_rate
		var gain := minf(time * 100.0, 1.0) * pow(1.0 - float(index) / count, 1.6)
		var wave := sin(time * TAU * hz) + sin(time * TAU * hz * 2.0) * 0.22
		bytes.encode_s16(index * 2, int(wave * gain * 4900.0))
	stream.data = bytes
	audio.stream = stream
	audio.play()

func _center(text: String, y: float, size: int, color: Color) -> void:
	var width := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	draw_string(font, Vector2((SIZE.x - width) * 0.5, y), text, HORIZONTAL_ALIGNMENT_LEFT, -1, size, color)

func _draw() -> void:
	_background()
	if flying:
		_draw_flight()
	else:
		_draw_postcard()

func _background() -> void:
	var night := route == 1
	draw_rect(Rect2(Vector2.ZERO, SIZE), Color("#374060") if night else Color("#79b3ad"))
	draw_circle(Vector2(650, 107), 57, Color("#f4c6de") if night else GOLD, true, -1, true)
	for band in range(3):
		var ridge := PackedVector2Array([Vector2(0, 480)])
		for step in range(21):
			var xx := float(step * 40)
			var yy := 215.0 + band * 49.0 + sin(xx / (110.0 + band * 18.0) + band) * (46.0 - band * 7.0)
			ridge.append(Vector2(xx, yy))
		ridge.append(Vector2(800, 480))
		draw_colored_polygon(ridge, (["#626784", "#475970", "#314b62"] if night else ["#678c82", "#508071", "#3f675d"])[band])
	for i in range(18):
		var edge := 1.0 if i % 2 == 0 else -1.0
		var stem_y := fposmod(i * 33.0 + idle_time * (46.0 if flying else 4.0), 250.0) + 235.0
		var stem_x := 400.0 + edge * (342.0 + sin(i * 1.7) * 34.0)
		var stem := Vector2(stem_x, stem_y)
		draw_line(stem, stem + Vector2(4, 13), Color("#a7bb9d"), 1, true)
		_flower(stem, 2.1, PINK if i % 3 == 0 else CREAM)
	for i in range(22):
		var yy := fposmod(float(i * 29) + idle_time * (90.0 if flying else 13.0), 430.0) + 35.0
		var xx := fposmod(float(i * 137), 762.0) + 15.0
		draw_line(Vector2(xx, yy), Vector2(xx + 8, yy + 8), Color(1.0, 0.98, 0.85, 0.19), 1.5, true)

func _draw_flight() -> void:
	draw_rect(Rect2(0, 0, 800, 61), Color(DARK, 0.9))
	draw_string(font, Vector2(20, 25), ROUTES[route], HORIZONTAL_ALIGNMENT_LEFT, -1, 20, CREAM)
	draw_string(font, Vector2(20, 47), "%d delivered   ·   %d points" % [deliveries, points], HORIZONTAL_ALIGNMENT_LEFT, -1, 16, MINT)
	_center("%02d" % int(ceilf(RUN_TIME - elapsed)), 30, 24, CREAM)
	draw_rect(Rect2(0, 59, SIZE.x * (1.0 - elapsed / RUN_TIME), 3), GOLD)
	for item in route_objects:
		var pos := Vector2(item.x, PLANE_Y + (elapsed - float(item.time)) * SCROLL)
		if pos.y < 58.0 or pos.y > 474.0 or item.get("hit", false):
			continue
		if item.gate:
			draw_arc(pos + Vector2(0, 18), 57, PI, TAU, 32, PINK, 8, true)
			draw_line(pos + Vector2(-57, 17), pos + Vector2(-57, 30), CREAM, 5, true)
			draw_line(pos + Vector2(57, 17), pos + Vector2(57, 30), CREAM, 5, true)
			draw_rect(Rect2(pos.x - 14, pos.y - 13, 28, 18), CREAM)
			draw_polyline(PackedVector2Array([pos + Vector2(-14, -13), pos + Vector2(0, -2), pos + Vector2(14, -13)]), DARK, 1.5, true)
		else:
			_flower(pos, 4.0, GOLD)
			draw_arc(pos, 12, 0, TAU, 16, Color(CREAM, 0.6), 1.0, true)
	_draw_glider(Vector2(glider_x, PLANE_Y), velocity / 1500.0)
	for petal in petals:
		draw_circle(petal.position, 3.0 + float(petal.life) * 5.0, Color(petal.color, minf(petal.life * 2.0, 1.0)), true, -1, true)

func _flower(pos: Vector2, radius: float, color: Color) -> void:
	for index in range(5):
		var petal := pos + Vector2.from_angle(TAU * index / 5.0) * radius
		draw_circle(petal, radius * 0.7, color, true, -1, true)
	draw_circle(pos, radius * 0.61, CREAM, true, -1, true)

func _draw_glider(pos: Vector2, bank: float) -> void:
	draw_set_transform(pos, bank)
	draw_colored_polygon(PackedVector2Array([Vector2(0, -21), Vector2(-25, 13), Vector2(0, 5), Vector2(25, 13)]), CREAM)
	draw_colored_polygon(PackedVector2Array([Vector2(0, -21), Vector2(0, 5), Vector2(25, 13)]), GOLD)
	draw_line(Vector2(0, -20), Vector2(0, 10), DARK, 1, true)
	draw_set_transform(Vector2.ZERO)

func _draw_postcard() -> void:
	draw_rect(Rect2(132, 78, 536, 336), Color(DARK, 0.95))
	draw_rect(Rect2(140, 86, 520, 320), Color("#729c90"), false, 1.0)
	_center("PETAL POST" if not finished else ROUTES[route], 145, 46 if not finished else 36, CREAM)
	if finished:
		_center("%s points   ·   %d of 10 delivered" % [points, deliveries], 185, 23, GOLD)
		_center("Personal best %s%s" % [best[route], "   ·   Orchard unlocked" if medals[0] > 0 else ""], 225, 18, MINT)
	else:
		_center("A little mail. A lot of wind.", 180, 23, GOLD)
		_center("Steer with arrows, A/D, or touch", 218, 18, CREAM)
		_center("Deliver through arches. Four letters unlock the orchard.", 245, 16, MINT)
	_center(cloud_label + ("   ·   " + party_label if party_label != "" else ""), 448, 16, CREAM)
