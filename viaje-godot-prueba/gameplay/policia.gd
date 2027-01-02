class_name Policia
extends Node3D
# Patrullas aparcadas por las calles, con las luces apagadas. Solo persiguen si pasas a su lado por encima del límite de la calle.
# No embisten: una te adelanta, se pone delante y frena; otra te cierra por detrás y otra por el lado. Con dos estrellas montan
# controles con un solo hueco y con tres, además, una banda de pinchos.
signal nivel_cambiado(n: int)
signal escapado(premio: int)
signal atrapado(multa: int)
signal control                   # hay un control más adelante
signal pinchos
signal respetada                 # has pasado a su lado sin pasarte del límite
const VE := 24.0                 # metros a los que una patrulla te ve pasar
const MARGEN := 10               # km/h de cortesía sobre el límite
const PARADAS := 2               # patrullas aparcadas a la vez
const STATS := {"motor": 1.25, "vmax": 238.0, "agarre": 1.15, "derrape": 0.9, "peso": 1.2}
const ASPECTO := {"pintura": "#eef0f2", "acabado": "solido", "llantas": "#17171a", "aleron": "", "vinilo": 0, "vinilo_color": "#0a1a5c", "neon": ""}
# Policía Nacional en las ciudades; Guardia Civil en pueblos, carreteras y autovías.
const CUERPOS := {"nacional": {"id": "nacional", "nombre": "Policía Nacional", "modelo": "res://assets/cars/patrulla.glb", "stats": STATS, "aspecto": ASPECTO},
	"civil": {"id": "civil", "nombre": "Guardia Civil", "modelo": "res://assets/cars/patrulla_todo.glb", "stats": STATS, "aspecto": ASPECTO}}

class Patrulla extends CocheArcade:
	var visual := CocheVisual.new()
	var piloto := Piloto.new()
	var luces: MeshInstance3D
	var brillo: MeshInstance3D
	var sirena := AudioStreamPlayer3D.new()
	var cuerpo := ""
	var persigue := false
	var cerca := false
	var t_ruta := 0.0
	var t_parado := 0.0
	var papel := ""               # corta, detras, lado o control
	var delante := false
	var v_corte := 0.0
	var fila := 0.0               # desplazamiento lateral respecto al jugador
	var lado := 1.0

var coche: CocheArcade
var mundo: GestorCeldas
var grafo: Grafo
var activa := true
var nivel := 0
var maximo := 0                  # estrellas a las que ha llegado la última persecución
var limite := 0                  # km/h de la calle actual
var patrullas: Array[Patrulla] = []
var _t := 25.0
var _persecucion := 0.0
var _perdido := 0.0
var _preso := 0.0
var _reloj := 0.0
var _mat_luces: ShaderMaterial
var _catalogo := {}
var _red: AStar3D                # calles cercanas sin sentidos únicos: la policía va por donde quiere
var _red_t := -99.0
var _red_p := Vector3.INF
var _calle := Ayuda.new()        # por dónde va la calle del jugador
var _t_calle := 0.0
var _t_control := 0.0
var _banda: MeshInstance3D
var _banda_d := Vector3.ZERO
var _banda_semi := 0.0

func preparar(c: CocheArcade, m: GestorCeldas, g: Grafo) -> void:
	coche = c
	mundo = m
	grafo = g
	for c2 in CUERPOS:
		_catalogo[c2] = CatalogoCoches.validar(CUERPOS[c2])
	_mat_luces = Materiales.crear("luces_policia")
	Eventos.origen_movido.connect(func(d):
		for p in patrullas:
			p.position += d
			p.reset_physics_interpolation()
		if _banda:
			_banda.position += d)

# Nombre del cuerpo que persigue, para los avisos.
func quien() -> String:
	for p in patrullas:
		if p.persigue:
			return CUERPOS[p.cuerpo]["nombre"]
	return "policía"

# Persecución provocada por un encargo: empieza ya con varias estrellas.
func llamar(n: int) -> void:
	if calma:
		return
	if nivel == 0:
		_empezar()
	_persecucion = [0.0, 0.0, 26.0, 61.0][clampi(n, 1, 3)]

