class_name GiroCalle
extends RefCounted
# Entrar de una calle a otra: al girar hacia una bocacalle se calcula la curva desde el carril actual hasta el carril
# de salida, se frena antes lo que pide su radio y se guía el volante por ella. Soltar o contravolantear la cancela.
const FRENADA := 9.0             # m/s2 con los que se llega a la velocidad de la curva
const LATERAL := 7.5              # m/s2 en la curva: entre 20 y 40 km/h según lo cerrada que sea
const MIRA := 70.0               # hasta qué distancia se busca la bocacalle

var activo := false
var espera := false              # hay bocacalle a ese lado, pero todavía no toca
var tras := 0.0                  # justo después de entrar, el carril manda aunque se siga pulsando
var via_salida := -1
var v_curva := 0.0
var hechos := 0
var _p := PackedVector3Array()
var _k := 0
var _ini := 0                    # índice donde empieza y acaba la curva
var _fin := 0
var _lado := 0.0
var _pulsa := 0.0
var _suelto := 0.0
var _t := 0.0
var _armado := true
var _rumbo0 := 0.0

func soltar() -> void:
	activo = false
	tras = 0.0
	_pulsa = 0.0

# Devuelve true si este fotograma lo lleva la curva.
func paso(ay: Ayuda, c: CocheArcade, p: Vector3, dt: float) -> bool:
	tras = maxf(0.0, tras - dt)
	espera = false
	var x := c.in_giro
	if absf(x) < 0.12:
		_armado = true
		_pulsa = 0.0
	if not activo:
		if absf(x) < 0.3 or not _armado:
			return false
		if signf(x) != _lado:
			_pulsa = 0.0
			_lado = signf(x)
		_pulsa += dt
		if _pulsa < 0.08 or not _buscar(ay, c, p):
			return false
		activo = true
		_armado = false
		_t = 0.0
		_suelto = 0.0
		_k = 0
		_rumbo0 = c.rumbo
	_t += dt
	# avance por la curva
	while _k < _p.size() - 2:
		var g := _p[_k + 1] - _p[_k]
		if (p.x - _p[_k + 1].x) * g.x + (p.z - _p[_k + 1].z) * g.z < 0.0:
			break
		_k += 1
	var a := _p[_k]
	var b := _p[_k + 1]
	var g := Vector2(b.x - a.x, b.z - a.z)
	var l := maxf(g.length(), 0.01)
	var s := clampf(Vector2(p.x - a.x, p.z - a.z).dot(g) / l, 0.0, l)
	var fuera := absf(Vector2(p.x - a.x, p.z - a.z).cross(g) / l)
	var dentro := _k >= _ini or absf(wrapf(c.rumbo - _rumbo0, -PI, PI)) > 0.2
	_suelto = _suelto + dt if absf(x) < 0.12 else 0.0
	if x * _lado < -0.3 or fuera > 4.5 or _t > 9.0 or (_suelto > 0.22 and not dentro):
		activo = false
		return false
	if _k >= _fin:
		activo = false
		tras = 0.45
		hechos += 1
		return false
	# velocidad: la de la curva dentro y la que permite llegar a ella antes
	var falta := 0.0
	if _k < _ini:
		falta = l - s
		for q in range(_k + 1, _ini):
			falta += _p[q].distance_to(_p[q + 1])
	c.tope_giro = sqrt(v_curva * v_curva + 2.0 * FRENADA * maxf(0.0, falta - 1.0))
	if _k > (_ini + _fin) / 2:
		c.tope_giro += (0.35 if via_salida >= 0 else 0.0) * (_k - (_ini + _fin) / 2)      # sale acelerando
	if c.vel > c.tope_giro - 0.3:
		c.in_gas = 0.0      # el motor no empuja contra la frenada
	# volante: hacia un punto de la curva por delante del coche
	var mira := 2.4 + absf(c.vel) * 0.40 + s
	var k := _k
	while k < _p.size() - 2 and mira > _p[k].distance_to(_p[k + 1]):
		mira -= _p[k].distance_to(_p[k + 1])
		k += 1
	var m := _p[k] + (_p[k + 1] - _p[k]).normalized() * mira
	var d := m - p
	c.in_giro = clampf(-wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI) * 3.2, -1.0, 1.0)
	return true

