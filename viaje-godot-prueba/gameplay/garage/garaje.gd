class_name Garaje
extends CanvasLayer
# Selección de coche, tuning y mejoras. Guarda en user://garaje.json un perfil por coche.
signal cerrado
signal comprado
signal llevar(tipo: String, ya: bool)
signal aviso(texto: String)

const RUTA := "user://garaje.json"
const VERSION := 2
const PINTURAS := ["#a30a0a", "#e8590c", "#e0b00a", "#1c8a3a", "#0a4fc4", "#5a1fb0", "#c9ccd2", "#101014", "#f2f2f0"]
const NEONES := ["", "#19a8ff", "#ff1f8f", "#8b2bff", "#22ff77", "#ff5a14", "#ffffff"]
const LLANTAS := ["#9095a0", "#17171a", "#c59b3a", "#e8e8ea"]
const VINILOS := ["Sin vinilo", "Franjas", "Lateral", "Dos tonos", "Cuña", "Garras", "Llamas", "Rayo", "Esquirlas", "Ola"]
const ALERONES := {"": "Sin alerón", "labio": "Labio", "alto": "Alto", "gt": "GT carbono"}
const LUNAS := {"": "Oscuras", "espejo": "Espejo", "azul": "Azules", "ambar": "Ámbar", "violeta": "Violeta"}
const ALTURAS := ["De serie", "Baja", "Muy baja", "Al suelo"]
const ESCAPES := ["De serie", "Doble", "Central", "Cañón"]
const FAROS := ["", "#ffe08a", "#8ac6ff", "#c8a0ff", "#9dffb0"]
const PINZAS := ["", "#c01010", "#e8a800", "#0a4fc4", "#1c8a3a", "#f2f2f0"]
const COSTES := {"lunas": 180, "altura": 300, "escape": 400, "matricula": 60, "faros": 150, "pinzas": 120, "pintura": 200, "acabado": 80, "vinilo": 150, "vinilo_color": 60, "neon": 250, "llantas": 220, "aleron": 350}
const MEJORAS := {"motor": [1200, 3000, 7500], "agarre": [900, 2200, 5500], "nitro": [800, 1800, 4500]}
const ARQ := {"jdm": "JDM", "muscle": "Muscle", "euro": "Euro", "super": "Superdeportivo", "importado": "Importado"}

var coche: CocheArcade
var visual: CocheVisual
var catalogo := CatalogoCoches.new()
var ruta_guardado := RUTA
var actual := ""
var perfiles := {}               # id -> aspecto + mejoras
var _raiz: PanelContainer
var _pestana := 0
var modo := "mis"
var _probando := ""            # coche en exposición, aún sin comprar
var _venta: Array = []
var _original := {}
var _titulo := ""

func preparar(c: CocheArcade, v: CocheVisual) -> void:
	coche = c
	visual = v
	layer = 5
	catalogo.cargar()
	cargar()
	visible = false
	if not poner(actual, false):
		poner(catalogo.fichas[0]["id"], false)
	if Partida.comprados.is_empty():
		Partida.comprados[actual] = true      # el coche que ya llevaba el jugador es suyo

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

# "mis": tus coches · "taller": aspecto, mejoras y chapa · "tienda": coches a la venta
func abrir(que := "mis", sitio := {}) -> void:
	modo = que
	visible = true
	_pestana = 0
	_probando = ""
	_original = datos().duplicate()
	_titulo = sitio.get("calle", "")
	if modo == "tienda":
		# cada concesionario tiene lo suyo, siempre lo mismo
		var arqs := [["jdm"], ["euro", "super"], ["jdm", "muscle"], ["super", "muscle"], ["jdm", "euro"]][int(sitio.get("n", 0)) % 5] as Array
		_venta = catalogo.fichas.filter(func(f): return arqs.has(f["arquetipo"]))
		_venta.sort_custom(func(a, b): return precio(a) < precio(b))
		_ver(_venta[0]["id"])
	_construir()

func cerrar() -> void:
	if modo == "taller" and coste() > 0:
		_deshacer()
	if _probando != "":
		_probando = ""
		poner(actual, false)
	visible = false
	cerrado.emit()

