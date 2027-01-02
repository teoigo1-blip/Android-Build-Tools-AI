class_name Hud
extends CanvasLayer
# HUD horizontal: minimapa a la izquierda, tacómetro y nitro a la derecha, botones compactos abajo.
signal pulsado(accion: String)
signal mirado(d: Vector2)         # dedo que arrastra fuera de los botones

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
var carrera: Carrera
var guia: Guia
var policia: Policia
var lugar := ""                 # "t", "c" o "": sale el botón ENTRAR
var _volante := 0.0             # radianes
var _dedo_volante := -1
var _gordo := ""                # cuenta atrás y otros avisos grandes
var _gordo_t := 0.0
var _incl := 0.0
var _lienzo := Control.new()       # lo que cambia cada fotograma
var _fijo := Control.new()         # lo que casi nunca cambia: se redibuja solo si cambia su firma
var _firma := ""
var _donde: Control
var _lineas := ColorRect.new()
var _mat_lineas: ShaderMaterial
var _dedos := {}
var _mirada := -1                # dedo que mueve la cámara
var apuesta := 0
var paseo := false               # el coche se lleva solo
var mision := ""                 # encargo o reto en marcha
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

func grande(t: String, s := 0.9) -> void:
	_gordo = t
	_gordo_t = s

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
	for n in ["menú", "mapa", "volver", "vista", "paseo"]:
		_pildoras[n] = Rect2(x, a.y + 2, 86, 38)
		x += 93
	var c: String = Partida.ajustes["control"]
	if c != "flechas":
		_botones.erase("izq")
		_botones.erase("der")
	if c == "volante":
		_botones["volante"] = [Vector2(a.x + 118, b.y - 116), 92.0]
	if Partida.ajustes["autogas"]:
		_botones.erase("gas")
	if lugar != "":
		_pildoras["entrar"] = Rect2(_seguro.get_center().x - 110, b.y - 92, 220, 58)
	_firma = ""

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
			if _botones.has("volante") and (e.position as Vector2).distance_to(_botones["volante"][0]) < 150.0:
				_dedo_volante = e.index
			elif _mirada < 0 and not _botones.keys().any(func(n): return (e.position as Vector2).distance_to(_botones[n][0]) < _botones[n][1] * 1.4):
				_mirada = e.index
		else:
			_dedos.erase(e.index)
			if e.index == _mirada:
				_mirada = -1
			if e.index == _dedo_volante:
				_dedo_volante = -1
	elif e is InputEventScreenDrag and _dedos.has(e.index):
		if e.index == _dedo_volante:
			var o: Vector2 = _botones["volante"][0]
			_volante = clampf(_volante + wrapf((e.position - o).angle() - ((_dedos[e.index] as Vector2) - o).angle(), -PI, PI), -2.3, 2.3)
		if e.index == _mirada:
			mirado.emit((e.position as Vector2) - (_dedos[e.index] as Vector2))
		_dedos[e.index] = e.position

func activo(n: String) -> bool:
	if not _botones.has(n):
		return false
	if n == "volante":
		return _dedo_volante >= 0
	for p in _dedos.values():
		if (p as Vector2).distance_to(_botones[n][0]) < _botones[n][1] * 1.32:
			return true
	return false

# El jugador quiere volver a conducir: ha tocado un pedal, la dirección o el mando.
func pide_mando() -> bool:
	for n in _botones:
		if activo(n):
			return true
	for k in [KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT]:
		if Input.is_physical_key_pressed(k):
			return true
	var j := mando()
	return j >= 0 and (absf(Input.get_joy_axis(j, JOY_AXIS_LEFT_X)) > 0.4 or Input.get_joy_axis(j, JOY_AXIS_TRIGGER_RIGHT) > 0.3 or Input.get_joy_axis(j, JOY_AXIS_TRIGGER_LEFT) > 0.3)