func retirar() -> void:
	for p in patrullas:
		p.queue_free()
	patrullas.clear()
	_quitar_banda()
	_t_control = 0.0
	_t = 40.0
	_poner_nivel(0)

func _poner_nivel(n: int) -> void:
	if n > 0:
		maximo = n if nivel == 0 else maxi(maximo, n)
	if n != nivel:
		nivel = n
		nivel_cambiado.emit(n)

func _empezar() -> void:
	_persecucion = 0.0
	_perdido = 0.0
	_preso = 0.0
	# sale la que te ha visto; las demás siguen aparcadas y solo se suman como refuerzo
	for p in patrullas:
		p.persigue = vista == null or p == vista
	vista = null
	if patrullas.is_empty():
		_nueva(-1.0, true)
	_poner_nivel(1)

var calma := false                # en modo paseo se respetan las normas: nadie persigue
var vista: Patrulla               # la que te ha visto pasar
var forzar := ""                  # solo para las capturas
func cuerpo_en(p: Vector3, arista: int) -> String:
	if forzar != "":
		return forzar
	var urbana := grafo.clase[arista] > 1 and grafo.limite[arista] <= 60
	return "nacional" if urbana and Almacen.zona_de(p) in ["capital", "costa"] else "civil"

# Sitio en un carril a cierta distancia: delante (+1) o detrás (-1) del jugador.
func _nueva(lado: float, persigue: bool) -> void:
	var yo := mundo.a_absoluta(coche.global_position)
	for intento in 16:
		var a := coche.rumbo + (0.0 if lado > 0.0 else PI) + randf_range(-0.6, 0.6)
		var q := yo + Vector3(sin(a), 0, cos(a)) * randf_range(120.0, 230.0)
		var c := grafo.cercana(q, Vector3.ZERO, 60.0, 5)
		if c.is_empty() or grafo.clase[c["arista"]] > 5 or grafo.largo(c["arista"] * 2) < 8.0:
			continue
		var via: int = c["arista"] * 2
		var g := grafo.direccion(via)
		if persigue and g.dot(yo - (c["punto"] as Vector3)) < 0.0 and grafo.unico[c["arista"]] == 0:
			via += 1
			g = -g
		var n := grafo.carriles_sentido(c["arista"])
		var w := grafo.punto_carril(via, n - 1, grafo.largo(via) * 0.5)
		if not persigue:
			# aparcada: pegada al bordillo, sin ocupar el carril, y lejos de las otras
			if grafo.ancho[c["arista"]] < 5.6 or grafo.limite[c["arista"]] > 90 or grafo.largo(via) < 22.0:
				continue
			var borde := grafo.ancho[c["arista"]] / 2.0 - 0.55
			w = grafo.nodos[grafo.extremo(via, false)].lerp(grafo.nodos[grafo.extremo(via, true)], 0.5) + Vector3(-g.z, 0, g.x) * borde
			var ty := mundo.altura(w)
			if is_nan(ty) or absf(ty - w.y) > 0.8:      # ni en puentes ni en túneles
				continue
			if patrullas.any(func(o): return mundo.a_absoluta(o.global_position).distance_to(w) < 110.0):
				continue
		if w.distance_to(yo) < 90.0 or not mundo.lista(w) or (w - yo).normalized().dot(coche.frente()) > 0.5 and w.distance_to(yo) < 150.0:
			continue
		if persigue:
			# nada de rodeos: si por calle queda muy lejos, se busca otro sitio
			var l := _camino(w, g, yo)
			var t := 0.0
			for k in l.size() - 1:
				t += l[k].distance_to(l[k + 1])
			if l.size() < 3 or t > 420.0:
				continue
			var h := l[1] - w if l[1].distance_to(w) > 3.0 else l[2] - w
			g = Vector3(h.x, 0, h.z).normalized()
		_crear(cuerpo_en(w, c["arista"]), w, atan2(g.x, g.z), persigue)
		return

