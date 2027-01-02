class_name Paseo
extends RefCounted
# Modo paseo: el coche circula solo, a la velocidad de cada calle, parando en los semáforos y cediendo el paso. Si se tocan los mandos
# conduce el jugador, pero con las mismas normas: ni pasa del límite ni se salta un rojo; al soltarlos vuelve a ir solo. Sigue el GPS si hay destino; si no, va de un sitio bonito a otro.
signal rumbo_a(nombre: String)
signal acabado
signal atascado
var coche: CocheArcade
var mundo: GestorCeldas
var grafo: Grafo
var semaforos: Semaforos
var trafico: Trafico
var transporte: Transporte
var monumentos: Monumentos
var piloto := Piloto.new()
var activo := false
var limite := 50
var motivo := ""                 # por qué está parado: "semáforo", "tráfico", "ceda" o ""
var _t := 0.0
var _libre := 60.0
var _cede := {}                  # cruces en los que ya se ha cedido
var _espera := 0.0
var _pronto := 200               # límite de la calle que viene
var _propio := true              # el destino lo elige el paseo
var _vistos: Array = []
var _meta := -1
var _marca := Vector3.INF         # dónde estaba hace unos segundos, para saber si avanza
var _t_marca := 0.0
var _pegado := 0
var a_mano := 0.0                # segundos que quedan de conducir el jugador

# El jugador manda, con el límite y los semáforos puestos. `mandar` vuelca los mandos en el coche.
func con_mando(mandar: Callable, tocando: bool, dt: float) -> void:
	a_mano = 1.3 if tocando else a_mano - dt
	mandar.call(coche)
	coche.in_nitro = false
	var p := mundo.a_absoluta(coche.global_position)
	_libre = semaforos.rojo_delante(p, coche.frente()) - 2.4
	motivo = "semáforo" if _libre < 25.0 else ""
	var tope := minf(limite / 3.6 * 0.97, sqrt(2.0 * 5.0 * maxf(0.0, _libre - 0.5)))
	if coche.marcha_atras or coche.vel < -0.3:
		pass
	elif coche.vel > tope + 0.25:
		coche.in_gas = 0.0
		coche.in_freno = maxf(coche.in_freno, clampf((coche.vel - tope) * 0.35, 0.15, 1.0))
		if tope < 0.3 and coche.vel < 0.6:
			coche.in_freno = 0.0
			coche.v = Vector3.ZERO
	elif coche.in_gas > 0.0:
		coche.in_gas = minf(coche.in_gas, clampf((tope - coche.vel) * 0.7, 0.0, 1.0))
		if tope < 0.3:
			coche.in_gas = 0.0
			coche.v = Vector3.ZERO
	if a_mano <= 0.0 and not ir(_meta, not _propio) and not _otro():
		parar()

func empezar(destino: int) -> bool:
	piloto.grafo = grafo
	piloto.mundo = mundo
	_cede.clear()
	_espera = 0.0
	a_mano = 0.0
	activo = true
	_marca = Vector3.INF
	_pegado = 0
	if destino >= 0:
		return ir(destino, true)
	return _otro()

func ir(destino: int, del_gps := false) -> bool:
	var r := grafo.ruta_carril(mundo.a_absoluta(coche.global_position), coche.frente(), destino)
	if r.size() < 2:
		return false
	_propio = not del_gps
	_meta = destino
	piloto.nueva(r)
	return true

func parar() -> void:
	if activo:
		activo = false
		acabado.emit()

# Un monumento o una plaza a tiro de paseo, sin repetir los últimos.
func _otro() -> bool:
	var yo := mundo.a_absoluta(coche.global_position)
	var l: Array = monumentos.cerca(yo, 3200.0).filter(func(m): return Vector2(m[2] - yo.x, m[3] - yo.z).length() > 500.0 and not _vistos.has(m[0]))
	for intento in 8:
		var n := -1
		var nombre := ""
		if not l.is_empty() and intento < 5:
			var m: Array = l[randi() % l.size()]
			nombre = m[0]
			n = grafo.nodo_cercano(Vector3(m[2], yo.y, m[3]))
		else:
			var a := randf() * TAU
			n = grafo.nodo_cercano(yo + Vector3(sin(a), 0, cos(a)) * randf_range(700.0, 2200.0))
		if n >= 0 and ir(n):
			if nombre != "":
				_vistos.append(nombre)
				if _vistos.size() > 12:
					_vistos.pop_front()
			rumbo_a.emit(nombre if nombre != "" else "una vuelta por la zona")
			return true
	activo = false
	return false

func manda(dt: float) -> void:
	if piloto.terminado():
		if not _propio or not _otro():
			coche.in_gas = 0.0
			coche.in_giro = 0.0
			coche.in_freno = 0.6 if coche.vel > 0.6 else 0.0
			if coche.vel < 0.6:
				parar()
			return
	_t -= dt
	if _t <= 0.0:
		_t = 0.1
		_mirar(0.1)
	_avanza(dt)
	var tope := maxf(mini(limite, _pronto), 20) / 3.6 * 0.96
	# pasos elevados: a 30 por hora
	tope = minf(tope, sqrt(64.0 + 2.0 * 2.5 * mundo.resalto_delante(mundo.a_absoluta(coche.global_position), coche.frente())))
	# frena con suavidad hasta quedarse a un par de metros de lo que tiene delante
	var hueco := maxf(0.0, _libre - 2.2)
	piloto.tope = minf(tope, sqrt(2.0 * 3.2 * hueco))
	if hueco < 0.6:
		piloto.tope = 0.0
	piloto.manda(coche, dt)
	coche.in_nitro = false
	var v := piloto.tope
	if coche.vel > v + (0.8 if v > 3.0 else 0.35):
		coche.in_gas = 0.0
		coche.in_freno = clampf((coche.vel - v) * 0.2, 0.14, 1.0)
	elif coche.in_gas > 0.0:
		coche.in_gas = clampf((v - coche.vel) * 0.35, 0.22, 0.62)
	# quieto no se pisa el freno: el coche lo entendería como marcha atrás
	if v < 0.3 and coche.vel < 0.5:
		coche.in_gas = 0.0
		coche.in_freno = 0.0
		coche.v = Vector3.ZERO

