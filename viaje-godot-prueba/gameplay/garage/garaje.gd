class_name Garaje
extends CanvasLayer
# Selección de coche, tuning y mejoras. Guarda en user://garaje.json un perfil por coche.
signal cerrado
signal probar_fps
signal aviso(texto: String)

const RUTA := "user://garaje.json"
const VERSION := 2
const PINTURAS := ["#a30a0a", "#e8590c", "#e0b00a", "#1c8a3a", "#0a4fc4", "#5a1fb0", "#c9ccd2", "#101014", "#f2f2f0"]
const NEONES := ["", "#19a8ff", "#ff1f8f", "#8b2bff", "#22ff77", "#ff5a14", "#ffffff"]
const LLANTAS := ["#9095a0", "#17171a", "#c59b3a", "#e8e8ea"]
const VINILOS := ["Sin vinilo", "Franjas", "Lateral", "Dos tonos", "Cuña", "Garras", "Llamas", "Rayo", "Esquirlas", "Ola"]
const ALERONES := {"": "Sin alerón", "labio": "Labio", "alto": "Alto", "gt": "GT carbono"}
const ARQ := {"jdm": "JDM", "muscle": "Muscle", "euro": "Euro", "super": "Superdeportivo", "importado": "Importado"}

var coche: CocheArcade
var visual: CocheVisual
var catalogo := CatalogoCoches.new()
var ruta_guardado := RUTA
var actual := ""
var perfiles := {}               # id -> aspecto + mejoras
var _raiz: PanelContainer
var _pestana := 0

func preparar(c: CocheArcade, v: CocheVisual) -> void:
	coche = c
	visual = v
	layer = 5
	catalogo.cargar()
	cargar()
	visible = false
	if not poner(actual, false):
		poner(catalogo.fichas[0]["id"], false)

static func perfil_de(ficha: Dictionary) -> Dictionary:
	var p: Dictionary = ficha["aspecto"].duplicate()
	p.merge({"motor": 0, "agarre": 0, "nitro": 0})
	return p

func datos() -> Dictionary:
	return perfiles[actual]

func cargar() -> void:
	perfiles = {}
	actual = catalogo.fichas[0]["id"]
	if not FileAccess.file_exists(ruta_guardado):
		return
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(ruta_guardado))
	if not d is Dictionary:
		return
	if d.get("version") == 1 or (d.has("pintura") and not d.has("perfiles")):
		# partida de la versión anterior: un solo coche; se conserva su aspecto en el Kaze RS
		var viejo: Dictionary = d.duplicate()
		viejo["aleron"] = "alto" if d.get("aleron", true) else ""
		d = {"actual": "kaze_rs", "perfiles": {"kaze_rs": viejo}}
	if d.get("perfiles") is Dictionary:
		for id in d["perfiles"]:
			var k := catalogo.indice(id)
			if catalogo.fichas[k]["id"] == id and d["perfiles"][id] is Dictionary:
				perfiles[id] = _sanear(d["perfiles"][id], catalogo.fichas[k])
	if d.get("actual") is String and catalogo.fichas[catalogo.indice(d["actual"])]["id"] == d["actual"]:
		actual = d["actual"]

static func _sanear(p: Dictionary, ficha: Dictionary) -> Dictionary:
	var a := CatalogoCoches.validar({"id": "x", "modelo": "x", "aspecto": p})["aspecto"] as Dictionary
	for k in a:
		if not p.has(k):
			a[k] = ficha["aspecto"][k]
	if not ALERONES.has(a["aleron"]):
		a["aleron"] = ""
	for k in ["motor", "agarre", "nitro"]:
		var x: Variant = p.get(k, 0)
		a[k] = clampi(int(x), 0, 3) if (x is float or x is int) else 0
	return a

func guardar() -> bool:
	var f := FileAccess.open(ruta_guardado, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify({"version": VERSION, "actual": actual, "perfiles": perfiles}, " "))
	return true

