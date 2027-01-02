class_name Almacen
extends RefCounted
# Paquetes de mapa por zona (.mlg). Cada zona es un solo archivo con índice; las celdas se leen sueltas desde los hilos.
# La capital viaja en el APK; el resto se descarga y queda en caché en user://zonas.
const BASE := "res://datos/zonas/malaga_capital.mlg"
const CARPETA := "user://zonas/"
const LAT0 := 36.7180
const LON0 := -4.4215

var info: Dictionary                      # zonas.json
var instaladas := {}                      # id -> ruta
var fronteras := {}                       # id -> [x, y, z, dirección x, z, ancho, zona a la que pasa]
var _indice := {}                         # Vector2i -> [ruta, desplazamiento, tamaño]
var _grafos := {}                         # id -> [ruta, desplazamiento, tamaño]

func preparar() -> void:
	DirAccess.make_dir_recursive_absolute(CARPETA)
	info = JSON.parse_string(FileAccess.get_file_as_string("res://datos/zonas/zonas.json"))
	for z in info["zonas"]:
		var r := ruta(z["id"])
		if z["id"] == "capital" and (not FileAccess.file_exists(r) or _tam(r) != int(z["bytes"])):
			_copiar(BASE, r)          # fuera del APK se puede leer a saltos
		if FileAccess.file_exists(r):
			if _tam(r) == int(z["bytes"]):
				instalar(z["id"])
			else:
				DirAccess.remove_absolute(r)   # paquete de una versión anterior

static func ruta(id: String) -> String:
	return CARPETA + "malaga_%s.mlg" % id

static func _tam(r: String) -> int:
	var f := FileAccess.open(r, FileAccess.READ)
	return f.get_length() if f else -1

static func _copiar(de: String, a: String) -> void:
	var f := FileAccess.open(de, FileAccess.READ)
	var g := FileAccess.open(a, FileAccess.WRITE)
	if f == null or g == null:
		push_error("No se puede preparar el mapa base")
		return
	while f.get_position() < f.get_length():
		g.store_buffer(f.get_buffer(1 << 20))

func instalar(id: String) -> bool:
	var f := FileAccess.open(ruta(id), FileAccess.READ)
	if f == null or f.get_buffer(4).get_string_from_ascii() != "MLG3":
		return false
	var crudo := f.get_32()
	var tam := f.get_32()
	var d: Variant = JSON.parse_string(f.get_buffer(tam).decompress(crudo, FileAccess.COMPRESSION_DEFLATE).get_string_from_utf8())
	if not d is Dictionary:
		return false
	var base := 12 + tam
	var c: Array = d["celdas"]
	var nuevo := _indice.duplicate()       # copia: los hilos pueden estar leyendo el actual
	for k in range(0, c.size(), 4):
		nuevo[Vector2i(c[k], c[k + 1])] = [ruta(id), base + int(c[k + 2]), int(c[k + 3])]
	_indice = nuevo
	_grafos[id] = [ruta(id), base + int(d["grafo"][0]), int(d["grafo"][1])]
	fronteras[id] = d.get("fr", [])
	instaladas[id] = ruta(id)
	return true

func quitar(id: String) -> void:
	var nuevo := {}
	for c in _indice:
		if _indice[c][0] != ruta(id):
			nuevo[c] = _indice[c]
	_indice = nuevo
	_grafos.erase(id)
	fronteras.erase(id)
	instaladas.erase(id)
	DirAccess.remove_absolute(ruta(id))

func hay(c: Vector2i) -> bool:
	return _indice.has(c)

func celda(c: Vector2i) -> PackedByteArray:
	return _leer(_indice.get(c, []))

func grafo(id: String) -> PackedByteArray:
	return _leer(_grafos.get(id, []))

static func _leer(q: Array) -> PackedByteArray:
	if q.is_empty():
		return PackedByteArray()
	var f := FileAccess.open(q[0], FileAccess.READ)
	if f == null:
		return PackedByteArray()
	f.seek(q[1])
	return f.get_buffer(q[2])

# Misma división que herramientas/geo/provincia.py.
static func zona_de(p: Vector3) -> String:
	var lon := p.x / (111320.0 * cos(deg_to_rad(LAT0))) + LON0
	var lat := LAT0 - p.z / 110540.0
	if lon >= -4.53 and lon <= -4.34 and lat < 36.765:
		return "capital"
	if lon > -4.44 and lat < 36.98:
		return "axarquia"
	if lon < -4.53 and lat < 36.66 + (lon + 4.53) * 0.22:
		return "costa"
	if lon < -4.95 and lat < 36.93:
		return "ronda"
	if lon <= -4.44 and lat < 36.93:
		return "guadalhorce"
	return "norte" if lat >= 36.93 else "guadalhorce"

func ficha(id: String) -> Dictionary:
	for z in info["zonas"]:
		if z["id"] == id:
			return z
	return {}