# Primera bocacalle hacia el lado pulsado que ya toca preparar.
func _buscar(ay: Ayuda, c: CocheArcade, p: Vector3) -> bool:
	for q in ay.locales:
		if _porton(ay, c, p, q):
			return true
	var g := ay.grafo
	var via := ay._via
	var falta := g.largo(via) - ay._s
	if ay._s < 9.0 and _probar(ay, c, p, via, g.extremo(via, false), g.direccion(via), -ay._s):
		return true
	for q in 8:
		var n := g.extremo(via, true)
		var d := g.direccion(via)
		if falta > MIRA:
			return false
		if _probar(ay, c, p, via, n, d, falta):
			return true
		# sigue recto hasta el próximo cruce
		var sig := -1
		var nota := 0.55
		for v in g.salidas[n]:
			var w := ay.recto(v, via, d)
			if v >> 1 != via >> 1 and w > nota:
				nota = w
				sig = v
		if sig < 0:
			return false
		via = sig
		falta += g.largo(via)
	return false

# Entrar en un taller o concesionario: curva desde el carril hasta el centro del portón y recto hacia dentro.
func _porton(ay: Ayuda, c: CocheArcade, p: Vector3, q: Dictionary) -> bool:
	var d: Vector3 = ay.grafo.direccion(ay._via)
	var g: Vector3 = q["g"]
	var der := Vector3(-d.z, 0, d.x)
	if g.dot(der) * _lado < 0.6:
		return false
	var r: Vector3 = q["p"] - p
	var a := r.dot(d)                    # lo que falta por la calle
	var b := r.dot(g)                    # lo que queda hasta el umbral
	if a < 2.2 or a > 45.0 or b < 1.5 or b > 16.0 or absf(r.y) > 3.0:
		return false
	var t := clampf(minf(a, b + 1.5), 2.2, 7.0)
	v_curva = clampf(sqrt(LATERAL * 0.55 * t), 2.6, 4.8)
	var frenada := maxf(0.0, c.vel * c.vel - v_curva * v_curva) / (2.0 * FRENADA)
	if a - t > frenada + 3.0 + c.vel * 0.12:
		espera = true
		return false
	if a - t * 0.5 < frenada * 0.35:
		return false
	var cruce := p + d * a
	var b0 := cruce - d * t
	var b3 := cruce + g * t
	_p = PackedVector3Array([p])
	if a - t < 0.5:
		b0 = p
	else:
		_p.push_back(b0)
	_ini = _p.size() - 1
	for k in range(1, 13):
		_p.push_back(b0.bezier_interpolate(b0 + d * t * 0.55, b3 - g * t * 0.55, b3, k / 12.0))
	var fin: Vector3 = q["p"] + g * 5.2
	for k in range(1, 5):
		_p.push_back(b3.lerp(fin, k / 4.0))
	_fin = _p.size() - 2
	via_salida = -1
	return true

