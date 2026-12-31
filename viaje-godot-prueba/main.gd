extends Node3D
# Orquestador: crea los sistemas, los conecta y decide quién conduce.
const SALIDA := "Alameda Principal"
# Destinos fijos: [nombre, calle, punto de referencia (x, z)]
const DESTINOS := [["Centro", "Alameda Principal", Vector3(-150, 0, 60)], ["Litoral", "Paseo Marítimo Pablo Ruiz Picasso", Vector3(2500, 0, -300)],
	["Circunvalación", "Autovía del Mediterráneo", Vector3(0, 0, -3500)]]

var grafo := Grafo.new()
var mundo := GestorCeldas.new()
var coche := CocheArcade.new()
var visual := CocheVisual.new()
var vfx := Vfx.new()
var camara := CamaraPersecucion.new()
var hud := Hud.new()
var trafico := Trafico.new()
var garaje := Garaje.new()
var piloto := Piloto.new()
var prueba := PruebaFps.new()
var calidad := Calidad.new()
var listo := false
var automatico := true
var destino := -1               # nodo del grafo
var destino_nombre := ""
var destino_punto := Vector3.ZERO
var almacen := Almacen.new()
var descargas := Descargas.new()
var horizonte := Horizonte.new()
var mapa_ui := MapaUi.new()
var _grafo_nuevo: Grafo
var _hilo_grafo := -1
var _aviso_zona := 0.0
var encadena := true             # el autopiloto elige otra ruta al llegar
var _t_calle := 0.0
var _t_ruta := 0.0
var _seguro := Vector3.ZERO
var _carga: Label
var _ancla := Vector3.INF
var _t_ancla := 0.0

func _ready() -> void:
	_carga = Label.new()
	_carga.text = "Cargando Málaga…"
	_carga.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_carga.add_theme_font_size_override("font_size", 26)
	var capa := CanvasLayer.new()
	capa.add_child(_carga)
	add_child(capa)
	var noche := Noche.new()
	add_child(noche)
	add_child(calidad)
	calidad.preparar(noche.e)
	await get_tree().process_frame
	await get_tree().process_frame
	var tarea := WorkerThreadPool.add_task(func(): almacen.preparar(); grafo.cargar(almacen))
	while not WorkerThreadPool.is_task_completed(tarea):
		await get_tree().process_frame
	WorkerThreadPool.wait_for_task_completion(tarea)
	add_child(mundo)
	mundo.preparar(almacen)
	add_child(horizonte)
	horizonte.preparar()
	add_child(descargas)
	descargas.almacen = almacen
	var s := _punto_salida()
	mundo.recentrar_en(s[0])
	add_child(camara)
	camara.current = true
	add_child(coche)
	coche.set_physics_process(false)
	coche.add_child(visual)
	visual.preparar(coche, mundo)
	coche.colocar(mundo.a_local(s[0]), s[1])
	camara.position = mundo.a_local(s[0]) + Vector3(0, 3, 0)
	horizonte.seguir(s[0], mundo.origen)
	mundo.seguir(s[0], Vector3.ZERO)
	while mundo.ocupado():
		mundo.montar(6)
		mundo.seguir(s[0], Vector3.ZERO)
		_carga.text = "Cargando Málaga…  %d zonas" % mundo.vivas.size()
		await get_tree().process_frame
	add_child(vfx)
	vfx.preparar(coche)
	camara.preparar(coche)
	add_child(hud)
	hud.preparar(coche, grafo, mundo)
	hud.pulsado.connect(_al_pulsar)
	hud.calidad = calidad
	add_child(trafico)
	trafico.preparar(coche, mundo, grafo)
	add_child(garaje)
	garaje.preparar(coche, visual)
	garaje.cerrado.connect(func(): hud.bloqueado = false)
	garaje.probar_fps.connect(empezar_prueba)
	garaje.aviso.connect(func(t): hud.avisar(t, 3.5))
	add_child(mapa_ui)
	for d in DESTINOS:
		var n := grafo.nodo_de_calle(d[1], d[2])
		if n >= 0:
			mapa_ui.fijos.append([d[0], grafo.nodos[n].x, grafo.nodos[n].z])
	mapa_ui.preparar(almacen, descargas)
	mapa_ui.cerrado.connect(func(): hud.bloqueado = false)
	mapa_ui.destino.connect(_ir_a)
	mapa_ui.quitar.connect(_quitar_zona)
	descargas.terminada.connect(func(id, e):
		hud.avisar(e if e != "" else almacen.ficha(id)["nombre"] + " lista", 4.0)
		if e == "":
			_rehacer_grafo())
	add_child(prueba)
	prueba.acabada.connect(func(): automatico = false)
	piloto.grafo = grafo
	piloto.mundo = mundo
	piloto.nueva(ruta_a(1, true))
	_seguro = s[0]
	coche.set_physics_process(true)
	capa.queue_free()
	hud.avisar("Toca la pantalla para conducir", 6.0)
	hud.credito = "Mapa © OpenStreetMap · Relieve © IGN"
	listo = true

