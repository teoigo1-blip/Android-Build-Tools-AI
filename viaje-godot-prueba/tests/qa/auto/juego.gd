extends Node
# Prueba del juego: carreras con rivales, calles cerradas, bordillos, dinero, taller, policía. godot --headless --path . --fixed-fps 60 res://tests/qa/auto/juego.tscn
var m: Node
var fallos := 0

func ok(n: String, bien: bool, dato := "") -> void:
	print("%s  %s  %s" % ["BIEN " if bien else "FALLO", n, dato])
	fallos += 0 if bien else 1

func _ready() -> void:
	Lineas.suelto = true
	Partida.ruta = "user://partida_prueba.json"
	DirAccess.remove_absolute(Partida.ruta)
	Partida.cargar()
	m = load("res://main.tscn").instantiate()
	add_child(m)
	while not m.listo:
		await get_tree().process_frame
	seed(7)
	m.garaje.ruta_guardado = "user://garaje_prueba.json"
	Partida.comprados = {m.garaje.actual: true}
	ok("menú de inicio", m.menu.visible and m.menu.pagina == "inicio" and not get_tree().paused)
	m.menu.cerrar()
	Partida.ajustes["policia"] = false
	Partida.ajustes["clima"] = "seco"
	m._aplicar_ajustes()
	var solo := OS.get_environment("SOLO")
	if solo == "" or solo.contains("bordillo"):
		await bordillos()
	if solo == "" or solo.contains("suelo_carrera"):
		await acera_carrera()
	if solo.contains("mandos"):
		m.hud.bloqueado = false
		m.set_physics_process(true)
		await paseo_a_mano()
	if solo == "" or solo.contains("limite"):
		await limite()
	if solo == "" or solo.contains("giro"):
		await giros()
	if solo == "" or solo.contains("acera"):
		await acera()
	if solo == "" or solo.contains("carrera"):
		await carreras()
	if solo == "" or solo.contains("tienda"):
		await tienda()
	if solo == "" or solo.contains("policia"):
		await policia()
	if solo == "" or solo.contains("ronda"):
		await ronda()
	if solo == "" or solo.contains("porton"):
		await portones()
	if solo == "" or solo.contains("camino"):
		await caminos()
	if solo == "" or solo.contains("logro"):
		await logros()
	if solo == "" or solo.contains("historia"):
		await historia()
	if solo == "" or solo.contains("mando"):
		await mando()
	if solo == "" or solo.contains("reto"):
		await retos()
	if solo == "" or solo.contains("vida"):
		await vida()
	if solo == "" or solo.contains("paseo"):
		await paseo()
	print("RESULTADO: ", "TODO BIEN" if fallos == 0 else "%d FALLOS" % fallos)
	get_tree().quit(1 if fallos else 0)

func pasos(n: int) -> void:
	for i in n:
		await get_tree().physics_frame

# El coche se lanza a fondo contra los bordes de calles de verdad: no debe acabar fuera de la calzada.
func bordillos() -> void:
	var c: CocheArcade = m.coche
	var g: Grafo = m.grafo
	m.set_physics_process(true)
	var salidas := 0
	var n := 0
	var peor := 0.0
	for p in [Vector3(-150, 0, 60), Vector3(560, 0, -150), Vector3(-420, 0, -560), Vector3(-900, 0, 300), Vector3(1100, 0, -200), Vector3(-1500, 0, 0), Vector3(-300, 0, -1200), Vector3(2300, 0, -300)]:
		for giro in [-0.6, 0.6]:
			var q := g.cercana(p, Vector3.ZERO, 300.0)
			if q.is_empty():
				continue
			var via: int = q["arista"] * 2
			var d := g.direccion(via)
			m.reaparecer_en(g.punto_carril(via, 0, g.largo(via) * 0.5), atan2(d.x, d.z), "prueba")
			m.hud.bloqueado = false
			for i in 240:
				await get_tree().physics_frame
				if m.mundo.lista(m.mundo.a_absoluta(c.global_position)) and i > 100:
					break
			m.set_physics_process(false)
			m.acera.bajar()      # aquí se prueba el bordillo cerrado
			c.set_physics_process(true)
			c.v = c.frente() * 18.0
			for i in 150:
				c.in_gas = 1.0
				c.in_freno = 0.0
				c.in_giro = giro if i < 45 else 0.0
				await get_tree().physics_frame
				var e: Dictionary = g.cercana(m.mundo.a_absoluta(c.global_position), Vector3.ZERO, 60.0)
				var w: Vector3 = m.mundo.a_absoluta(c.global_position)
				var f: float = Vector2(e["punto"].x - w.x, e["punto"].z - w.z).length() - g.ancho[e["arista"]] / 2.0 if not e.is_empty() else 99.0
				peor = maxf(peor, f)
				if f > 5.0:
					salidas += 1
					print("   fuera en ", m.mundo.a_absoluta(c.global_position), " ", g.nombres[g.nombre[e["arista"]]] if not e.is_empty() else "")
					break
			m.set_physics_process(true)
			n += 1
	ok("los bordillos no dejan salir de la calle", salidas == 0, "%d intentos, %d salidas, máximo %.1f m más allá del borde" % [n, salidas, peor])

# Entrar en bocacalles a buen paso: el jugador pulsa el lado unos metros antes y suelta al quedar enfilado.
func giros() -> void:
	var c: CocheArcade = m.coche
	var g: Grafo = m.grafo
	var casos := []
	for k in g.a.size():
		if casos.size() >= 24:
			break
		var via := k * 2
		if g.clase[k] < 2 or g.clase[k] > 5 or absf(g.nodos[g.a[k]].x) > 1600 or absf(g.nodos[g.a[k]].z) > 1600 or hash(k) % 3:
			continue
		var n := g.extremo(via, true)
		if g.salidas[n].size() < 3 or casos.any(func(q): return g.nodos[q[1]].distance_to(g.nodos[n]) < 120.0):
			continue
		# hay que llegar recto desde al menos 45 m
		var ini := via
		var largo := g.largo(via)
		var bien := true
		while largo < 48.0 and bien:
			bien = false
			for j in g.incidentes(g.extremo(ini, false)):
				for v in [j * 2, j * 2 + 1]:
					if g.extremo(v, true) == g.extremo(ini, false) and v >> 1 != ini >> 1 and (g.unico[j] == 0 or v & 1 == 0) and g.direccion(v).dot(g.direccion(via)) > 0.97 and not bien:
						ini = v
						largo += g.largo(v)
						bien = true
		if not bien:
			continue
		var d := g.direccion(via)
		var der := Vector3(-d.z, 0, d.x)
		for v in g.salidas[n]:
			var w := atan2(g.direccion(v).dot(der), g.direccion(v).dot(d))
			if v >> 1 != k and absf(w) > 1.1 and absf(w) < 2.0 and g.largo(v) > 25.0:
				casos.append([ini, n, v, signf(w), largo])
				break
	var golpes := [0]
	var oir := func(contra, _p, _n, borde):
		golpes[0] += 1 if contra > 1.5 else 0
		if contra > 1.5 and m.ayuda.nivel == 1 and OS.has_environment("VER"):
			var y: GiroCalle = m.ayuda.giro
			print("   golpe ", snappedf(contra, 0.1), " bordillo ", borde, " v ", snappedf(c.vel, 0.1), " activo ", y.activo, " k ", y._k, "/", y._ini, "-", y._fin, " vc ", snappedf(y.v_curva, 0.1), " giro ", snappedf(c.in_giro, 0.1))
	c.choque.connect(oir)
	var antes: int = m.ayuda.nivel
	var datos := {}
	var casos_mal := {}
	for nivel in [0, 1]:
		Partida.ajustes["ayuda"] = nivel
		m.ayuda.nivel = nivel
		golpes[0] = 0
		var entra := 0
		var vmed := 0.0
		var tirones := 0.0
		for q in casos:
			var via: int = q[0]
			var nodo: Vector3 = g.nodos[q[1]]
			m.conductor = func(): c.in_gas = 0.0
			var ds := g.direccion(via)
			m.reaparecer_en(g.punto_carril(via, 0 if q[3] < 0 else 9, maxf(0.0, q[4] - 60.0)), atan2(ds.x, ds.z), "prueba")
			await pasos(20)
			var espera := 0
			while (not m.mundo.lista(m.mundo.a_absoluta(c.global_position)) or m.mundo.ocupado()) and espera < 900:
				espera += 1
				await get_tree().physics_frame
			c.v = c.frente() * 15.0
			var dir := g.direccion(q[2])
			var st := {"pulsa": false, "ya": false}
			m.conductor = func():
				var p: Vector3 = m.mundo.a_absoluta(c.global_position)
				var cerca := Vector2(p.x - nodo.x, p.z - nodo.z).length()
				var enfilado := absf(wrapf(atan2(dir.x, dir.z) - c.rumbo, -PI, PI))
				if cerca < 19.0 and not st["ya"]:
					st["pulsa"] = true
				if st["pulsa"] and enfilado < 0.30:
					st["pulsa"] = false
					st["ya"] = true
				c.in_gas = 1.0 if c.vel < 14.0 else 0.0
				c.in_freno = 0.0
				c.in_nitro = false
				c.in_giro = q[3] if st["pulsa"] else 0.0
				m.ayuda.aplicar(c, null, 0.0, 1.0 / 60.0)
			var bien := false
			var vmin := 99.0
			var r0 := c.rumbo
			var w0 := 0.0
			for i in 60 * 7:
				await get_tree().physics_frame
				var w1 := wrapf(c.rumbo - r0, -PI, PI) * 60.0
				tirones += absf(w1 - w0)
				w0 = w1
				r0 = c.rumbo
				if nivel == 1 and i % 12 == 0 and OS.has_environment("TRAZA"):
					print("    i ", i, " p ", (m.mundo.a_absoluta(c.global_position) - nodo).snapped(Vector3(0.1, 0.1, 0.1)), " v ", snappedf(c.vel, 0.1), " activo ", m.ayuda.giro.activo, " tope ", snappedf(c.tope_giro, 0.1), " pulsa ", st["pulsa"], " g ", snappedf(c.in_giro, 0.1), " via ", m.ayuda._via >> 1, " sal ", m.ayuda.giro.via_salida >> 1, " d ", snappedf(m.ayuda._d, 0.1))
				if st["pulsa"]:
					vmin = minf(vmin, c.vel)
				var p: Vector3 = m.mundo.a_absoluta(c.global_position)
				var o := p - nodo
				if o.dot(dir) > 18.0:
					bien = absf(o.dot(Vector3(-dir.z, 0, dir.x))) < g.ancho[q[2] >> 1] / 2.0 + 0.5
					break
			if OS.has_environment("VER"):
				print("  nivel ", nivel, " en ", nodo, " lado ", q[3], " entra ", bien, " vmin ", snappedf(vmin * 3.6, 1), " golpes ", golpes[0], " ", g.nombres[g.nombre[q[2] >> 1]])
			if vmin > 98.0:
				casos_mal[via] = true      # no se llega al cruce en línea recta: no cuenta
				continue
			entra += 1 if bien else 0
			vmed += minf(vmin, 15.0) * 3.6 / casos.size()
		datos[nivel] = [entra, golpes[0], vmed, tirones / casos.size()]
	c.choque.disconnect(oir)
	casos = casos.filter(func(q): return not casos_mal.has(q[0]))
	m.ayuda.nivel = antes
	m.conductor = Callable()
	ok("la ayuda mete el coche en la bocacalle", casos.size() >= 12 and datos[1][0] >= casos.size() * 0.9 and datos[1][1] < datos[0][1], "%d cruces; sin ayuda entra en %d con %d golpes; con ayuda en %d con %d golpes, a %.0f km/h de media" % [casos.size(), datos[0][0], datos[0][1], datos[1][0], datos[1][1], datos[1][2]])

