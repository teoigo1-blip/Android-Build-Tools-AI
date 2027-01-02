class_name Menu
extends CanvasLayer
# Inicio, pausa, carreras, editor de recorridos, ajustes y resultado. Cada pantalla se construye al abrirla.
signal accion(que: String, dato: Variant)
signal cerrado

const MODOS := ["carrera", "crono", "derrape"]
var grafo: Grafo
var lugares: Lugares
var yo := Vector3.ZERO
var rumbo := 0.0
var predefinidas: Array = []
var en_juego := false            # ya se ha pulsado JUGAR alguna vez
var en_carrera := false
var red: Red
var monumentos: Monumentos
var historia: Historia
var encargos: Encargos
var retos: Retos
var _cap := -1
var _pueblo := 0
var sonido: Sonido
var pagina := ""
var _raiz: Control
var _sel := 0
var _op := {"modo": "carrera", "vueltas": 2, "rivales": 3, "dificultad": 1}
var _paradas: Array = []
var _circuito := false
var _mapa: MapaCalles
var _info: Label
var _calcula := 0
var _res := {}

func _init() -> void:
	layer = 6
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false

func abrir(p: String, dato: Variant = null) -> void:
	pagina = p
	visible = true
	if p == "resultado":
		_res = dato
	_construir()

func cerrar() -> void:
	visible = false
	pagina = ""
	cerrado.emit()

func _toque() -> void:
	if sonido:
		sonido.golpe("toque", -8.0)

func _b(padre: Node, t: String, f: Callable, ancho := 150.0, alto := 48.0, resalta := false) -> Button:
	return Tema.boton(padre, t, func(): _toque(); f.call(), ancho, alto, resalta)

func _ir(p: String) -> void:
	abrir(p)

func _construir() -> void:
	if _raiz:
		_raiz.queue_free()
	_mapa = null
	_info = null
	_raiz = Control.new()
	_raiz.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(_raiz)
	var velo := ColorRect.new()
	velo.color = Color(0.01, 0.012, 0.03, 0.45 if pagina == "inicio" else 0.72)
	velo.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_raiz.add_child(velo)
	match pagina:
		"inicio": _inicio()
		"carreras": _carreras()
		"editor": _editor()
		"ajustes": _ajustes()
		"historia": _historia()
		"encargos": _encargos()
		"logros": _logros()
		"monumentos": _monumentos()
		"red": _en_red()
		"resultado": _resultado()
		"creditos": _creditos()

func _marco(titulo: String, vuelve := "inicio") -> VBoxContainer:
	var m := MarginContainer.new()
	m.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	for l in ["left", "right"]:
		m.add_theme_constant_override("margin_" + l, 56)
	for l in ["top", "bottom"]:
		m.add_theme_constant_override("margin_" + l, 14)
	_raiz.add_child(m)
	var v := Tema.columna(m, 10)
	var h := Tema.fila(v, 14)
	_b(h, "◀", (func(): _ir(vuelve)) if vuelve != "" else cerrar, 60, 44)
	Tema.texto(h, titulo, 26).size_flags_vertical = Control.SIZE_SHRINK_CENTER
	Tema.hueco(h)
	Tema.texto(h, "Nivel %d   %s" % [Partida.nivel(), Partida.euros(Partida.dinero)], 20, Tema.AMBAR).size_flags_vertical = Control.SIZE_SHRINK_CENTER
	return v