func poner(id: String, guarda := true) -> bool:
	var ficha: Dictionary = catalogo.fichas[catalogo.indice(id)]
	if not visual.poner(ficha):
		aviso.emit("No se ha podido cargar " + ficha["nombre"])
		return false
	actual = ficha["id"]
	if not perfiles.has(actual):
		perfiles[actual] = perfil_de(ficha)
	coche.poner_ficha(ficha["stats"])
	aplicar(guarda)
	return true

func aplicar(guarda := true) -> void:
	var d := datos()
	coche.mejora_motor = d["motor"] / 3.0
	coche.mejora_agarre = d["agarre"] / 3.0
	coche.mejora_nitro = d["nitro"] / 3.0
	visual.aplicar(d)
	Eventos.tuning_cambiado.emit(d)
	if guarda:
		guardar()

func abrir() -> void:
	visible = true
	_construir()

func cerrar() -> void:
	visible = false
	cerrado.emit()

func _poner(k: String, v: Variant) -> void:
	datos()[k] = v
	if k == "vinilo_color":
		datos()["vinilo_color2"] = ""      # el segundo tono vuelve a salir del color elegido
	aplicar()
	_construir()

func _cambiar(paso: int) -> void:
	var n := catalogo.fichas.size()
	poner(catalogo.fichas[posmod(catalogo.indice(actual) + paso, n)]["id"])
	_construir()

func importar() -> void:
	if not DisplayServer.has_feature(DisplayServer.FEATURE_NATIVE_DIALOG_FILE):
		aviso.emit("Este sistema no ofrece selector de archivos")
		return
	DisplayServer.file_dialog_show("Elige un coche .glb", "", "", false, DisplayServer.FILE_DIALOG_MODE_OPEN_FILE, PackedStringArray(["*.glb;Modelo 3D;model/gltf-binary,application/octet-stream"]), _elegido)

func _elegido(ok: bool, rutas: PackedStringArray, _filtro: int) -> void:
	if not ok or rutas.is_empty():
		return
	var nombre := rutas[0].uri_decode().get_file().get_basename().get_slice(":", 1) if rutas[0].contains(":") else rutas[0].get_file().get_basename()
	var e := catalogo.importar(rutas[0], nombre.get_file() if nombre != "" else "Mi coche")
	if e != "":
		aviso.emit(e)
		return
	poner(catalogo.fichas[-1]["id"])
	_construir.call_deferred()

