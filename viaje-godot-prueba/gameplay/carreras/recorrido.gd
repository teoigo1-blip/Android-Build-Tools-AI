class_name Recorrido
extends RefCounted
# Trazado de una carrera: une los puntos elegidos por el jugador por calles reales, calcula por dónde y a qué velocidad
# se puede ir, y decide dónde van las vallas que cierran todas las bocacalles. Coordenadas absolutas.
const PASO := 3.0
var linea := PackedVector3Array()        # eje suavizado, un punto cada PASO metros
var semi := PackedFloat32Array()         # media anchura de calzada en cada punto
var vmax := PackedFloat32Array()         # velocidad de paso posible, m/s
var largo := 0.0
var circuito := false
var controles := PackedFloat32Array()    # distancia de cada punto de paso; el último es la meta
var cortes: Array = []                   # [centro, dirección de salida, ancho, sentido de las flechas]
var bruto := PackedVector3Array()        # nodos de la ruta, para dibujarla en el mapa
var _nodos := PackedInt32Array()
var _aristas := {}

# Devuelve null si los puntos no se pueden unir.
static func crear(g: Grafo, paradas: Array, cerrado: bool, completo := true) -> Recorrido:
	var r := Recorrido.new()
	r.circuito = cerrado
	if paradas.size() < 2 or not r._trazar(g, paradas):
		return null
	if completo:
		r._perfilar(g)
		r._cortar(g)
	return r

func _trazar(g: Grafo, paradas: Array) -> bool:
	var red := g.red_libre(paradas)
	var fin := []
	for p in paradas:
		var n := red.get_closest_point(p)
		if n < 0:
			return false
		if fin.is_empty() or fin[-1] != n:
			fin.append(n)
	if circuito and fin[0] != fin[-1]:
		fin.append(fin[0])
	if fin.size() < 2:
		return false
	_nodos.push_back(fin[0])
	var marcas := []
	for k in fin.size() - 1:
		var ids := _tramo(red, fin[k], fin[k + 1], _nodos[-2] if _nodos.size() > 1 else -1, _nodos[1] if circuito and k == fin.size() - 2 and _nodos.size() > 1 else -1)
		if ids.size() < 2:
			return false
		for q in range(1, ids.size()):
			_nodos.push_back(ids[q])
		marcas.append(_nodos.size() - 1)
	_podar(marcas)
	if _nodos.size() < 2:
		return false
	var s := 0.0
	var ac := PackedFloat32Array([0.0])
	bruto.push_back(g.nodos[_nodos[0]])
	for k in range(1, _nodos.size()):
		var e := g.arista_entre(_nodos[k - 1], _nodos[k])
		_aristas[e] = true
		s += g.nodos[_nodos[k - 1]].distance_to(g.nodos[_nodos[k]])
		ac.push_back(s)
		bruto.push_back(g.nodos[_nodos[k]])
	largo = s
	for q in marcas:
		controles.push_back(ac[q])
	return largo > 40.0

# Quita los ramales de ida y vuelta (un punto puesto en un callejón): el punto pasa a la boca de la calle.
func _podar(marcas: Array) -> void:
	var con := {}
	for k in marcas:
		con[k] = true
	var pila := []
	for k in _nodos.size():
		if pila.size() >= 2 and pila[-2][0] == _nodos[k]:
			var fuera: Array = pila.pop_back()
			pila[-1][1] = pila[-1][1] or fuera[1] or con.has(k)
		else:
			pila.append([_nodos[k], con.has(k)])
	if circuito:
		while pila.size() > 4 and pila[1][0] == pila[-2][0]:
			pila.pop_front()
			pila.pop_back()
		pila[-1][1] = true
	elif pila.size() > 0:
		pila[-1][1] = true
	_nodos = PackedInt32Array()
	marcas.clear()
	for k in pila.size():
		_nodos.push_back(pila[k][0])
		if pila[k][1] and k > 0:
			marcas.append(k)