# Vuelca los mandos en el coche.
func mandar(c: CocheArcade) -> void:
	var t := func(k): return 1.0 if Input.is_physical_key_pressed(k) else 0.0
	var sens: float = Partida.ajustes["sensibilidad"]
	var analogico := 0.0
	match Partida.ajustes["control"]:
		"volante":
			analogico = clampf(_volante / 1.35 * sens, -1, 1)
		"inclinar", "inclinar2":
			var g := Input.get_accelerometer()
			var i := clampf(g.x / 9.8, -1, 1) * (-1.0 if Partida.ajustes["control"] == "inclinar2" else 1.0)
			_incl = lerpf(_incl, i, 0.25)
			analogico = clampf(signf(_incl) * maxf(absf(_incl) - 0.04, 0.0) * 2.4 * sens, -1, 1)
	c.in_giro = analogico + (1.0 if activo("der") else 0.0) - (1.0 if activo("izq") else 0.0) + t.call(KEY_RIGHT) - t.call(KEY_LEFT)
	c.in_gas = maxf(1.0 if activo("gas") or activo("nitro") else 0.0, t.call(KEY_UP))
	if Partida.ajustes["autogas"] and c.in_gas < 0.1:
		c.in_gas = 1.0
	c.in_freno = maxf(1.0 if activo("freno") else 0.0, t.call(KEY_DOWN))
	var j := mando()
	if j >= 0:
		var x := Input.get_joy_axis(j, JOY_AXIS_LEFT_X)
		c.in_giro = clampf(c.in_giro + signf(x) * pow(maxf(absf(x) - 0.12, 0.0) / 0.88, 1.35) + float(Input.is_joy_button_pressed(j, JOY_BUTTON_DPAD_RIGHT)) - float(Input.is_joy_button_pressed(j, JOY_BUTTON_DPAD_LEFT)), -1, 1)
		c.in_gas = maxf(c.in_gas, Input.get_joy_axis(j, JOY_AXIS_TRIGGER_RIGHT))
		c.in_freno = maxf(c.in_freno, maxf(Input.get_joy_axis(j, JOY_AXIS_TRIGGER_LEFT), float(Input.is_joy_button_pressed(j, JOY_BUTTON_B))))
	c.in_nitro = activo("nitro") or t.call(KEY_SHIFT) > 0 or j >= 0 and (Input.is_joy_button_pressed(j, JOY_BUTTON_A) or Input.is_joy_button_pressed(j, JOY_BUTTON_RIGHT_SHOULDER))
	if c.in_freno > 0.1 and Partida.ajustes["autogas"]:
		c.in_gas = 0.0
	if Partida.ajustes["control"] == "flechas" and sens != 1.0:
		c.in_giro *= clampf(sens, 0.5, 1.0)

# Primer mando conectado, o -1.
static func mando() -> int:
	var l := Input.get_connected_joypads()
	return l[0] if not l.is_empty() else -1

func soltar() -> void:
	_dedos.clear()
	_dedo_volante = -1
	_mirada = -1

