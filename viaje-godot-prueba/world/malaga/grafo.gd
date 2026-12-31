class_name Grafo
extends RefCounted
# Red de calles real: carril más cercano, rutas de GPS y salidas de cada cruce. Coordenadas absolutas.
const CUADRO := 100.0
var celdas: Array
var nodos := PackedVector3Array()
var a := PackedInt32Array()
var b := PackedInt32Array()
var clase := PackedInt32Array()
var carriles := PackedInt32Array()
var unico := PackedInt32Array()
var limite := PackedInt32Array()
var ancho := PackedFloat32Array()
var nombre := PackedInt32Array()
var nombres: Array
var salidas: Array[PackedInt32Array] = []   # nodo -> aristas dirigidas (arista * 2 + sentido)
var _cuadros := {}
var _astar := AStar3D.new()

func cargar(ruta: String) -> void:
	var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(ruta))
	celdas = d["celdas"]
	nombres = d["nombres"]
	var p: Array = d["nodos"]
	for i in range(0, p.size(), 3):
		nodos.push_back(Vector3(p[i], p[i + 2], p[i + 1]))
	salidas.resize(nodos.size())
	_astar.reserve_space(nodos.size())
	for i in nodos.size():
		_astar.add_point(i, nodos[i])
	var e: Array = d["aristas"]
	for i in range(0, e.size(), 8):
		var k := a.size()
		a.push_back(e[i]); b.push_back(e[i + 1]); clase.push_back(e[i + 2]); carriles.push_back(e[i + 3])
		unico.push_back(e[i + 4]); limite.push_back(e[i + 5]); ancho.push_back(e[i + 6]); nombre.push_back(e[i + 7])
		salidas[a[k]].push_back(k * 2)
		if unico[k] == 0:
			salidas[b[k]].push_back(k * 2 + 1)
		_astar.connect_points(a[k], b[k], unico[k] == 0)
		var peso := [0.55, 0.7, 0.75, 0.8, 0.9, 1.35, 2.0][clase[k]] as float
		for n in [a[k], b[k]]:
			_astar.set_point_weight_scale(n, peso)
		var u := nodos[a[k]]
		var v := nodos[b[k]]
		for x in range(floori(minf(u.x, v.x) / CUADRO), floori(maxf(u.x, v.x) / CUADRO) + 1):
			for z in range(floori(minf(u.z, v.z) / CUADRO), floori(maxf(u.z, v.z) / CUADRO) + 1):
				var c := Vector2i(x, z)
				if not _cuadros.has(c):
					_cuadros[c] = PackedInt32Array()
				_cuadros[c].push_back(k)

func cerca(p: Vector3, radio: float) -> Dictionary:
	var r := {}
	for x in range(floori((p.x - radio) / CUADRO), floori((p.x + radio) / CUADRO) + 1):
		for z in range(floori((p.z - radio) / CUADRO), floori((p.z + radio) / CUADRO) + 1):
			for k in _cuadros.get(Vector2i(x, z), PackedInt32Array()):
				r[k] = true
	return r

# Arista más cercana. Con `frente` prefiere el sentido de la marcha y respeta la altura.
func cercana(p: Vector3, frente := Vector3.ZERO, radio := 120.0) -> Dictionary:
	var mejor := {}
	var nota := INF
	for k in cerca(p, radio):
		var u := nodos[a[k]]
		var v := nodos[b[k]]
		var g := v - u
		var g2 := Vector2(g.x, g.z)
		var t := clampf(Vector2(p.x - u.x, p.z - u.z).dot(g2) / maxf(g2.length_squared(), 0.01), 0, 1)
		var q := u + g * t
		var d := Vector2(p.x - q.x, p.z - q.z).length() + absf(p.y - q.y) * 2.0
		var sentido := 0
		if frente != Vector3.ZERO:
			var c := Vector2(frente.x, frente.z).dot(g2.normalized())
			if c < 0 and unico[k] == 0:
				sentido = 1
				c = -c
			d += (1.0 - c) * 6.0
		if d < nota:
			nota = d
			mejor = {"arista": k, "sentido": sentido, "t": t, "punto": q, "distancia": d}
	return mejor

func extremo(dirigida: int, fin: bool) -> int:
	var k := dirigida >> 1
	return b[k] if (dirigida & 1 == 0) == fin else a[k]

func direccion(dirigida: int) -> Vector3:
	var g := nodos[extremo(dirigida, true)] - nodos[extremo(dirigida, false)]
	g.y = 0
	return g.normalized()

func largo(dirigida: int) -> float:
	return nodos[a[dirigida >> 1]].distance_to(nodos[b[dirigida >> 1]])

func carriles_sentido(k: int) -> int:
	return carriles[k] if unico[k] else maxi(1, carriles[k] / 2)

# Metros a la derecha del eje para un carril (0 = el de la izquierda).
func desvio(dirigida: int, carril: int) -> float:
	var k := dirigida >> 1
	var n := carriles_sentido(k)
	var util := ancho[k] - (1.6 if clase[k] == 0 else 0.5)
	carril = clampi(carril, 0, n - 1)
	if unico[k]:
		return -util / 2 + util / n * (carril + 0.5)
	return util / 2 / n * (carril + 0.5)

func punto_carril(dirigida: int, carril: int, s: float) -> Vector3:
	var u := nodos[extremo(dirigida, false)]
	var v := nodos[extremo(dirigida, true)]
	var g := direccion(dirigida)
	return u.lerp(v, clampf(s / maxf(largo(dirigida), 0.1), 0, 1)) + Vector3(-g.z, 0, g.x) * desvio(dirigida, carril)

func ruta(desde: Vector3, frente: Vector3, hasta: int) -> PackedVector3Array:
	var c := cercana(desde, frente)
	if c.is_empty():
		return PackedVector3Array()
	var n := extremo(c["arista"] * 2 + c["sentido"], true)
	return _astar.get_point_path(n, hasta)

# La misma ruta desplazada al carril derecho de cada tramo, para conducir por ella.
func ruta_carril(desde: Vector3, frente: Vector3, hasta: int) -> PackedVector3Array:
	var c := cercana(desde, frente)
	if c.is_empty():
		return PackedVector3Array()
	var ids := _astar.get_id_path(extremo(c["arista"] * 2 + c["sentido"], true), hasta)
	var r := PackedVector3Array()
	var antes := Vector3.INF
	for i in ids.size() - 1:
		for d in salidas[ids[i]]:
			if extremo(d, true) != ids[i + 1]:
				continue
			var n := carriles_sentido(d >> 1)
			var p := punto_carril(d, n - 1, 0.0)
			var q := punto_carril(d, n - 1, largo(d))
			# en la unión de dos tramos se usa el punto medio
			r.push_back(p if antes == Vector3.INF else (p + antes) / 2.0)
			antes = q
			break
	if antes != Vector3.INF:
		r.push_back(antes)
	return r

func nodo_de_calle(texto: String, cerca_de: Vector3) -> int:
	var mejor := -1
	var d := INF
	for k in a.size():
		if (nombres[nombre[k]] as String).contains(texto) and nodos[a[k]].distance_squared_to(cerca_de) < d:
			d = nodos[a[k]].distance_squared_to(cerca_de)
			mejor = a[k]
	return mejor
