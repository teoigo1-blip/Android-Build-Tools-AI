class_name Grafo
extends RefCounted
# Red de calles real: carril más cercano, rutas de GPS y salidas de cada cruce. Coordenadas absolutas.
const CUADRO := 100.0
# clases: 0 autovía ... 5 residencial, 6 servicio, 7 peatonal, 8 carril del campo. El GPS evita las dos últimas.
const PESO := [0.55, 0.7, 0.7, 0.8, 0.9, 1.35, 2.0, 30.0, 30.0]
const PEATONAL := 7
const CARRIL := 8
var nodos := PackedVector3Array()
var a := PackedInt32Array()
var b := PackedInt32Array()
var clase := PackedInt32Array()
var carriles := PackedInt32Array()
var unico := PackedInt32Array()
var limite := PackedInt32Array()
var ancho := PackedFloat32Array()
var nombre := PackedInt32Array()
var nombres: Array = []
var salidas: Array[PackedInt32Array] = []   # nodo -> aristas dirigidas (arista * 2 + sentido)
var _cuadros := {}
var _astar := AStar3D.new()

# Une los grafos binarios de las zonas instaladas. Pensado para un hilo: se rellena uno nuevo y luego se adopta.
func cargar(almacen: Almacen) -> void:
	var global := {}
	var tabla := {}
	for id in almacen.instaladas:
		var z := almacen.grafo(id)
		if z.is_empty():
			continue
		z = z.decompress_dynamic(-1, FileAccess.COMPRESSION_DEFLATE)
		var n := z.decode_u32(0)
		var m := z.decode_u32(4)
		var t := z.decode_u32(8)
		var o := 12
		var gid := z.slice(o, o + n * 4).to_int32_array()
		o += n * 4
		var xyz := z.slice(o, o + n * 12).to_float32_array()
		o += n * 12
		var col := []
		for k in 8:
			col.append(z.slice(o, o + m * 4).to_int32_array())
			o += m * 4
		var noms: Array = JSON.parse_string(z.slice(o, o + t).get_string_from_utf8())
		var mapa := PackedInt32Array()
		mapa.resize(n)
		for k in n:
			var q := gid[k]
			if not global.has(q):
				global[q] = nodos.size()
				var p := Vector3(xyz[k * 3], xyz[k * 3 + 1], xyz[k * 3 + 2])
				_astar.add_point(nodos.size(), p)
				nodos.push_back(p)
				salidas.append(PackedInt32Array())
			mapa[k] = global[q]
		var mn := PackedInt32Array()
		for x in noms:
			if not tabla.has(x):
				tabla[x] = nombres.size()
				nombres.append(x)
			mn.push_back(tabla[x])
		for k in m:
			_arista(mapa[col[0][k]], mapa[col[1][k]], col[2][k], col[3][k], col[4][k], col[5][k], col[6][k] / 10.0, mn[col[7][k]])

func _arista(u: int, v: int, cl: int, nc: int, un: int, lm: int, an: float, nm: int) -> void:
	var k := a.size()
	a.push_back(u); b.push_back(v); clase.push_back(cl); carriles.push_back(nc)
	unico.push_back(un); limite.push_back(lm); ancho.push_back(an); nombre.push_back(nm)
	salidas[u].push_back(k * 2)
	if un == 0:
		salidas[v].push_back(k * 2 + 1)
	_astar.connect_points(u, v, un == 0)
	# un nodo vale lo que su mejor calle: que salga un carril de una avenida no la hace peor
	var peso: float = PESO[mini(cl, PESO.size() - 1)]
	for n in [u, v]:
		if salidas[n].size() <= 1 or peso < _astar.get_point_weight_scale(n):
			_astar.set_point_weight_scale(n, peso)
	var p := nodos[u]
	var q := nodos[v]
	for x in range(floori(minf(p.x, q.x) / CUADRO), floori(maxf(p.x, q.x) / CUADRO) + 1):
		for z in range(floori(minf(p.z, q.z) / CUADRO), floori(maxf(p.z, q.z) / CUADRO) + 1):
			var c := Vector2i(x, z)
			if not _cuadros.has(c):
				_cuadros[c] = PackedInt32Array()
			_cuadros[c].push_back(k)

# Sustituye el contenido por el de otro grafo ya cargado (quien tenga índices antiguos debe soltarlos antes).
func adoptar(g: Grafo) -> void:
	nodos = g.nodos; a = g.a; b = g.b; clase = g.clase; carriles = g.carriles; unico = g.unico; limite = g.limite
	ancho = g.ancho; nombre = g.nombre; nombres = g.nombres; salidas = g.salidas; _cuadros = g._cuadros; _astar = g._astar

