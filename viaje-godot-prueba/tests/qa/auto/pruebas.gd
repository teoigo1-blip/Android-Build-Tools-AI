extends Node
# Pruebas automáticas de integración. Uso: godot --headless --path . --fixed-fps 60 res://tests/qa/auto/pruebas.tscn
# Sale con código 1 si algo falla. Mide lógica y colisiones, no rendimiento.
var m: Node
var fallos := 0

func _ready() -> void:
	Lineas.suelto = true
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
	m._al_cerrar_menu()
	m.automatico = true
	Partida.ruta = "user://partida_prueba.json"      # no toca la partida de verdad
	DirAccess.remove_absolute(Partida.ruta)
	Partida.cargar()
	Partida.ajustes["policia"] = false
	Partida.ajustes["clima"] = "seco"
	m._aplicar_ajustes()
	m.trafico.activo = false
	m.trafico._rng.seed = 11
	m.set_physics_process(false)
	base()
	contrato()
	await catalogo()
	vegetacion()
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
	# las fichas propias cumplen los nombres acordados
	var mal := []
	for f in m.garaje.catalogo.fichas:
		if f["arquetipo"] == "importado":
			continue
		var e: Node3D = FabricaCoches.abrir(f["modelo"])
		for n in CocheVisual.CONTRATO:
			if e == null or e.find_child(n, true, false) == null:
				mal.append(f["id"] + ":" + n)
		if e:
			e.free()
	ok("contrato de nodos en todo el catálogo", mal.is_empty(), "%d coches %s" % [m.garaje.catalogo.fichas.size(), mal.slice(0, 4)])

func catalogo() -> void:
	var v: CocheVisual = m.visual
	var cat: CatalogoCoches = m.garaje.catalogo
	var pintura := {}
	var malos := []
	for f in cat.fichas:
		if not m.garaje.poner(f["id"], false):
			malos.append(f["id"])
			continue
		var p: Dictionary = v.partes["piezas"]
		for r in ["body", "glass", "tail", "head", "rim", "tyre"]:
			if not p.has(r):
				malos.append(f["id"] + ":" + r)
		if v.partes["ruedas"].size() != 4:
			malos.append(f["id"] + ":ruedas")
		if p.has("body"):
			pintura[(p["body"][0][0] as MeshInstance3D).get_surface_override_material(p["body"][0][1])] = true
	ok("todos los coches del JSON cargan", malos.is_empty(), "%d fichas %s" % [cat.fichas.size(), malos.slice(0, 5)])
	ok("comparten el mismo material PBR", pintura.size() == 1, "%d materiales de carrocería" % pintura.size())
	# un .glb externo con otros nombres, otra escala y otra orientación
	var ruta := "user://prueba_externo.glb"
	var f := FileAccess.open(ruta, FileAccess.WRITE)
	f.store_buffer(_externo())
	f.close()
	var antes := cat.fichas.size()
	var e := cat.importar(ruta, "Prueba externa")
	var bien: bool = e == "" and m.garaje.poner(cat.fichas[-1]["id"], false)
	var c: AABB = v.partes["caja"]
	ok("importa un .glb externo y lo normaliza", bien and c.size.z > 4.0 and c.size.z < 4.8 and v.partes["ruedas"].size() == 4 and v.partes["piezas"].has("glass"),
		"%s largo %.2f m, ruedas %d, papeles %s" % [e, c.size.z, v.partes["ruedas"].size(), v.partes["piezas"].keys()])
	if cat.fichas.size() > antes:
		cat.borrar(cat.fichas[-1]["id"])
	f = FileAccess.open(ruta, FileAccess.WRITE)
	f.store_string("esto no es un modelo")
	f.close()
	ok("rechaza un archivo que no es .glb", cat.importar(ruta, "x") != "" and cat.fichas.size() == antes)
	DirAccess.remove_absolute(ruta)
	m.garaje.poner("kaze_rs", false)
	await pasos(2)

# Coche de cajas a escala x100, a lo ancho y con nombres de otro programa.
func _externo() -> PackedByteArray:
	var r := Node3D.new()
	for q in [["CarPaint_Main", Vector3(420, 70, 180), Vector3(0, 70, 0)], ["Windshield_Glass", Vector3(200, 50, 150), Vector3(-20, 130, 0)], ["Tire_1", Vector3(64, 64, 22), Vector3(130, 32, 80)],
			["Tire_2", Vector3(64, 64, 22), Vector3(130, 32, -80)], ["Tire_3", Vector3(64, 64, 22), Vector3(-130, 32, 80)], ["Tire_4", Vector3(64, 64, 22), Vector3(-130, 32, -80)], ["RearLight", Vector3(4, 12, 140), Vector3(-212, 90, 0)]]:
		var mi := MeshInstance3D.new()
		var b := BoxMesh.new()
		b.size = q[1]
		mi.mesh = b
		mi.name = q[0]
		mi.position = q[2]
		r.add_child(mi)
	var d := GLTFDocument.new()
	var e := GLTFState.new()
	d.append_from_scene(r, e)
	var s := d.generate_buffer(e)
	r.free()
	return s

