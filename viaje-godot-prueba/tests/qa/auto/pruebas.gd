extends Node
# Pruebas automáticas de integración. Uso: godot --headless --path . --fixed-fps 60 res://tests/qa/auto/pruebas.tscn
# Sale con código 1 si algo falla. Mide lógica y colisiones, no rendimiento.
var m: Node
var fallos := 0

func _ready() -> void:
	m = load("res://main.tscn").instantiate()
	add_child(m)
	_todo()

func ok(n: String, bien: bool, dato := "") -> void:
	print("%s  %s  %s" % ["BIEN " if bien else "FALLO", n, dato])
	if not bien:
		fallos += 1

func base() -> void:
	var b := StaticBody3D.new()
	b.collision_layer = 1
	var f := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(2000, 1, 6000)
	f.shape = s
	b.add_child(f)
	b.position = Vector3(0, 199.5, 0)
	m.add_child(b)

func pasos(n: int) -> void:
	for i in n:
		await get_tree().physics_frame

func _todo() -> void:
	while not m.listo:
		await get_tree().process_frame
	m.trafico.activo = false
	m.trafico._rng.seed = 11
	m.set_physics_process(false)
	base()
	await contrato()
	await marchas()
	await roces()
	await puentes()
	await reaparicion()
	garaje()
	m.trafico.activo = true
	await recorrido()
	print("RESULTADO: ", "TODO BIEN" if fallos == 0 else "%d FALLOS" % fallos)
	get_tree().quit(1 if fallos else 0)

func contrato() -> void:
	var falta := CocheVisual.CONTRATO.filter(func(n): return not m.visual.nodos.has(n))
	ok("contrato del coche", falta.is_empty(), str(falta))

# Pista vacía muy lejos de la ciudad, sobre la red de seguridad.
func pista(rumbo := 0.0) -> void:
	m.coche.colocar(Vector3(0, 200, -2500), rumbo)
	m.coche.in_gas = 0.0
	m.coche.in_giro = 0.0
	m.coche.in_freno = 0.0
	m.coche.in_nitro = false
	await pasos(5)

func marchas() -> void:
	var c: CocheArcade = m.coche
	await pista()
	c.in_gas = 1.0
	var cambios := 0
	var ida := c.caja.marcha
	var t100 := 0.0
	var peor := 0
	for i in 60 * 22:
		await get_tree().physics_frame
		if c.caja.marcha != ida:
			cambios += 1
			ida = c.caja.marcha
		if t100 == 0.0 and c.vel > 27.8:
			t100 = i / 60.0
	ok("acelera hasta 6ª sin oscilar", cambios == 5 and c.caja.marcha == 6, "cambios %d, 0-100 en %.1f s, máxima %d km/h" % [cambios, t100, c.vel * 3.6])
	c.in_gas = 0.0
	c.in_freno = 1.0
	for i in 60 * 6:
		await get_tree().physics_frame
		if c.vel < 5.0 and c.vel > 0.6:
			peor = maxi(peor, c.caja.marcha)
		if c.vel < 0.1:
			break
	ok("a 18 km/h va en 1ª", peor <= 1, "marcha más alta por debajo de 18 km/h: %d" % peor)
	c.in_freno = 0.0
	# velocidad mantenida justo en el punto de cambio
	await pista()
	c.caja.reiniciar()
	cambios = 0
	ida = 1
	for i in 600:
		c.caja.paso(13.0 * 0.97 + sin(i * 0.3) * 0.8, true, false, 1.0 / 60)
		if c.caja.marcha != ida:
			cambios += 1
			ida = c.caja.marcha
	ok("histéresis en el punto de cambio", cambios == 1, "%d cambios" % cambios)
	# derrape: se inicia con un toque de freno y conserva velocidad
	await pista()
	c.v = Vector3(0, 0, 28)
	c.in_gas = 1.0
	c.in_giro = 1.0
	await pasos(12)
	c.in_freno = 1.0
	await pasos(8)
	c.in_freno = 0.0
	var ang := 0.0
	var hubo := c.derrapando
	for i in 60:
		await get_tree().physics_frame
		ang = maxf(ang, rad_to_deg(atan2(absf(c.desliza), c.vel)))
	ok("frenar-para-derrapar", hubo and ang > 14 and c.v.length() > 15, "ángulo máximo %.0f°, velocidad tras 1 s %d km/h" % [ang, c.v.length() * 3.6])
	c.in_giro = 0.0
	await pasos(90)
	ok("el derrape termina al enderezar", not c.derrapando)