static func precio(f: Dictionary) -> int:
	if f.has("precio"):
		return int(f["precio"])
	var s: Dictionary = f["stats"]
	var n := clampf((s["vmax"] - 188.0) / 80.0 * 0.5 + (s["motor"] - 0.76) / 0.66 * 0.5, 0.0, 1.0)
	return int((3500.0 + 62000.0 * pow(n, 2.1)) / 500.0) * 500

func mios() -> Array:
	return catalogo.fichas.filter(func(f): return f["arquetipo"] == "importado" or f["id"] == actual or Partida.tiene(f["id"]))

# Enseña un coche sin comprarlo.
func _ver(id: String) -> void:
	var f: Dictionary = catalogo.fichas[catalogo.indice(id)]
	if visual.poner(f):
		_probando = id
		visual.aplicar(perfiles[id] if perfiles.has(id) and Partida.tiene(id) else f["aspecto"])

func _comprar() -> void:
	var f: Dictionary = catalogo.fichas[catalogo.indice(_probando)]
	if not Partida.pagar(precio(f), f["nombre"]):
		aviso.emit("Te faltan " + Partida.euros(precio(f) - Partida.dinero))
		return
	Partida.comprados[f["id"]] = true
	Partida.guardar()
	perfiles.erase(f["id"])
	var id: String = f["id"]
	_probando = ""
	poner(id)
	aviso.emit("¡%s es tuyo!" % f["nombre"])
	comprado.emit()
	_construir()

# Lo que cuesta lo cambiado en el taller desde que se entró.
func coste() -> int:
	var t := 0
	var d := datos()
	for k in COSTES:
		if d[k] != _original[k]:
			t += COSTES[k]
	for k in MEJORAS:
		for n in range(int(_original[k]), int(d[k])):
			t += MEJORAS[k][n]
	return t

func _pagar_taller() -> void:
	if not Partida.pagar(coste(), "Taller"):
		aviso.emit("Te faltan " + Partida.euros(coste() - Partida.dinero))
		return
	_original = datos().duplicate()
	guardar()
	comprado.emit()
	_construir()

func _deshacer() -> void:
	perfiles[actual] = _original.duplicate()
	aplicar()

func _poner(k: String, v: Variant) -> void:
	datos()[k] = v
	if k == "vinilo_color":
		datos()["vinilo_color2"] = ""      # el segundo tono vuelve a salir del color elegido
	aplicar(false)
	_construir()

