class_name Policia
extends Node3D
# Patrullas aparcadas por las calles, con las luces apagadas. Solo persiguen si pasas a su lado por encima del límite de la calle.
signal nivel_cambiado(n: int)
signal escapado(premio: int)
signal atrapado(multa: int)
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
			p.reset_physics_interpolation())

# Nombre del cuerpo que persigue, para los avisos.
func quien() -> String:
	for p in patrullas:
		if p.persigue:
			return CUERPOS[p.cuerpo]["nombre"]
	return "policía"

# Persecución provocada por un encargo: empieza ya con varias estrellas.
func llamar(n: int) -> void:
	if nivel == 0:
		_empezar()
	_persecucion = [0.0, 0.0, 26.0, 61.0][clampi(n, 1, 3)]

func retirar() -> void:
	for p in patrullas:
		p.queue_free()
	patrullas.clear()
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
		var cuerpo := cuerpo_en(w, c["arista"])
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
		p.con_bordillo = coche.con_bordillo
		p.colocar(mundo.a_local(w) + Vector3(0, 0.05, 0), atan2(g.x, g.z))
		patrullas.append(p)
		return

func _physics_process(dt: float) -> void:
	if coche == null:
		return
	_reloj += dt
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
			if d < VE and absf(q.y - yo.y) < 4.0 and limite > 0 and absf(coche.vel) * 3.6 > limite + MARGEN:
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
	_preso = _preso + dt if cerca < 8.5 and coche.v.length() < 3.0 else maxf(0.0, _preso - dt)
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
	if d < 42.0 and absf(yo.y - q.y) < 4.0:
		var m := yo + coche.v * clampf(d / 45.0, 0.0, 0.8) - q
		var falta := wrapf(atan2(m.x, m.z) - p.rumbo, -PI, PI)
		p.in_giro = clampf(-falta * 2.6, -1, 1)
		p.in_freno = 0.0
		p.in_gas = 1.0 if p.vel < coche.v.length() + 7.0 else 0.0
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
	p.t_parado = p.t_parado + dt if absf(p.vel) < 1.5 and d > 12.0 else 0.0
	if p.t_parado > 3.0:
		patrullas.erase(p)
		p.queue_free()