# Despacio se puede subir a la acera para dar la vuelta; circular por ella, no.
func acera() -> void:
	var c: CocheArcade = m.coche
	var g: Grafo = m.grafo
	var vueltas := 0
	var n := 0
	var t_medio := 0.0
	var devueltos := [0]
	var f := func(): devueltos[0] += 1
	m.acera.devolver.connect(f)
	var orden := [0.0, 0.0, 0.0]      # giro, gas y freno que manda la prueba
	m.conductor = func():
		c.in_giro = orden[0]
		c.in_gas = orden[1]
		c.in_freno = orden[2]
	for p in [Vector3(-420, 0, -560), Vector3(-300, 0, -1200), Vector3(-900, 0, 300), Vector3(560, 0, -150)]:
		var q := g.cercana(p, Vector3.ZERO, 300.0)
		var via: int = q["arista"] * 2
		var d := g.direccion(via)
		m.reaparecer_en(g.punto_carril(via, 0, g.largo(via) * 0.5), atan2(d.x, d.z), "prueba")
		orden[0] = 0.0
		orden[1] = 0.0
		await pasos(90)
		while not m.mundo.lista(m.mundo.a_absoluta(c.global_position)) or m.mundo.ocupado():
			await get_tree().physics_frame
		var r0 := c.rumbo
		var girado := 0.0
		var ant := c.rumbo
		orden[0] = -1.0
		var t := 0
		var atras := 0      # si una fachada no deja seguir, marcha atrás como haría el jugador
		var marca := 0.0
		while absf(girado) < 2.9 and t < 60 * 12:
			if t % 45 == 44 and atras == 0:
				if absf(girado) - marca < 0.15:
					atras = 100
				marca = absf(girado)
			if atras > 0:
				atras -= 1
				marca = absf(girado)
			orden[0] = 1.0 if atras > 0 else -1.0
			orden[1] = 1.0 if atras == 0 and c.vel < 3.4 else 0.0
			orden[2] = 1.0 if atras > 0 and c.vel > -3.0 else 0.0
			await get_tree().physics_frame
			if t % 60 == 0 and OS.has_environment("VER"):
				print("  giro ", m.mundo.a_absoluta(c.global_position), " v ", c.v.length(), " girado ", girado, " arriba ", m.acera.arriba, " ", g.nombres[g.nombre[q["arista"]]], " ", g.ancho[q["arista"]], " dev ", devueltos)
			girado += wrapf(c.rumbo - ant, -PI, PI)
			ant = c.rumbo
			t += 1
		n += 1
		orden[2] = 0.0
		vueltas += 1 if absf(girado) >= 2.9 else 0
		t_medio += t / 60.0
	ok("dar la vuelta subiendo a la acera", vueltas == n and devueltos[0] == 0, "%d de %d, %.1f s de media" % [vueltas, n, t_medio / n])
	# ahora intenta circular por ella: a fondo, recto por la acera, en mitad de varias calles largas
	var cortados := 0
	var tramos := 0
	var maxima := 0.0
	var lejos := 0.0
	for p in [Vector3(-420, 0, -560), Vector3(-300, 0, -1200), Vector3(-900, 0, 300), Vector3(560, 0, -150)]:
		var q := g.cercana(p, Vector3.ZERO, 300.0)
		var e: int = q["arista"]
		var via := e * 2
		var d := g.direccion(via)
		var w := Vector3(-d.z, 0, d.x)
		orden[1] = 0.0
		orden[0] = 0.0
		m.reaparecer_en(g.punto_carril(via, 0, g.largo(via) * 0.3), atan2(d.x, d.z), "prueba")
		await pasos(60)
		while not m.mundo.lista(m.mundo.a_absoluta(c.global_position)) or m.mundo.ocupado():
			await get_tree().physics_frame
		var ini := g.nodos[g.a[e]].lerp(g.nodos[g.b[e]], 0.3) + w * (g.ancho[e] / 2.0 + 2.0)
		c.global_position = m.mundo.a_local(ini) + Vector3(0, 0.2, 0)
		orden[1] = 1.0
		tramos += 1
		var antes: int = devueltos[0]
		for i in 60 * 16:
			await get_tree().physics_frame
			var abs: Vector3 = m.mundo.a_absoluta(c.global_position)
			if m.acera.arriba and i > 60:
				maxima = maxf(maxima, c.v.length())
				lejos = maxf(lejos, Vector2(abs.x - ini.x, abs.z - ini.z).length())
			if i % 60 == 0 and OS.has_environment("VER"):
				print("  ", abs, " v ", c.v, " arriba ", m.acera.arriba, " rec ", m.acera._recorre, " t ", m.acera._t, " suelta ", c.suelta_bordillo)
			if devueltos[0] > antes:
				break
		cortados += devueltos[0] - antes
	ok("no se puede circular por la acera", cortados == tramos and maxima < 9.0 and lejos < 50.0, "%d de %d devueltos, máxima %.0f km/h, %.0f m como mucho" % [cortados, tramos, maxima * 3.6, lejos])
	m.acera.devolver.disconnect(f)
	m.conductor = Callable()

