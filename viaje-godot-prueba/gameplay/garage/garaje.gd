class_name Garaje
extends CanvasLayer
# Tuning visual y mejoras con guardado en JSON (user://garaje.json).
signal cerrado
signal probar_fps

const RUTA := "user://garaje.json"
const VERSION := 1
const PINTURAS := ["#a30a0a", "#e8590c", "#e0b00a", "#1c8a3a", "#0a4fc4", "#5a1fb0", "#c9ccd2", "#101014", "#f2f2f0"]
const NEONES := ["", "#19a8ff", "#ff1f8f", "#8b2bff", "#22ff77", "#ff5a14", "#ffffff"]
const LLANTAS := ["#9095a0", "#17171a", "#c59b3a", "#e8e8ea"]

var coche: CocheArcade
var datos := inicial()
var _raiz: PanelContainer
var ruta_guardado := RUTA

static func inicial() -> Dictionary:
	return {"version": VERSION, "pintura": PINTURAS[0], "acabado": "metalizado", "neon": NEONES[1], "llantas": LLANTAS[0], "aleron": true, "motor": 0, "agarre": 0, "nitro": 0}

func preparar(c: CocheArcade) -> void:
	coche = c
	layer = 5
	cargar()
	visible = false

func cargar() -> void:
	if FileAccess.file_exists(ruta_guardado):
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(ruta_guardado))
		if d is Dictionary:
			# solo se aceptan claves conocidas y del tipo esperado: un archivo viejo o dañado no rompe el coche
			var base := inicial()
			for k in base:
				if d.has(k) and (typeof(d[k]) == typeof(base[k]) or (base[k] is int and d[k] is float)):
					base[k] = int(d[k]) if base[k] is int else d[k]
			for k in ["motor", "agarre", "nitro"]:
				base[k] = clampi(base[k], 0, 3)
			for k in ["pintura", "llantas"]:
				if not Color.html_is_valid(base[k]):
					base[k] = inicial()[k]
			if base["neon"] != "" and not Color.html_is_valid(base["neon"]):
				base["neon"] = ""
			base["version"] = VERSION
			datos = base
	aplicar(false)

func guardar() -> bool:
	var f := FileAccess.open(ruta_guardado, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(datos, "  "))
	return true

func aplicar(guarda := true) -> void:
	coche.mejora_motor = datos["motor"] / 3.0
	coche.mejora_agarre = datos["agarre"] / 3.0
	coche.mejora_nitro = datos["nitro"] / 3.0
	Eventos.tuning_cambiado.emit(datos)
	if guarda:
		guardar()

func abrir() -> void:
	visible = true
	_construir()

func cerrar() -> void:
	visible = false
	cerrado.emit()

func _poner(k: String, v: Variant) -> void:
	datos[k] = v
	aplicar()
	_construir()

func _construir() -> void:
	if _raiz:
		_raiz.queue_free()
	_raiz = PanelContainer.new()
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.02, 0.025, 0.05, 0.86)
	s.set_corner_radius_all(14)
	s.set_content_margin_all(14)
	_raiz.add_theme_stylebox_override("panel", s)
	_raiz.set_anchors_and_offsets_preset(Control.PRESET_RIGHT_WIDE)
	_raiz.offset_left = -500
	_raiz.offset_right = -20
	_raiz.offset_top = 14
	_raiz.offset_bottom = -14
	add_child(_raiz)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 9)
	_raiz.add_child(v)
	_colores(v, "Pintura", "pintura", PINTURAS)
	_colores(v, "Neón", "neon", NEONES)
	_colores(v, "Llantas", "llantas", LLANTAS)
	var h := _fila(v, "Estilo")
	_boton(h, "Metalizado" if datos["acabado"] == "metalizado" else "Sólido", func(): _poner("acabado", "solido" if datos["acabado"] == "metalizado" else "metalizado"))
	_boton(h, "Alerón: sí" if datos["aleron"] else "Alerón: no", func(): _poner("aleron", not datos["aleron"]))
	for k in [["Motor", "motor"], ["Agarre", "agarre"], ["Nitro", "nitro"]]:
		h = _fila(v, k[0])
		for n in 4:
			var b := _boton(h, str(n), _poner.bind(k[1], n))
			b.custom_minimum_size.x = 62
			b.modulate = Color(1.0, 0.75, 0.3) if datos[k[1]] == n else Color.WHITE
	h = HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	v.add_child(h)
	_boton(h, "Prueba de FPS (60 s)", func(): cerrar(); probar_fps.emit())
	_boton(h, "Cerrar", cerrar)

func _fila(v: VBoxContainer, t: String) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 7)
	var l := Label.new()
	l.text = t
	l.custom_minimum_size.x = 78
	h.add_child(l)
	v.add_child(h)
	return h

func _boton(h: Container, t: String, f: Callable) -> Button:
	var b := Button.new()
	b.text = t
	b.custom_minimum_size = Vector2(120, 44)
	b.pressed.connect(f)
	h.add_child(b)
	return b

func _colores(v: VBoxContainer, t: String, k: String, l: Array) -> void:
	var h := _fila(v, t)
	for c in l:
		var b := Button.new()
		b.custom_minimum_size = Vector2(37, 44)
		b.text = "–" if c == "" else ""
		for e in ["normal", "hover", "pressed"]:
			var s := StyleBoxFlat.new()
			s.bg_color = Color(c) if c != "" else Color(0.12, 0.12, 0.14)
			s.set_corner_radius_all(8)
			s.set_border_width_all(3 if datos[k] == c else 0)
			s.border_color = Color(1, 0.75, 0.3)
			b.add_theme_stylebox_override(e, s)
		b.pressed.connect(_poner.bind(k, c))
		h.add_child(b)
