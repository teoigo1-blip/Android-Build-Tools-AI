extends Node
# Progreso y ajustes del jugador (autoload). Todo se guarda en user://partida.json.
signal dinero_cambiado(total: int, cambio: int, motivo: String)
signal ajustes_cambiados

const RUTA := "user://partida.json"
const INICIAL := 12000
const AJUSTES := {"control": "flechas", "sensibilidad": 1.0, "autogas": false, "ayuda": 1, "bordillos": true, "vibracion": true, "voz": true,
	"vol_motor": 0.8, "vol_efectos": 0.9, "vol_musica": 0.55, "pista": 0, "trafico": 1, "peatones": true, "policia": true, "semaforos": true,
	"clima": "auto", "calidad": "auto", "ver_fps": true, "todo_gratis": false, "danos": true}
const MAX_CARRERAS := 20

var ruta := RUTA
var dinero := INICIAL
var rep := 0
var comprados := {}              # id -> true
var ajustes := AJUSTES.duplicate()
var marcas := {}                 # id de carrera -> mejor tiempo
var carreras: Array = []         # carreras creadas por el jugador
var victorias := 0
var nombre := ""
var nueva := true                # todavía no se ha guardado nunca

func _ready() -> void:
	cargar()

func cargar() -> void:
	nueva = true
	dinero = INICIAL
	rep = 0
	victorias = 0
	comprados = {}
	marcas = {}
	carreras = []
	ajustes = AJUSTES.duplicate()
	nombre = "Piloto %d" % (100 + randi() % 900)
	if not FileAccess.file_exists(ruta):
		return
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(ruta))
	if not d is Dictionary:
		return
	nueva = false
	dinero = maxi(0, int(_num(d, "dinero", INICIAL)))
	rep = maxi(0, int(_num(d, "rep", 0)))
	victorias = maxi(0, int(_num(d, "victorias", 0)))
	if d.get("nombre") is String:
		nombre = (d["nombre"] as String).left(16)
	if d.get("comprados") is Array:
		for x in d["comprados"]:
			comprados[str(x)] = true
	if d.get("marcas") is Dictionary:
		for k in d["marcas"]:
			if d["marcas"][k] is float:
				marcas[k] = d["marcas"][k]
	if d.get("carreras") is Array:
		for c in d["carreras"]:
			if c is Dictionary and c.get("puntos") is Array and c["puntos"].size() >= 2:
				carreras.append(c)
	if d.get("ajustes") is Dictionary:
		for k in AJUSTES:
			var v: Variant = d["ajustes"].get(k)
			if v == null:
				continue
			if AJUSTES[k] is int and v is float:
				v = int(v)
			if typeof(v) == typeof(AJUSTES[k]):
				ajustes[k] = v

static func _num(d: Dictionary, k: String, x: float) -> float:
	return d[k] if d.get(k) is float else x

func guardar() -> void:
	var f := FileAccess.open(ruta, FileAccess.WRITE)
	if f == null:
		return
	nueva = false
	f.store_string(JSON.stringify({"dinero": dinero, "rep": rep, "victorias": victorias, "nombre": nombre, "comprados": comprados.keys(), "marcas": marcas, "carreras": carreras, "ajustes": ajustes}))

func ajustar(k: String, v: Variant) -> void:
	ajustes[k] = v
	guardar()
	ajustes_cambiados.emit()

func ganar(n: int, motivo: String, puntos := 0) -> void:
	dinero = maxi(0, dinero + n)
	rep += puntos
	guardar()
	dinero_cambiado.emit(dinero, n, motivo)

func puede(precio: int) -> bool:
	return ajustes["todo_gratis"] or dinero >= precio

func pagar(precio: int, motivo: String) -> bool:
	if ajustes["todo_gratis"]:
		return true
	if dinero < precio:
		return false
	ganar(-precio, motivo)
	return true

func tiene(id: String) -> bool:
	return ajustes["todo_gratis"] or comprados.has(id)

func nivel() -> int:
	return 1 + int(sqrt(rep / 120.0))

func apuntar_marca(id: String, t: float) -> bool:
	if marcas.has(id) and marcas[id] <= t:
		return false
	marcas[id] = t
	guardar()
	return true

func guardar_carrera(c: Dictionary) -> void:
	for k in carreras.size():
		if carreras[k].get("id") == c["id"]:
			carreras[k] = c
			guardar()
			return
	carreras.push_front(c)
	if carreras.size() > MAX_CARRERAS:
		carreras.resize(MAX_CARRERAS)
	guardar()

static func euros(n: int) -> String:
	var s := str(absi(n))
	var r := ""
	while s.length() > 3:
		r = "." + s.right(3) + r
		s = s.left(-3)
	return ("-" if n < 0 else "") + s + r + " €"