func nodo_cercano(p: Vector3) -> int:
	return _astar.get_closest_point(p)

func cerca(p: Vector3, radio: float) -> Dictionary:
	var r := {}
	for x in range(floori((p.x - radio) / CUADRO), floori((p.x + radio) / CUADRO) + 1):
		for z in range(floori((p.z - radio) / CUADRO), floori((p.z + radio) / CUADRO) + 1):
			for k in _cuadros.get(Vector2i(x, z), PackedInt32Array()):
				r[k] = true
	return r

# Arista más cercana. Con `frente` prefiere el sentido de la marcha y respeta la altura.
func cercana(p: Vector3, frente := Vector3.ZERO, radio := 120.0, peor := 99) -> Dictionary:
	var mejor := {}
	var nota := INF
	for k in cerca(p, radio):
		if clase[k] > peor:
			continue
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
	# calle estrecha de doble sentido: casi por el centro, que si no se rozan los bordillos
	if ancho[k] < 5.0:
		return maxf(0.0, ancho[k] * 0.5 - 1.3)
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
	return redondear(r)

# Cambia cada esquina por un arco, para que quien sigue la ruta gire como se gira en la calle.
static func redondear(r: PackedVector3Array, radio := 4.5) -> PackedVector3Array:
	if r.size() < 3:
		return r
	var o := PackedVector3Array([r[0]])
	for k in range(1, r.size() - 1):
		var a := r[k - 1] - r[k]
		var b := r[k + 1] - r[k]
		var la := a.length()
		var lb := b.length()
		var d := minf(radio, minf(la, lb) * 0.45)
		if d < 1.0 or Vector2(a.x, a.z).angle_to(Vector2(-b.x, -b.z)) == 0.0 or absf(Vector2(a.x, a.z).angle_to(Vector2(-b.x, -b.z))) < 0.2:
			o.push_back(r[k])
			continue
		var p := r[k] + a / la * d
		var q := r[k] + b / lb * d
		for t in [0.0, 0.25, 0.5, 0.75, 1.0]:
			o.push_back(p.lerp(r[k], t).lerp(r[k].lerp(q, t), t))
	o.push_back(r[-1])
	return o

func nodo_de_calle(texto: String, cerca_de: Vector3) -> int:
	var mejor := -1
	var d := INF
	for k in a.size():
		if (nombres[nombre[k]] as String).contains(texto) and nodos[a[k]].distance_squared_to(cerca_de) < d:
			d = nodos[a[k]].distance_squared_to(cerca_de)
			mejor = a[k]
	return mejor

# Todas las aristas que tocan un nodo, también las de sentido único que llegan a él.
func incidentes(n: int) -> PackedInt32Array:
	var r := PackedInt32Array()
	var p := nodos[n]
	for k in _cuadros.get(Vector2i(floori(p.x / CUADRO), floori(p.z / CUADRO)), PackedInt32Array()):
		if a[k] == n or b[k] == n:
			r.push_back(k)
	return r

func otro(k: int, n: int) -> int:
	return b[k] if a[k] == n else a[k]

# Red sin sentidos únicos alrededor de unos puntos: las carreras van con las calles cerradas al tráfico.
func red_libre(paradas: Array, margen := 1500.0, peor := 6) -> AStar3D:
	var caja := AABB(paradas[0], Vector3.ZERO)
	for p in paradas:
		caja = caja.expand(p)
	var r := AStar3D.new()
	for x in range(floori((caja.position.x - margen) / CUADRO), floori((caja.end.x + margen) / CUADRO) + 1):
		for z in range(floori((caja.position.z - margen) / CUADRO), floori((caja.end.z + margen) / CUADRO) + 1):
			for k in _cuadros.get(Vector2i(x, z), PackedInt32Array()):
				if clase[k] > peor:
					continue
				var u := a[k]
				var v := b[k]
				if r.has_point(u) and r.has_point(v) and r.are_points_connected(u, v):
					continue
				for n in [u, v]:
					if not r.has_point(n):
						r.add_point(n, nodos[n], [1.0, 1.0, 1.0, 1.0, 1.0, 1.25, 2.2, 2.2, 2.2][clase[k]])
				r.connect_points(u, v)
	return r

func arista_entre(u: int, v: int) -> int:
	for k in incidentes(u):
		if otro(k, u) == v:
			return k
	return -1