# Camino más corto sin medias vueltas: si sale un giro imposible se quita ese enlace y se busca otra vez.
func _tramo(red: AStar3D, u: int, v: int, antes: int, despues: int) -> PackedInt64Array:
	var quitados := []
	var mejor := red.get_id_path(u, v)
	var ids := mejor
	for intento in 14:
		var mal := -1
		for k in range(0, ids.size()):
			var a: int = ids[k - 1] if k > 0 else antes
			var b: int = ids[k + 1] if k < ids.size() - 1 else despues
			if a < 0 or b < 0:
				continue
			var g := red.get_point_position(ids[k]) - red.get_point_position(a)
			var h := red.get_point_position(b) - red.get_point_position(ids[k])
			if absf(Vector2(g.x, g.z).angle_to(Vector2(h.x, h.z))) > 2.1:
				mal = k
				break
		if mal < 0:
			mejor = ids
			break
		var q := [ids[mal], ids[mal + 1]] if mal < ids.size() - 1 else [ids[mal - 1], ids[mal]]
		red.disconnect_points(q[0], q[1])
		quitados.append(q)
		ids = red.get_id_path(u, v)
		if ids.size() < 2:
			break
	for q in quitados:
		red.connect_points(q[0], q[1])
	return mejor

func _perfilar(g: Grafo) -> void:
	# remuestreo a paso fijo
	var n := maxi(8, int(largo / PASO))
	var paso := largo / n
	var k := 0
	var base := 0.0
	var tramo := bruto[0].distance_to(bruto[1])
	var total := n if circuito else n + 1
	var ancho := g.ancho[g.arista_entre(_nodos[0], _nodos[1])] / 2.0
	for i in total:
		var s := i * paso
		while s > base + tramo and k < bruto.size() - 2:
			base += tramo
			k += 1
			tramo = bruto[k].distance_to(bruto[k + 1])
			ancho = g.ancho[g.arista_entre(_nodos[k], _nodos[k + 1])] / 2.0
		linea.push_back(bruto[k].lerp(bruto[k + 1], clampf((s - base) / maxf(tramo, 0.01), 0, 1)))
		semi.push_back(ancho)
	# suaviza las esquinas sin salirse de la calzada
	var origen := linea.duplicate()
	for vuelta in 5:
		var copia := linea.duplicate()
		for i in total:
			var a := _i(i - 1, total)
			var b := _i(i + 1, total)
			var p := (copia[a] + copia[i] * 2.0 + copia[b]) / 4.0
			var d := p - origen[i]
			d.y = 0.0
			linea[i] = origen[i] + d.limit_length(maxf(0.4, semi[i] - 1.6)) + Vector3(0, p.y - origen[i].y, 0)
	for i in total:
		var a := linea[_i(i - 3, total)]
		var b := linea[i]
		var c := linea[_i(i + 3, total)]
		var u := Vector2(b.x - a.x, b.z - a.z)
		var w := Vector2(c.x - b.x, c.z - b.z)
		var giro := absf(u.angle_to(w)) if u.length() > 0.5 and w.length() > 0.5 else 0.0
		var radio := (u.length() + w.length()) / 2.0 / maxf(giro, 0.001)
		vmax.push_back(clampf(sqrt(15.0 * radio), 9.0, 95.0))
	# hacia atrás: hay que poder frenar a tiempo
	for q in (2 if circuito else 1):
		for i in range(total - 1, -1, -1):
			if i == total - 1 and not circuito:
				continue
			vmax[i] = minf(vmax[i], sqrt(vmax[_i(i + 1, total)] ** 2 + 2.0 * 11.0 * paso))

func _i(k: int, n: int) -> int:
	return posmod(k, n) if circuito else clampi(k, 0, n - 1)

func paso() -> float:
	return largo / (linea.size() if circuito else linea.size() - 1)

func _uv(s: float) -> Array:
	var n := linea.size()
	var x := (fposmod(s, largo) if circuito else clampf(s, 0.0, largo)) / paso()
	var k := int(x)
	return [_i(k, n), _i(k + 1, n), x - k]

func punto(s: float) -> Vector3:
	var q := _uv(s)
	return linea[q[0]].lerp(linea[q[1]], q[2])

func direccion(s: float) -> Vector3:
	var d := punto(s + 2.5) - punto(s - 2.5)
	d.y = 0.0
	return d.normalized() if d.length() > 0.01 else Vector3.BACK