func _crear(cuerpo: String, w: Vector3, rumbo: float, persigue: bool) -> Patrulla:
	var ficha: Dictionary = _catalogo[cuerpo]
	var p := Patrulla.new()
	p.cuerpo = cuerpo
	add_child(p)
	p.propio = false
	p.collision_layer = 8
	p.collision_mask = 2 | 4 | 8 | 16 | CocheArcade.BORDILLO
	p.visual.propio = false
	p.add_child(p.visual)
	p.visual.preparar(p, mundo)
	p.visual.poner(ficha)
	p.visual.aplicar(ficha["aspecto"])
	p.visual.poner_librea(cuerpo)
	p.poner_ficha(ficha["stats"])
	p.piloto.grafo = grafo
	p.piloto.mundo = mundo
	p.piloto.tope = 46.0
	p.luces = MeshInstance3D.new()
	p.luces.mesh = Materiales.malla_de("res://assets/3d/puente_luces.glb")
	p.luces.material_override = _mat_luces
	p.luces.position = Vector3(0, p.visual.partes["caja"].end.y - 0.02, -0.15)
	p.visual.chasis.add_child(p.luces)
	var rejilla: MeshInstance3D = p.luces.duplicate()      # destellos de la parrilla
	rejilla.scale = Vector3(0.62, 0.35, 0.35)
	rejilla.position = Vector3(0, 0.56 if cuerpo == "nacional" else 0.66, p.visual.partes["caja"].end.z - 0.05)
	p.visual.chasis.add_child(rejilla)
	p.brillo = MeshInstance3D.new()
	var pl := PlaneMesh.new()
	pl.size = Vector2(9, 9)
	p.brillo.mesh = pl
	p.brillo.material_override = Materiales.mancha(Color(0.1, 0.25, 1.0, 0.5), Materiales.radial(0.9, 0.3), true)
	p.brillo.position.y = 0.07
	p.add_child(p.brillo)
	p.sirena.stream = Sonido.pista("sirena", true)
	p.sirena.bus = "Efectos"
	p.sirena.unit_size = 14.0
	p.sirena.max_distance = 320.0
	p.add_child(p.sirena)
	p.persigue = persigue
	p.con_bordillo = false      # una patrulla puede montarse en la acera para pasar
	p.empuje = 0.25
	p.colocar(mundo.a_local(w) + Vector3(0, 0.05, 0), rumbo)
	patrullas.append(p)
	return p

