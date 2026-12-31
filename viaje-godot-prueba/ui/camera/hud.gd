class_name Hud
extends CanvasLayer
# HUD horizontal: minimapa a la izquierda, tacómetro y nitro a la derecha, botones compactos abajo.
signal pulsado(accion: String)

var coche: CocheArcade
var mapa: Minimapa
var calle := ""
var limite := 0
var destino := ""
var falta := 0.0
var aviso := ""
var credito := ""
var ver_fps := true
var bloqueado := false          # con el garaje abierto no se conduce
var tocado := false             # el jugador ya ha tocado algún mando
var calidad: Calidad
var _lienzo := Control.new()       # lo que cambia cada fotograma
var _fijo := Control.new()         # lo que casi nunca cambia: se redibuja solo si cambia su firma
var _firma := ""
var _donde: Control
var _lineas := ColorRect.new()
var _mat_lineas: ShaderMaterial
var _dedos := {}
var _botones := {}              # nombre -> [centro, radio]
var _pildoras := {}             # nombre -> Rect2
var _seguro := Rect2()
var _aviso_t := 0.0
var _fuente: Font

const AMBAR := Color(1.0, 0.72, 0.25)
const CIAN := Color(0.35, 0.85, 1.0)

func preparar(c: CocheArcade, g: Grafo, m: GestorCeldas) -> void:
	coche = c
	_fuente = ThemeDB.fallback_font
	_mat_lineas = ShaderMaterial.new()
	_mat_lineas.shader = load("res://ui/camera/lineas.gdshader")
	_lineas.material = _mat_lineas
	_lineas.set_anchors_preset(Control.PRESET_FULL_RECT)
	_lineas.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_lineas.visible = false
	add_child(_lineas)
	mapa = Minimapa.new()
	mapa.preparar(c, g, m)
	add_child(mapa)
	_fijo.set_anchors_preset(Control.PRESET_FULL_RECT)
	_fijo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_fijo.draw.connect(_dibujar_fijo)
	add_child(_fijo)
	_lienzo.set_anchors_preset(Control.PRESET_FULL_RECT)
	_lienzo.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_lienzo.draw.connect(_dibujar)
	add_child(_lienzo)
	get_viewport().size_changed.connect(_distribuir)
	_distribuir()

func avisar(t: String, s := 2.5) -> void:
	aviso = t
	_aviso_t = s

func _distribuir() -> void:
	var tam := get_viewport().get_visible_rect().size
	_seguro = Rect2(Vector2.ZERO, tam)
	# zona segura (muesca y esquinas), pasada de píxeles de pantalla a unidades de interfaz
	if OS.has_feature("mobile"):
		var s := DisplayServer.get_display_safe_area()
		var v := DisplayServer.window_get_size()
		if v.x > 0 and s.size.x > 0:
			var e := tam / Vector2(v)
			_seguro = Rect2(Vector2(s.position) * e, Vector2(s.size) * e).intersection(_seguro)
	_seguro = _seguro.grow_individual(-14, -10, -14, -10)
	var a := _seguro.position
	var b := _seguro.end
	mapa.centro = a + Vector2(88, 88)
	mapa.position = mapa.centro - Vector2(88, 88)
	_botones = {
		"izq": [Vector2(a.x + 58, b.y - 62), 50.0], "der": [Vector2(a.x + 176, b.y - 62), 50.0],
		"gas": [Vector2(b.x - 62, b.y - 70), 56.0], "freno": [Vector2(b.x - 186, b.y - 58), 46.0],
		"nitro": [Vector2(b.x - 60, b.y - 190), 40.0]}
	var x := a.x + 196
	_pildoras = {}
	for n in ["garaje", "mapa", "volver"]:
		_pildoras[n] = Rect2(x, a.y + 2, 92, 38)
		x += 100

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			if bloqueado:
				return
			for n in _pildoras:
				if (_pildoras[n] as Rect2).grow(6).has_point(e.position):
					pulsado.emit(n)
					return
			_dedos[e.index] = e.position
			tocado = true
		else:
			_dedos.erase(e.index)
	elif e is InputEventScreenDrag and _dedos.has(e.index):
		_dedos[e.index] = e.position