func carreras() -> void:
	ok("carreras de serie", m.menu.predefinidas.size() >= 6, str(m.menu.predefinidas.map(func(c): return "%s %.1f km" % [c["nombre"], c["km"]])))
	var cual := OS.get_environment("CARRERA")
	for k in ([int(cual)] if cual != "" else range(m.menu.predefinidas.size())):
		var d: Dictionary = m.menu.predefinidas[k]
		await una(d, {"modo": "carrera", "vueltas": 1, "rivales": 3, "dificultad": 1})
	# una carrera creada tocando el mapa
	m.abrir_menu("editor")
	await get_tree().process_frame
	m.menu._paradas = []
	m.menu._circuito = false
	for p in [Vector3(-150, 0, 60), Vector3(330, 0, -110), Vector3(640, 0, -130)]:
		m.menu._poner_parada(p)
	m.menu._guardar()
	ok("crear una carrera en el mapa", Partida.carreras.size() == 1 and m.menu.pagina == "carreras" and get_tree().paused, "%s, %.1f km" % [Partida.carreras[0]["nombre"], Partida.carreras[0]["km"]] if Partida.carreras.size() else m.menu._info.text)
	m.menu.cerrar()
	if Partida.carreras.size():
		await una(Partida.carreras[0], {"modo": "crono", "vueltas": 1})

func una(d: Dictionary, op: Dictionary) -> void:
	if OS.has_environment("VER"):
		print(JSON.stringify({"p": d["puntos"].map(func(q): return [q[0], q[2], q[1]]), "c": d["circuito"]}))
	var antes: int = Partida.dinero
	m._correr(d, op)
	var ca: Carrera = m.carrera
	if not ca.activa():
		ok("carrera " + d["nombre"], false, m.hud.aviso)
		return
	# al jugador lo lleva la misma inteligencia que a un rival
	var yo := Rival.new()
	yo.recorrido = ca.recorrido
	yo.mundo = m.mundo
	var fin := [{}]
	var f := func(x): fin[0] = x
	ca.terminada.connect(f)
	var fueras := [0]
	var g := func():
		fueras[0] += 1
		print("   fuera en s=%d %s" % [ca.s, m.mundo.a_absoluta(m.coche.global_position)])
	ca.fuera.connect(g)
	var t := 0
	var pasa := 0
	m.conductor = func():
		if ca.corriendo():
			_conducir(ca, m.coche)
	var maxlat := 0.0
	var coste := 0.0
	var cuenta := 0
	var rec := 0
	while fin[0].is_empty() and t < 60 * 900:
		await get_tree().physics_frame
		t += 1
		if ca.corriendo():
			if cuenta == 0:
				coste = -Time.get_ticks_usec() / 1000.0
			cuenta += 1
			var q := ca.recorrido.proyectar(m.mundo.a_absoluta(m.coche.global_position), ca.s)
			maxlat = maxf(maxlat, absf(q[1]) - ca.recorrido.ancho_en(ca.s))
			if m.coche.vel > 4.0:
				pasa = 0
			if m.coche.vel < 1.0:
				pasa += 1
				if pasa % 200 == 0:
					print("   parado en s=%d de %d %s" % [ca.s, ca.recorrido.largo, m.mundo.a_absoluta(m.coche.global_position)])
					var y: CocheArcade = m.coche
					print("     lat ", snappedf(q[1], 0.1), " ancho ", snappedf(ca.recorrido.ancho_en(ca.s), 0.1), " rumbo-via ", snappedf(wrapf(y.rumbo - atan2(ca.recorrido.direccion(ca.s).x, ca.recorrido.direccion(ca.s).z), -PI, PI), 0.01), " gas ", y.in_gas, " freno ", y.in_freno, " atras ", y.marcha_atras, " tope ", y.tope_giro, " ", y.tope_acera, " lista ", m.mundo.lista(m.mundo.a_absoluta(y.global_position) + y.v * 0.6), " v ", y.v.length(), " bloq ", y.bloqueado, " rivales ", ca.rivales.map(func(r): return snappedf(r.coche.global_position.distance_to(y.global_position) if "coche" in r else r.global_position.distance_to(y.global_position), 0.1)))
					var qq := PhysicsShapeQueryParameters3D.new()
					var sf := SphereShape3D.new()
					sf.radius = 2.8
					qq.shape = sf
					qq.transform.origin = y.global_position + Vector3(0, 1.0, 0)
					qq.collision_mask = y.collision_mask
					qq.exclude = [y.get_rid()]
					for z in y.get_world_3d().direct_space_state.intersect_shape(qq, 8):
						print("     toca ", z["collider"], " capa ", z["collider"].collision_layer, " padre ", z["collider"].get_parent())
					ca.volver()
					rec += 1
					if rec > 3:
						break
	ca.terminada.disconnect(f)
	ca.fuera.disconnect(g)
	yo.free()
	m.conductor = Callable()
	var r := ca.rivales.map(func(x): return "%s %s" % [x.apodo, ("%.0f s" % x.fin) if x.fin >= 0 else "%d m" % int(x.s)])
	ok("carrera %s (%s)" % [d["nombre"], op["modo"]], not fin[0].is_empty() and fueras[0] == 0 and rec == 0, "%.1f km, %d vallas, %.0f s, puesto %s, premio %d, atascos %d, fuera %d, lateral máx %.1f, %.2f ms por fotograma, rivales %s" % [ca.recorrido.largo / 1000.0, ca.recorrido.cortes.size(), ca.tiempo, fin[0].get("puesto"), Partida.dinero - antes, rec, fueras[0], maxlat, (coste + Time.get_ticks_usec() / 1000.0) / maxi(cuenta, 1), r])
	await pasos(150)
	m._al_elegir("abandonar", null)
	await pasos(5)

func _conducir(ca: Carrera, c: CocheArcade) -> void:
	var s := ca.s
	var p: Vector3 = m.mundo.a_absoluta(c.global_position)
	var mira := 7.0 + c.vel * 0.42
	var d := ca.recorrido.punto(s + mira) - p
	var falta := wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI)
	var tope := ca.recorrido.velocidad(s + c.vel * 0.12) * 0.85
	c.in_giro = clampf(-falta * 2.9, -1, 1)
	c.in_gas = 1.0 if c.vel < tope else 0.0
	c.in_freno = 0.6 if c.vel > tope + 2.0 else 0.0
	c.in_nitro = false

func tienda() -> void:
	var g: Garaje = m.garaje
	Partida.dinero = 100000
	var precios := g.catalogo.fichas.map(func(f): return Garaje.precio(f))
	ok("precios", precios.min() >= 3000 and precios.max() <= 70000, "de %d a %d" % [precios.min(), precios.max()])
	for t in ["t", "c"]:
		m._llevar(t, true)
		for i in 400:
			await get_tree().physics_frame
			if m.hud.lugar == t:
				break
			if m.garaje.visible:
				break
			# la grúa deja el coche delante del portón: basta con entrar
			if m.lugares.en_porton:
				m.conductor = func(): m.coche.in_gas = 0.35; m.coche.in_giro = 0.0; m.coche.in_freno = 0.0
		m.conductor = Callable()
		var nave: bool = m.garaje.visible
		ok("grúa hasta " + ("el taller" if t == "t" else "el concesionario"), m.hud.lugar == t or nave, "%s%s" % [m.lugares.actual.get("calle", ""), ", entrando por el portón" if nave else ""])
		if not nave:
			m._entrar()
		if t == "t":
			var antes: int = Partida.dinero
			g._poner("pintura", "#0a4fc4" if g.datos()["pintura"] != "#0a4fc4" else "#a30a0a")
			g._poner("motor", 2)
			var c := g.coste()
			g._pagar_taller()
			ok("pagar en el taller", c == 200 + 1200 + 3000 and Partida.dinero == antes - c and g.coste() == 0, str(c))
			g._poner("neon", "#ff1f8f")
			g.cerrar()
			ok("salir sin pagar lo deja como estaba", g.datos()["neon"] != "#ff1f8f")
			m.visual.abollar(m.coche.global_position + m.coche.frente() * 2.0 + Vector3(0, 0.6, 0), 20.0)
			ok("abolladura", m.visual.danio > 0.05)
		else:
			g._cambiar(1)
			var id: String = g._probando
			g._comprar()
			ok("comprar un coche", Partida.comprados.has(id) and g.actual == id, "%s, quedan %d" % [id, Partida.dinero])
			g.cerrar()

func policia() -> void:
	Partida.ajustes["policia"] = true
	m._aplicar_ajustes()
	m.reaparecer_en(m._punto_salida()[0], m._punto_salida()[1], "prueba")
	await pasos(60)
	m.policia._empezar()
	var cerca := INF
	var pillado := [0]
	m.policia.atrapado.connect(func(x): pillado[0] = x)
	for i in 60 * 40:
		await get_tree().physics_frame
		m.coche.in_gas = 0.0
		if OS.has_environment("VER") and i % 120 == 0:
			print("  ", m.policia.nivel, m.policia.patrullas.map(func(x): return [int(x.global_position.distance_to(m.coche.global_position)), snappedf(x.vel, 0.1), x.persigue, x.piloto.ruta.size(), x.piloto.i, x.in_gas, x.in_freno, m.mundo.a_absoluta(x.global_position)]))
		for p in m.policia.patrullas:
			cerca = minf(cerca, p.global_position.distance_to(m.coche.global_position))
		if pillado[0] > 0:
			break
	ok("la patrulla llega y detiene a un coche parado", pillado[0] > 0, "mínimo %.1f m, multa %d" % [cerca, pillado[0]])