func _physics_process(dt: float) -> void:
	if coche == null:
		return
	_reloj += dt
	if calma and nivel > 0:
		retirar()
	if not activa:
		if not patrullas.is_empty():
			retirar()
		return
	var yo := mundo.a_absoluta(coche.global_position)
	if nivel == 0:
		_t -= dt
		if _t <= 0.0:
			_t = 4.0
			if patrullas.size() < PARADAS:
				var n := patrullas.size()
				_nueva(1.0, false)
				if patrullas.size() > n:
					_t = 14.0
	_mat_luces.set_shader_parameter("encendida", nivel > 0)
	var cerca := INF
	if nivel > 0:
		_t_calle -= dt
		if _t_calle <= 0.0:
			_t_calle = 0.12
			_calle.grafo = grafo
			_calle.mundo = mundo
			_calle._buscar(yo, coche.frente())
			_repartir(yo)
		_vigilar_banda(yo)
		_t_control += dt
		if nivel > 1 and _t_control > 22.0 and coche.vel > 9.0:
			_t_control = 0.0 if _montar_control(yo) else 17.0
	for p in patrullas.duplicate():
		var q := mundo.a_absoluta(p.global_position)
		var d := q.distance_to(yo)
		if p.persigue:
			cerca = minf(cerca, d)
		if not mundo.lista(q) or d > (330.0 if not p.persigue else 420.0):
			patrullas.erase(p)
			p.queue_free()
			continue
		p.brillo.visible = p.persigue
		if p.persigue:
			(p.brillo.material_override as StandardMaterial3D).albedo_color.a = 0.55 if fmod(_reloj, 0.4) < 0.2 else 0.12
		if p.sirena.playing != p.persigue:
			p.sirena.playing = p.persigue
		if not p.persigue:
			p.in_gas = 0.0
			p.in_freno = 1.0 if absf(p.vel) > 0.3 else 0.0
			if not calma and d < VE and absf(q.y - yo.y) < 4.0 and limite > 0 and absf(coche.vel) * 3.6 > limite + MARGEN:
				vista = p
				_empezar()
			elif d < VE * 0.7 and coche.vel > 3.0:
				p.cerca = true
			elif p.cerca and d > VE * 1.6:
				p.cerca = false
				respetada.emit()
			continue
		_perseguir(p, q, yo, d, dt)
	if nivel == 0:
		return
	_persecucion += dt
	_poner_nivel(1 + int(_persecucion > 25.0) + int(_persecucion > 60.0))
	var van := patrullas.filter(func(x): return x.persigue).size()
	if van < nivel and int(_reloj * 2.0) != int((_reloj - dt) * 2.0):
		for p in patrullas:
			if not p.persigue and mundo.a_absoluta(p.global_position).distance_to(yo) < 160.0 and van < nivel:
				p.persigue = true
				van += 1
		if van < nivel:
			_nueva(-1.0 if randf() < 0.6 else 1.0, true)
	# te escapas si nadie está cerca durante un rato; te cogen si te paran al lado
	_perdido = _perdido + dt if cerca > 170.0 and _persecucion > 10.0 else maxf(0.0, _perdido - dt * 2.0)
	if _perdido > 8.0:
		var premio := 150 * nivel + int(_persecucion) * 6
		retirar()
		Partida.ganar(premio, "Huida", 12 * (1 + int(_persecucion / 30.0)))
		escapado.emit(premio)
		return
	_preso = _preso + dt if cerca < 11.0 and coche.v.length() < 3.0 else maxf(0.0, _preso - dt)
	if _preso > 2.6:
		var multa := mini(Partida.dinero, clampi(int(Partida.dinero * 0.04), 150, 1500) * nivel)
		retirar()
		Partida.ganar(-multa, "Detenido")
		atrapado.emit(multa)

func _camino(de: Vector3, f: Vector3, a: Vector3) -> PackedVector3Array:
	if _red == null or _reloj - _red_t > 9.0 or a.distance_to(_red_p) > 450.0:
		_red = grafo.red_libre([a], 900.0, 99)
		_red_t = _reloj
		_red_p = a
	if _red.get_point_count() < 2:
		return PackedVector3Array()
	# de los dos extremos de su tramo, el que lleva antes hasta el jugador
	var c := grafo.cercana(de, f, 60.0)
	var fin := _red.get_closest_point(a)
	var mejor := PackedVector3Array()
	var nota := INF
	for n in ([grafo.a[c["arista"]], grafo.b[c["arista"]]] if not c.is_empty() else [_red.get_closest_point(de)]):
		if not _red.has_point(n):
			continue
		var l := _red.get_point_path(n, fin)
		var t := de.distance_to(_red.get_point_position(n))
		for k in l.size() - 1:
			t += l[k].distance_to(l[k + 1])
		# dar la vuelta cuesta: sin esto cambia de idea en cada recálculo y se queda girando en el sitio
		if f.dot(_red.get_point_position(n) - de) < 0.0:
			t += 45.0
		if l.size() > 0 and t < nota:
			nota = t
			mejor = l
	var r := PackedVector3Array([de])
	r.append_array(mejor)
	return r