# Con la calle libre y sin avanzar (una ruta que empieza a su espalda, un bordillo): busca otra vez el camino y, si sigue igual, vuelve al carril.
func _avanza(dt: float) -> void:
	if _libre < 12.0:
		_t_marca = 0.0
		_marca = Vector3.INF
		return
	_t_marca += dt
	if _t_marca < 6.0:
		return
	_t_marca = 0.0
	var p := mundo.a_absoluta(coche.global_position)
	if _marca != Vector3.INF and p.distance_to(_marca) < 7.0:
		_pegado += 1
		if _pegado > 1:
			atascado.emit()
		ir(_meta, not _propio)
	else:
		_pegado = 0
	_marca = p

# Metros libres por delante: semáforos, coches, autobuses y cedas.
func _mirar(dt: float) -> void:
	var p := mundo.a_absoluta(coche.global_position)
	var f := coche.frente()
	_libre = 60.0
	motivo = ""
	var l := semaforos.rojo_delante(p, f) - 2.4
	if l < _libre:
		_libre = l
		motivo = "semáforo"
	# los demás vehículos se miran a lo largo de la ruta, no en línea recta: así también valen las curvas
	var s := 0.0
	var quieto := piloto.otro_parado(coche, p, piloto.punto(p, 26.0)) if coche.vel > 0.5 or _libre > 1.0 else null
	var antes := p
	var d := 4.0
	while d < 46.0 and motivo != "tráfico":
		var q := piloto.punto(p, d)
		s += antes.distance_to(q)
		antes = q
		for x in trafico.moviles:
			if x.via >= 0 and _pisa(mundo.a_absoluta(x.position), x.rumbo, x.medio, q, 2.35 if x.medio > 3.0 else 1.85):
				if s - 1.5 < _libre:
					_libre = maxf(0.0, s - 1.5)
					motivo = "tráfico"
		if quieto is CocheArcade and _pisa(mundo.a_absoluta(quieto.global_position), quieto.rumbo, 2.2, q, 1.85) and s - 4.0 < _libre:
			_libre = maxf(0.0, s - 4.0)
			motivo = "tráfico"
		for x in transporte.buses:
			# detrás de un autobús se deja más hueco, para poder salir a rebasarlo
			if x.rec and _pisa(x.position, x.rotation.y, 5.5, q, 2.35):
				if s - 4.5 < _libre:
					_libre = maxf(0.0, s - 4.5)
					motivo = "tráfico"
		d += 3.0
	_ceder(p, f, dt)
	# el límite de la calle a la que se va a entrar cuenta desde antes de llegar
	var lejos := piloto.punto(p, 6.0 + coche.vel * 2.2)
	var g := lejos - piloto.punto(p, 4.0 + coche.vel * 2.0)
	var c := grafo.cercana(lejos, g.normalized() if g.length() > 0.1 else f, 20.0, 6)
	_pronto = grafo.limite[c["arista"]] if not c.is_empty() else 200

# El punto q cae dentro del coche que está en p (largo 2·medio, orientado). El que viene de frente por su carril no cuenta.
func _pisa(p: Vector3, rumbo: float, medio: float, q: Vector3, ancho: float) -> bool:
	var e := q - p
	if absf(e.y) > 3.0:
		return false
	var u := Vector3(sin(rumbo), 0, cos(rumbo))
	return absf(e.dot(u)) < medio + 1.0 and absf(e.x * u.z - e.z * u.x) < ancho

# Cruce sin semáforo con una calle más importante: se llega despacio y se espera a que no venga nadie.
func _ceder(p: Vector3, f: Vector3, dt: float) -> void:
	var c := grafo.cercana(p, f, 25.0)
	if c.is_empty():
		return
	var via: int = c["arista"] * 2 + c["sentido"]
	var n := grafo.extremo(via, true)
	var falta := Vector2(grafo.nodos[n].x - p.x, grafo.nodos[n].z - p.z).length()
	if falta > 24.0 or _cede.has(n) or semaforos.hay_cerca(grafo.nodos[n], 26.0):
		return
	var mia: int = grafo.clase[c["arista"]]
	var manda_otra := false
	for k in grafo.incidentes(n):
		if k != c["arista"] and grafo.clase[k] < mia and grafo.clase[k] > 0 and absf(grafo.direccion(k * 2).dot(f)) < 0.8:
			manda_otra = true
	if not manda_otra:
		return
	var linea := maxf(0.0, falta - 7.0)
	var viene := false
	for x in trafico.moviles:
		if x.via >= 0:
			var a := mundo.a_absoluta(x.position)
			var hasta := grafo.nodos[n] - a
			if hasta.length() < 30.0 and x.rapidez > 1.0 and absf(Vector3(sin(x.rumbo), 0, cos(x.rumbo)).dot(f)) < 0.8 and hasta.dot(Vector3(sin(x.rumbo), 0, cos(x.rumbo))) > 0.0:
				viene = true
	if linea < 2.8:
		_espera += dt
		if _espera > 0.9 and not viene or _espera > 7.0:
			_cede[n] = true
			_espera = 0.0
			return
	if linea + 1.0 < _libre:
		_libre = linea + 1.0
		motivo = "ceda"