# ---------------------------------------------------------------- inicio y pausa
func _inicio() -> void:
	var v := VBoxContainer.new()
	v.set_anchors_and_offsets_preset(Control.PRESET_LEFT_WIDE)
	v.offset_left = 70
	v.offset_right = 430
	v.offset_top = 26
	v.offset_bottom = -20
	v.add_theme_constant_override("separation", 9)
	_raiz.add_child(v)
	var logo := TextureRect.new()
	logo.texture = load("res://assets/ui/logo.png")
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT
	logo.custom_minimum_size = Vector2(340, 104)
	v.add_child(logo)
	Tema.texto(v, "Nivel %d  ·  %s  ·  %d victorias" % [Partida.nivel(), Partida.euros(Partida.dinero), Partida.victorias], 17, Color(1, 1, 1, 0.75))
	_b(v, "SEGUIR" if en_juego else "JUGAR", cerrar, 340, 58, true)
	if en_carrera:
		_b(v, "Reiniciar la carrera", func(): accion.emit("reiniciar", null), 340)
		_b(v, "Abandonar la carrera", func(): accion.emit("abandonar", null), 340)
	else:
		_b(v, "Historia   %d/%d" % [Historia.completos(), Historia.CAPS.size()], func(): _ir("historia"), 340)
		var h := Tema.fila(v, 8)
		_b(h, "Carreras", func(): _ir("carreras"), 166).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_b(h, "Encargos", func(): _ir("encargos"), 166).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h = Tema.fila(v, 8)
		_b(h, "Mis coches", func(): accion.emit("garaje", null), 166).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_b(h, "Modo foto", func(): accion.emit("foto", null), 166).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		h = Tema.fila(v, 8)
		_b(h, "Modo paseo", func(): accion.emit("paseo", null), 166).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_b(h, "Mapa y GPS", func(): accion.emit("mapa", null), 166).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		_b(v, "Logros y monumentos", func(): _ir("logros"), 340)
	var u := Tema.fila(v, 8)
	_b(u, "Ajustes", func(): _ir("ajustes"), 166).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if not en_carrera:
		_b(u, "Por wifi", func(): _ir("red"), 110).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_b(u, "Créditos", func(): _ir("creditos"), 110).size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var firma := Label.new()
	firma.text = "By Abolafio"
	firma.add_theme_font_size_override("font_size", 17)
	firma.add_theme_color_override("font_color", Color(1, 1, 1, 0.7))
	firma.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT, Control.PRESET_MODE_MINSIZE, 26)
	_raiz.add_child(firma)

# ---------------------------------------------------------------- créditos
func _creditos() -> void:
	var v := _marco("Créditos")
	var l := Tema.desliza(v)
	var logo := TextureRect.new()
	logo.texture = load("res://assets/ui/logo.png")
	logo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	logo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	logo.custom_minimum_size = Vector2(0, 150)
	logo.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.add_child(logo)
	for q in [["MÁLAGA SPEED", 34, Tema.AMBAR], ["By Abolafio", 28, Color.WHITE], ["", 10, Color.WHITE],
			["Mapa © colaboradores de OpenStreetMap (ODbL)", 16, Color(1, 1, 1, 0.8)],
			["Edificios: EUBUCCO v0.1 (ODbL) y Dirección General del Catastro (plantas, año y uso)", 16, Color(1, 1, 1, 0.8)],
			["Relieve: MDT25 © Instituto Geográfico Nacional de España (CC BY 4.0)", 16, Color(1, 1, 1, 0.8)],
			["Fachadas, señales y mobiliario: a partir de imágenes © colaboradores de Mapillary (mapillary.com), CC BY-SA 4.0", 16, Color(1, 1, 1, 0.8)],
			["Tejados y arbolado: ortofoto PNOA © Instituto Geográfico Nacional (CC BY 4.0)", 16, Color(1, 1, 1, 0.8)],
			["Horarios: EMT Málaga y Renfe (CC BY 4.0)", 16, Color(1, 1, 1, 0.8)],
			["Motor Godot Engine (MIT) · Modelado con Sculta", 16, Color(1, 1, 1, 0.8)],
			["Coches, tren, autobuses y monumentos: diseños propios, sin relación con ninguna marca", 14, Color(1, 1, 1, 0.55)]]:
		var t := Tema.texto(l, q[0], q[1], q[2], true)
		t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		if (q[0] as String).begins_with("Fachadas,"):
			# lo piden las condiciones de Mapillary: su logo y un enlace
			var m := TextureButton.new()
			m.texture_normal = load("res://assets/ui/mapillary.svg")
			m.ignore_texture_size = true
			m.stretch_mode = TextureButton.STRETCH_KEEP_ASPECT_CENTERED
			m.custom_minimum_size = Vector2(0, 30)
			m.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			m.pressed.connect(func(): OS.shell_open("https://www.mapillary.com"))
			l.add_child(m)

