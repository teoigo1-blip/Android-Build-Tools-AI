class_name Ayuda
extends RefCounted
# Ayuda de conducción: sigue el trazado de la calle cuando el jugador no gira y no deja irse hacia el borde.
# 0 = nada, 1 = suave, 2 = alta (además frena antes de las curvas).
# Si el jugador gira hacia una calle, frena lo justo y traza la esquina hasta el carril de esa calle (ver GiroCalle).
var nivel := 1
var grafo: Grafo
var mundo: GestorCeldas
var _t := 0.0
var _via := -1
var _s := 0.0
var _lat := 0.0
var _semi := 3.0
var _d := 99.0
var _guia := -1
var giro := GiroCalle.new()
var locales := []                # portones cercanos (ver Lugares): también se entra con ayuda

# `ruta`: puntos del GPS, para seguir por donde toca en los cruces.
func aplicar(c: CocheArcade, recorrido: Recorrido, s_carrera: float, dt: float) -> void:
	c.tope_giro = INF
	if nivel == 0 or recorrido or c.tope_acera < 99.0 or c.in_nitro or c.derrapando or c.marcha_atras or not c.en_suelo or c.in_freno > 0.6:
		giro.soltar()
	if nivel == 0 or c.tope_acera < 99.0 or (c.vel < (2.0 if recorrido == null else 5.0) and not giro.activo) or not c.en_suelo or c.derrapando or c.marcha_atras or c.in_freno > 0.6:
		return
	var p := mundo.a_absoluta(c.global_position)
	var mira := 6.0 + c.vel * 0.55
	var meta: Vector3
	var util := 0.0
	var cruce := false
	var tope := 200.0
	if recorrido:
		var q := recorrido.proyectar(p, s_carrera)
		_lat = q[1]
		util = maxf(0.3, recorrido.ancho_en(q[0]) - 1.5)
		var h := recorrido.direccion(q[0] + mira)
		meta = recorrido.punto(q[0] + mira) + Vector3(-h.z, 0, h.x) * clampf(_lat, -util, util)
		tope = recorrido.velocidad(q[0] + c.vel * 0.5) * 1.08
	else:
		_t -= dt
		if _t <= 0.0:
			_t = 0.08
			_buscar(p, c.frente())
		if (_via < 0 or _d > 14.0) and not (giro.activo and giro.via_salida < 0):
			giro.soltar()
			return
		if giro.paso(self, c, p, dt):
			return
		if c.vel < 5.0:
			return
		util = maxf(0.3, _semi - 1.4)
		var x := _adelante(mira)
		if x.is_empty():
			cruce = true
			meta = p + c.frente() * mira
		else:
			var h: Vector3 = x[1]
			meta = x[0] + Vector3(-h.z, 0, h.x) * clampf(_lat, -util, util)
		cruce = (cruce or grafo.largo(_via) - _s < 24.0 or _s < 10.0) and not giro.espera
	var d := meta - p
	var falta := wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI)
	if absf(falta) > 0.9:
		return
	var volante := clampf(-falta * 2.6, -1, 1)
	var fuerza: float = [0.0, 0.6, 1.0][nivel]
	if absf(c.in_giro) < 0.12 or giro.tras > 0.0:
		c.in_giro = volante * fuerza
	elif giro.espera and (util < 1.0 or _lat * signf(c.in_giro) > util * 0.4):
		# ya ha pedido girar, pero falta para la esquina: hasta entonces, por su carril
		c.in_giro = lerpf(c.in_giro, volante, 0.9)
	elif not cruce and _lat * signf(c.in_giro) > util * 0.75:
		# gira hacia el borde sin que haya cruce: se le quita fuerza
		c.in_giro = lerpf(c.in_giro, volante, [0.0, 0.45, 0.8][nivel])
	if nivel == 2 and c.vel > tope + 1.5:
		c.in_gas = 0.0
		c.in_freno = maxf(c.in_freno, 0.5)

func _buscar(p: Vector3, f: Vector3) -> void:
	# manda la calle normal; la peatonal o el carril solo cuando el coche ya va por ellos
	var c := grafo.cercana(p, f, 40.0, 6)
	if c.is_empty() or c["distancia"] > grafo.ancho[c["arista"]] / 2.0 + 0.5:
		c = grafo.cercana(p, f, 40.0)
	if c.is_empty():
		_via = -1
		return
	_via = c["arista"] * 2 + c["sentido"]
	_d = c["distancia"]
	_s = grafo.largo(_via) * (c["t"] if c["sentido"] == 0 else 1.0 - c["t"])
	_semi = grafo.ancho[c["arista"]] / 2.0
	var g := grafo.direccion(_via)
	var q: Vector3 = c["punto"]
	_lat = (p.x - q.x) * -g.z + (p.z - q.z) * g.x

# Punto del eje a `d` metros por la calle más recta. Vacío si hay que decidir (cruce en T).
func _adelante(d: float) -> Array:
	return punto_en(_via, _s + d)

# Cuánto sigue recto una salida. Viniendo de una calle normal, una peatonal o un carril pierden frente a otra calle.
func recto(v: int, via: int, g: Vector3) -> float:
	return grafo.direccion(v).dot(g) - (0.35 if grafo.clase[v >> 1] > 6 and grafo.clase[via >> 1] < 7 else 0.0)

func punto_en(via: int, s: float) -> Array:
	for k in 6:
		var l := grafo.largo(via)
		if s <= l:
			return [grafo.nodos[grafo.extremo(via, false)].lerp(grafo.nodos[grafo.extremo(via, true)], s / maxf(l, 0.1)), grafo.direccion(via)]
		s -= l
		var g := grafo.direccion(via)
		var n := grafo.extremo(via, true)
		var mejor := -1
		var nota := 0.55
		for v in grafo.salidas[n]:
			var x := recto(v, via, g)
			if v >> 1 != via >> 1 and x > nota:
				nota = x
				mejor = v
		if mejor < 0:
			return []
		via = mejor
	return []