func _probar(ay: Ayuda, c: CocheArcade, p: Vector3, via: int, n: int, d1: Vector3, falta: float) -> bool:
	var g := ay.grafo
	var der := Vector3(-d1.z, 0, d1.x)
	var mejor := -1
	var nota := INF
	var ang := 0.0
	var recto := INF
	for v in g.salidas[n]:
		# a una peatonal o a un carril solo se entra si se insiste un poco
		if v >> 1 == via >> 1:
			continue
		if g.clase[v >> 1] > 6 and _pulsa < 0.14 and c.vel > 7.0:
			if signf(atan2(g.direccion(v).dot(der), g.direccion(v).dot(d1))) == _lado:
				espera = true      # mientras se decide, el coche sigue en su carril
			continue
		var h := _hacia(ay, v, n)
		var w := atan2(h.dot(der), h.dot(d1))
		if absf(w) < absf(recto) and (g.clase[v >> 1] < 7 or g.clase[via >> 1] > 6):
			recto = w
		if w * _lado < 0.42 or absf(w) > 2.6:
			continue
		if absf(absf(w) - 1.45) < nota:
			nota = absf(absf(w) - 1.45)
			mejor = v
			ang = absf(w)
	if mejor < 0:
		return false
	# la propia calle dobla hacia ese lado: puede que solo la esté siguiendo
	if absf(recto) < 0.9 and recto * _lado > 0.3 and _pulsa < 0.6:
		espera = true      # mientras no esté claro, por su carril
		return false
	var d2 := _hacia(ay, mejor, n)
	var e := mejor >> 1
	var off := g.desvio(mejor, g.carriles_sentido(e) - 1 if _lado > 0.0 else 0)
	var q := g.nodos[n] + Vector3(-d2.z, 0, d2.x) * off
	var cruz := d1.x * d2.z - d1.z * d2.x
	if absf(cruz) < 0.05:
		return false
	# la calle puede venir en curva: el carril de llegada se toma en el cruce, no donde está el coche
	var pie := g.nodos[n] + der * ay._lat
	var sobra := ((q.x - pie.x) * d2.z - (q.z - pie.z) * d2.x) / cruz
	var hasta := falta + sobra      # metros hasta donde se cortan los dos carriles
	var e1 := ay._semi - _lado * ay._lat
	var e2 := g.ancho[e] / 2.0 - _lado * off
	var tg := tan(minf(ang, 2.3) / 2.0)
	var radio := clampf(3.2 + minf(e1, e2), 4.4, 16.0)
	var t := minf(radio * tg, 17.0)
	radio = t / tg
	if hasta < -3.0:
		return false
	v_curva = sqrt(LATERAL * radio * minf(1.0, c.agarre_suelo * 1.1)) * (0.95 if ay.nivel == 2 else 1.05)
	var frenada := maxf(0.0, c.vel * c.vel - v_curva * v_curva) / (2.0 * FRENADA)
	if hasta - t > frenada + 3.0 + c.vel * 0.12:
		espera = true                                   # aún es pronto: mientras, no se deja ir contra el bordillo
		return false
	if hasta - t > 14.0 and _pulsa < 0.22:
		espera = true
		return false
	if hasta - t * 0.5 < frenada * 0.35:
		return false                                    # ya no da tiempo a frenar para esa: será la siguiente
	# curva: recta por el carril actual, arco y recta por el de salida
	var cruce := pie + d1 * sobra
	var brazo := radio * 4.0 / 3.0 * tan(minf(ang, 2.6) / 4.0)
	var b0 := cruce - d1 * t
	var b3 := cruce + d2 * t
	var b1 := b0 + d1 * brazo
	var b2 := b3 - d2 * brazo
	_p = PackedVector3Array([p])
	if hasta - t < 0.5:
		b0 = p
		b1 = p + c.frente() * minf(brazo, maxf(hasta, 2.0))
	else:
		_p.push_back(b0)
	_ini = _p.size() - 1
	for k in range(1, 15):
		_p.push_back(b0.bezier_interpolate(b1, b2, b3, k / 14.0))
	_fin = _p.size() - 1
	# sigue por la calle nueva
	var s0 := (b3 - g.nodos[n]).dot(d2)
	for k in range(1, 5):
		var w := ay.punto_en(mejor, s0 + k * 5.0)
		if w.is_empty():
			_p.push_back(_p[-1] + d2 * 5.0)
		else:
			var h: Vector3 = w[1]
			_p.push_back(w[0] + Vector3(-h.z, 0, h.x) * off)
	via_salida = mejor
	return true

# Dirección de una salida, medida unos metros más allá: el primer tramo de un cruce suele ser muy corto.
func _hacia(ay: Ayuda, v: int, n: int) -> Vector3:
	var w := ay.punto_en(v, 13.0)
	var d: Vector3 = (w[0] - ay.grafo.nodos[n]) if not w.is_empty() else ay.grafo.direccion(v)
	d.y = 0.0
	return d.normalized() if d.length() > 1.0 else ay.grafo.direccion(v)