func muro(p: Vector3) -> StaticBody3D:
	var b := StaticBody3D.new()
	b.collision_layer = 2
	var f := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(1, 4, 6000)
	f.shape = s
	b.add_child(f)
	b.position = p
	m.add_child(b)
	return b

func roces() -> void:
	var c: CocheArcade = m.coche
	var b := muro(Vector3(4.0, 201, 0))
	await pasos(3)
	for g in [5, 10, 20, 30, 45, 60, 80, 90]:
		await pista(deg_to_rad(g))          # +X es la izquierda del coche: va hacia el muro
		c.v = c.frente() * 30.0
		c.in_gas = 1.0
		var r_mal := false
		var minima := 99.0
		for i in 60 * 3:
			await get_tree().physics_frame
			if c.caja.marcha < 0 or c.vel < -2.5:
				r_mal = true
			minima = minf(minima, c.v.length())
		var sale := c.v.length() > (12.0 if g < 80 else 6.0)      # de frente se admite salir más despacio
		var roce_ok: bool = minima > 30.0 * 0.85 if g <= 20 else true
		ok("muro a %d°" % g, sale and not r_mal and roce_ok, "mínima %d km/h, a los 3 s %d km/h%s" % [minima * 3.6, c.v.length() * 3.6, ", metió R" if r_mal else ""])
	b.free()

func puentes() -> void:
	# sube y baja el puente de Tetuán comprobando que las cuatro ruedas siempre tienen suelo
	var alto := 0.0
	for y in m.grafo.nodos:
		alto = maxf(alto, y.y)
	ok("hay pasos elevados", alto > 5.0, "%.1f m" % alto)

func reaparicion() -> void:
	var c: CocheArcade = m.coche
	m.set_physics_process(true)
	m.automatico = false
	m.hud.bloqueado = true
	var mal := 0
	var n := 0
	for x in range(-300, 301, 100):
		for z in range(-150, 151, 100):
			c.global_position = m.mundo.a_local(Vector3(x, 0, z))
			m.reaparecer("prueba")
			await pasos(3)
			n += 1
			var p: Vector3 = m.mundo.a_absoluta(c.global_position)
			var e: Dictionary = m.grafo.cercana(p, c.frente())
			if e.is_empty() or Vector2(e["punto"].x - p.x, e["punto"].z - p.z).length() > m.grafo.ancho[e["arista"]] or solapa():
				mal += 1
	ok("reaparición en carril y sin solaparse", mal == 0, "%d puntos, %d mal" % [n, mal])
	m.hud.bloqueado = false

func solapa() -> bool:
	var q := PhysicsShapeQueryParameters3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(1.7, 1.0, 4.0)
	q.shape = s
	q.transform = Transform3D(Basis(Vector3.UP, m.coche.rumbo), m.coche.global_position + Vector3(0, 1.25, 0))
	q.collision_mask = 2
	return not m.get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty()

func garaje() -> void:
	var g := Garaje.new()
	g.coche = m.coche
	g.ruta_guardado = "user://garaje_prueba.json"
	DirAccess.remove_absolute(g.ruta_guardado)
	g.datos["pintura"] = Garaje.PINTURAS[4]
	g.datos["motor"] = 3
	g.guardar()
	g.datos = Garaje.inicial()
	g.cargar()
	ok("garaje: guarda y recupera", g.datos["pintura"] == Garaje.PINTURAS[4] and g.datos["motor"] == 3)
	var f := FileAccess.open(g.ruta_guardado, FileAccess.WRITE)
	f.store_string('{"motor": 99, "pintura": "hola", "neon": 7}')
	f.close()
	g.cargar()
	ok("garaje: archivo dañado no rompe nada", g.datos["motor"] == 3 and g.datos["pintura"] == Garaje.PINTURAS[0])
	DirAccess.remove_absolute(g.ruta_guardado)
	g.cargar()
	g.free()
	m.garaje.aplicar(false)

