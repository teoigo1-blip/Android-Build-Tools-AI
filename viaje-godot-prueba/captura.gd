extends SceneTree
# Solo para revisar en el ordenador: guarda dos imágenes de la escena.
var t := 0.0
var n := 0
var escena: Node
func _initialize() -> void:
	escena = load("res://main.tscn").instantiate()
	root.add_child(escena)
func _process(dt: float) -> bool:
	t += 1
	if t == 25 or t == 330:
		n += 1
		root.get_texture().get_image().save_png("/tmp/gd/foto%d.png" % n)
	return t > 331