func _punto_salida() -> Array:
	# tramo más largo de la Alameda, por el carril de la derecha
	var mejor := 0
	var l := 0.0
	for k in grafo.a.size():
		if grafo.nombres[grafo.nombre[k]] == SALIDA and grafo.largo(k * 2) > l:
			l = grafo.largo(k * 2)
			mejor = k
	var via := mejor * 2
	if grafo.unico[mejor] == 0 and grafo.direccion(via).x < 0:
		via += 1
	var g := grafo.direccion(via)
	return [grafo.punto_carril(via, 0, minf(8.0, l / 2)), atan2(g.x, g.z)]

func ruta_a(d: int, por_carril := false) -> PackedVector3Array:
	var n := grafo.nodo_de_calle(DESTINOS[d][1], DESTINOS[d][2])
	if n < 0:
		return PackedVector3Array()
	var p := mundo.a_absoluta(coche.global_position)
	return grafo.ruta_carril(p, coche.frente(), n) if por_carril else grafo.ruta(p, coche.frente(), n)

func empezar_prueba() -> void:
	var s := _punto_salida()
	reaparecer_en(s[0], s[1], "prueba")
	piloto.nueva(ruta_a(1, true))
	piloto.tope = 24.0
	automatico = true
	hud.tocado = false
	hud.avisar("Midiendo 60 segundos: no toques la pantalla", 5.0)
	prueba.empezar()

func _al_pulsar(a: String) -> void:
	match a:
		"garaje":
			if garaje.visible:
				garaje.cerrar()
			else:
				hud.soltar()
				hud.bloqueado = true
				garaje.abrir()
		"volver":
			reaparecer("boton")
		"mapa":
			hud.soltar()
			hud.bloqueado = true
			mapa_ui.abrir()

func _ir_a(nombre: String, x: float, z: float) -> void:
	destino_nombre = nombre
	destino_punto = Vector3(x, 0, z)
	destino = grafo.nodo_cercano(destino_punto + Vector3(0, mundo.a_absoluta(coche.global_position).y, 0)) if nombre != "" else -1
	_ruta_gps()
	if nombre == "":
		hud.avisar("GPS apagado")
	elif hud.mapa.ruta.is_empty():
		hud.avisar("No hay carretera hasta %s con las zonas descargadas" % nombre, 4.0)
	else:
		hud.avisar("GPS: " + nombre)

func _ruta_gps() -> void:
	hud.mapa.ruta = grafo.ruta(mundo.a_absoluta(coche.global_position), coche.frente(), destino) if destino >= 0 else PackedVector3Array()
	hud.destino = destino_nombre if destino >= 0 else ""

func _quitar_zona(id: String) -> void:
	if Almacen.zona_de(mundo.a_absoluta(coche.global_position)) == id:
		hud.avisar("Sal de la zona antes de borrarla", 4.0)
		return
	almacen.quitar(id)
	_rehacer_grafo()

# Une los grafos de las zonas instaladas en un hilo y los cambia de golpe al terminar.
func _rehacer_grafo() -> void:
	if _hilo_grafo >= 0:
		WorkerThreadPool.wait_for_task_completion(_hilo_grafo)
	_grafo_nuevo = Grafo.new()
	_hilo_grafo = WorkerThreadPool.add_task(_grafo_nuevo.cargar.bind(almacen))

func _adoptar_grafo() -> void:
	if _hilo_grafo < 0 or not WorkerThreadPool.is_task_completed(_hilo_grafo):
		return
	WorkerThreadPool.wait_for_task_completion(_hilo_grafo)
	_hilo_grafo = -1
	trafico.retirar_todos()
	grafo.adoptar(_grafo_nuevo)
	_grafo_nuevo = null
	if automatico:
		piloto.nueva(ruta_a(1, true))
	if destino >= 0:
		_ir_a(destino_nombre, destino_punto.x, destino_punto.z)

# Devuelve el coche al carril más cercano, orientado con el sentido de la vía y en un hueco libre.
func reaparecer(motivo: String) -> void:
	var p := mundo.a_absoluta(coche.global_position)
	if mundo.en_agua(p) or mundo.fuera_de_mapa(p) or _hundido(p):
		p = _seguro
	var c := grafo.cercana(p, coche.frente(), 400.0)
	if c.is_empty():
		return
	var via: int = c["arista"] * 2 + c["sentido"]
	var l := grafo.largo(via)
	var s: float = l * (c["t"] if c["sentido"] == 0 else 1.0 - c["t"])
	var g := grafo.direccion(via)
	var q := PhysicsShapeQueryParameters3D.new()
	var caja := BoxShape3D.new()
	caja.size = Vector3(2.0, 1.2, 4.8)
	q.shape = caja
	q.collision_mask = 2 | 8 | 16
	var esp := get_world_3d().direct_space_state
	var elegido := grafo.punto_carril(via, 0, s)
	for d in [0.0, 5.0, -5.0, 10.0, -10.0, 16.0, -16.0, 24.0, -24.0]:
		if s + d < 0 or s + d > l:
			continue
		for k in grafo.carriles_sentido(c["arista"]):
			var u := grafo.punto_carril(via, k, s + d)
			q.transform = Transform3D(Basis(Vector3.UP, atan2(g.x, g.z)), mundo.a_local(u) + Vector3(0, 1.15, 0))
			if esp.intersect_shape(q, 1).is_empty():
				reaparecer_en(u, atan2(g.x, g.z), motivo)
				return
	reaparecer_en(elegido, atan2(g.x, g.z), motivo)