# ---------------------------------------------------------------- historia
func _historia() -> void:
	var v := _marco("Historia")
	var h := Tema.fila(v, 16)
	h.size_flags_vertical = Control.SIZE_EXPAND_FILL
	if _cap < 0:
		_cap = 0
		for c in Historia.CAPS.size():
			if not Historia.completo(c) and historia.falta(c) == "":
				_cap = c
				break
	var izq := Tema.desliza(h)
	for c in Historia.CAPS.size():
		var d: Dictionary = Historia.CAPS[c]
		var n := range(4).filter(func(k): return Historia.hecho(c, k)).size()
		var cerrado := historia.falta(c) != ""
		var b := _b(izq, "%s   %s" % [d["nombre"], "✓" if n == 4 else "cerrado" if cerrado else "%d/4" % n], func(): _cap = c; _repintar(), 100, 48, c == _cap)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.modulate.a = 0.55 if cerrado else 1.0
	var p := Tema.panel(h)
	p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	p.size_flags_stretch_ratio = 2.1
	var der := Tema.columna(p, 8, true)
	var d: Dictionary = Historia.CAPS[_cap]
	Tema.texto(der, d["nombre"], 25, d["color"])
	Tema.texto(der, d["texto"], 16, Color(1, 1, 1, 0.85), true)
	var falta := historia.falta(_cap)
	if falta != "":
		Tema.texto(der, falta, 18, Tema.AMBAR, true)
		return
	for k in 4:
		var f := Tema.fila(der, 10)
		var hecho := Historia.hecho(_cap, k)
		var abierta := k < 3 or range(3).all(func(q): return Historia.hecho(_cap, q))
		var t := Tema.columna(f, 0, true)
		Tema.texto(t, ("✓  " if hecho else "") + (d["pruebas"][k][0] if k < 3 else "Duelo con " + d["jefe"]), 18, d["color"] if k == 3 else Color(1, 1, 1, 0.95))
		Tema.texto(t, ("%s  ·  %s" % [Carrera.MODOS[d["pruebas"][k][1]], historia.objetivo(_cap, k)]) if k < 3 else "Un solo rival. Si ganas, su coche es tuyo.", 13, Color(1, 1, 1, 0.6))
		var b := _b(f, "REPETIR" if hecho else "CORRER", func(): accion.emit("historia", [_cap, k]), 132, 46, not hecho and abierta)
		b.disabled = not abierta

# ---------------------------------------------------------------- encargos
func _encargos() -> void:
	var v := _marco("Encargos")
	if encargos.activo():
		Tema.texto(v, encargos.actual["texto"], 19, Color.WHITE, true)
		Tema.texto(v, "En marcha. Pago: " + Partida.euros(encargos.actual["pago"]), 17, Tema.AMBAR)
		var h := Tema.fila(v)
		_b(h, "SEGUIR", cerrar, 220, 54, true)
		_b(h, "Dejar el encargo", func(): accion.emit("dejar_encargo", null), 220, 54)
		return
	var l := Tema.desliza(v)
	for e in encargos.ofrecer(yo):
		var p := Tema.panel(l, Color(0.03, 0.035, 0.06, 0.85))
		p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var h := Tema.fila(p, 14)
		var c := Tema.columna(h, 2, true)
		Tema.texto(c, Encargos.TIPOS[e["tipo"]][0], 20, Tema.AMBAR)
		Tema.texto(c, e["texto"], 16, Color(1, 1, 1, 0.9), true)
		Tema.texto(c, Encargos.TIPOS[e["tipo"]][1] + ("  ·  %.1f km  ·  %s" % [e["m"] / 1000.0, Carrera.hora(e["t"]).left(-3)] if e["m"] > 0.0 else ""), 14, Color(1, 1, 1, 0.6), true)
		_b(h, "ACEPTAR\n" + Partida.euros(e["pago"]), func(): accion.emit("encargo", e), 150, 64, true)
	if encargos.lista.is_empty():
		Tema.texto(l, "Ahora no hay nada por aquí. Muévete un poco y vuelve a mirar.", 17)

# ---------------------------------------------------------------- carreras
func todas() -> Array:
	return Partida.carreras + predefinidas