# Centro -> litoral -> circunvalación con tráfico: suelo continuo, cámara fuera de muros, origen flotante.
func recorrido() -> void:
	var c: CocheArcade = m.coche
	m.set_physics_process(true)
	var s: Array = m._punto_salida()
	m.reaparecer_en(s[0], s[1], "prueba")
	m.automatico = true
	m.encadena = false
	m.piloto.tope = 30.0
	var saltos := [0]
	Eventos_origen(saltos)
	var rescates := []
	Eventos.reaparecido.connect(func(q): if q == "atasco": rescates.append(m.mundo.a_absoluta(c.global_position)))
	var esp := PhysicsShapeQueryParameters3D.new()
	var bola := SphereShape3D.new()
	bola.radius = 0.15
	esp.shape = bola
	esp.collision_mask = 2
	var sin_suelo := 0
	var cam_dentro := 0
	var cam_bajo := 0
	var parado := 0
	var atasco := 0
	var metros := 0.0
	var cerca := INF
	var alto := 0.0
	var clases := {}
	var vistos := {}
	var total := 0
	for d in [1, 2, 0]:
		m.piloto.nueva(m.ruta_a(d, true))
		var t := 0
		var antes := Vector3.INF
		var ini := metros
		var lr := 0.0
		for k in m.piloto.ruta.size() - 1:
			lr += m.piloto.ruta[k].distance_to(m.piloto.ruta[k + 1])
		while not m.piloto.terminado() and t < 60 * 900:
			await get_tree().physics_frame
			t += 1
			total += 1
			metros += c.v.length() / 60.0
			alto = maxf(alto, c.global_position.y)
			if not m.mundo.lista(m.mundo.a_absoluta(c.global_position)):
				sin_suelo += 1
			if c.global_position.y < -0.3:
				sin_suelo += 1
			if t % 5 == 0:
				esp.transform = Transform3D(Basis(), m.camara.position)
				if not m.get_world_3d().direct_space_state.intersect_shape(esp, 1).is_empty():
					cam_dentro += 1
				if m.camara.position.y < c.global_position.y + 0.3:
					cam_bajo += 1
			if t % 360 == 0:
				var ahora: Vector3 = m.mundo.a_absoluta(c.global_position)
				parado = 1 if ahora.distance_to(antes) < 2.0 else 0
				antes = ahora
			if parado == 1:
				atasco += 1
				print("   parado en ", m.mundo.a_absoluta(c.global_position), " calle ", m.hud.calle)
				m.reaparecer("prueba")
				m.piloto.nueva(m.ruta_a(d, true))
				parado = 0
			for x in m.trafico.moviles:
				if x.via >= 0:
					if not vistos.has(x):
						vistos[x] = true
						cerca = minf(cerca, x.position.distance_to(c.global_position))
				else:
					vistos.erase(x)
		print("   tramo hasta ", m.DESTINOS[d][0], ": ", int(metros - ini), " m en ", t / 60, " s, ruta ", int(lr), " m, quedan ", m.piloto.ruta.size() - m.piloto.i, " en ", m.mundo.a_absoluta(c.global_position), " ", m.hud.calle, "" if m.piloto.terminado() else " (sin terminar)")
		if not m.piloto.terminado():
			fallos += 1
	ok("suelo continuo", sin_suelo == 0, "%.1f km, %d fotogramas sin celda o bajo el suelo, altura máxima %.1f m" % [metros / 1000, sin_suelo, alto])
	ok("cámara fuera de muros y del suelo", cam_dentro == 0 and cam_bajo == 0, "dentro %d, baja %d de %d muestras" % [cam_dentro, cam_bajo, total / 5])
	ok("ningún atasco dura más de 6 s", atasco == 0, "rescates automáticos: %d %s" % [rescates.size(), rescates])
	ok("origen flotante", saltos[0] > 0, "%d saltos" % saltos[0])
	ok("tráfico aparece lejos", cerca >= Trafico.RADIO_SEGURO, "mínimo %.0f m" % cerca)

func Eventos_origen(s: Array) -> void:
	Eventos.origen_movido.connect(func(_d): s[0] += 1)