# Muy por debajo del terreno y sin túnel que lo explique.
func _hundido(p: Vector3) -> bool:
	return not coche.en_suelo and p.y < mundo.altura(p) - 9.0

func reaparecer_en(p: Vector3, rumbo: float, motivo: String) -> void:
	coche.colocar(mundo.a_local(p) + Vector3(0, 0.05, 0), rumbo, motivo)
	camara.reiniciar()

func _physics_process(dt: float) -> void:
	if not listo:
		return
	var p := mundo.a_absoluta(coche.global_position)
	mundo.seguir(p, coche.v)
	horizonte.seguir(p, mundo.origen)
	_adoptar_grafo()
	var d := mundo.recentrar(coche.global_position)
	if d != Vector3.ZERO:
		coche.global_position += d
		coche.reset_physics_interpolation()
		camara.desplazar(d)
		Eventos.origen_movido.emit(d)
	# tras un salto largo el coche espera, quieto, a que haya suelo debajo
	var firme := mundo.lista(p)
	if coche.is_physics_processing() != firme:
		coche.set_physics_process(firme)
	if not firme:
		return
	if hud.tocado and automatico and not prueba.activa:
		automatico = false
	if automatico:
		piloto.manda(coche, dt)
		if encadena and piloto.terminado():
			piloto.nueva(ruta_a(randi() % DESTINOS.size(), true))
	elif hud.bloqueado:
		coche.in_giro = 0.0
		coche.in_gas = 0.0
		coche.in_nitro = false
		coche.in_freno = 1.0 if coche.vel > 0.5 else 0.0
	else:
		hud.mandar(coche)
	# si la celda siguiente aún no está montada, no se deja al coche entrar a ciegas
	if not mundo.lista(p + coche.v * 0.6):
		coche.v *= exp(-3.0 * dt)
	# rescate: pide avanzar y lleva 2,5 s sin moverse (cuña entre dos guardarraíles, por ejemplo)
	if p.distance_to(_ancla) > 1.5 or maxf(coche.in_gas, coche.in_freno) < 0.1 or (coche.in_freno > 0.1 and coche.in_gas < 0.1 and not coche.marcha_atras):
		_ancla = p
		_t_ancla = 0.0
	else:
		_t_ancla += dt
		if _t_ancla > 2.5:
			_t_ancla = 0.0
			reaparecer("atasco")
			if automatico:
				piloto.reenganchar(mundo.a_absoluta(coche.global_position))
	_t_calle -= dt
	if _t_calle <= 0.0:
		_t_calle = 0.35
		var c := grafo.cercana(p, coche.frente(), 60.0)
		if not c.is_empty() and c["distancia"] < 25.0:
			hud.calle = grafo.nombres[grafo.nombre[c["arista"]]]
			hud.limite = grafo.limite[c["arista"]]
			if coche.en_suelo:
				_seguro = c["punto"]
		hud.mapa.otros = trafico.moviles.filter(func(x): return x.via >= 0).map(func(x): return mundo.a_absoluta(x.position))
		if coche.en_suelo and mundo.en_agua(p) and absf(p.y - mundo.altura(p)) < 0.6:
			reaparecer("agua")
		elif mundo.fuera_de_mapa(p) or _hundido(p):
			reaparecer("limite")
		_vigilar_limite(p)
	_t_ruta -= dt
	if destino >= 0 and _t_ruta <= 0.0 and _hilo_grafo < 0:
		_t_ruta = 3.0
		_ruta_gps()
		var l := 0.0
		for k in hud.mapa.ruta.size() - 1:
			l += hud.mapa.ruta[k].distance_to(hud.mapa.ruta[k + 1])
		hud.falta = l
		if l < 60.0:
			hud.avisar("Has llegado: " + destino_nombre)
			destino = -1
			_ruta_gps()

# Avisa antes de llegar al borde de una zona sin descargar.
func _vigilar_limite(p: Vector3) -> void:
	_aviso_zona -= 0.35
	var q := p + coche.v * 6.0
	if _aviso_zona > 0.0 or not mundo.fuera_de_mapa(q):
		return
	var z := Almacen.zona_de(q)
	if not almacen.instaladas.has(z):
		_aviso_zona = 12.0
		var f := almacen.ficha(z)
		if not f.is_empty():
			hud.avisar("%s no está descargada: MAPA → Descargar" % f["nombre"], 5.0)

func _exit_tree() -> void:
	if _hilo_grafo >= 0:
		WorkerThreadPool.wait_for_task_completion(_hilo_grafo)