func _perseguir(p: Patrulla, q: Vector3, yo: Vector3, d: float, dt: float) -> void:
	var f := p.frente()
	if p.papel == "control":
		p.in_gas = 0.0
		p.in_giro = 0.0
		p.in_freno = 1.0 if absf(p.vel) > 0.2 else 0.0
		# rebasado el control, salen detrás
		if (q - yo).dot(coche.frente()) < -25.0 or _persecucion < 1.0:
			p.papel = ""
		p.t_parado = 0.0
		return
	if d < 46.0 and absf(yo.y - q.y) < 4.0 and p.papel != "":
		_cercar(p, q, yo, dt)
	elif d < 42.0 and absf(yo.y - q.y) < 4.0:
		var m := yo + coche.v * clampf(d / 45.0, 0.0, 0.8) - q
		var falta := wrapf(atan2(m.x, m.z) - p.rumbo, -PI, PI)
		p.in_giro = clampf(-falta * 2.6, -1, 1)
		p.in_freno = 0.0
		p.in_gas = 1.0 if p.vel < coche.v.length() + 5.0 and d > 9.0 else 0.0
		if absf(falta) > 1.4 and p.vel > 12.0:
			p.in_freno = 0.6
			p.in_gas = 0.0
		p.in_nitro = d > 22.0 and p.vel > 25.0
		# ya encima de un coche casi parado: se cruza y frena, no lo empuja
		if d < 6.0 + p.vel * 0.7 and coche.v.length() < 6.0:
			p.in_gas = 0.0
			p.in_freno = 1.0 if p.vel > 0.4 else 0.0
	else:
		p.t_ruta -= dt
		if p.t_ruta <= 0.0 or p.piloto.terminado():
			p.t_ruta = randf_range(1.1, 1.6)
			p.piloto.nueva(_camino(q, f, yo + coche.v * 0.8))
		p.piloto.manda(p, dt)
		# el camino queda detrás: frena y da la vuelta en el sitio
		if p.piloto.ruta.size() > 1:
			var k := mini(p.piloto.i + 1, p.piloto.ruta.size() - 1)
			var h := p.piloto.ruta[k] - q
			var falta := wrapf(atan2(h.x, h.z) - p.rumbo, -PI, PI)
			if absf(falta) > 1.7 and h.length() > 4.0:
				p.in_gas = 0.0
				p.in_giro = 0.0
				p.in_freno = 1.0 if p.vel > 1.0 else 0.0
				if p.vel < 7.0:
					p.rumbo = wrapf(p.rumbo + clampf(falta, -3.4 * dt, 3.4 * dt), -PI, PI)
		p.in_nitro = p.vel > 22.0 and absf(p.in_giro) < 0.1
	p.t_parado = p.t_parado + dt if absf(p.vel) < 1.5 and d > 16.0 else 0.0
	if p.t_parado > 3.0:
		patrullas.erase(p)
		p.queue_free()

# La más cercana corta el paso, la siguiente cierra por detrás y la tercera va al lado.
func _repartir(yo: Vector3) -> void:
	var l := patrullas.filter(func(x): return x.persigue and x.papel != "control")
	var f := coche.frente()
	# quien ya va delante sigue cortando; si no, la más cercana
	l.sort_custom(func(a, b):
		var na: float = mundo.a_absoluta(a.global_position).distance_to(yo) - (60.0 if a.papel == "corta" and a.delante else 0.0)
		var nb: float = mundo.a_absoluta(b.global_position).distance_to(yo) - (60.0 if b.papel == "corta" and b.delante else 0.0)
		return na < nb)
	for k in l.size():
		var nuevo: String = ["corta", "detras", "lado"][mini(k, 2)]
		if l[k].papel != nuevo:
			l[k].papel = nuevo
			l[k].delante = (mundo.a_absoluta(l[k].global_position) - yo).dot(f) > 6.0
			l[k].v_corte = maxf(coche.vel, 0.0)