# Los objetos repetidos (árboles, farolas) deben llevar color de instancia: sin él se dibujan negros.
func vegetacion() -> void:
	var n := 0
	var negros := 0
	for mi in m.mundo.find_children("*", "MultiMeshInstance3D", true, false):
		var mm: MultiMesh = mi.multimesh
		if mi.material_override != m.mundo._mat_props:
			continue
		n += 1
		if not mm.use_colors or (DisplayServer.get_name() != "headless" and mm.get_instance_color(0).get_luminance() < 0.05):
			negros += 1
	ok("vegetación y farolas con color", n > 0 and negros == 0, "%d grupos, %d negros" % [n, negros])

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
	var c: CocheArcade = m.coche
	await pasos(2)
	# poste: se esquiva de lado sin quedarse clavado
	var b := StaticBody3D.new()
	b.collision_layer = 16
	var f := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = Vector3(0.4, 3, 0.4)
	f.shape = s
	b.add_child(f)
	m.add_child(b)
	var peor := 99.0
	for x in [0.0, 0.3, -0.5, 0.8]:
		await pista()
		b.position = c.global_position + Vector3(x, 1.4, 30)
		c.v = Vector3(0, 0, 28)
		c.in_gas = 1.0
		await pasos(150)
		peor = minf(peor, c.global_position.z - b.position.z)
	ok("farola de frente: la rebasa", peor > 5.0, "peor caso, %.0f m más allá a los 2,5 s" % peor)
	b.free()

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
	g.visual = m.visual
	g.catalogo = m.garaje.catalogo
	g.ruta_guardado = "user://garaje_prueba.json"
	DirAccess.remove_absolute(g.ruta_guardado)
	g.cargar()
	g.poner("coyote_ss", false)
	g.datos()["pintura"] = Garaje.PINTURAS[4]
	g.datos()["motor"] = 3
	g.guardar()
	g.perfiles = {}
	g.cargar()
	ok("garaje: guarda coche y aspecto", g.actual == "coyote_ss" and g.datos()["pintura"] == Garaje.PINTURAS[4] and g.datos()["motor"] == 3)
	_escribir(g.ruta_guardado, '{"version":2,"actual":"no_existe","perfiles":{"kaze_rs":{"motor":99,"pintura":"hola","neon":7,"aleron":"cohete"}}}')
	g.cargar()
	var d: Dictionary = g.perfiles["kaze_rs"]
	ok("garaje: archivo dañado no rompe nada", g.actual == "kaze_rs" and d["motor"] == 3 and Color.html_is_valid(d["pintura"]) and d["aleron"] == "")
	_escribir(g.ruta_guardado, '{"version":1,"pintura":"#e0b00a","neon":"#ff1f8f","llantas":"#17171a","aleron":true,"motor":2,"agarre":1,"nitro":0,"acabado":"solido"}')
	g.cargar()
	d = g.perfiles["kaze_rs"]
	ok("garaje: conserva la partida anterior", d["pintura"] == "#e0b00a" and d["aleron"] == "alto" and d["motor"] == 2)
	DirAccess.remove_absolute(g.ruta_guardado)
	g.free()
	m.garaje.poner("kaze_rs", false)