func _process(dt: float) -> void:
	if coche == null:
		return
	_aviso_t -= dt
	_gordo_t -= dt
	if _dedo_volante < 0:
		_volante = move_toward(_volante, 0.0, dt * 7.0)
	var f := maxf(smoothstep(42.0, 66.0, coche.vel) * 0.55, 0.9 if coche.con_nitro else 0.0)
	_lineas.visible = f > 0.02
	if _lineas.visible:
		_mat_lineas.set_shader_parameter("fuerza", f)
	var j := mando()
	if j >= 0 and not bloqueado:
		var r := Vector2(Input.get_joy_axis(j, JOY_AXIS_RIGHT_X), Input.get_joy_axis(j, JOY_AXIS_RIGHT_Y))
		if r.length() > 0.2:
			mirado.emit(r * dt * 420.0)
	_lienzo.queue_redraw()
	var f2 := mision + str(paseo) + "%d|%s|%s|%s|%d|%s|%d|%s|%s|%d|%s" % [Partida.dinero, guia.texto + str(int(guia.metros / 10.0)) if guia else "", lugar, calle, limite, destino, int(falta / 100.0), aviso if _aviso_t > 0 else "", _botones.keys().map(func(b): return activo(b)), Engine.get_frames_per_second() if ver_fps else 0, _seguro]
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
	if _botones.has("volante"):
		_dibujar_volante()
	var m := _seguro.get_center().x
	var y := _seguro.position.y
	if carrera and carrera.activa() and carrera.recorrido:
		var c := carrera
		_texto(Vector2(m + 40, y + 66), Carrera.hora(c.tiempo), 26, Color.WHITE, true, 0.12)
		if c.modo == "derrape":
			_texto(Vector2(m + 210, y + 66), "%d" % int(c.puntos_derrape), 30, AMBAR, true, 0.15)
			if c.racha > 1.0:
				_texto(Vector2(m + 210, y + 92), "+%d" % int(c.racha), 20, CIAN, true, 0.15)
		elif c.corredores() > 1:
			_texto(Vector2(m - 110, y + 70), "%d" % c.puesto, 46, AMBAR, true, 0.15)
			_texto(Vector2(m - 70, y + 70), "/%d" % c.corredores(), 20, Color.WHITE, true, 0.15)
		if c.vueltas > 1:
			_texto(Vector2(m + 210, y + 66), "Vuelta %d/%d" % [c.vuelta(), c.vueltas], 18, Color.WHITE)
		var w := 300.0
		var o := Vector2(m - w / 2.0, y + 80)
		_donde.draw_rect(Rect2(o, Vector2(w, 4)), Color(1, 1, 1, 0.2))
		var total := c.meta_total()
		for r in c.rivales:
			_donde.draw_circle(o + Vector2(w * clampf(r.s / total, 0, 1), 2), 4.0, Color(1, 0.35, 0.3))
		for k in c.remotos:
			_donde.draw_circle(o + Vector2(w * clampf(c.remotos[k]["s"] / total, 0, 1), 2), 4.0, Color(0.4, 1, 0.5))
		_donde.draw_circle(o + Vector2(w * clampf(c.s / total, 0, 1), 2), 6.0, CIAN)
	if policia and policia.nivel > 0:
		var on := fmod(Time.get_ticks_msec() / 1000.0, 0.6) < 0.3
		for k in 3:
			var o := Vector2(_seguro.position.x + 200 + k * 30, y + 64)
			_donde.draw_colored_polygon(_estrella(o, 13.0), Color(0.25, 0.5, 1.0) if k < policia.nivel and on else Color(1, 0.3, 0.3) if k < policia.nivel else Color(1, 1, 1, 0.18))
	if _gordo_t > 0.0:
		_texto(Vector2(m, _seguro.get_center().y - 20), _gordo, 110, Color(AMBAR.r, AMBAR.g, AMBAR.b, clampf(_gordo_t * 3.0, 0, 1)), true, 0.15)

func _estrella(o: Vector2, r: float) -> PackedVector2Array:
	var p := PackedVector2Array()
	for k in 10:
		p.push_back(o + Vector2.from_angle(-PI / 2 + k * PI / 5) * (r if k % 2 == 0 else r * 0.45))
	return p

func _dibujar_volante() -> void:
	var c: Vector2 = _botones["volante"][0]
	var r: float = _botones["volante"][1]
	var k := Color(1, 1, 1, 0.75 if _dedo_volante >= 0 else 0.45)
	_donde.draw_arc(c, r, 0, TAU, 48, Color(0, 0, 0, 0.35), 20.0, true)
	_donde.draw_arc(c, r, 0, TAU, 48, k, 12.0, true)
	for a in [0.0, PI / 2, PI]:
		_donde.draw_line(c, c + Vector2.from_angle(_volante + a) * (r - 6), k, 10.0)
	_donde.draw_circle(c, 20, k)
	_donde.draw_line(c + Vector2.from_angle(_volante - PI / 2) * (r - 7), c + Vector2.from_angle(_volante - PI / 2) * (r + 7), AMBAR, 7.0)