# Junto al jugador: cada una a su sitio y a su velocidad, sin buscar el choque.
func _cercar(p: Patrulla, q: Vector3, yo: Vector3, dt: float) -> void:
	var f := coche.frente()
	var der := coche.derecha()
	var r := q - yo
	var a := r.dot(f)                    # cuánto va por delante
	var b := r.dot(der)                  # cuánto va a la derecha
	var semi: float = _calle._semi if _calle._via >= 0 and _calle._d < 12.0 else 3.5
	var lat: float = clampf(_calle._lat, -semi, semi) if _calle._via >= 0 else 0.0
	var hueco_d := semi - lat            # sitio a cada lado del jugador dentro de la calzada
	var hueco_i := semi + lat
	var meta := yo
	var v := coche.vel
	match p.papel:
		"corta":
			if not p.delante:
				p.lado = 1.0 if (b > 0.6 or absf(b) <= 0.6 and hueco_d > hueco_i) else -1.0
				if (hueco_d if p.lado > 0.0 else hueco_i) < 2.7:
					p.lado = -p.lado
				var sitio := hueco_d if p.lado > 0.0 else hueco_i
				if sitio > 2.5:
					meta = yo + f * (a + 11.0 + maxf(v, 0.0) * 0.3) + der * p.lado * clampf(sitio - 1.1, 2.3, 3.2)
					v += 9.0 if absf(b) > 1.7 or a < -9.0 else 1.0
					if coche.vel < 4.0:
						v = minf(v, sqrt(2.0 * 7.0 * maxf(0.0, 6.5 - a)) + 1.0)      # a un coche parado no se le pasa de largo
				else:
					meta = yo + f * (a + 9.0)        # aquí no cabe: espera detrás a que se ensanche
					v += clampf((-a - 9.0) * 0.6, -5.0, 6.0)
				if a > (7.5 if coche.vel > 4.0 else 5.6):
					p.delante = true
					p.v_corte = maxf(coche.vel, 0.0)
					p.fila = b
			else:
				# delante: sigue la calle, se pone en la fila del jugador y va bajando la velocidad
				p.fila = move_toward(p.fila, 0.0, dt * 2.4)
				p.v_corte = maxf(0.0, minf(p.v_corte, maxf(coche.vel, 0.0) + 1.0) - dt * 3.4)
				var s := a + 9.0 + p.vel * 0.35
				var w := _calle.punto_en(_calle._via, _calle._s + s) if _calle._via >= 0 else []
				if w.is_empty():
					meta = yo + f * s + der * p.fila
				else:
					var h: Vector3 = w[1]
					meta = (w[0] as Vector3) + Vector3(-h.z, 0, h.x) * clampf(lat + p.fila, -semi + 1.1, semi - 1.1)
				v = p.v_corte
				if a < 6.0 and absf(b) < 2.2:
					v = maxf(v, minf(coche.vel + 1.0, 12.0) if coche.vel > 5.0 else 0.0)      # no se deja arrollar
				elif a > 22.0:
					v = minf(v, coche.vel - 4.0)
				if a < -2.0:
					p.delante = false
		"lado":
			var l := -1.0
			for o: Patrulla in patrullas:
				if o.papel == "corta" and not o.delante:
					l = -o.lado
			if (hueco_d if l > 0.0 else hueco_i) < 2.5:
				l = -l
			if (hueco_d if l > 0.0 else hueco_i) > 2.4:
				meta = yo + f * (a + 9.0) + der * l * 2.9
				v += clampf((0.5 - a) * 0.8, -6.0, 7.0)
			else:
				meta = yo + f * (a + 9.0)
				v += clampf((-15.0 - a) * 0.6, -6.0, 6.0)
		_:
			meta = yo + f * minf(a + 10.0, 0.0) if a < -10.0 else yo
			v += clampf((-7.5 - a) * 0.7, -7.0, 8.0)
	# se ha pasado de largo y el jugador está parado: recula hasta taparle la salida
	if p.delante and p.papel == "corta" and coche.vel < 3.0 and a > (6.8 if p.marcha_atras else 8.8) and a < 30.0:
		p.in_gas = 0.0
		p.in_nitro = false
		p.in_freno = 1.0
		p.in_giro = clampf(wrapf(atan2(f.x, f.z) - p.rumbo, -PI, PI) * 1.5, -1.0, 1.0)
		return
	var m := meta - q
	var falta := wrapf(atan2(m.x, m.z) - p.rumbo, -PI, PI)
	p.in_giro = clampf(-falta * 2.4, -1.0, 1.0)
	# nunca contra el jugador: si lo tiene delante y se le echa encima, frena
	if a < 0.0 and absf(b) < 2.1 and -a < 5.6 + maxf(0.0, p.vel - coche.vel) * 0.9:
		v = minf(v, coche.vel - 1.5)
	v = maxf(v, 0.0)
	p.in_gas = 1.0 if p.vel < v - 0.4 else 0.0
	p.in_freno = clampf((p.vel - v) * 0.35, 0.0, 1.0) if p.vel > v + 0.8 else 0.0
	if v < 0.6 and p.vel < 0.8:
		p.in_gas = 0.0
		p.in_freno = 0.0
	p.in_nitro = not p.delante and p.papel == "corta" and a < -14.0 and p.vel > 20.0

