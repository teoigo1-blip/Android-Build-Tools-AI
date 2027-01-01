class_name Piloto
extends RefCounted
# Conduce solo siguiendo la ruta: se usa en la intro, en la prueba de FPS y en las pruebas automáticas.
var grafo: Grafo
var mundo: GestorCeldas
var ruta := PackedVector3Array()
var i := 0
var _ultimo := Vector3.ZERO
var tope := 22.0
var usa_nitro := false
var _aguarda := 0.0
var _aparta := 0.0      # metros a la izquierda para adelantar a un autobús parado

func nueva(r: PackedVector3Array) -> void:
	ruta = r
	i = 0

# Tras reaparecer: vuelve al punto de la ruta más cercano de los próximos.
func reenganchar(p: Vector3) -> void:
	var d := INF
	for k in range(i, mini(i + 60, ruta.size() - 1)):
		if _lejos(k, p) < d:
			d = _lejos(k, p)
			i = k

func terminado() -> bool:
	return ruta.size() < 2 or (i >= ruta.size() - 2 and _t(mundo.a_absoluta(_ultimo)) > 0.9)

func manda(c: CocheArcade, dt: float) -> void:
	_ultimo = c.global_position
	c.in_freno = 0.0
	c.in_gas = 0.0
	c.in_giro = 0.0
	c.in_nitro = false
	if ruta.size() < 2 or terminado():
		c.in_freno = 1.0 if c.vel > 1.0 else 0.0
		return
	var p := mundo.a_absoluta(c.global_position)
	# avanza por la ruta hasta el tramo más cercano
	while i < ruta.size() - 2 and _t(p) >= 1.0:
		i += 1
	# si se ha salido de un tramo, retoma el más próximo de los siguientes
	var cerca := _lejos(i, p)
	for k in range(i + 1, mini(i + 14, ruta.size() - 1)):
		var d2 := _lejos(k, p)
		if d2 < cerca - 1.0:
			cerca = d2
			i = k
	var mira := 6.0 + c.vel * 0.55
	var espera := false
	var q := _punto(p, mira)
	# el autobús detenido en la parada se mira sobre el carril, no desde el morro: así lo sigue viendo mientras lo rebasa
	var ini := _punto(p, -7.0)
	var fin := _punto(p, 20.0)
	var bus := _bus_parado(c, ini, fin)
	if bus or _aparta > 0.01:
		var u := fin - ini
		u.y = 0
		u = u.normalized()
		var izq := Vector3(u.z, 0, -u.x)
		# solo sale si no viene nadie de frente; si viene, espera detrás un rato
		var sale := bus and (_aparta > 1.0 or _aguarda > 3.5 or _toca(c, _punto(p, 3.0) + izq * 3.4, _punto(p, 48.0) + izq * 3.4) == null)
		_aparta = move_toward(_aparta, 3.5 if sale else 0.0, dt * 3.0)
		q += izq * _aparta
		espera = bus and not sale
	_aguarda = _aguarda + dt if espera or _aguarda > 3.5 and bus else 0.0
	var lejos := _punto(p, mira + 8.0 + c.vel * 1.5)
	var d := q - p
	var falta := wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI)
	c.in_giro = clampf(-falta * 2.6, -1, 1)
	var g := lejos - q
	var curva := absf(wrapf(atan2(g.x, g.z) - atan2(d.x, d.z), -PI, PI)) + absf(falta) * 0.6
	var quiero := tope * clampf(1.15 - curva * 1.15, 0.24, 1.0)
	if _aparta > 0.01:
		quiero = minf(quiero, 7.0 if _aparta > 3.0 else 3.2)
	if espera:
		quiero = 0.0
	if c.vel < quiero:
		c.in_gas = 1.0
	elif c.vel > quiero + 2.5:
		c.in_freno = 0.55
		if absf(c.in_giro) > 0.3:
			c.in_giro = signf(c.in_giro) * 0.3     # frena recto, sin provocar el derrape
	c.in_nitro = usa_nitro and curva < 0.06 and c.vel > 14.0 and c.nitro > 0.3

func _bus_parado(c: CocheArcade, ini: Vector3, fin: Vector3) -> bool:
	return otro_parado(c, ini, fin) != null

# Autobús en su parada o coche detenido en el arcén (patrulla, rival que espera) que estorba; el tráfico en cola no cuenta.
func otro_parado(c: CocheArcade, ini: Vector3, fin: Vector3) -> Node3D:
	var u := fin - ini
	u.y = 0
	u = u.normalized() * 0.85
	for l in [Vector3.ZERO, Vector3(u.z, 0, -u.x), Vector3(-u.z, 0, u.x)]:
		var t := _toca(c, ini + l, fin + l)
		if t is Transporte.Bus and (t as Transporte.Bus).rapidez < 1.0 or t is CocheArcade and absf((t as CocheArcade).vel) < 1.0:
			return t
	return null

# Primer vehículo sobre una línea a la altura de las puertas, sin contar el propio.
func _toca(c: CocheArcade, ini: Vector3, fin: Vector3) -> Object:
	var de := mundo.a_local(ini) + Vector3(0, 1.3, 0)
	var r := PhysicsRayQueryParameters3D.create(de, mundo.a_local(fin) + Vector3(0, 1.3, 0), 8)
	r.hit_from_inside = true
	r.exclude = [c.get_rid()]
	var t := c.get_world_3d().direct_space_state.intersect_ray(r)
	return t.get("collider")

func _lejos(k: int, p: Vector3) -> float:
	return Geometry3D.get_closest_point_to_segment(p, ruta[k], ruta[k + 1]).distance_to(p)

func _t(p: Vector3) -> float:
	var g := ruta[i + 1] - ruta[i]
	g.y = 0
	return (p - ruta[i]).dot(g) / maxf(g.length_squared(), 0.01)

# Punto de la ruta a `d` metros por delante, para quien quiera mirar por ella.
func punto(p: Vector3, d: float) -> Vector3:
	if ruta.size() < 2:
		return p
	var q := _punto(p, d)
	if _aparta > 0.05:
		var u := _punto(p, d + 1.0) - _punto(p, maxf(0.0, d - 1.0))
		u.y = 0
		u = u.normalized()
		q += Vector3(u.z, 0, -u.x) * _aparta
	return q

func _punto(p: Vector3, d: float) -> Vector3:
	var k := i
	var g := ruta[k + 1] - ruta[k]
	var l := g.length()
	var s := clampf(_t(p), 0, 1) * l + d
	while s > l and k < ruta.size() - 2:
		s -= l
		k += 1
		g = ruta[k + 1] - ruta[k]
		l = g.length()
	var u := g / maxf(l, 0.01)
	return ruta[k] + u * minf(s, l)
