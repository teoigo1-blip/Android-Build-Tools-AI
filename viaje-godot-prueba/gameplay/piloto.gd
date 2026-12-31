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
	var q := _punto(p, mira)
	var lejos := _punto(p, mira + 8.0 + c.vel * 1.5)
	var d := q - p
	var falta := wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI)
	c.in_giro = clampf(-falta * 2.6, -1, 1)
	var g := lejos - q
	var curva := absf(wrapf(atan2(g.x, g.z) - atan2(d.x, d.z), -PI, PI)) + absf(falta) * 0.6
	var quiero := tope * clampf(1.15 - curva * 1.15, 0.24, 1.0)
	if c.vel < quiero:
		c.in_gas = 1.0
	elif c.vel > quiero + 2.5:
		c.in_freno = 0.55
		if absf(c.in_giro) > 0.3:
			c.in_giro = signf(c.in_giro) * 0.3     # frena recto, sin provocar el derrape
	c.in_nitro = usa_nitro and curva < 0.06 and c.vel > 14.0 and c.nitro > 0.3

func _lejos(k: int, p: Vector3) -> float:
	return Geometry3D.get_closest_point_to_segment(p, ruta[k], ruta[k + 1]).distance_to(p)

func _t(p: Vector3) -> float:
	var g := ruta[i + 1] - ruta[i]
	g.y = 0
	return (p - ruta[i]).dot(g) / maxf(g.length_squared(), 0.01)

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