func _escribir(r: String, t: String) -> void:
	var f := FileAccess.open(r, FileAccess.WRITE)
	f.store_string(t)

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
	var en_aire := 0
	var atasco := 0
	var esperas := 0
	var metros := 0.0
	var cerca := INF
	var alto := 0.0
	var clases := {}
	var vistos := {}
	var total := 0
	var metas := [["Litoral", m.DESTINOS[1][1], m.DESTINOS[1][2]], ["Circunvalación", m.DESTINOS[2][1], m.DESTINOS[2][2]], ["Centro", m.DESTINOS[0][1], m.DESTINOS[0][2]]]
	# si hay otras zonas instaladas, se cruza la provincia
	for l in m.almacen.info["lugares"]:
		if m.almacen.instaladas.has(l[1]) and l[1] != "capital" and not metas.any(func(q): return q.size() > 3 and q[3] == l[1]):
			metas.append([l[0], "", Vector3(l[2], 0, l[3]), l[1]])
	for d in metas:
		m.piloto.nueva(_ruta(d))
		var t := 0
		var antes := Vector3.INF
		var ini := metros
		var lr := 0.0
		for k in m.piloto.ruta.size() - 1:
			lr += m.piloto.ruta[k].distance_to(m.piloto.ruta[k + 1])
		while not m.piloto.terminado() and t < 60 * maxf(2400.0, lr / 13.0):
			await get_tree().physics_frame
			t += 1
			total += 1
			metros += c.v.length() / 60.0
			alto = maxf(alto, c.global_position.y)
			if not m.mundo.lista(m.mundo.a_absoluta(c.global_position)):
				sin_suelo += 1
			en_aire = 0 if c.en_suelo else en_aire + 1
			if en_aire == 90:
				sin_suelo += 1
				print("   sin suelo en ", m.mundo.a_absoluta(c.global_position), " ", m.hud.calle)
			if t % 5 == 0:
				esp.transform = Transform3D(Basis(), m.camara.position)
				if not m.get_world_3d().direct_space_state.intersect_shape(esp, 1).is_empty():
					cam_dentro += 1
				if m.camara.position.y < c.global_position.y + 0.3:
					cam_bajo += 1
			if t % 360 == 0:
				var ahora: Vector3 = m.mundo.a_absoluta(c.global_position)
				parado = 1 if ahora.distance_to(antes) < 2.0 else 0
				# detrás de un autobús en su parada, o de un coche en el semáforo, se espera un poco, como en la calle
				if parado == 1 and esperas < 5 and (m.transporte.buses.any(func(x): return x.rec and x.global_position.distance_to(c.global_position) < 14.0) or m.trafico.moviles.any(func(x): return x.via >= 0 and x.global_position.distance_to(c.global_position) < 8.0)):
					parado = 0
					esperas += 1
				elif parado == 0:
					esperas = 0
				antes = ahora
			if parado == 1:
				atasco += 1
				print("   parado en ", m.mundo.a_absoluta(c.global_position), " calle ", m.hud.calle, " aparta ", m.piloto._aparta, " gas ", c.in_gas, " v ", c.v, " delante ", m.piloto._toca(c, m.piloto._punto(m.mundo.a_absoluta(c.global_position), 0.0), m.piloto._punto(m.mundo.a_absoluta(c.global_position), 12.0)), " bus a ", m.transporte.buses.reduce(func(x, y): return minf(x, y.global_position.distance_to(c.global_position)), 9999.0) if m.get("transporte") else -1.0)
				m.reaparecer("prueba")
				m.piloto.nueva(_ruta(d))
				parado = 0
			for x in m.trafico.moviles:
				if x.via >= 0:
					if not vistos.has(x):
						vistos[x] = true
						cerca = minf(cerca, x.position.distance_to(c.global_position))
				else:
					vistos.erase(x)
		print("   tramo hasta ", d[0], ": ", int(metros - ini), " m en ", t / 60, " s, ruta ", int(lr), " m, quedan ", m.piloto.ruta.size() - m.piloto.i, " en ", m.mundo.a_absoluta(c.global_position), " ", m.hud.calle, "" if m.piloto.terminado() else " (sin terminar)")
		if not m.piloto.terminado():
			fallos += 1
	ok("suelo continuo", sin_suelo == 0, "%.1f km, %d fotogramas sin celda o bajo el suelo, altura máxima %.1f m" % [metros / 1000, sin_suelo, alto])
	ok("cámara fuera de muros y del suelo", cam_dentro == 0 and cam_bajo == 0, "dentro %d, baja %d de %d muestras" % [cam_dentro, cam_bajo, total / 5])
	ok("ningún atasco dura más de 6 s", atasco == 0, "rescates automáticos: %d %s" % [rescates.size(), rescates])
	ok("origen flotante", saltos[0] > 0, "%d saltos" % saltos[0])
	var et: PackedFloat32Array = m.mundo.etapas_ms.duplicate()
	et.sort()
	ok("montar celdas no bloquea el hilo principal", et.size() > 0 and et[int(et.size() * 0.99)] < 8.0, "%d etapas; mediana %.1f ms, p99 %.1f ms, peor %.1f ms (en este ordenador)" % [et.size(), et[et.size() / 2], et[int(et.size() * 0.99)], et[-1]])
	ok("tráfico aparece lejos", cerca >= Trafico.RADIO_SEGURO, "mínimo %.0f m" % cerca)

func _ruta(d: Array) -> PackedVector3Array:
	var n: int = m.grafo.nodo_de_calle(d[1], d[2]) if d[1] != "" else m.grafo.nodo_cercano(d[2] + Vector3(0, 200, 0))
	return m.grafo.ruta_carril(m.mundo.a_absoluta(m.coche.global_position), m.coche.frente(), n)

func Eventos_origen(s: Array) -> void:
	Eventos.origen_movido.connect(func(_d): s[0] += 1)