func _carreras() -> void:
	var v := _marco("Carreras")
	var h := Tema.fila(v, 16)
	h.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var izq := Tema.columna(h, 8, true)
	izq.size_flags_stretch_ratio = 1.15
	var f := Tema.fila(izq)
	_b(f, "＋ Crear carrera", func(): _nueva_en_blanco(); _ir("editor"), 230, 52, true)
	_b(f, "Sorpresa", _sorpresa, 140, 52)
	var l := Tema.desliza(izq)
	var t := todas()
	_sel = clampi(_sel, 0, maxi(0, t.size() - 1))
	for k in t.size():
		var c: Dictionary = t[k]
		var b := _b(l, "%s   %s%.1f km" % [c["nombre"], "⟳ " if c.get("circuito", false) else "", c.get("km", 0.0)], func(): _sel = k; _construir(), 100, 46, k == _sel)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var der := Tema.columna(Tema.panel(h), 10)
	der.custom_minimum_size.x = 520
	if t.is_empty():
		Tema.texto(der, "Aún no hay carreras con las zonas descargadas.")
		return
	var c: Dictionary = t[_sel]
	Tema.texto(der, c["nombre"], 23)
	_eleccion(der, "Modo", MODOS.map(func(m): return Carrera.MODOS[m]), MODOS.find(_op["modo"]), func(k): _op["modo"] = MODOS[k])
	if _op["modo"] == "carrera":
		_eleccion(der, "Rivales", ["1", "2", "3", "4", "5"], _op["rivales"] - 1, func(k): _op["rivales"] = k + 1)
		_eleccion(der, "Nivel", Carrera.DIFICULTAD, _op["dificultad"], func(k): _op["dificultad"] = k)
	if c.get("circuito", false):
		_eleccion(der, "Vueltas", ["1", "2", "3", "5"], maxi(0, [1, 2, 3, 5].find(_op["vueltas"])), func(k): _op["vueltas"] = [1, 2, 3, 5][k])
	var id := "%s:%s:%d" % [c["id"], _op["modo"], _op["vueltas"] if c.get("circuito", false) else 1]
	if Partida.marcas.has(id):
		var m: float = Partida.marcas[id]
		Tema.texto(der, "Tu mejor marca: " + ("%d puntos" % int(-m) if m < 0.0 else Carrera.hora(m)), 16, Tema.CIAN)
	Tema.hueco(der)
	var p := Tema.fila(der)
	_b(p, "EMPEZAR", func(): accion.emit("empezar", [c, _op.duplicate()]), 230, 58, true)
	_b(p, "Editar" if _sel < Partida.carreras.size() else "Copiar", func(): _editar(c), 110, 58)
	if _sel < Partida.carreras.size():
		_b(p, "Borrar", func(): Partida.carreras.remove_at(_sel); Partida.guardar(); _construir(), 110, 58)

func _eleccion(v: Node, t: String, l: Array, actual: int, f: Callable) -> void:
	var h := Tema.fila(v, 6)
	Tema.texto(h, t, 16, Color(1, 1, 1, 0.7)).custom_minimum_size.x = 78
	for k in l.size():
		_b(h, l[k], func(): f.call(k); _construir(), 56 if (l[k] as String).length() < 3 else 96, 42, k == actual)

func _nueva_en_blanco() -> void:
	_paradas = [yo]
	_circuito = false

func _editar(c: Dictionary) -> void:
	_paradas = (c["puntos"] as Array).map(func(q): return Vector3(q[0], q[1], q[2]))
	_circuito = c.get("circuito", false)
	_ir("editor")

# Un circuito al azar cerca del coche.
func _sorpresa() -> void:
	for intento in 12:
		var a := randf() * TAU
		var r := randf_range(450.0, 1100.0)
		var l := [yo]
		for k in 2:
			var n := grafo.nodo_cercano(yo + Vector3(sin(a + k * 1.3), 0, cos(a + k * 1.3)) * r)
			l.append(grafo.nodos[n])
		var x := Recorrido.crear(grafo, l, true, false)
		if x and x.largo > 1200.0 and x.largo < 9000.0:
			_paradas = l
			_circuito = true
			_ir("editor")
			return

