class_name ModoFoto
extends CanvasLayer
# Congela el juego y deja la cámara en manos del jugador: un dedo gira, dos dedos acercan. Guarda la imagen en la galería.
signal cerrado
const FILTROS := ["Normal", "Cálido", "Frío", "B/N", "Vivo", "Película"]
var camara: CamaraPersecucion
var noche: Noche
var _ui: Control
var _filtro := ColorRect.new()
var _dedos := {}
var _aviso: Label
var _n := 0

func _init() -> void:
	layer = 8
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false

func _ready() -> void:
	_filtro.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_filtro.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var m := ShaderMaterial.new()
	m.shader = load("res://ui/camera/filtro.gdshader")
	_filtro.material = m
	add_child(_filtro)

func abrir() -> void:
	visible = true
	_dedos.clear()
	camara.foto = true
	camara.poner_vista(camara.vista)
	camara.foto_d = 6.0
	camara.foto_y = 0.9
	camara.libre_y = 2.4
	camara.libre_x = 0.05
	camara.process_mode = Node.PROCESS_MODE_ALWAYS
	get_tree().paused = true
	_construir()

func cerrar() -> void:
	visible = false
	noche.forzada = -1.0
	noche.process_mode = Node.PROCESS_MODE_INHERIT
	camara.foto = false
	camara.process_mode = Node.PROCESS_MODE_INHERIT
	camara.poner_vista(camara.vista)
	get_tree().paused = false
	cerrado.emit()

func _construir() -> void:
	if _ui:
		_ui.queue_free()
	_ui = Control.new()
	_ui.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_ui)
	var p := Tema.panel(_ui, Color(0.02, 0.025, 0.05, 0.72))
	p.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	p.offset_left = 40
	p.offset_right = -40
	p.offset_top = -132
	p.offset_bottom = -10
	var v := Tema.columna(p, 8)
	var h := Tema.fila(v, 8)
	for k in FILTROS.size():
		Tema.boton(h, FILTROS[k], func(): _n = k; _filtro.material.set_shader_parameter("modo", k); _construir(), 104, 44, k == _n)
	Tema.hueco(h)
	Tema.boton(h, "GUARDAR FOTO", _guardar, 200, 44, true)
	h = Tema.fila(v, 12)
	for q in [["Hora", 0.0, 23.9, noche.hora, func(x): noche.process_mode = Node.PROCESS_MODE_ALWAYS; noche.forzada = x], ["Altura", 0.15, 4.0, camara.foto_y, func(x): camara.foto_y = x], ["Distancia", 2.6, 16.0, camara.foto_d, func(x): camara.foto_d = x]]:
		Tema.texto(h, q[0], 15, Color(1, 1, 1, 0.75)).size_flags_vertical = Control.SIZE_SHRINK_CENTER
		var s := HSlider.new()
		s.min_value = q[1]
		s.max_value = q[2]
		s.step = 0.05
		s.value = q[3]
		s.custom_minimum_size = Vector2(190, 40)
		s.value_changed.connect(q[4])
		h.add_child(s)
	Tema.hueco(h)
	Tema.boton(h, "Salir", cerrar, 130, 44)
	_aviso = Tema.texto(_ui, "", 20, Tema.AMBAR)
	_aviso.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	_aviso.position.y = 18
	_aviso.grow_horizontal = Control.GROW_DIRECTION_BOTH

func _unhandled_input(e: InputEvent) -> void:
	if not visible:
		return
	if e is InputEventScreenTouch:
		if e.pressed:
			_dedos[e.index] = e.position
		else:
			_dedos.erase(e.index)
	elif e is InputEventScreenDrag and _dedos.has(e.index):
		if _dedos.size() == 1:
			camara.mirar(e.relative)
		elif _dedos.size() == 2:
			var otro := Vector2.ZERO
			for k in _dedos:
				if k != e.index:
					otro = _dedos[k]
			camara.foto_d = clampf(camara.foto_d * ((_dedos[e.index] as Vector2).distance_to(otro) + 1.0) / ((e.position as Vector2).distance_to(otro) + 1.0), 2.6, 16.0)
		_dedos[e.index] = e.position

func _guardar() -> void:
	_ui.visible = false
	for k in 2:
		await get_tree().process_frame
	await RenderingServer.frame_post_draw
	var im := get_viewport().get_texture().get_image()
	_ui.visible = true
	_avisar(guardar_imagen(im))

# Devuelve el texto para el jugador.
static func guardar_imagen(im: Image) -> String:
	var n := "MalagaNocturna_%s.png" % Time.get_datetime_string_from_system().replace(":", "-").replace("T", "_")
	var d := OS.get_system_dir(OS.SYSTEM_DIR_PICTURES)
	if d != "" and im.save_png(d.path_join(n)) == OK:
		Partida.sumar("fotos")
		return "Guardada en Imágenes"
	DirAccess.make_dir_recursive_absolute("user://fotos")
	if im.save_png("user://fotos/" + n) == OK:
		Partida.sumar("fotos")
		return "El móvil no deja escribir en la galería: queda dentro del juego"
	return "No se ha podido guardar"

func _avisar(t: String) -> void:
	_aviso.text = t
	await get_tree().create_timer(2.5).timeout
	if is_instance_valid(_aviso):
		_aviso.text = ""