func esperar_suelo() -> void:
	var k := 0
	while (not m.mundo.lista(m.mundo.a_absoluta(m.coche.global_position)) or m.mundo.ocupado()) and k < 1200:
		k += 1
		await get_tree().physics_frame

# Una patrulla aparcada solo sale si pasas a su lado por encima del límite.
func ronda() -> void:
	var po: Policia = m.policia
	var c: CocheArcade = m.coche
	Partida.ajustes["policia"] = true
	Partida.ajustes["trafico"] = 0
	m._aplicar_ajustes()
	var respeto := [0]
	po.respetada.connect(func(): respeto[0] += 1)
	var s: Array = m._punto_salida()
	m.conductor = func(): c.in_gas = 0.0; c.in_giro = 0.0; c.in_freno = 0.0
	m.reaparecer_en(s[0], s[1], "prueba")
	await esperar_suelo()
	# muy deprisa y con choques, pero sin patrullas cerca
	po.retirar()
	po._t = 9999.0
	for k in 90:
		c.v = c.frente() * 45.0
		if k % 15 == 0:
			c.golpe_a_coche.emit(12.0)
		await get_tree().physics_frame
	ok("correr y chocar sin patrulla al lado no la trae", po.nivel == 0 and po.patrullas.is_empty())
	m.reaparecer_en(s[0], s[1], "prueba")
	await esperar_suelo()
	var p: Policia.Patrulla = null
	for k in 400:
		if po.patrullas.is_empty():
			po._nueva(1.0, false)
		await get_tree().physics_frame
		if not po.patrullas.is_empty():
			p = po.patrullas[0]
			break
	ok("hay patrulla aparcada, con las luces apagadas", p != null and not p.persigue)
	if p == null:
		return
	po._t = 9999.0
	await pasos(90)
	var e: Dictionary = m.grafo.cercana(m.mundo.a_absoluta(p.global_position), p.frente(), 30.0)
	var via: int = e["arista"] * 2 + e["sentido"]
	var lim: int = m.grafo.limite[e["arista"]]
	ok("aparcada pegada al bordillo", e["distancia"] > m.grafo.ancho[e["arista"]] / 2.0 - 1.4 and e["distancia"] < m.grafo.ancho[e["arista"]] / 2.0 + 1.0, "a %.1f m del eje en una calle de %.1f" % [e["distancia"], m.grafo.ancho[e["arista"]]])
	for caso in [[lim - 4, false], [lim + 30, true]]:
		var g: Vector3 = m.grafo.direccion(via)
		var eje: Vector3 = e["punto"]
		var lado: float = -m.grafo.ancho[e["arista"]] / 2.0 + 1.6 if m.grafo.unico[e["arista"]] else 1.0
		var ini: Vector3 = eje - g * 20.0 + Vector3(-g.z, 0, g.x) * lado
		m.reaparecer_en(ini, atan2(g.x, g.z), "prueba")
		po.nivel = 0
		p.persigue = false
		await pasos(3)
		m.hud.limite = lim
		for k in 110:
			c.v = g * float(caso[0]) / 3.6
			c.rumbo = atan2(g.x, g.z)
			m.hud.limite = lim
			await get_tree().physics_frame
			if po.nivel > 0:
				break
		ok("pasar a %d por una calle de %d: %s" % [caso[0], lim, "persigue" if caso[1] else "no persigue"], (po.nivel > 0) == caso[1], "respetada %d" % respeto[0])
	po.retirar()
	m.conductor = Callable()
	Partida.ajustes["policia"] = false
	Partida.ajustes["trafico"] = 1
	m._aplicar_ajustes()

# Entrar conduciendo en talleres y concesionarios: el portón se abre, se entra con la ayuda de giro y se vuelve a salir.
func portones() -> void:
	var c: CocheArcade = m.coche
	var g: Grafo = m.grafo
	Partida.ajustes["trafico"] = 0
	m._aplicar_ajustes()
	var l: Array = m.lugares.lista().filter(func(q): return q.has("u") and Vector2(q["x"], q["z"]).length() < 7000.0 and m.lugares.situar(q))
	ok("talleres y concesionarios con portón", m.lugares.lista().filter(func(q): return q.has("u")).size() > 100, "%d en la provincia, %d cerca" % [m.lugares.lista().filter(func(q): return q.has("u")).size(), l.size()])
	l.sort_custom(func(a, b): return hash(a["n"]) < hash(b["n"]))
	var entra := 0
	var sale := 0
	var n := 0
	for q in l:
		if n >= 14:
			break
		var d := Vector3(sin(q["rumbo"]), 0, cos(q["rumbo"]))
		var e := g.cercana(q["p"], d, 30.0, 6)
		if e.is_empty():
			continue
		var via: int = e["arista"] * 2 + e["sentido"]
		var s: float = g.largo(via) * (e["t"] if e["sentido"] == 0 else 1.0 - e["t"])
		if s < 20.0:
			continue
		n += 1
		d = g.direccion(via)
		var dentro := Vector3(sin(q["giro"]), 0, cos(q["giro"]))
		var lado := signf(dentro.dot(Vector3(-d.z, 0, d.x)))
		m.conductor = func(): c.in_gas = 0.0
		m.reaparecer_en(g.punto_carril(via, 9 if lado > 0.0 else 0, maxf(1.0, s - 38.0)), atan2(d.x, d.z), "prueba")
		await esperar_suelo()
		await pasos(45)
		m.lugares._ya = -1
		c.v = c.frente() * 8.0
		var u: Vector3 = m.lugares._umbral(q)
		m.conductor = func():
			var p: Vector3 = m.mundo.a_absoluta(c.global_position)
			var falta := (u - p).dot(d)
			c.in_freno = 0.0
			c.in_nitro = false
			c.in_gas = 1.0 if c.vel < 10.0 else 0.0
			c.in_giro = lado if falta < 17.0 and absf(wrapf(q["giro"] - c.rumbo, -PI, PI)) > 0.25 else 0.0
			m.ayuda.locales = m.lugares.locales
			m.ayuda.aplicar(c, null, 0.0, 1.0 / 60.0)
		for k in 60 * 12:
			await get_tree().physics_frame
			if OS.has_environment("TRAZA") and k % 30 == 0 and n <= 4:
				var w: Vector3 = m.mundo.a_absoluta(c.global_position) - u
				print("   ", n, " calle ", snappedf(w.dot(d), 0.1), " dentro ", snappedf(w.dot(dentro), 0.1), " v ", snappedf(c.vel, 0.1), " giro ", snappedf(c.in_giro, 0.1), " act ", m.ayuda.giro.activo, " esp ", m.ayuda.giro.espera, " loc ", m.lugares.locales.size(), " sb ", c.suelta_bordillo, " lado ", lado, " d ", snappedf(m.ayuda._d, 0.1))
			if m.garaje.visible:
				break
		var bien: bool = m.garaje.visible
		entra += int(bien)
		if not bien:
			print("   no entra: %s en %s, a %.1f m del umbral, v %.1f" % [q["tipo"], str(u.round()), m.mundo.a_absoluta(c.global_position).distance_to(u), c.vel])
			continue
		m.conductor = func(): c.in_gas = 0.0
		m.garaje.cerrar()
		await pasos(20)
		m.conductor = func():
			var p: Vector3 = m.mundo.a_absoluta(c.global_position)
			var fuera := -(p - u).dot(dentro)
			c.in_gas = 1.0 if c.vel < 5.0 else 0.0
			c.in_freno = 0.0
			c.in_giro = 0.0 if fuera < 2.2 else clampf(-wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI) * 2.5, -1, 1)
		var fuera_ok := false
		for k in 60 * 8:
			await get_tree().physics_frame
			var p: Vector3 = m.mundo.a_absoluta(c.global_position)
			if g.cercana(p, Vector3.ZERO, 40.0)["distancia"] < q["ancho"] / 2.0 - 0.6 and not m.garaje.visible:
				fuera_ok = true
				break
		sale += int(fuera_ok)
		if not fuera_ok:
			print("   no sale: %s en %s" % [q["tipo"], str(u.round())])
	m.conductor = Callable()
	Partida.ajustes["trafico"] = 1
	m._aplicar_ajustes()
	ok("entrar por el portón", entra >= n - 1, "%d de %d" % [entra, n])
	ok("salir a la calle", sale >= entra - 1, "%d de %d" % [sale, entra])