# ---------------------------------------------------------------- editor
func _editor() -> void:
	var h := Tema.fila(_raiz, 0)
	h.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_mapa = MapaCalles.new()
	_mapa.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_mapa.size_flags_vertical = Control.SIZE_EXPAND_FILL
	h.add_child(_mapa)
	_mapa.preparar(grafo)
	_mapa.yo = yo
	_mapa.rumbo = rumbo
	_mapa.centro = Vector2(yo.x, yo.z)
	_mapa.zoom = 0.22
	_mapa.tocado.connect(_poner_parada)
	if lugares:
		for l in lugares.lista():
			_mapa.iconos.append([Vector2(l["x"], l["z"]), Lugares.TIPOS[l["tipo"]][1], ""])
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", Tema.caja(Color(0.02, 0.025, 0.05), Color(1, 1, 1, 0.1), 0, 12))
	p.custom_minimum_size.x = 292
	h.add_child(p)
	var v := Tema.columna(p, 7)
	Tema.texto(v, "Crear carrera", 23)
	Tema.texto(v, "Toca las calles por las que hay que pasar. S es la salida y el último punto, la meta.", 14, Color(1, 1, 1, 0.7), true)
	_info = Tema.texto(v, "", 16, Tema.CIAN, true)
	var z := Tema.fila(v, 6)
	_b(z, "＋", func(): _mapa.acercar(1.5), 62, 44)
	_b(z, "－", func(): _mapa.acercar(1 / 1.5), 62, 44)
	_b(z, "Ver todo", func(): _mapa.encuadrar(_mapa.ruta if _mapa.ruta.size() > 1 else PackedVector3Array([yo])), 122, 44)
	var q := Tema.fila(v, 6)
	_b(q, "Deshacer", func(): if _paradas.size() > 0: _paradas.pop_back(); _recalcular(), 128, 44)
	_b(q, "Vaciar", func(): _paradas = []; _recalcular(), 124, 44)
	_b(v, "Circuito: vuelve a la salida" if _circuito else "Ruta: acaba en la meta", func(): _circuito = not _circuito; _construir(), 258, 44)
	Tema.hueco(v)
	_b(v, "GUARDAR Y ELEGIR MODO", _guardar, 258, 52, true)
	_b(v, "Volver", func(): _ir("carreras"), 258, 44)
	_recalcular()
	if _paradas.size() > 1:
		_mapa.resized.connect(func(): _mapa.encuadrar(_mapa.ruta), CONNECT_ONE_SHOT)

func _poner_parada(p: Vector3) -> void:
	if _paradas.size() >= 14:
		_info.text = "Máximo 14 puntos"
		return
	p.y = yo.y
	var c := grafo.cercana(p, Vector3.ZERO, maxf(60.0, 26.0 / _mapa.zoom), 6)
	if c.is_empty():
		_info.text = "Ahí no hay calle: toca más cerca de una"
		return
	_toque()
	var q: Vector3 = c["punto"]
	# el trazado va de cruce en cruce: se queda con el extremo más próximo
	var u := grafo.nodos[grafo.a[c["arista"]]]
	var w := grafo.nodos[grafo.b[c["arista"]]]
	_paradas.append(u if u.distance_to(q) < w.distance_to(q) else w)
	_recalcular()

func _recalcular() -> void:
	_mapa.paradas = _paradas
	_mapa.circuito = _circuito
	_mapa.ruta = PackedVector3Array()
	if _paradas.size() < 2:
		_info.text = "Toca el mapa para poner la salida" if _paradas.is_empty() else "Ahora toca el siguiente punto"
	else:
		var r := Recorrido.crear(grafo, _paradas, _circuito, false)
		if r:
			_mapa.ruta = r.bruto
			if _circuito:
				_mapa.ruta.push_back(r.bruto[0])
			_info.text = "%.1f km · %d puntos" % [r.largo / 1000.0, _paradas.size()]
		else:
			_info.text = "No se pueden unir esos puntos"
	_mapa.queue_redraw()

func _guardar() -> void:
	var r := Recorrido.crear(grafo, _paradas, _circuito, false) if _paradas.size() > 1 else null
	if r == null or r.largo < 250.0:
		_info.text = "Hace falta un recorrido de al menos 250 m"
		return
	if r.largo > 60000.0:
		_info.text = "Demasiado largo: máximo 60 km"
		return
	var c := grafo.cercana(_paradas[-1 if not _circuito else 0], Vector3.ZERO, 60.0, 6)
	var calle: String = grafo.nombres[grafo.nombre[c["arista"]]] if not c.is_empty() else ""
	Partida.guardar_carrera({"id": "m%d" % int(Time.get_unix_time_from_system()), "nombre": ("Circuito " if _circuito else "Hasta ") + (calle if calle != "" else "mi meta"), "circuito": _circuito,
		"km": snappedf(r.largo / 1000.0, 0.1), "puntos": _paradas.map(func(q): return [snappedf(q.x, 0.1), snappedf(q.y, 0.1), snappedf(q.z, 0.1)])})
	Partida.sumar("creadas")
	_sel = 0
	_ir("carreras")