# Dos coches atravesados más adelante, con un hueco para pasar despacio.
func _montar_control(yo: Vector3) -> bool:
	if _calle._via < 0 or patrullas.size() > 5:
		return false
	for l: float in [230.0, 260.0, 200.0, 300.0]:
		var w := _calle.punto_en(_calle._via, _calle._s + l)
		if w.is_empty():
			continue
		var p: Vector3 = w[0]
		var g: Vector3 = w[1]
		var c := grafo.cercana(p, g, 12.0, 5)
		if c.is_empty() or not mundo.lista(p) or grafo.ancho[c["arista"]] < 6.0 or grafo.largo(c["arista"] * 2) < 14.0:
			continue
		var y := mundo.altura(p)
		if is_nan(y) or absf(y - p.y) > 0.8:
			continue
		var semi: float = grafo.ancho[c["arista"]] / 2.0
		var der := Vector3(-g.z, 0, g.x)
		var hueco := -1.0 if randf() < 0.5 else 1.0
		var libre := 3.5
		var x := -semi + 1.4
		var cuerpo := cuerpo_en(p, c["arista"])
		var n := 0
		while x < semi - libre and n < 2:
			var q := _crear(cuerpo, p + der * x * hueco + g * n * 1.2, atan2(g.x, g.z) + hueco * (1.15 if n == 0 else 1.9), true)
			q.papel = "control"
			x += 4.4
			n += 1
		if n == 0:
			continue
		if nivel > 2:
			_poner_banda(p - g * 9.0 + der * hueco * (semi - libre / 2.0), g, libre / 2.0 + 0.3)
		control.emit()
		return true
	return false

func _poner_banda(p: Vector3, g: Vector3, semi: float) -> void:
	_quitar_banda()
	_banda = MeshInstance3D.new()
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	GestorCeldas._caja(s, Vector3(0, 0.02, 0), Vector3(semi * 2.0, 0.03, 0.5), Color(0.05, 0.05, 0.05))
	for k in int(semi * 2.0 / 0.16):
		for z: float in [-0.14, 0.14]:
			GestorCeldas._caja(s, Vector3(-semi + 0.08 + k * 0.16, 0.07, z), Vector3(0.025, 0.09, 0.025), Color(0.7, 0.72, 0.75))
	_banda.mesh = s.commit()
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.vertex_color_use_as_albedo = true
	_banda.material_override = m
	_banda.rotation.y = atan2(g.x, g.z)
	_banda_d = g
	_banda_semi = semi
	add_child(_banda)
	_banda.global_position = mundo.a_local(Vector3(p.x, maxf(mundo.altura(p), p.y - 0.3), p.z))

func _quitar_banda() -> void:
	if _banda:
		_banda.queue_free()
		_banda = null

func _vigilar_banda(yo: Vector3) -> void:
	if _banda == null:
		return
	var r := yo - mundo.a_absoluta(_banda.global_position)
	if absf(r.dot(_banda_d)) < 1.6 and absf(r.dot(Vector3(-_banda_d.z, 0, _banda_d.x))) < _banda_semi + 0.8 and coche.en_suelo:
		coche.pinchado = 9.0
		pinchos.emit()
		_quitar_banda()
	elif r.length() > 420.0:
		_quitar_banda()