# Peatonales y carriles del campo: se entra desde la calle y se circula por ellos sin salirse ni hundirse.
func caminos() -> void:
	var c: CocheArcade = m.coche
	var g: Grafo = m.grafo
	Partida.ajustes["trafico"] = 0
	m._aplicar_ajustes()
	for cl in [Grafo.PEATONAL, Grafo.CARRIL]:
		var casos := []
		for k in g.a.size():
			if g.clase[k] != cl or hash(k) % 5 or casos.size() >= 14 or Vector2(g.nodos[g.a[k]].x, g.nodos[g.a[k]].z).length() > 9000.0:
				continue
			for via in [k * 2, k * 2 + 1]:
				if via & 1 and g.unico[k] or g.largo(via) < 16.0:
					continue
				var n := g.extremo(via, false)
				for j in g.incidentes(n):
					var en := j * 2 if g.extremo(j * 2, true) == n else j * 2 + 1
					if g.clase[j] < 7 and g.clase[j] > 1 and g.largo(en) > 14.0 and g.direccion(en).dot(g.direccion(via)) > -0.5 and not casos.any(func(q): return g.nodos[g.extremo(q[1], false)].distance_to(g.nodos[n]) < 90.0):
						casos.append([en, via])
						break
		var bien := 0
		for q in casos:
			var d := g.direccion(q[0])
			m.conductor = func(): c.in_gas = 0.0
			m.reaparecer_en(g.nodos[g.extremo(q[0], false)].lerp(g.nodos[g.extremo(q[0], true)], 1.0 - 13.0 / g.largo(q[0])), atan2(d.x, d.z), "prueba")
			await esperar_suelo()
			await pasos(20)
			var fin := g.nodos[g.extremo(q[1], false)].lerp(g.nodos[g.extremo(q[1], true)], minf(1.0, 30.0 / g.largo(q[1])))
			var nodo := g.nodos[g.extremo(q[1], false)]
			var h := g.direccion(q[1])
			m.conductor = func():
				var p: Vector3 = m.mundo.a_absoluta(c.global_position)
				var s := maxf(0.0, (p - nodo).dot(h))
				var mira := nodo + h * (s + 5.0) if p.distance_to(nodo) < 7.0 or s > 2.0 else nodo
				var w := mira - p
				c.in_giro = clampf(-wrapf(atan2(w.x, w.z) - c.rumbo, -PI, PI) * 2.6, -1, 1)
				c.in_gas = 1.0 if c.vel < 5.5 else 0.0
				c.in_freno = 0.0
				c.in_nitro = false
			var llega := false
			for k in 60 * 14:
				await get_tree().physics_frame
				if m.mundo.a_absoluta(c.global_position).distance_to(fin) < 3.5:
					llega = true
					break
			var y: float = m.mundo.altura(m.mundo.a_absoluta(c.global_position))
			llega = llega and absf(c.global_position.y - y) < 1.2
			bien += int(llega)
			if not llega:
				print("   no llega: clase %d en %s, queda a %.1f m" % [cl, str(nodo.round()), m.mundo.a_absoluta(c.global_position).distance_to(fin)])
		ok("entrar en " + ("calles peatonales" if cl == Grafo.PEATONAL else "carriles del campo"), casos.size() > 7 and bien >= casos.size() - 2, "%d de %d" % [bien, casos.size()])
	m.conductor = Callable()
	# el GPS y las carreras no los usan
	var n := 0
	var r := g.ruta(Vector3(-150, 0, 60), Vector3.FORWARD, g.nodo_de_calle("Paseo Marítimo Pablo Ruiz Picasso", Vector3(2500, 0, -300)))
	for k in r.size() - 1:
		var e := g.cercana((r[k] + r[k + 1]) / 2.0, Vector3.ZERO, 20.0)
		n += int(not e.is_empty() and g.clase[e["arista"]] > 6)
	ok("el GPS no mete por peatonales", r.size() > 5 and n <= 1, "%d de %d tramos" % [n, r.size()])
	Partida.ajustes["trafico"] = 1
	m._aplicar_ajustes()

func logros() -> void:
	ok("lista de logros", Logros.LISTA.size() >= 30 and Logros.LISTA.all(func(l): return l.size() == 6))
	var n := Logros.hechos()
	Partida.vistos = {}
	Partida.logros.erase("mon5")
	var antes: int = Partida.dinero
	m.medir_siempre = true
	m.conductor = func(): m.coche.in_gas = 0.0
	var l: Array = m.monumentos.lista
	ok("monumentos con nombre", l.size() > 250 and m.monumentos.por_pueblos().size() > 60, "%d en %d poblaciones" % [l.size(), m.monumentos.por_pueblos().size()])
	var hechos := 0
	for q in l:
		if hechos >= 6 or Vector2(q[2], q[3]).length() > 2500.0:
			continue
		var e: Dictionary = m.grafo.cercana(Vector3(q[2], 8, q[3]), Vector3.ZERO, 60.0)
		if e.is_empty() or e["distancia"] > 45.0:
			continue
		m.reaparecer_en(e["punto"], 0.0, "prueba")
		await esperar_suelo()
		await pasos(50)
		hechos += 1
	await pasos(80)
	ok("descubrir monumentos al pasar", Partida.vistos.size() >= 5, "%d vistos" % Partida.vistos.size())
	ok("el logro se concede y paga", Partida.logros.has("mon5") and Partida.dinero > antes and Logros.hechos() > n, "%d logros" % Logros.hechos())
	Partida.guardar()
	var v: int = Partida.vistos.size()
	Partida.cargar()
	ok("logros y monumentos quedan guardados", Partida.vistos.size() == v and Partida.logros.has("mon5"))
	m.medir_siempre = false
	m.conductor = Callable()

func historia() -> void:
	var mal := []
	for c in 4:
		for k in 4:
			var r: Array = m.historia.preparar(c, k)
			var quiero: float = Historia.CAPS[c]["pruebas"][k][2] if k < 3 else 2.6 + 0.35 * Historia.CAPS[c]["nivel"]
			if r.is_empty() or absf(r[0]["km"] - quiero) > quiero * 0.35:
				mal.append("%d:%d %s" % [c, k, "" if r.is_empty() else str(r[0]["km"]) + " de " + str(quiero)])
	ok("historia: las 16 pruebas de la capital tienen recorrido", mal.is_empty(), str(mal))
	m.historia.actual = []
	var cerrados := 0
	for c in range(1, 9):
		cerrados += int(m.historia.falta(c) != "")
	ok("historia: empieza solo con el primer capítulo", m.historia.falta(0) == "" and cerrados == 8)
	m._al_elegir("historia", [0, 3])
	await pasos(120)
	ok("historia: el duelo arranca con un rival y el coche del jefe", m.carrera.activa() and m.carrera.rivales.size() == 1)
	m.historia.actual = [0, 3]
	var antes := Partida.dinero
	var h: Dictionary = m.historia.acabar({"puesto": 1, "puntos": 0, "tiempo": 90.0})
	ok("historia: ganar al jefe da su coche y dinero", h["bien"] and Partida.comprados.has("granate") and Partida.dinero == antes + 3000, h["texto"])
	ok("historia: se abre el segundo capítulo", m.historia.falta(1) == "")
	m._al_elegir("abandonar", null)
	await pasos(30)

func _plantar(p: Vector3, g: Vector3) -> void:
	m.reaparecer_en(p, atan2(g.x, g.z), "prueba")
	m.hud.bloqueado = false
	for i in 400:
		await get_tree().physics_frame
		if i > 90 and m.mundo.lista(m.mundo.a_absoluta(m.coche.global_position)) and m.coche.en_suelo:
			break