func _cambiar(paso: int) -> void:
	var l := _venta if modo == "tienda" else mios()
	var ahora := _probando if modo == "tienda" else actual
	var k := 0
	for q in l.size():
		if l[q]["id"] == ahora:
			k = q
	var id: String = l[posmod(k + paso, l.size())]["id"]
	if modo == "tienda":
		_ver(id)
	else:
		poner(id)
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
	var ficha: Dictionary = catalogo.fichas[catalogo.indice(_probando if modo == "tienda" and _probando != "" else actual)]
	var l := _venta if modo == "tienda" else mios()
	var puesto := 1
	for q in l.size():
		if l[q]["id"] == ficha["id"]:
			puesto = q + 1
	var h := HBoxContainer.new()
	v.add_child(h)
	if modo != "taller":
		_boton(h, "◀", _cambiar.bind(-1)).custom_minimum_size.x = 56
	var t := Label.new()
	t.text = "%s\n%s" % [ficha["nombre"], "Taller" + (" · " + _titulo if _titulo != "" else "") if modo == "taller" else "%s · %d de %d" % [ARQ.get(ficha["arquetipo"], ficha["arquetipo"]), puesto, l.size()]]
	t.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	t.clip_text = true
	h.add_child(t)
	if modo != "taller":
		_boton(h, "▶", _cambiar.bind(1)).custom_minimum_size.x = 56
	var c := Label.new()
	c.text = "Tienes " + Partida.euros(Partida.dinero)
	c.add_theme_color_override("font_color", Tema.AMBAR)
	c.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	v.add_child(c)
	if modo == "taller":
		h = HBoxContainer.new()
		h.add_theme_constant_override("separation", 7)
		v.add_child(h)
		for k in [1, 4, 2, 3]:
			var b := _boton(h, ["", "Aspecto", "Mejoras", "Chapa", "Detalles"][k], func(): _pestana = k; _construir())
			b.custom_minimum_size.x = 60
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b.modulate = Color(1, 0.75, 0.3) if maxi(_pestana, 1) == k else Color.WHITE
	else:
		_pestana = 0
	var d := datos()
	match maxi(_pestana, 1) if modo == "taller" else 0:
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
			if modo == "tienda":
				var suyo: bool = Partida.tiene(ficha["id"]) or ficha["id"] == actual
				var b := _boton(v, "Ya es tuyo" if suyo else "COMPRAR por " + Partida.euros(precio(ficha)), _comprar)
				b.custom_minimum_size.y = 60
				b.disabled = suyo
				b.modulate = Color(1, 0.8, 0.4) if Partida.puede(precio(ficha)) else Color(1, 1, 1, 0.55)
			else:
				var x := Label.new()
				x.text = "Para mejorarlo, ve a un taller. Para comprar otro, a un concesionario:"
				x.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
				x.modulate.a = 0.75
				v.add_child(x)
				h = HBoxContainer.new()
				h.add_theme_constant_override("separation", 7)
				v.add_child(h)
				for q in [["GPS al taller", "t"], ["GPS al concesionario", "c"]]:
					_boton(h, q[0], func(): cerrar(); llevar.emit(q[1], false)).size_flags_horizontal = Control.SIZE_EXPAND_FILL
				h = HBoxContainer.new()
				h.add_theme_constant_override("separation", 7)
				v.add_child(h)
				for q in [["Grúa al taller · 200 €", "t"], ["Taxi al conces. · 200 €", "c"]]:
					_boton(h, q[0], func(): cerrar(); llevar.emit(q[1], true)).size_flags_horizontal = Control.SIZE_EXPAND_FILL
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
		4:
			_colores(v, "Faros", "faros", FAROS)
			_colores(v, "Pinzas", "pinzas", PINZAS)
			for q in [["Suspens.", "altura", ALTURAS], ["Escape", "escape", ESCAPES]]:
				h = _fila(v, q[0])
				for n in 4:
					var b := _boton(h, q[2][n], _poner.bind(q[1], n))
					b.custom_minimum_size.x = 84
					b.add_theme_font_size_override("font_size", 14)
					b.modulate = Color(1.0, 0.75, 0.3) if d[q[1]] == n else Color.WHITE
			h = _fila(v, "Lunas")
			for k in LUNAS:
				var b := _boton(h, LUNAS[k], _poner.bind("lunas", k))
				b.custom_minimum_size.x = 66
				b.add_theme_font_size_override("font_size", 13)
				b.modulate = Color(1.0, 0.75, 0.3) if d["lunas"] == k else Color.WHITE
			h = _fila(v, "Matrícula")
			var t2 := LineEdit.new()
			t2.text = d["matricula"]
			t2.placeholder_text = "Tu texto (8 letras)"
			t2.max_length = 8
			t2.custom_minimum_size = Vector2(210, 46)
			h.add_child(t2)
			_boton(h, "Poner", func(): _poner("matricula", CatalogoCoches.matricula_limpia(t2.text)))
		2:
			for k in [["Motor", "motor"], ["Agarre", "agarre"], ["Nitro", "nitro"]]:
				h = _fila(v, k[0])
				for n in 4:
					var b := _boton(h, str(n), _poner.bind(k[1], n))
					b.custom_minimum_size.x = 62
					b.modulate = Color(1.0, 0.75, 0.3) if d[k[1]] == n else Color.WHITE
				var x := Label.new()
				x.text = Partida.euros(MEJORAS[k[1]][d[k[1]]]) if d[k[1]] < 3 else "Al máximo"
				x.modulate.a = 0.7
				h.add_child(x)
		3:
			var x := Label.new()
			x.text = "La chapa está perfecta." if visual.danio < 0.02 else "Daños: %d %%" % int(visual.danio * 100.0)
			v.add_child(x)
			if visual.danio >= 0.02:
				var p := int(visual.danio * 60.0) * 10 + 20
				_boton(v, "Reparar por " + Partida.euros(p), func():
					if Partida.pagar(p, "Reparación"):
						visual.reparar()
						comprado.emit()
					_construir())
	var hueco := Control.new()
	hueco.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(hueco)
	h = HBoxContainer.new()
	h.add_theme_constant_override("separation", 10)
	v.add_child(h)
	if modo == "taller" and coste() > 0:
		_boton(h, "Deshacer", func(): _deshacer(); _construir())
		var b := _boton(h, "PAGAR " + Partida.euros(coste()), _pagar_taller)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.modulate = Color(1, 0.8, 0.4)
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