# ---------------------------------------------------------------- logros y monumentos
func _pestanas(v: Node, actual: String) -> void:
	var h := Tema.fila(v, 10)
	_b(h, "Logros  %d/%d" % [Logros.hechos(), Logros.LISTA.size()], func(): _ir("logros"), 240, 44, actual == "logros")
	_b(h, "Monumentos  %d/%d" % [Partida.vistos.size(), monumentos.lista.size()], func(): _ir("monumentos"), 280, 44, actual == "monumentos")

func _logros() -> void:
	var v := _marco("Logros")
	_pestanas(v, "logros")
	var g := GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 12)
	g.add_theme_constant_override("v_separation", 8)
	g.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	Tema.desliza(v).add_child(g)
	var l := Logros.LISTA.filter(func(q): return Partida.logros.has(q[0])) + Logros.LISTA.filter(func(q): return not Partida.logros.has(q[0]))
	for q in l:
		var hecho: bool = Partida.logros.has(q[0])
		var p := Tema.panel(g, Color(0.10, 0.075, 0.02, 0.9) if hecho else Color(0.03, 0.035, 0.06, 0.85))
		p.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		p.mouse_filter = Control.MOUSE_FILTER_PASS
		var h := Tema.fila(p, 12)
		h.add_child(Logros.Trofeo.new(hecho))
		var c := Tema.columna(h, 2, true)
		Tema.texto(c, q[1], 18, Tema.AMBAR if hecho else Color(1, 1, 1, 0.92))
		Tema.texto(c, q[2], 14, Color(1, 1, 1, 0.65), true)
		if not hecho and q[4] > 1:
			var b := ProgressBar.new()
			b.max_value = q[4]
			b.value = minf(Logros.valor(q), q[4])
			b.show_percentage = false
			b.custom_minimum_size.y = 6
			b.add_theme_stylebox_override("background", _barrita(Color(1, 1, 1, 0.10)))
			b.add_theme_stylebox_override("fill", _barrita(Tema.CIAN))
			b.mouse_filter = Control.MOUSE_FILTER_PASS
			c.add_child(b)
		Tema.texto(h, "Hecho" if hecho else "+" + Partida.euros(q[5]), 15, Tema.AMBAR if hecho else Color(0.45, 1.0, 0.55)).size_flags_vertical = Control.SIZE_SHRINK_CENTER