func retos() -> void:
	var c: CocheArcade = m.coche
	Partida.ajustes["trafico"] = 0
	Partida.ajustes["retos"] = true
	m._aplicar_ajustes()
	var l := {"radar": [], "derrape": [], "salto": []}
	for x in range(-4, 4):
		for z in range(-4, 3):
			for q in m.retos.cuadro(Vector2i(x, z)):
				l[q["tipo"]].append(q)
	print("   retos en 56 km2: radares ", l["radar"].size(), " derrapes ", l["derrape"].size(), " saltos ", l["salto"].size())
	ok("retos: hay de los tres tipos", l["radar"].size() > 8 and l["derrape"].size() > 5 and l["salto"].size() > 5)
	var visto := [0, 0.0]
	m.retos.logrado.connect(func(t, _x, _e, _n): visto[0] += 1; print("   ", t, " ", _x, " estrellas ", _e))
	for tipo in ["radar", "salto"]:
		var bien := 0
		var n := 0
		for q in l[tipo].slice(0, 6):
			var g: Vector3 = q["g"]
			await _plantar(q["p"] - g * (13.0 if tipo == "salto" else 24.0), g)
			await pasos(40)
			if not m.retos._nodos.has(q["id"]):
				print("   sin montar ", q["id"])
				continue
			n += 1
			m.set_physics_process(false)
			c.set_physics_process(true)
			c.v = c.frente() * 24.0
			var antes: int = visto[0]
			for i in 200:
				c.in_gas = 1.0
				c.in_giro = 0.0
				c.in_freno = 0.0
				await get_tree().physics_frame
				if visto[0] > antes:
					break
			bien += int(visto[0] > antes)
			m.set_physics_process(true)
		ok("retos: %s registra la marca" % tipo, n >= 4 and bien >= n - 1, "%d de %d" % [bien, n])
	# encargos
	await _plantar(Vector3(-150, 8, 60), Vector3.RIGHT)
	var yo: Vector3 = m.mundo.a_absoluta(c.global_position)
	var e: Array = m.encargos.ofrecer(yo)
	ok("encargos: tres en la lista", e.size() == 3, str(e.map(func(x): return [x["tipo"], int(x["m"]), x["pago"]])))
	var r: Array = e.filter(func(x): return x["tipo"] == "reparto")
	if r.size():
		var antes := Partida.dinero
		m._al_elegir("encargo", r[0])
		await pasos(20)
		ok("encargos: en marcha", m.encargos.activo() and m.hud.mision != "", m.hud.mision)
		await _plantar(r[0]["p"], Vector3.RIGHT)
		ok("encargos: entregar paga", not m.encargos.activo() and Partida.dinero > antes, "+%d" % (Partida.dinero - antes))
	# piques
	await _plantar(Vector3(-150, 8, 60), Vector3.RIGHT)
	for i in 20:
		if m.piques._r == null:
			m.piques._poner(m.mundo.a_absoluta(c.global_position))
	ok("piques: aparece un rival aparcado", m.piques._r != null)
	if m.piques._r:
		var d: Vector3 = m.piques.donde()
		var g: Vector3 = m.piques._r.global_basis.z
		await pasos(30)
		ok("piques: el rival está apoyado en la calle", absf(m.mundo.altura(m.piques.donde()) - m.piques.donde().y) < 0.8, str(m.piques.donde()))
		m.reaparecer_en(d + Vector3(g.z, 0, -g.x) * 3.4, atan2(g.x, g.z), "prueba")
		await pasos(60)
		ok("piques: al parar a su lado se ofrece", not m.piques.actual.is_empty())
		Partida.dinero = 9000
		m._aceptar_pique()
		await pasos(60)
		ok("piques: aceptar arranca el duelo", m.carrera.activa() and m._apuesta > 0, str(m._apuesta))
		m._al_elegir("abandonar", null)

func vida() -> void:
	var t: Transporte = m.transporte
	while not t.listo():
		await get_tree().process_frame
	var l: Array = t.lineas.todos
	var tr := l.filter(func(x): return x.tren)
	var bu := l.filter(func(x): return not x.tren)
	ok("horarios: líneas de autobús y de tren", bu.size() > 60 and tr.size() > 3, "%d recorridos de bus, %d de tren: %s" % [bu.size(), tr.size(), str(tr.map(func(x): return "%s %d km" % [x.nombre, x.largo / 1000.0]).slice(0, 12))])
	if l.is_empty():
		return
	# cada recorrido llega a su última parada a su hora y nunca va hacia atrás
	var mal := []
	for x: Lineas.Trayecto in l:
		for p in mini(3, x.perfiles.size()):
			var antes := -1.0
			for k in 41:
				var s := x.donde(p, x.dura(p) * k / 40.0)
				if s < antes - 0.5:
					mal.append("%s atrás en %.0f" % [x.nombre, s])
				antes = s
			if absf(antes - x.paradas[-1]) > 1.0:
				mal.append("%s no llega" % x.nombre)
	ok("horarios: nadie va hacia atrás y todos llegan", mal.is_empty(), str(mal.slice(0, 6)))
	Lineas.dia_fijo = "L"
	Partida.ajustes["trafico"] = 1
	m._aplicar_ajustes()
	# un tren de la C1 a su paso: el reloj se pone a la hora en que pasa por un punto de su vía
	var c: Lineas.Trayecto = tr.filter(func(x): return x.nombre.begins_with("C") and x.viajes.has("L"))[0]
	await _cruzarse(c, "tren")
	# un autobús por el centro
	var cerca := bu.filter(func(x): return x.viajes.has("L") and not Lineas.cerca(x, Vector3(-150, 4, 60), 150.0).is_empty())
	ok("horarios: pasan autobuses por la Alameda", cerca.size() > 5, str(cerca.map(func(x): return x.nombre)))
	if cerca.size():
		await _cruzarse(cerca[0], "bus")
	Lineas.fijo = -1.0
	Lineas.dia_fijo = ""

# Pone al jugador junto a la mitad del recorrido y el reloj poco antes de que pase un viaje; comprueba que pasa.
func _cruzarse(x: Lineas.Trayecto, que: String) -> void:
	var t: Transporte = m.transporte
	var s := x.largo * 0.5
	for k in 200:
		if not x.oculto(s) and not x.oculto(s - 400.0) and Almacen.zona_de(x.en(s)) == "capital":
			break
		s = x.largo * k / 200.0
	var v: Array = x.viajes["L"]
	var k := (v.size() / 4) * 2
	var pf := int(v[k + 1])
	var d := 0.0
	while x.donde(pf, d) < s and d < x.dura(pf):
		d += 1.0
	var q := x.en(s)
	var g := (x.en(s + 5.0) - x.en(s - 5.0)).normalized()
	m.reaparecer_en(q + Vector3(-g.z, 0, g.x) * 22.0 + Vector3(0, 1.5, 0), atan2(g.x, g.z), "prueba")
	m.hud.bloqueado = true
	for i in 300:
		await get_tree().physics_frame
		if m.mundo.lista(q) and i > 60:
			break
	Lineas.fijo = fposmod(float(v[k]) + d - 55.0, 86400.0)
	var visto := INF
	var peor := 0.0
	for i in 60 * 75:
		await get_tree().physics_frame
		Lineas.fijo = fposmod(Lineas.fijo + 1.0 / 60.0, 86400.0)
		if que == "tren":
			for w in t.trenes:
				if w.rec:
					for b in w.coches:
						if b.visible:
							visto = minf(visto, b.position.distance_to(q))
		else:
			for w in t.buses:
				if w.rec == x:
					visto = minf(visto, w.position.distance_to(q))
					var h: float = m.mundo.altura(w.position)
					if OS.has_environment("VER") and i % 120 == 0:
						print("   bus s %.0f quiere %.0f v %.1f libre %.0f semáforo %.0f a %.0f m" % [w.s, x.donde(w.perfil, t._tiempo(w, Lineas.fijo)), w.rapidez, w.get_meta("libre", 0.0), m.semaforos.rojo_delante(w.position, Vector3(sin(w.rotation.y), 0, cos(w.rotation.y))), w.position.distance_to(q)])
					if not is_nan(h) and i % 20 == 0:
						peor = maxf(peor, h - w.position.y)
	ok("horarios: el %s de la línea %s pasa a su hora" % [que, x.nombre], visto < 30.0, "a %.0f m, sale a las %02d:%02d" % [visto, int(v[k]) / 3600, int(v[k]) / 60 % 60])
	if que == "bus":
		ok("horarios: el autobús va sobre la calle", peor < 0.8, "%.2f m hundido" % peor)
	m.hud.bloqueado = false

func _tecla(b: int) -> void:
	for p in [true, false]:
		var e := InputEventJoypadButton.new()
		e.button_index = b
		e.pressed = p
		e.pressure = 1.0 if p else 0.0
		Input.parse_input_event(e)
		for i in 3:
			await get_tree().process_frame