func activo(n: String) -> bool:
	for p in _dedos.values():
		if (p as Vector2).distance_to(_botones[n][0]) < _botones[n][1] * 1.32:
			return true
	return false

# Vuelca los mandos en el coche.
func mandar(c: CocheArcade) -> void:
	var t := func(k): return 1.0 if Input.is_physical_key_pressed(k) else 0.0
	c.in_giro = (1.0 if activo("der") else 0.0) - (1.0 if activo("izq") else 0.0) + t.call(KEY_RIGHT) - t.call(KEY_LEFT)
	c.in_gas = maxf(1.0 if activo("gas") or activo("nitro") else 0.0, t.call(KEY_UP))
	c.in_freno = maxf(1.0 if activo("freno") else 0.0, t.call(KEY_DOWN))
	c.in_nitro = activo("nitro") or t.call(KEY_SHIFT) > 0

func soltar() -> void:
	_dedos.clear()

func _process(dt: float) -> void:
	if coche == null:
		return
	_aviso_t -= dt
	var f := maxf(smoothstep(42.0, 66.0, coche.vel) * 0.55, 0.9 if coche.con_nitro else 0.0)
	_lineas.visible = f > 0.02
	if _lineas.visible:
		_mat_lineas.set_shader_parameter("fuerza", f)
	_lienzo.queue_redraw()
	var f2 := "%s|%d|%s|%d|%s|%s|%d|%s" % [calle, limite, destino, int(falta / 100.0), aviso if _aviso_t > 0 else "", _botones.keys().map(func(b): return activo(b)), Engine.get_frames_per_second() if ver_fps else 0, _seguro]
	if f2 != _firma:
		_firma = f2
		_fijo.queue_redraw()

func _texto(p: Vector2, t: String, tam: int, col: Color, centro := true, inclina := 0.0) -> void:
	var w := _fuente.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x
	var o := p - Vector2(w / 2 if centro else 0.0, 0)
	if inclina != 0.0:
		_donde.draw_set_transform_matrix(Transform2D(Vector2(1, 0), Vector2(-inclina, 1), o))
		o = Vector2.ZERO
	_donde.draw_string_outline(_fuente, o, t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam, 6, Color(0, 0, 0, 0.55))
	_donde.draw_string(_fuente, o, t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam, col)
	if inclina != 0.0:
		_donde.draw_set_transform_matrix(Transform2D())

func _centro_taco() -> Vector2:
	return Vector2(_seguro.end.x - 96, _seguro.position.y + 96)

func _dibujar() -> void:
	if coche == null:
		return
	_donde = _lienzo
	_tacometro(_centro_taco(), 84.0)

func _dibujar_fijo() -> void:
	_donde = _fijo
	_esfera(_centro_taco(), 84.0)
	for n in _botones:
		_boton(n)
	for n in _pildoras:
		var r: Rect2 = _pildoras[n]
		_donde.draw_style_box(_caja(Color(0.02, 0.03, 0.06, 0.45), Color(1, 1, 1, 0.22)), r)
		_texto(r.get_center() + Vector2(0, 6), n.to_upper(), 16, Color(1, 1, 1, 0.85))
	var x := _seguro.position.x
	var y := _seguro.position.y + 200
	if calle != "":
		_texto(Vector2(x + 4, y), calle.left(26), 15, Color(1, 1, 1, 0.9), false)
	if limite > 0:
		var c := mapa.centro + Vector2(80, 70)
		_donde.draw_circle(c, 17, Color(0.95, 0.95, 0.95))
		_donde.draw_arc(c, 15.5, 0, TAU, 28, Color(0.85, 0.05, 0.05), 4.0, true)
		_texto(c + Vector2(0, 5), str(limite), 13, Color(0.05, 0.05, 0.05))
	if destino != "":
		_texto(Vector2(x + 4, y + 20), "%s  %.1f km" % [destino, falta / 1000.0], 15, AMBAR, false)
	if ver_fps:
		_texto(Vector2(_seguro.get_center().x + 130, _seguro.position.y + 18), "%d fps  %dp" % [Engine.get_frames_per_second(), int(calidad.escala() * get_window().size.y) if calidad else 0], 14, Color(1, 1, 1, 0.55))
	_texto(Vector2(_seguro.get_center().x, _seguro.end.y), credito, 11, Color(1, 1, 1, 0.4))
	if _aviso_t > 0:
		_texto(Vector2(_seguro.get_center().x, _seguro.position.y + 92), aviso, 24, Color.WHITE, true, 0.18)

