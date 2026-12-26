# Playroom SDK v1 for Godot 4 — part of addons/playroom/. Enabling the plugin
# adds the Playroom autoload. Docs: /developers/sdk#engine-sdk
@tool
extends EditorPlugin


func _enable_plugin() -> void:
	add_autoload_singleton("Playroom", "res://addons/playroom/playroom.gd")


func _disable_plugin() -> void:
	remove_autoload_singleton("Playroom")