# Menús solo con el mando, mirar a los lados con el coche parado y guardar una foto.
func mando() -> void:
	await _tecla(JOY_BUTTON_START)
	ok("mando: Start abre el menú", m.menu.visible and m.menu.pagina == "inicio")
	await _tecla(JOY_BUTTON_DPAD_DOWN)
	await _tecla(JOY_BUTTON_DPAD_DOWN)
	var f: Control = get_viewport().gui_get_focus_owner()
	ok("mando: la cruceta recorre los botones", f is Button, f.text if f is Button else "")
	await _tecla(JOY_BUTTON_A)
	ok("mando: A entra en la página", m.menu.visible and m.menu.pagina != "inicio", m.menu.pagina)
	await _tecla(JOY_BUTTON_B)
	ok("mando: B vuelve", m.menu.visible and m.menu.pagina == "inicio")
	await _tecla(JOY_BUTTON_START)
	ok("mando: Start lo cierra", not m.menu.visible)
	print("   ui_accept: ", InputMap.action_get_events("ui_accept").map(func(x): return x.as_text()))
	var v: int = m.camara.vista
	await _tecla(JOY_BUTTON_Y)
	ok("mando: Y cambia la cámara", m.camara.vista == (v + 1) % 4)
	for k in 4:
		m.camara.poner_vista(k)
		await _plantar(m.grafo.punto_carril(m.grafo.cercana(Vector3(-150, 4, 60), Vector3.ZERO, 200.0)["arista"] * 2, 0, 2.0), Vector3.RIGHT)
		m.coche.v = Vector3.ZERO
		await pasos(5)
		m.camara.mirar(Vector2(200, 0))
		await pasos(20)
		var quieto: float = absf(m.camara.libre_y)
		m.hud.bloqueado = true
		m.coche.v = m.coche.frente() * 15.0
		await pasos(5)
		m.camara.mirar(Vector2(200, 0))
		await pasos(40)
		if k == 0 or quieto < 1.0:
			ok("mirar a los lados parado, y volver al frente al andar (vista %d)" % k, quieto > 1.0 and absf(m.camara.libre_y) < 0.5, "%.2f y %.2f" % [quieto, m.camara.libre_y])
	m.camara.poner_vista(0)
	m.hud.bloqueado = false

# Modo paseo: minutos de ciudad sin pasarse de velocidad, sin saltarse semáforos, sin golpes y sin quedarse clavado. De paso se vigila que el tráfico gire sin saltos.
func paseo() -> void:
	Partida.ajustes["policia"] = false
	Partida.ajustes["trafico"] = 2
	m._aplicar_ajustes()
	m.hud.bloqueado = false
	m.set_physics_process(true)
	if OS.has_environment("SEMILLA"):
		seed(int(OS.get_environment("SEMILLA")))
	m.reaparecer_en(m._punto_salida()[0], m._punto_salida()[1], "prueba")
	await pasos(90)
	var c: CocheArcade = m.coche
	m._al_pulsar("paseo")
	ok("paseo: arranca", m.paseo.activo and m.hud.paseo, m.hud.aviso)
	var metros := 0.0
	var exceso := 0.0
	var lim := 0
	var lim_t := 0
	var ex_en := []
	var rojos := []
	var golpes := [0, -999]
	var donde := []
	var choca := func(f, p, _n, borde):
		if f > 1.5 and not borde:
			var ya: int = Engine.get_physics_frames()
			golpes[0] += 1 if ya - golpes[1] > 60 else 0      # un roce de varios fotogramas es un solo golpe
			golpes[1] = ya
			donde.append([m.trafico.moviles.filter(func(x): return x.via >= 0 and x.global_position.distance_to(c.global_position) < 9.0).map(func(x): return [snappedf(x.rapidez, 0.1), snappedf(c.to_local(x.global_position).x, 0.1), snappedf(c.to_local(x.global_position).z, 0.1), snappedf(wrapf(x.rumbo - c.rumbo, -PI, PI), 0.1)]), m.transporte.buses.filter(func(x): return x.rec and x.global_position.distance_to(c.global_position) < 14.0).map(func(x): return [snappedf(x.rapidez, 0.1), snappedf(c.to_local(x.global_position).x, 0.1), snappedf(c.to_local(x.global_position).z, 0.1)]), snappedf(c.vel, 0.1), m.paseo.motivo, snappedf(f, 0.1), m.mundo.a_absoluta(p).round(), m.hud.calle])
	c.choque.connect(choca)
	var quieto := 0.0
	var peor := 0.0
	var peor_en := []
	var antes := {}
	var saltos := 0
	var fuera := 0.0
	var ant_rojo := 60.0
	var motivos := {}
	var saltados := []
	var fuera_en := []
	var lentos := []
	var tramo := 0.0
	var dura := 0
	for i in 60 * 420:
		await get_tree().physics_frame
		var p: Vector3 = m.mundo.a_absoluta(c.global_position)
		metros += c.vel / 60.0
		if m.hud.limite != lim:
			lim = m.hud.limite
			lim_t = 0
		lim_t += 1
		if lim_t > 90 and c.vel * 3.6 - maxf(lim, 20) > exceso:
			exceso = c.vel * 3.6 - maxf(lim, 20)
			ex_en = [p.round(), m.hud.calle, lim]
		if c.vel < 0.5:
			quieto += 1.0 / 60.0
			if OS.has_environment("VER") and i % 300 == 0 and quieto > 18.0:
				print("   parado ", snappedf(quieto, 1), " s en ", p.round(), " ", m.hud.calle, " por ", m.paseo.motivo, " libre ", snappedf(m.paseo._libre, 0.1), " aparta ", m.paseo.piloto._aparta, " aguarda ", m.paseo.piloto._aguarda)
				for x in m.transporte.buses:
					if x.rec and x.global_position.distance_to(c.global_position) < 40.0:
						print("      bus en ", c.to_local(x.global_position).round(), " v ", snappedf(x.rapidez, 0.1), " libre ", snappedf(x.get_meta("libre", 0.0), 0.1), " quieto ", snappedf(x.quieto, 1), " adelanta ", x.adelanta, " aturdido ", x.aturdido, " falta ", snappedf(x.rec.donde(x.perfil, m.transporte._tiempo(x, Lineas.fijo)) - x.s, 1), " rumbo ", snappedf(wrapf(x.rotation.y - c.rumbo, -PI, PI), 0.1))
				for x in m.trafico.moviles:
					if x.via >= 0 and x.global_position.distance_to(c.global_position) < 25.0:
						print("      coche en ", c.to_local(x.global_position).round(), " v ", snappedf(x.rapidez, 0.1), " quieto ", snappedf(x.quieto, 1), " rumbo ", snappedf(wrapf(x.rumbo - c.rumbo, -PI, PI), 0.1))
			motivos[m.paseo.motivo] = motivos.get(m.paseo.motivo, 0) + 1
			if quieto > peor:
				peor = quieto
				peor_en = [p.round(), m.hud.calle, m.paseo.motivo]
		else:
			quieto = 0.0
		# cruzar la línea de un semáforo en rojo
		for q in m.semaforos._cerca:
			var d := Vector2(p.x - q[0], p.z - q[1])
			var l: float = d.x * q[2] + d.y * q[3]
			if q[2] * c.frente().x + q[3] * c.frente().z > 0.8 and l > 0.0 and l < c.vel / 60.0 and absf(d.x * q[3] - d.y * q[2]) < q[4] and m.semaforos.estado(q) == 2:
				rojos.append([p.round(), snappedf(c.vel, 0.1)])
		for x in m.trafico.moviles:
			if x.via >= 0 and antes.has(x) and antes[x][1] == x.via:
				var a: Vector3 = m.mundo.a_absoluta(x.position)
				if Vector2(a.x - antes[x][0].x, a.z - antes[x][0].z).length() > maxf(0.6, x.rapidez / 60.0 * 2.5) and x.desvio.length() < 0.05:
					saltos += 1
					if saltados.size() < 6:
						saltados.append([a.round(), snappedf(Vector2(a.x - antes[x][0].x, a.z - antes[x][0].z).length(), 0.1), snappedf(x.s, 0.1), x.carril, x.sig])
			if x.via >= 0:
				antes[x] = [m.mundo.a_absoluta(x.position), x.via]
				if x.sig >= 0 and i % 30 == 0:
					var a2: Vector3 = m.mundo.a_absoluta(x.position)
					# contra su propia calle y las dos del giro: la más cercana puede ser otra paralela
					var w := INF
					for v in [x.via, x.sig, x.previa]:
						if v >= 0:
							var u: Vector3 = m.grafo.nodos[m.grafo.extremo(v, false)]
							var z: Vector3 = m.grafo.nodos[m.grafo.extremo(v, true)]
							w = minf(w, Geometry2D.get_closest_point_to_segment(Vector2(a2.x, a2.z), Vector2(u.x, u.z), Vector2(z.x, z.z)).distance_to(Vector2(a2.x, a2.z)) - m.grafo.ancho[v >> 1] * 0.5)
					if w > fuera:
						fuera = w
						fuera_en = [a2.round(), snappedf(x.s, 0.1), snappedf(m.grafo.largo(x.via), 0.1), snappedf(x.giro, 0.01), snappedf(x.giro_p, 0.01), snappedf(x.desvio.length(), 0.1), snappedf(x.medio, 0.1)]
			else:
				antes.erase(x)
		if OS.has_environment("VER") and not lentos.is_empty() and lentos[-1][0] > i / 60 - 21 and i % 60 == 0 and c.vel < 3.0 and m.paseo._libre > 50.0:
			var u: Piloto = m.paseo.piloto
			print("   despacio ", i / 60, " s ", p, " rumbo ", snappedf(rad_to_deg(c.rumbo), 1), " v ", snappedf(c.vel, 0.1), " gas ", snappedf(c.in_gas, 0.1), " freno ", snappedf(c.in_freno, 0.1), " giro ", snappedf(c.in_giro, 0.1), " tope ", snappedf(u.tope, 0.1), " i ", u.i, "/", u.ruta.size(), " ruta ", u.ruta.slice(maxi(0, u.i - 1), u.i + 4))
		if i % 600 == 599:
			if metros - tramo < 15.0:
				lentos.append([i / 60, p.round(), m.hud.calle, m.paseo.motivo, snappedf(metros - tramo, 1)])
			tramo = metros
		dura = i / 60
		if not m.paseo.activo:
			break
	c.choque.disconnect(choca)
	ok("paseo: sigue circulando solo", m.paseo.activo and metros > 1500.0, "%.1f km en %d s (activo %s) en %s; parado por %s; despacio en %s" % [metros / 1000.0, dura, m.paseo.activo, m.mundo.a_absoluta(c.global_position).round(), motivos, lentos.slice(0, 6)])
	ok("paseo: respeta el límite", exceso < 6.0, "máximo %.1f km/h de más %s" % [exceso, ex_en])
	ok("paseo: no se salta semáforos", rojos.is_empty(), str(rojos.slice(0, 4)))
	ok("paseo: sin golpes", golpes[0] < 2, "%d %s" % [golpes[0], donde.slice(0, 5)])
	ok("paseo: no se queda clavado", peor < 45.0, "%.0f s %s" % [peor, peor_en])
	ok("tráfico: gira sin saltos y sin salirse", saltos < 4 and fuera < 2.5, "%d saltos, %.1f m fuera como mucho %s %s" % [saltos, fuera, fuera_en, saltados])
	await paseo_a_mano()