func _caja(f: Color, b: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = f
	s.border_color = b
	s.set_border_width_all(1)
	s.set_corner_radius_all(10)
	return s

func _boton(n: String) -> void:
	var c: Vector2 = _botones[n][0]
	var r: float = _botones[n][1]
	var on := activo(n)
	var tono := CIAN if n == "nitro" else Color.WHITE
	_donde.draw_circle(c, r, Color(tono.r, tono.g, tono.b, 0.30) if on else Color(0.02, 0.03, 0.06, 0.26))
	_donde.draw_arc(c, r, 0, TAU, 40, Color(tono.r, tono.g, tono.b, 0.75 if on else 0.32), 2.0, true)
	var k := Color(tono.r, tono.g, tono.b, 0.95 if on else 0.60)
	var s := r * 0.42
	match n:
		"izq": _donde.draw_colored_polygon([c + Vector2(-s, 0), c + Vector2(s * 0.6, -s), c + Vector2(s * 0.6, s)], k)
		"der": _donde.draw_colored_polygon([c + Vector2(s, 0), c + Vector2(-s * 0.6, s), c + Vector2(-s * 0.6, -s)], k)
		"gas":
			for i in 4:
				_donde.draw_line(c + Vector2(-s * 0.7, -s + i * s * 0.66), c + Vector2(s * 0.7, -s + i * s * 0.66), k, 4.0)
		"freno":
			for i in 3:
				_donde.draw_line(c + Vector2(-s, -s * 0.6 + i * s * 0.6), c + Vector2(s, -s * 0.6 + i * s * 0.6), k, 4.0)
		"nitro": _texto(c + Vector2(0, 8), "N2O", 20, k, true, 0.15)

func _esfera(c: Vector2, r: float) -> void:
	var a0 := deg_to_rad(140.0)
	var a1 := deg_to_rad(400.0)
	_donde.draw_circle(c, r + 8, Color(0.01, 0.015, 0.035, 0.50))
	_donde.draw_arc(c, r, a0, a1, 48, Color(1, 1, 1, 0.16), 7.0, true)
	_donde.draw_arc(c, r, lerpf(a0, a1, 7.0 / 8.0), a1, 12, Color(1, 0.12, 0.1, 0.55), 7.0, true)
	_donde.draw_arc(c, r + 13, a0, a1, 48, Color(1, 1, 1, 0.12), 5.0, true)
	for i in 9:
		var d := Vector2.from_angle(lerpf(a0, a1, i / 8.0))
		_donde.draw_line(c + d * (r - 14), c + d * (r - 6), Color(1, 1, 1, 0.8), 2.0)
		_texto(c + d * (r - 25) + Vector2(0, 5), str(i), 12, Color(1, 1, 1, 0.65))
	_texto(c + Vector2(0, 28), "km/h", 12, Color(1, 1, 1, 0.7))

func _tacometro(c: Vector2, r: float) -> void:
	var a0 := deg_to_rad(140.0)
	var a1 := deg_to_rad(400.0)
	var u := clampf(coche.caja.rpm / 8000.0, 0, 1)
	var col := AMBAR if u < 0.87 else Color(1, 0.2, 0.12)
	_donde.draw_arc(c, r, a0, lerpf(a0, a1, u), 32, col, 7.0)
	var g := Vector2.from_angle(lerpf(a0, a1, u))
	_donde.draw_line(c + g * 34, c + g * (r - 4), Color(1, 0.35, 0.15), 3.0)
	if coche.nitro > 0.01:
		_donde.draw_arc(c, r + 13, a0, lerpf(a0, a1, coche.nitro), 32, CIAN, 5.0)
	_texto(c + Vector2(0, 12), str(int(absf(coche.vel) * 3.6 + 0.5)), 40, Color.WHITE, true, 0.15)
	_texto(c + Vector2(0, 62), "R" if coche.caja.marcha < 0 else str(coche.caja.marcha), 28, col, true, 0.15)