func _construir() -> void:
	if _raiz:
		_raiz.queue_free()
	_raiz = PanelContainer.new()
	var s := StyleBoxFlat.new()
	s.bg_color = Color(0.02, 0.025, 0.05, 0.88)
	s.set_corner_radius_all(14)
	s.set_content_margin_all(14)
	_raiz.add_theme_stylebox_override("panel", s)
	_raiz.set_anchors_and_offsets_preset(Control.PRESET_RIGHT_WIDE)
	_raiz.offset_left = -510
	_raiz.offset_right = -20
	_raiz.offset_top = 14
	_raiz.offset_bottom = -14
	add_child(_raiz)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 9)
	_raiz.add_child(v)
	var ficha: Dictionary = catalogo.fichas[catalogo.indice(actual)]
	var h := HBoxContainer.new()
	v.add_child(h)
	_boton(h, "◀", _cambiar.bind(-1)).custom_minimum_size.x = 56
	var t := Label.new()
	t.text = "%s\n%s · %d de %d" % [ficha["nombre"], ARQ.get(ficha["arquetipo"], ficha["arquetipo"]), catalogo.indice(actual) + 1, catalogo.fichas.size()]
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(t)
	_boton(h, "▶", _cambiar.bind(1)).custom_minimum_size.x = 56
	h = HBoxContainer.new()
	h.add_theme_constant_override("separation", 7)
	v.add_child(h)
	for k in 3:
		var b := _boton(h, ["Coche", "Aspecto", "Mejoras"][k], func(): _pestana = k; _construir())
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.modulate = Color(1, 0.75, 0.3) if _pestana == k else Color.WHITE
	var d := datos()
	match _pestana:
		0:
			var e: Dictionary = ficha["stats"]
			for q in [["Motor", (e["motor"] - 0.6) / 0.9], ["Velocidad", (e["vmax"] - 170.0) / 110.0], ["Agarre", (e["agarre"] - 0.7) / 0.6], ["Derrape", (e["derrape"] - 0.7) / 0.7]]:
				h = _fila(v, q[0])
				var p := ProgressBar.new()
				p.value = clampf(q[1], 0.03, 1.0) * 100.0
				p.show_percentage = false
				p.custom_minimum_size = Vector2(330, 18)
				p.size_flags_vertical = Control.SIZE_SHRINK_CENTER
				h.add_child(p)
			h = HBoxContainer.new()
			h.add_theme_constant_override("separation", 7)
			v.add_child(h)
			_boton(h, "Importar .glb", importar)
			if ficha["arquetipo"] == "importado":
				_boton(h, "Girar 180°", func(): ficha["girado"] = not ficha.get("girado", false); catalogo.guardar(); poner(actual))
				_boton(h, "Borrar", func(): var id := actual; _cambiar(-1); catalogo.borrar(id); perfiles.erase(id); guardar(); _construir())
		1:
			_colores(v, "Pintura", "pintura", PINTURAS)
			_colores(v, "Vinilo", "vinilo_color", PINTURAS)
			_colores(v, "Neón", "neon", NEONES)
			_colores(v, "Llantas", "llantas", LLANTAS)
			h = HBoxContainer.new()
			h.add_theme_constant_override("separation", 7)
			v.add_child(h)
			_boton(h, VINILOS[d["vinilo"]], func(): _poner("vinilo", (int(d["vinilo"]) + 1) % VINILOS.size()))
			_boton(h, ALERONES[d["aleron"]], func(): _poner("aleron", ALERONES.keys()[(ALERONES.keys().find(d["aleron"]) + 1) % ALERONES.size()]))
			_boton(h, "Metalizado" if d["acabado"] == "metalizado" else "Sólido", func(): _poner("acabado", "solido" if d["acabado"] == "metalizado" else "metalizado"))
		2:
			for k in [["Motor", "motor"], ["Agarre", "agarre"], ["Nitro", "nitro"]]:
				h = _fila(v, k[0])
				for n in 4:
					var b := _boton(h, str(n), _poner.bind(k[1], n))
					b.custom_minimum_size.x = 62
					b.modulate = Color(1.0, 0.75, 0.3) if d[k[1]] == n else Color.WHITE
	var hueco := Control.new()
	hueco.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(hueco)
	h = HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	v.add_child(h)
	_boton(h, "Prueba de FPS (60 s)", func(): cerrar(); probar_fps.emit())
	_boton(h, "Cerrar", cerrar).size_flags_horizontal = Control.SIZE_EXPAND_FILL

func _fila(v: VBoxContainer, t: String) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 7)
	var l := Label.new()
	l.text = t
	l.custom_minimum_size.x = 82
	h.add_child(l)
	v.add_child(h)
	return h

func _boton(h: Container, t: String, f: Callable) -> Button:
	var b := Button.new()
	b.text = t
	b.custom_minimum_size = Vector2(120, 46)
	b.pressed.connect(f)
	h.add_child(b)
	return b

func _colores(v: VBoxContainer, t: String, k: String, l: Array) -> void:
	var h := _fila(v, t)
	for c in l:
		var b := Button.new()
		b.custom_minimum_size = Vector2(36, 44)
		b.text = "–" if c == "" else ""
		for e in ["normal", "hover", "pressed"]:
			var s := StyleBoxFlat.new()
			s.bg_color = Color(c) if c != "" else Color(0.12, 0.12, 0.14)
			s.set_corner_radius_all(8)
			s.set_border_width_all(3 if datos()[k] == c else 1)
			s.border_color = Color(1, 0.75, 0.3) if datos()[k] == c else Color(1, 1, 1, 0.15)
			b.add_theme_stylebox_override(e, s)
		b.pressed.connect(_poner.bind(k, c))
		h.add_child(b)