static func _barrita(c: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = c
	s.set_corner_radius_all(3)
	return s

func _monumentos() -> void:
	var v := _marco("Monumentos")
	_pestanas(v, "monumentos")
	var h := Tema.fila(v, 16)
	h.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var t := monumentos.por_pueblos()
	if t.is_empty():
		Tema.texto(h, "No hay monumentos en los datos descargados.")
		return
	_pueblo = clampi(_pueblo, 0, t.size() - 1)
	var izq := Tema.desliza(h)
	for k in t.size():
		var b := _b(izq, "%s   %d/%d" % [t[k][0], t[k][1], t[k][2]], func(): _pueblo = k; _repintar(), 100, 44, k == _pueblo)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var der := Tema.desliza(h)
	(der.get_parent() as Control).size_flags_stretch_ratio = 1.9
	Tema.texto(der, "Toca uno para que te lleve el GPS", 14, Color(1, 1, 1, 0.6))
	var l: Array = t[_pueblo][3]
	l.sort_custom(func(a, b): return a[0] < b[0])
	for m in l:
		var visto: bool = Partida.vistos.has(Monumentos.clave(m))
		var b := _b(der, "%s %s   ·   %s" % ["✓" if visto else "○", (m[0] as String).left(44), Monumentos.NOMBRES.get(m[1], "")], func(): accion.emit("ir", m), 100, 42, visto)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL

# ---------------------------------------------------------------- ajustes
func _ajustes() -> void:
	var v := _marco("Ajustes")
	var h := Tema.fila(v, 26)
	h.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var a := Tema.desliza(h)
	var b := Tema.desliza(h)
	Tema.texto(a, "Conducción", 20, Tema.AMBAR)
	_ajuste(a, "Dirección", "control", [["flechas", "Flechas"], ["volante", "Volante"], ["inclinar", "Inclinar"], ["inclinar2", "Incl. inv."]])
	_barra(a, "Sensibilidad", "sensibilidad", 0.5, 1.6)
	_ajuste(a, "Ayuda", "ayuda", [[0, "No"], [1, "Suave"], [2, "Alta"]])
	_ajuste(a, "Bordillos", "bordillos", [[true, "No dejan salir"], [false, "Libres"]])
	_ajuste(a, "Acelerar", "autogas", [[false, "Con pedal"], [true, "Solo"]])
	_ajuste(a, "Vibración", "vibracion", [[true, "Sí"], [false, "No"]])
	_ajuste(a, "Daños", "danos", [[true, "Sí"], [false, "No"]])
	Tema.texto(a, "Ciudad", 20, Tema.AMBAR)
	_ajuste(a, "Tráfico", "trafico", [[0, "Nada"], [1, "Normal"], [2, "Mucho"]])
	_ajuste(a, "Retos y piques", "retos", [[true, "Sí"], [false, "No"]])
	_ajuste(a, "Semáforos", "semaforos", [[true, "Sí"], [false, "No"]])
	_ajuste(a, "Policía", "policia", [[true, "Sí"], [false, "No"]])
	_ajuste(a, "Hora", "hora", [["auto", "Cambia"], ["dia", "Día"], ["atardecer", "Tarde"], ["noche", "Noche"]])
	_ajuste(a, "Tiempo", "clima", [["auto", "Cambia"], ["seco", "Seco"], ["lluvia", "Lluvia"]])
	Tema.texto(b, "Sonido", 20, Tema.AMBAR)
	_barra(b, "Motor", "vol_motor", 0.0, 1.0)
	_barra(b, "Efectos", "vol_efectos", 0.0, 1.0)
	_barra(b, "Música", "vol_musica", 0.0, 1.0)
	_ajuste(b, "Canción", "pista", [[0, "Nocturna"], [1, "Cadencia"], [2, "Paseo"]])
	_ajuste(b, "Voz del GPS", "voz", [[true, "Sí"], [false, "No"]])
	Tema.texto(b, "Imagen", 20, Tema.AMBAR)
	_ajuste(b, "Calidad", "calidad", [["auto", "Automática"], ["baja", "Fluida"], ["alta", "Bonita"]])
	_ajuste(b, "Cámara", "vista", [[0, "Cerca"], [1, "Lejos"], [2, "Capó"], [3, "Interior"]])
	_ajuste(b, "Retrovisor", "espejo", [[true, "Sí"], [false, "No"]])
	_ajuste(b, "Sombras de día", "sombras", [[true, "Sí"], [false, "No"]])
	_ajuste(b, "Ver FPS", "ver_fps", [[true, "Sí"], [false, "No"]])
	Tema.texto(b, "Partida", 20, Tema.AMBAR)
	_ajuste(b, "Todo gratis", "todo_gratis", [[false, "No"], [true, "Sí"]])
	_b(b, "Prueba de FPS (60 s)", func(): accion.emit("fps", null), 240, 44)

func _ajuste(v: Node, t: String, k: String, l: Array) -> void:
	var h := Tema.fila(v, 6)
	var e := Tema.texto(h, t, 16, Color(1, 1, 1, 0.75))
	e.custom_minimum_size.x = 104
	e.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	for q in l:
		_b(h, q[1], func(): Partida.ajustar(k, q[0]); _repintar(), 84, 40, Partida.ajustes[k] == q[0]).add_theme_font_size_override("font_size", 15)

func _repintar() -> void:
	# conserva por dónde iba el desplazamiento
	var s := _raiz.find_children("*", "ScrollContainer", true, false).map(func(x): return x.scroll_vertical)
	_construir()
	await get_tree().process_frame
	var n := _raiz.find_children("*", "ScrollContainer", true, false)
	for k in mini(s.size(), n.size()):
		n[k].scroll_vertical = s[k]

func _barra(v: Node, t: String, k: String, a: float, b: float) -> void:
	var h := Tema.fila(v, 6)
	Tema.texto(h, t, 16, Color(1, 1, 1, 0.75)).custom_minimum_size.x = 104
	var s := HSlider.new()
	s.min_value = a
	s.max_value = b
	s.step = 0.05
	s.value = Partida.ajustes[k]
	s.custom_minimum_size = Vector2(264, 40)
	s.value_changed.connect(func(x): Partida.ajustar(k, float(x)))
	h.add_child(s)

# ---------------------------------------------------------------- multijugador
func _en_red() -> void:
	var v := _marco("Multijugador por wifi")
	if red.activa():
		Tema.texto(v, ("Partida creada. Dirección: " + red.mi_ip()) if red.soy_anfitrion() else "Dentro de la partida", 20, Tema.CIAN)
		for n in red.nombres():
			Tema.texto(v, "•  " + n, 19)
		Tema.hueco(v)
		if red.soy_anfitrion():
			Tema.texto(v, "Para correr juntos: Carreras → elige una → EMPEZAR. Saldrá en todos los móviles.", 16, Color(1, 1, 1, 0.7), true)
		else:
			Tema.texto(v, "La carrera la lanza quien ha creado la partida.", 16, Color(1, 1, 1, 0.7), true)
		var h := Tema.fila(v)
		_b(h, "SEGUIR", cerrar, 220, 54, true)
		_b(h, "Salir de la partida", func(): red.salir(); _construir(), 220, 54)
		return
	Tema.texto(v, "Todos en la misma wifi (o en la zona wifi que comparta uno de los móviles). No hace falta internet.", 16, Color(1, 1, 1, 0.7), true)
	var h := Tema.fila(v, 12)
	_b(h, "Crear partida", func(): red.crear(); _construir(), 220, 56, true)
	_b(h, "Buscando…" if red.buscando else "Buscar partidas", func(): red.buscar(); _construir(), 220, 56)
	var l := Tema.desliza(v)
	for ip in red.halladas:
		_b(l, "%s  ·  %s" % [red.halladas[ip], ip], func(): red.unirse(ip); _construir(), 460, 50)
	if red.estado != "":
		Tema.texto(l, red.estado, 17, Tema.CIAN)
	var m := Tema.fila(v)
	var e := LineEdit.new()
	e.placeholder_text = "O escribe la dirección, p. ej. 192.168.1.34"
	e.custom_minimum_size = Vector2(430, 48)
	m.add_child(e)
	_b(m, "Entrar", func(): if e.text.strip_edges() != "": red.unirse(e.text.strip_edges()); _construir(), 120, 48)

func refrescar_red() -> void:
	if visible and pagina == "red":
		_construir()

# ---------------------------------------------------------------- resultado
func _resultado() -> void:
	var c := CenterContainer.new()
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_raiz.add_child(c)
	var v := Tema.columna(Tema.panel(c), 10)
	v.custom_minimum_size.x = 560
	var t := "¡GANASTE!" if _res["puesto"] == 1 and _res["de"] > 1 else "%dº de %d" % [_res["puesto"], _res["de"]] if _res["modo"] == "carrera" and _res["de"] > 1 else "¡Terminada!"
	for q in [[t, 44, Tema.AMBAR], [_res["nombre"], 18, Color(1, 1, 1, 0.7)], ["%d puntos" % _res["puntos"] if _res["modo"] == "derrape" else "Tiempo  " + Carrera.hora(_res["tiempo"]), 26, Color.WHITE],
			["Nueva mejor marca" if _res["record"] else "", 18, Tema.CIAN], ["Premio  +" + Partida.euros(_res["premio"]), 24, Color(0.45, 1.0, 0.55)]]:
		if q[0] != "":
			Tema.texto(v, q[0], q[1], q[2]).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	if _res.has("historia"):
		Tema.texto(v, _res["historia"]["texto"], 19, Tema.AMBAR if _res["historia"]["bien"] else Color(1.0, 0.45, 0.4), true).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var h := Tema.fila(v, 10)
	_b(h, "Repetir", func(): accion.emit("reiniciar", null), 170, 54)
	_b(h, "Historia" if str(_res.get("id", "")).begins_with("h_") else "Otra carrera", func(): accion.emit("abandonar", null); _ir("historia" if str(_res.get("id", "")).begins_with("h_") else "carreras"), 180, 54)
	_b(h, "SEGUIR", func(): accion.emit("abandonar", null), 180, 54, true)