func velocidad(s: float) -> float:
	return vmax[_uv(s)[0]]

func ancho_en(s: float) -> float:
	return semi[_uv(s)[0]]

# Avanza la marca de un coche: busca solo cerca de donde estaba, así dos tramos que se cruzan no se confunden.
# Devuelve [s, distancia lateral con signo (+ derecha)].
func proyectar(p: Vector3, s: float, atras := 25.0, delante := 45.0) -> Array:
	var mejor := INF
	var r := s
	var d := paso()
	var n := linea.size()
	for k in range(-int(atras / d), int(delante / d) + 1):
		var x := s + k * d
		if not circuito and (x < -d or x > largo + d):
			continue
		var q := _uv(x)
		var a := linea[q[0]]
		var b := linea[q[1]]
		var g := Vector2(b.x - a.x, b.z - a.z)
		var t := clampf(Vector2(p.x - a.x, p.z - a.z).dot(g) / maxf(g.length_squared(), 0.01), 0, 1)
		var e := Vector2(p.x - a.x - g.x * t, p.z - a.z - g.y * t).length() + absf(p.y - lerpf(a.y, b.y, t)) * 0.5
		if e < mejor - 0.01:
			mejor = e
			r = (x - fposmod(x, d)) + t * d
	var c := punto(r)
	var h := direccion(r)
	return [r, (p.x - c.x) * -h.z + (p.z - c.z) * h.x]

# ---------------------------------------------------------------- vallas
func _despejado(g: Grafo, p: Vector3, w: Vector3, medio: float) -> bool:
	for k in g.cerca(p, 45.0):
		if not _aristas.has(k):
			continue
		var u := g.nodos[g.a[k]]
		var v := g.nodos[g.b[k]]
		if absf((u.y + v.y) / 2.0 - p.y) > 5.0:
			continue
		for f in [-1.0, -0.5, 0.0, 0.5, 1.0]:
			var q: Vector3 = p + w * medio * f
			q.y = u.y
			var c := Geometry3D.get_closest_point_to_segment(q, Vector3(u.x, u.y, u.z), Vector3(v.x, u.y, v.z))
			if c.distance_to(q) < g.ancho[k] / 2.0 + 0.5:
				return false
	return true

func _cortar(g: Grafo) -> void:
	var de_ruta := {}
	for n in _nodos:
		de_ruta[n] = true
	var hechas := {}
	for n in de_ruta:
		_salidas(g, n, -1, 0.0, de_ruta, hechas)
	# principio y final: en un esprint también se cierra lo que queda detrás de la salida y más allá de la meta (ya son bocacalles)

func _salidas(g: Grafo, n: int, viene: int, llevo: float, de_ruta: Dictionary, hechas: Dictionary) -> void:
	for k in g.incidentes(n):
		if k == viene or _aristas.has(k) or hechas.has(k * 2 + (0 if g.a[k] == n else 1)):
			continue
		hechas[k * 2 + (0 if g.a[k] == n else 1)] = true
		var m := g.otro(k, n)
		var u := g.nodos[n]
		var v := g.nodos[m]
		var l := u.distance_to(v)
		var dir := Vector3(v.x - u.x, 0, v.z - u.z).normalized()
		var w := Vector3(-dir.z, 0, dir.x)
		var medio := g.ancho[k] / 2.0 + 0.9
		var s := 1.0
		var puesta := false
		while s < l:
			var p := u.lerp(v, s / l)
			if _despejado(g, p, w, medio):
				var h := proyectar_lejos(p)
				cortes.append([p, dir, medio * 2.0, 1.0 if w.dot(h) >= 0.0 else -1.0])
				puesta = true
				break
			s += 1.5
		if not puesta and not de_ruta.has(m) and llevo + l < 90.0:
			_salidas(g, m, k, llevo + l, de_ruta, hechas)

# Sentido de la carrera en el punto del trazado más próximo.
func proyectar_lejos(p: Vector3) -> Vector3:
	var mejor := INF
	var i := 0
	for k in linea.size():
		var d := linea[k].distance_squared_to(p)
		if d < mejor:
			mejor = d
			i = k
	return direccion(i * paso())
