class_name MapaUi
extends CanvasLayer
# Destinos de GPS y descarga de zonas.
signal cerrado
signal destino(nombre: String, x: float, z: float)
signal quitar(id: String)
signal cercano(tipo: String)

var almacen: Almacen
var descargas: Descargas
var fijos: Array = []            # [nombre, x, z]
var _raiz: PanelContainer
var _barras := {}
var _confirma := ""

func preparar(a: Almacen, d: Descargas) -> void:
	almacen = a
	descargas = d
	layer = 5
	visible = false
	d.progreso.connect(func(id, p):
		if _barras.has(id):
			_barras[id].text = "%d %%" % int(p * 100))
	d.terminada.connect(func(_i, _e):
		if visible:
			_construir())

func abrir() -> void:
	visible = true
	_construir()

func cerrar() -> void:
	visible = false
	cerrado.emit()

func _construir() -> void:
	if _raiz:
		_raiz.queue_free()
	_barras = {}
	_raiz = PanelContainer.new()
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.02, 0.025, 0.05, 0.92)
	s.set_corner_radius_all(14)
	s.set_content_margin_all(14)
	_raiz.add_theme_stylebox_override("panel", s)
	_raiz.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	_raiz.offset_left = 60
	_raiz.offset_right = -60
	_raiz.offset_top = 14
	_raiz.offset_bottom = -14
	add_child(_raiz)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 24)
	_raiz.add_child(h)
	var izq := VBoxContainer.new()
	izq.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(izq)
	_titulo(izq, "Destino del GPS")
	var sc := ScrollContainer.new()
	sc.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	izq.add_child(sc)
	var g := GridContainer.new()
	g.columns = 3
	g.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	sc.add_child(g)
	for q in [["Taller cercano", "t"], ["Concesionario cercano", "c"], ["Gasolinera cercana", "g"]]:
		_boton(g, q[0], func(): cerrar(); cercano.emit(q[1])).modulate = Tema.AMBAR
	for f in fijos:
		_boton(g, f[0], func(): destino.emit(f[0], f[1], f[2]); cerrar())
	for l in almacen.info["lugares"]:
		if almacen.instaladas.has(l[1]) and l[0] != "Málaga":
			_boton(g, (l[0] as String).left(20), func(): destino.emit(l[0], float(l[2]), float(l[3])); cerrar())
	var pie := HBoxContainer.new()
	izq.add_child(pie)
	_boton(pie, "Apagar GPS", func(): destino.emit("", 0, 0); cerrar())
	_boton(pie, "Cerrar", cerrar)
	var der := VBoxContainer.new()
	der.custom_minimum_size.x = 470
	der.add_theme_constant_override("separation", 6)
	h.add_child(der)
	_titulo(der, "Zonas de la provincia")
	for z in almacen.info["zonas"]:
		var f := HBoxContainer.new()
		der.add_child(f)
		var t := Label.new()
		t.text = "%s\n%d MB" % [z["nombre"], ceili(z["bytes"] / 1048576.0)]
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		f.add_child(t)
		var id: String = z["id"]
		if id == "capital":
			_boton(f, "Incluida", func(): pass).disabled = true
		elif almacen.instaladas.has(id):
			_boton(f, "¿Seguro?" if _confirma == id else "Borrar", func():
				if _confirma == id:
					_confirma = ""
					quitar.emit(id)
				else:
					_confirma = id
				_construir())
		elif descargas.activa == id:
			_barras[id] = _boton(f, "0 %", func(): descargas.cancelar())
		else:
			_boton(f, "Descargar", func(): descargas.pedir(id); _construir()).disabled = descargas.activa != ""
	var n := Label.new()
	n.text = "Se guardan en el teléfono y funcionan sin conexión."
	n.add_theme_font_size_override("font_size", 13)
	n.modulate.a = 0.6
	der.add_child(n)

func _titulo(v: Container, t: String) -> void:
	var l := Label.new()
	l.text = t
	l.add_theme_font_size_override("font_size", 20)
	v.add_child(l)

func _boton(v: Container, t: String, f: Callable) -> Button:
	var b := Button.new()
	b.text = t
	b.custom_minimum_size = Vector2(150, 46)
	b.pressed.connect(f)
	v.add_child(b)
	return b
