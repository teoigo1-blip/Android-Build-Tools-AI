class_name Lineas
# Recorridos y horarios reales de la EMT y de Renfe (datos/zonas/horarios.bin, ver herramientas/geo/horarios.py).
# El reloj es el del teléfono: a las 12:07 cada autobús y cada tren está donde le toca a las 12:07.
class Trayecto:
	var tren := false
	var nombre := ""
	var destino := ""
	var color := Color.WHITE
	var p := PackedVector3Array()       # absolutas
	var ac := PackedFloat32Array()      # distancia en planta hasta cada punto
	var largo := 0.0
	var paradas := PackedFloat32Array()
	var perfiles: Array = []            # [llegada, salida, llegada, salida...] en s
	var viajes := {}                    # "L" | "S" | "D" -> [salida, perfil, salida, perfil...]
	var ocultos: Array = []             # [[desde, hasta]] bajo tierra
	var caja := Rect2()

	func indice(s: float) -> int:
		return clampi(ac.bsearch(s) - 1, 0, p.size() - 2)

	func en(s: float) -> Vector3:
		var k := indice(s)
		return p[k].lerp(p[k + 1], (s - ac[k]) / maxf(ac[k + 1] - ac[k], 0.01))

	func oculto(s: float) -> bool:
		for o in ocultos:
			if s > o[0] and s < o[1]:
				return true
		return false

	# Distancia recorrida a los `t` segundos de salir: arranca y frena en cada parada.
	func donde(perfil: int, t: float) -> float:
		var h: Array = perfiles[perfil]
		var n := paradas.size()
		for k in n - 1:
			var sale: float = h[k * 2 + 1]
			var llega: float = h[k * 2 + 2]
			if t <= sale:
				return paradas[k]
			if t < llega:
				var d := paradas[k + 1] - paradas[k]
				# los horarios de autobús no traen el rato de la parada: se le quita al tramo
				var tt := llega - sale
				if not tren and tt > 30.0:
					tt -= 9.0
				if t - sale >= tt:
					return paradas[k + 1]
				return paradas[k] + d * Lineas.tramo(d, tt, t - sale, 0.7 if tren else 1.1)
		return paradas[n - 1]

	func dura(perfil: int) -> float:
		return perfiles[perfil][-1]

var todos: Array[Trayecto] = []
static var fijo := -1.0          # para las pruebas: segundos del día
static var dia_fijo := ""

# Fracción del tramo recorrida con aceleración constante al salir y al llegar.
static func tramo(d: float, tt: float, t: float, a: float) -> float:
	var x := tt * tt - 4.0 * d / a
	if x <= 0.0 or d < 1.0:
		return smoothstep(0.0, 1.0, t / tt) * 0.6 + t / tt * 0.4
	var v := (tt - sqrt(x)) * a / 2.0
	var ta := v / a
	var s := 0.5 * a * t * t if t < ta else v * (t - ta / 2.0) if t < tt - ta else d - 0.5 * a * (tt - t) * (tt - t)
	return clampf(s / d, 0.0, 1.0)

# Avanza con el juego y se pone en hora con el teléfono si se separan (pausas, tirones). `suelto`: en las pruebas, que van más deprisa que el reloj.
static var _reloj := -1.0
static var suelto := false
static func avanzar(dt: float) -> void:
	_reloj = fposmod(_reloj + dt, 86400.0) if _reloj >= 0.0 else _real()
	if not suelto and absf(_reloj - _real()) > 3.0:
		_reloj = _real()

static func ahora() -> float:
	return fijo if fijo >= 0.0 else _reloj if _reloj >= 0.0 else _real()

static func _real() -> float:
	var z: int = Time.get_time_zone_from_system()["bias"] * 60
	return fposmod(Time.get_unix_time_from_system() + z, 86400.0)

# Día de servicio de hoy (0) o de ayer (1): los últimos viajes del día acaban pasada la medianoche.
static func clase(atras: int) -> String:
	if dia_fijo != "":
		return dia_fijo
	var z: int = Time.get_time_zone_from_system()["bias"] * 60
	var w: int = Time.get_datetime_dict_from_unix_time(int(Time.get_unix_time_from_system()) + z - atras * 86400)["weekday"]
	return "D" if w == 0 else "S" if w == 6 else "L"

static func cargar(ruta: String) -> Lineas:
	var r := Lineas.new()
	var b := FileAccess.get_file_as_bytes(ruta)
	if b.size() < 8:
		return r
	var d: Variant = JSON.parse_string(b.slice(4).decompress(b.decode_u32(0), FileAccess.COMPRESSION_DEFLATE).get_string_from_utf8())
	if not d is Dictionary:
		return r
	for l: Dictionary in d["lineas"]:
		var x := Trayecto.new()
		x.tren = int(l["t"]) == 1
		x.nombre = l["n"]
		x.destino = l["d"]
		x.color = Color.from_string("#" + str(l["c"]).trim_prefix("#"), Color(0.1, 0.3, 0.6))
		var q: Array = l["p"]
		var a := Vector3.ZERO
		var s := 0.0
		for k in range(0, q.size() - 2, 3):
			var w := a + Vector3(q[k], q[k + 2], q[k + 1]) * 0.1
			if k > 0:
				s += Vector2(w.x - a.x, w.z - a.z).length()
				x.caja = x.caja.expand(Vector2(w.x, w.z))
			else:
				x.caja = Rect2(w.x, w.z, 0, 0)
			a = w
			x.p.append(w)
			x.ac.append(s)
		x.largo = s
		for k in l["s"]:
			x.paradas.append(minf(k, s))
		x.perfiles = l["pf"]
		x.viajes = l["v"]
		x.ocultos = l["oc"]
		if x.p.size() > 2 and x.paradas.size() > 1:
			r.todos.append(x)
	return r

# ¿Pasa el recorrido a menos de `radio` del punto? Devuelve el tramo de distancias en que lo hace, o [] si no.
static func cerca(x: Trayecto, yo: Vector3, radio: float) -> Array:
	if not x.caja.grow(radio).has_point(Vector2(yo.x, yo.z)):
		return []
	var a := INF
	var b := -INF
	var r2 := radio * radio
	for k in range(0, x.p.size(), 4):
		var q := x.p[k]
		if (q.x - yo.x) * (q.x - yo.x) + (q.z - yo.z) * (q.z - yo.z) < r2:
			a = minf(a, x.ac[k] - 60.0)
			b = maxf(b, x.ac[k] + 60.0)
	return [] if a == INF else [a, b]

# Viajes en marcha que ahora mismo van por ese tramo: [[clave, perfil, segundos desde la salida]]
static func en_marcha(x: Trayecto, tramo_: Array, t: float) -> Array:
	var r := []
	for atras in 2:
		var v: Array = x.viajes.get(clase(atras), [])
		var hora := t + atras * 86400.0
		for k in range(0, v.size(), 2):
			var d := hora - float(v[k])
			# también los que están a punto de salir o acaban de llegar, parados en la cabecera
			if d < -45.0:
				break
			if d > x.dura(int(v[k + 1])) + 45.0:
				continue
			var s := x.donde(int(v[k + 1]), d)
			if s >= tramo_[0] and s <= tramo_[1]:
				r.append(["%d:%d" % [atras, k], int(v[k + 1]), d])
	return r