func _dibujar_fijo() -> void:
	_donde = _fijo
	_esfera(_centro_taco(), 84.0)
	for n in _botones:
		if n != "volante":
			_boton(n)
	for n in _pildoras:
		var r: Rect2 = _pildoras[n]
		if n == "entrar":
			_donde.draw_style_box(_caja(Color(0.45, 0.28, 0.02, 0.85), AMBAR), r)
			_texto(r.get_center() + Vector2(0, 8), "PICARSE  ·  " + Partida.euros(apuesta) if lugar == "p" else "ENTRAR AL TALLER" if lugar == "t" else "VER COCHES", 20, Color.WHITE)
			continue
		if n == "paseo" and paseo:
			_donde.draw_style_box(_caja(Color(0.04, 0.34, 0.42, 0.85), CIAN), r)
			_texto(r.get_center() + Vector2(0, 6), "PASEO", 16, Color.WHITE)
			continue
		_donde.draw_style_box(_caja(Color(0.02, 0.03, 0.06, 0.45), Color(1, 1, 1, 0.22)), r)
		_texto(r.get_center() + Vector2(0, 6), n.to_upper(), 16, Color(1, 1, 1, 0.85))
	var x := _seguro.position.x
	var y := _seguro.position.y + 200
	if calle != "":
		_texto(Vector2(x + 4, y), calle.left(46), 15 if calle.length() < 27 else 12, Color(1, 1, 1, 0.9), false)
	if limite > 0:
		var c := mapa.centro + Vector2(80, 70)
		_donde.draw_circle(c, 17, Color(0.95, 0.95, 0.95))
		_donde.draw_arc(c, 15.5, 0, TAU, 28, Color(0.85, 0.05, 0.05), 4.0, true)
		_texto(c + Vector2(0, 5), str(limite), 13, Color(0.05, 0.05, 0.05))
	if destino != "":
		_texto(Vector2(x + 4, y + 20), "%s  %.1f km" % [destino, falta / 1000.0], 15, AMBAR, false)
	_texto(Vector2(_centro_taco().x, _seguro.position.y + 218), Partida.euros(Partida.dinero), 20, AMBAR)
	if guia and guia.texto != "" and not (carrera and carrera.activa()):
		var o := Vector2(_seguro.get_center().x - 60, _seguro.position.y + 46)
		_donde.draw_style_box(_caja(Color(0.02, 0.03, 0.06, 0.6), Color(1, 0.72, 0.25, 0.5)), Rect2(o - Vector2(110, 0), Vector2(360, 34)))
		var u := o + Vector2(-88, 17)
		var s := float(guia.lado)
		_donde.draw_colored_polygon([u + Vector2(10 * s, 0), u + Vector2(-5 * s, -10), u + Vector2(-5 * s, 10)], AMBAR)
		_texto(o + Vector2(-66, 23), "%d m  %s" % [int(guia.metros / 10.0) * 10, guia.texto.left(30)], 16, Color.WHITE, false)
	if mision != "":
		var w := _fuente.get_string_size(mision, HORIZONTAL_ALIGNMENT_LEFT, -1, 17).x + 36
		var o := Vector2(_seguro.get_center().x + 15 - w / 2.0, _seguro.position.y + 84)
		_donde.draw_style_box(_caja(Color(0.02, 0.03, 0.06, 0.62), Color(0.35, 0.85, 1.0, 0.5)), Rect2(o, Vector2(w, 32)))
		_texto(o + Vector2(18, 22), mision, 17, Color.WHITE, false)
	if ver_fps:
		_texto(Vector2(_seguro.get_center().x + 130, _seguro.position.y + 18), "%d fps  %dp" % [Engine.get_frames_per_second(), int(calidad.escala() * get_window().size.y) if calidad else 0], 14, Color(1, 1, 1, 0.55))
	_texto(Vector2(_seguro.get_center().x, _seguro.end.y), credito, 11, Color(1, 1, 1, 0.4))
	if _aviso_t > 0:
		_texto(Vector2(_seguro.get_center().x, _seguro.position.y + 122), aviso, 24, Color.WHITE, true, 0.18)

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