# Con el acelerador pisado todo el rato en modo paseo: ni pasa del límite, ni se salta un rojo, ni le sigue la policía.
func paseo_a_mano() -> void:
	var c: CocheArcade = m.coche
	if not m.paseo.activo:
		m._al_pulsar("paseo")
	m.semaforos.activos = true
	var exceso := 0.0
	var rojos := 0
	var paradas := 0
	var ant := 60.0
	var metros := 0.0
	var persigue := 0
	m.hud._dedos[0] = m.hud._botones["gas"][0]
	await pasos(3)
	ok("paseo: con los mandos conduces tú y sigue el paseo", m.paseo.activo and m.paseo.a_mano > 0.0)
	Partida.ajustes["policia"] = true
	m.policia.activa = true
	var desde := 0
	for i in 60 * 100:
		if i % 1500 == 700:
			m.policia._empezar()
		await get_tree().physics_frame
		metros += maxf(c.vel, 0.0) / 60.0
		persigue = maxi(persigue, m.policia.nivel) if i % 1500 > 705 else persigue
		desde = 0 if absf(c.vel * 3.6 - m.hud.limite) < 6.0 or c.vel * 3.6 < m.hud.limite else desde + 1
		if desde > 150:
			exceso = maxf(exceso, c.vel * 3.6 - m.hud.limite)
		var r: float = m.semaforos.rojo_delante(m.mundo.a_absoluta(c.global_position), c.frente())
		if ant < 2.2 and r > 20.0 and c.vel > 2.0:
			rojos += 1
		if r < 6.0 and c.vel < 0.2:
			paradas += 1
		ant = r
	ok("paseo con mandos: no pasa del límite", exceso < 6.0, "%.1f km/h de más, %.0f m" % [exceso, metros])
	ok("paseo con mandos: no se salta un rojo", rojos == 0, "%d saltados, %d s parado en rojo" % [rojos, paradas / 60])
	ok("paseo: la policía no persigue", persigue == 0)
	m.hud._dedos.clear()
	await pasos(150)
	ok("paseo: al soltar los mandos sigue solo", m.paseo.activo and m.paseo.a_mano <= 0.0)
	m._al_pulsar("paseo")
	ok("paseo: el botón lo quita", not m.paseo.activo and not m.hud.paseo)
	Partida.ajustes["policia"] = false
	m._aplicar_ajustes()

# En carrera se puede subir a la acera y correr por ella.
func acera_carrera() -> void:
	var c: CocheArcade = m.coche
	m._correr(m.menu.predefinidas[0], {"modo": "crono", "vueltas": 1})
	var ca: Carrera = m.carrera
	var subido := 0.0
	var maxima := 0.0
	var vueltas := [0]
	var f := func(_x): vueltas[0] += 1
	Eventos.reaparecido.connect(f)
	m.conductor = func():
		var h := ca.recorrido.direccion(ca.s + 9.0 + c.vel * 0.5)
		var w := Vector3(-h.z, 0, h.x)
		var d: Vector3 = ca.recorrido.punto(ca.s + 9.0 + c.vel * 0.5) + w * (ca.recorrido.ancho_en(ca.s) + 1.9) - m.mundo.a_absoluta(c.global_position)
		c.in_giro = clampf(-wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI) * 2.5, -1, 1)
		c.in_gas = 1.0 if c.vel < 13.0 else 0.0
		c.in_freno = 0.0
	for i in 60 * 30:
		await get_tree().physics_frame
		if not ca.corriendo():
			continue
		var q := ca.recorrido.proyectar(m.mundo.a_absoluta(c.global_position), ca.s)
		if absf(q[1]) > ca.recorrido.ancho_en(ca.s) + 0.9:
			subido += absf(c.vel) / 60.0
			maxima = maxf(maxima, c.vel)
	Eventos.reaparecido.disconnect(f)
	m.conductor = Callable()
	ok("carrera: se corre por la acera", subido > 40.0 and maxima > 8.0, "%.0f m, hasta %.0f km/h, %d recolocaciones" % [subido, maxima * 3.6, vueltas[0]])
	m._dejar_carrera()

# Donde acaba el mapa descargado hay valla: para el coche, no lo deja pillado y se puede dar la vuelta.
func limite() -> void:
	var c: CocheArcade = m.coche
	var al: Almacen = m.almacen
	var casos := []
	for id in al.fronteras:
		for q in al.fronteras[id]:
			if q[6] != "" and not al.instaladas.has(q[6]) and q[5] > 5.0:
				casos.append(q)
	ok("hay salidas hacia zonas sin descargar", casos.size() > 5, str(casos.size()))
	var paso := 0
	var salen := 0
	var con := 0
	var n := 0
	for k in range(0, casos.size(), maxi(1, casos.size() / 8)):
		var q: Array = casos[k]
		var g := Vector3(q[3], 0, q[4])
		var p := Vector3(q[0], q[1], q[2])
		var e: Dictionary = m.grafo.cercana(p - g * 45.0, g, 30.0)
		if e.is_empty():
			continue
		n += 1
		m.conductor = func(): c.in_gas = 0.0; c.in_giro = 0.0; c.in_freno = 0.0
		m.reaparecer_en(e["punto"], atan2(g.x, g.z), "prueba")
		await esperar_suelo()
		await pasos(60)
		con += int(m.limite._puestas.size() > 0)
		# a fondo contra la valla, apuntando a su centro
		m.conductor = func():
			var d: Vector3 = p - m.mundo.a_absoluta(c.global_position)
			c.in_giro = clampf(-wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI) * 2.5, -1, 1)
			c.in_gas = 1.0
			c.in_freno = 0.0
		var lejos := -INF
		for i in 60 * 7:
			await get_tree().physics_frame
			lejos = maxf(lejos, (m.mundo.a_absoluta(c.global_position) - p).dot(g))
		paso += int(lejos > 1.0)
		# marcha atrás y a otra cosa
		var ahi: Vector3 = m.mundo.a_absoluta(c.global_position)
		m.conductor = func(): c.in_gas = 0.0; c.in_giro = 0.0; c.in_freno = 1.0
		await pasos(60 * 4)
		salen += int(m.mundo.a_absoluta(c.global_position).distance_to(ahi) > 5.0)
		if OS.has_environment("VER"):
			print("  ", q, " pasa ", snappedf(lejos, 0.1), " retrocede ", snappedf(m.mundo.a_absoluta(c.global_position).distance_to(ahi), 0.1))
	m.conductor = Callable()
	ok("la valla aparece y nadie la pasa", con == n and paso == 0, "%d de %d con valla, %d la pasan" % [con, n, paso])
	ok("de la valla se sale marcha atrás", salen == n, "%d de %d" % [salen, n])
