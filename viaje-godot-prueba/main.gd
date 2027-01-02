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
var carrera := Carrera.new()
var lugares := Lugares.new()
var policia := Policia.new()
var semaforos := Semaforos.new()
var clima := Clima.new()
var noche := Noche.new()
var sombras := Sombras.new()
var hitos := Hitos.new()
var vida := Vida.new()
var transporte := Transporte.new()
var sonido := Sonido.new()
var red := Red.new()
var menu := Menu.new()
var guia := Guia.new()
var ayuda := Ayuda.new()
var acera := Acera.new()
var limite := LimiteMapa.new()
var extras := {}
var logros := Logros.new()
var historia := Historia.new()
var retos := Retos.new()
var encargos := Encargos.new()
var paseo := Paseo.new()
var _aviso_paseo := 0
var piques := Piques.new()
var foto := ModoFoto.new()
var mando := Mando.new()
var _apuesta := 0               # pique en marcha
var monumentos := Monumentos.new()
var _clase := 4                  # clase de la calle en la que está el coche
var conductor := Callable()      # las pruebas automáticas conducen por aquí
var _local := {}                 # taller o concesionario en el que está metido el coche
var _ultima := []                # [definición, opciones] de la última carrera
var _fuera_t := 0.0
var _tope_t := 0.0
var _ancla := Vector3.INF
var _t_ancla := 0.0

func _ready() -> void:
	get_tree().quit_on_go_back = false
	_carga = Label.new()
	_carga.text = "Cargando Málaga…"
	_carga.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	_carga.add_theme_font_size_override("font_size", 26)
	var capa := CanvasLayer.new()
	capa.add_child(_carga)
	add_child(capa)
	add_child(noche)
	sombras.principal = camara
	camara.cull_mask &= ~Sombras.CAPA
	add_child(sombras)
	add_child(calidad)
	calidad.preparar(noche.e)
	await get_tree().process_frame
	await get_tree().process_frame
	var tarea := WorkerThreadPool.add_task(func(): almacen.preparar(); grafo.cargar(almacen); _leer_extras(); menu.predefinidas = _predefinidas())
	while not WorkerThreadPool.is_task_completed(tarea):
		await get_tree().process_frame
	WorkerThreadPool.wait_for_task_completion(tarea)
	add_child(mundo)
	mundo.preparar(almacen)
	add_child(horizonte)
	horizonte.preparar()
	noche.horizonte = horizonte
	noche.aplicar(noche.hora)
	add_child(descargas)
	descargas.almacen = almacen
	descargas.process_mode = Node.PROCESS_MODE_ALWAYS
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
	camara.visual = visual
	camara.preparar(coche)
	camara.poner_vista(Partida.ajustes["vista"])
	add_child(hud)
	hud.preparar(coche, grafo, mundo)
	hud.pulsado.connect(_al_pulsar)
	hud.mirado.connect(camara.mirar)
	hud.calidad = calidad
	hud.guia = guia
	hud.carrera = carrera
	hud.policia = policia
	add_child(trafico)
	trafico.preparar(coche, mundo, grafo)
	trafico.semaforos = semaforos
	trafico.transporte = transporte
	add_child(semaforos)
	semaforos.preparar(mundo, extras.get("semaforos", []))
	add_child(hitos)
	hitos.preparar(mundo, extras.get("hitos", []))
	add_child(vida)
	vida.preparar(coche, mundo)
	add_child(transporte)
	transporte.preparar(coche, mundo, trafico, semaforos)
	add_child(clima)
	clima.preparar(noche.e)
	add_child(lugares)
	lugares.preparar(mundo, grafo, coche, extras)
	add_child(policia)
	policia.preparar(coche, mundo, grafo)
	add_child(retos)
	retos.preparar(mundo, grafo, coche)
	add_child(piques)
	piques.preparar(mundo, grafo, coche, garaje.catalogo)
	encargos.grafo = grafo
	encargos.mundo = mundo
	encargos.coche = coche
	encargos.policia = policia
	add_child(encargos)
	historia.grafo = grafo
	historia.almacen = almacen
	foto.camara = camara
	foto.noche = noche
	add_child(foto)
	foto.cerrado.connect(func(): hud.visible = true)
	add_child(sonido)
	sonido.preparar(coche)
	add_child(garaje)
	garaje.preparar(coche, visual)
	garaje.cerrado.connect(func(): hud.bloqueado = false; _al_cambiar_coche(); _salir_del_local())
	garaje.llevar.connect(_llevar)
	garaje.comprado.connect(func():
		sonido.golpe("dinero")
		Partida.sumar("piezas")
		_contar_coches())
	_contar_coches()
	add_child(carrera)
	carrera.preparar(coche, mundo, grafo, garaje.catalogo)
	red.name = "Red"
	add_child(red)
	red.preparar(coche, mundo, garaje.catalogo, carrera)
	red.mi_ficha = func(): return [garaje.actual, garaje.datos()]
	add_child(logros)
	logros.coche = coche
	monumentos.preparar(extras.get("monumentos", []))
	add_child(menu)
	mando.principal = self
	mando.pantallas = [menu, garaje, mapa_ui, foto]
	add_child(mando)
	menu.monumentos = monumentos
	menu.historia = historia
	menu.encargos = encargos
	menu.retos = retos
	menu.grafo = grafo
	menu.lugares = lugares
	menu.red = red
	menu.sonido = sonido
	_conectar_juego()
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
	mapa_ui.cercano.connect(func(t): _llevar(t, false))
	descargas.terminada.connect(func(id, e):
		hud.avisar(e if e != "" else almacen.ficha(id)["nombre"] + " lista", 4.0)
		if e == "":
			_rehacer_grafo())
	add_child(prueba)
	prueba.acabada.connect(func(): automatico = false)
	paseo.coche = coche
	paseo.mundo = mundo
	paseo.grafo = grafo
	paseo.semaforos = semaforos
	paseo.trafico = trafico
	paseo.transporte = transporte
	paseo.monumentos = monumentos
	paseo.rumbo_a.connect(func(t): hud.avisar("Paseo: " + t.left(40), 3.0); hud.mapa.ruta = paseo.piloto.ruta)
	paseo.atascado.connect(func(): reaparecer("atasco"))
	paseo.acabado.connect(func(): hud.paseo = false; hud.avisar("Conduces tú", 1.8); _ruta_gps())
	guia.grafo = grafo
	ayuda.grafo = grafo
	ayuda.mundo = mundo
	acera.preparar(coche, mundo, grafo)
	add_child(limite)
	limite.preparar(mundo, almacen)
	limite.cerca.connect(_ante_la_valla)
	trafico.limite = limite
	acera.aviso.connect(func(t): hud.avisar(t, 2.5))
	acera.devolver.connect(func(): reaparecer("acera"); hud.avisar("De vuelta a la calzada", 2.0))
	piloto.grafo = grafo
	piloto.mundo = mundo
	piloto.nueva(ruta_a(1, true))
	_seguro = s[0]
	coche.set_physics_process(true)
	capa.queue_free()
	_al_cambiar_coche()
	_aplicar_ajustes()
	hud.credito = "Mapa © OpenStreetMap, EUBUCCO · Relieve y PNOA © IGN · Fotos de calle: Mapillary · Horarios EMT Málaga, Renfe"
	listo = true
	hud.visible = false
	sonido.callado = true
	abrir_menu("inicio")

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
	_jugar()
	automatico = true
	policia.retirar()
	hud.tocado = false
	hud.avisar("Midiendo 60 segundos: no toques la pantalla", 5.0)
	prueba.empezar()

func _al_pulsar(a: String) -> void:
	match a:
		"menú":
			abrir_menu("inicio")
		"entrar":
			if hud.lugar == "p":
				_aceptar_pique()
			else:
				_entrar()
		"vista":
			camara.poner_vista(camara.vista + 1)
			Partida.ajustes["vista"] = camara.vista
			Partida.guardar()
			hud.avisar("Cámara: " + CamaraPersecucion.VISTAS[camara.vista], 1.2)
		"paseo":
			if paseo.activo:
				paseo.parar()
			else:
				_pasear()
		"volver":
			if carrera.corriendo():
				carrera.volver()
			elif not carrera.activa():
				reaparecer("boton")
		"mapa":
			hud.soltar()
			hud.bloqueado = true
			mapa_ui.abrir()

# ---------------------------------------------------------------- partida
func _leer_extras() -> void:
	var r := "res://datos/zonas/extras.json"
	if FileAccess.file_exists(r):
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(r))
		if d is Dictionary:
			extras = d

# Recorridos de serie, por calles reales de la capital.
const SERIE := [["Alameda y Parque", false, [["Alameda Principal", -400, 60], ["Alameda Principal", 0, 0], ["Paseo del Parque", 330, -130], ["Paseo de Reding", 1000, -330]]],
	["Vuelta al centro", true, [["Alameda Principal", -150, 40], ["Paseo del Parque", 350, -130], ["Calle Victoria", 330, -700], ["Calle Carretería", -150, -500]]],
	["Litoral este", false, [["Paseo de la Farola", 640, 100], ["Paseo Marítimo Pablo Ruiz Picasso", 1500, -150], ["Paseo Marítimo Pablo Ruiz Picasso", 2600, -300]]],
	["Vuelta a La Malagueta", true, [["Paseo de la Farola", 620, 0], ["Paseo Marítimo Ciudad de Melilla", 900, 60], ["Paseo de Reding", 1000, -330]]],
	["Recta de Andalucía", false, [["Avenida de Andalucía", -600, 0], ["Avenida de Andalucía", -1300, 0], ["Avenida de Andalucía", -2300, 200]]],
	["Subida a la ronda", false, [["Alameda Principal", -150, 40], ["Alameda de Capuchinos", 0, -1300], ["Autovía del Mediterráneo", 0, -3500]]],
	["Gran circuito de Málaga", true, [["Alameda Principal", -150, 40], ["Paseo Marítimo Pablo Ruiz Picasso", 2300, -300], ["Autovía del Mediterráneo", 1500, -3000], ["Avenida de Valle-Inclán", -900, -2300]]]]

func _predefinidas() -> Array:
	var r := []
	for k in SERIE.size():
		var l := []
		for q in SERIE[k][2]:
			var n := grafo.nodo_de_calle(q[0], Vector3(q[1], 8.0, q[2]))
			if n < 0 or grafo.nodos[n].distance_to(Vector3(q[1], 8.0, q[2])) > 900.0:
				n = -1
				var c := grafo.cercana(Vector3(q[1], 8.0, q[2]), Vector3.ZERO, 260.0, 6)
				if not c.is_empty():
					n = grafo.a[c["arista"]]
			if n >= 0 and (l.is_empty() or l[-1] != grafo.nodos[n]):
				l.append(grafo.nodos[n])
		if l.size() < 2:
			continue
		var x := Recorrido.crear(grafo, l, SERIE[k][1], false)
		if x:
			r.append({"id": "s%d" % k, "nombre": SERIE[k][0], "circuito": SERIE[k][1], "km": snappedf(x.largo / 1000.0, 0.1), "puntos": l.map(func(p): return [p.x, p.y, p.z])})
	return r

func _conectar_juego() -> void:
	menu.cerrado.connect(_al_cerrar_menu)
	menu.accion.connect(_al_elegir)
	carrera.cuenta.connect(func(n):
		hud.grande(str(n) if n > 0 else "¡YA!", 0.95 if n > 0 else 1.2)
		sonido.golpe("cuenta" if n > 0 else "salida"))
	carrera.control_pasado.connect(func(k, t): sonido.golpe("control"); hud.avisar("Punto %d de %d" % [k, t], 1.4))
	carrera.fuera.connect(func(): hud.avisar("Vuelves al recorrido", 2.0))
	carrera.terminada.connect(_al_terminar)
	carrera.preparada.connect(func(): red.listo())
	coche.choque.connect(func(f, p, _n, borde):
		if borde and f < 6.0:
			return
		if Partida.ajustes["vibracion"] and not automatico:
			Input.vibrate_handheld(clampi(int(f * 6.0), 15, 140), clampf(f / 20.0, 0.15, 1.0))
		if not borde:
			carrera.golpe()
			if f > 3.0 and not automatico:
				encargos.golpe()
			if Partida.ajustes["danos"]:
				visual.abollar(p, f))
	lugares.en_lugar.connect(func(t, s):
		hud.lugar = t if t in ["t", "c"] and not automatico else ""
		hud._distribuir()
		if hud.lugar != "":
			hud.avisar(("Taller" if t == "t" else "Concesionario") + (" · " + s["calle"] if s.get("calle", "") != "" else ""), 3.0))
	lugares.dentro.connect(func(l):
		if automatico or carrera.activa() or garaje.visible or menu.visible:
			return
		if policia.nivel > 0:
			hud.avisar("Despista antes a la policía", 2.5)
			return
		coche.v = Vector3.ZERO
		_local = l
		_entrar())
	lugares.repostado.connect(func(): sonido.golpe("control"); hud.avisar("Nitro lleno", 1.6))
	policia.nivel_cambiado.connect(func(n): if n == 1: hud.avisar("¡Te persigue la %s!" % policia.quien(), 3.0))
	policia.control.connect(func(): hud.avisar("Control más adelante: hay un hueco a un lado", 3.5))
	policia.pinchos.connect(func(): hud.avisar("¡Pinchos! Ruedas tocadas unos segundos", 3.0); Input.vibrate_handheld(160))
	policia.escapado.connect(func(p): sonido.golpe("victoria", -4.0); hud.avisar("¡Te has escapado!  +" + Partida.euros(p), 4.0))
	policia.atrapado.connect(func(p): sonido.golpe("derrota", -4.0); hud.avisar("Te han pillado  -" + Partida.euros(p), 4.0))
	policia.escapado.connect(func(_p):
		Partida.sumar("huidas")
		if policia.maximo >= 3:
			Partida.sumar("huidas3"))
	policia.escapado.connect(func(_p): encargos.huida(true))
	policia.atrapado.connect(func(_p): encargos.huida(false))
	piques.cerca.connect(func(p):
		if hud.lugar in ["", "p"]:
			hud.lugar = "p" if not p.is_empty() and not automatico else ""
			hud.apuesta = p.get("apuesta", 0)
			hud._distribuir()
			if hud.lugar == "p":
				hud.avisar("%s quiere pique con su %s" % [p["apodo"], p["coche"]], 3.0))
	retos.logrado.connect(func(_t, t, e, n):
		sonido.golpe("victoria" if n > 0 else "control", -6.0)
		hud.avisar(t + "   " + "★".repeat(e) + "☆".repeat(3 - e) + ("   +" + Partida.euros(Retos.PREMIO * n) if n > 0 else ""), 3.0))
	encargos.acabado.connect(func(bien, t, pago):
		destino = -1
		_ruta_gps()
		sonido.golpe("dinero" if bien else "derrota", -3.0)
		hud.avisar(t + ("   +" + Partida.euros(pago) if bien else ""), 4.0))
	policia.respetada.connect(func(): Partida.sumar("respeto"))
	logros.conseguido.connect(func(_l): sonido.golpe("logro", -2.0))
	monumentos.descubierto.connect(func(m):
		sonido.golpe("control")
		Partida.ganar(100, "Monumento", 4)
		hud.avisar("%s · %s   %d de %d" % [(m[0] as String).left(38), m[4], Partida.vistos.size(), monumentos.lista.size()], 4.0))
	Partida.ajustes_cambiados.connect(_aplicar_ajustes)
	red.cambio.connect(menu.refrescar_red)
	red.aviso.connect(func(t): hud.avisar(t, 3.0))
	red.carrera_pedida.connect(func(d, o):
		if not en_juego():
			_jugar()
		_correr(d, o))

func en_juego() -> bool:
	return menu.en_juego

func _jugar() -> void:
	menu.en_juego = true
	hud.visible = true
	sonido.callado = false
	if automatico and not prueba.activa:
		automatico = false
		_aplicar_ajustes.call_deferred()
	hud.tocado = false

func abrir_menu(p: String, dato: Variant = null) -> void:
	hud.soltar()
	var q := mundo.a_absoluta(coche.global_position)
	menu.yo = q
	menu.rumbo = coche.rumbo
	menu.en_carrera = carrera.activa()
	hud.visible = false
	menu.abrir(p, dato)
	# en red o con el paseo de fondo del inicio, el mundo sigue
	get_tree().paused = menu.en_juego and not red.activa()

func _al_cerrar_menu() -> void:
	get_tree().paused = false
	_jugar()

func _al_elegir(que: String, dato: Variant) -> void:
	menu.visible = false
	get_tree().paused = false
	_jugar()
	match que:
		"garaje":
			hud.bloqueado = true
			garaje.abrir("mis")
		"mapa":
			hud.bloqueado = true
			mapa_ui.abrir()
		"historia":
			var h := historia.preparar(dato[0], dato[1])
			if h.is_empty():
				hud.avisar("No hay calles cargadas para esa prueba", 4.0)
				return
			_correr(h[0], h[1])
			if dato[1] == 3:
				hud.avisar(Historia.CAPS[dato[0]]["reto"], 5.0)
			else:
				hud.avisar(historia.objetivo(dato[0], dato[1]), 5.0)
		"encargo":
			if destino >= 0 and dato["tipo"] != "huida":
				destino = -1
			encargos.aceptar(dato)
			if dato["tipo"] != "huida":
				_ir_a(dato["calle"], dato["p"].x, dato["p"].z)
			hud.avisar(dato["texto"], 5.0)
		"dejar_encargo":
			encargos.cancelar()
			_ir_a("", 0, 0)
		"paseo":
			if not paseo.activo:
				_pasear()
		"foto":
			hud.visible = false
			foto.abrir()
		"ir":
			_ir_a((dato[0] as String).left(30), dato[2], dato[3])
		"fps":
			empezar_prueba()
		"empezar":
			if red.soy_anfitrion() and not red.jugadores.is_empty():
				red.lanzar(dato[0], dato[1])
			else:
				_correr(dato[0], dato[1])
		"reiniciar":
			if _ultima.size() == 2 and not red.activa():
				_correr(_ultima[0], _ultima[1])
			else:
				_dejar_carrera()
		"abandonar":
			_dejar_carrera()

# El coche se conduce solo y respetando las normas. Con los mandos lo lleva el jugador, también con las normas; la policía no persigue.
func _pasear() -> void:
	if carrera.activa():
		hud.avisar("Acaba antes la carrera", 2.0)
		return
	if encargos.activo() and encargos.actual.get("tipo", "") == "huida":
		hud.avisar("Acaba antes la huida", 2.5)
		return
	policia.retirar()
	if paseo.empezar(destino):
		hud.paseo = true
		if destino >= 0:
			hud.avisar("Paseo hasta " + destino_nombre, 3.0)
	else:
		hud.avisar("Desde aquí no encuentro ruta", 3.0)

func _correr(def: Dictionary, op: Dictionary) -> void:
	automatico = false
	paseo.parar()
	encargos.cancelar()
	piques.retirar()
	if def.get("id", "") != "pique":
		_apuesta = 0
	if not str(def.get("id", "")).begins_with("h_"):
		historia.actual = []
	garaje.visible = false
	hud.bloqueado = false
	menu.visible = false
	get_tree().paused = false
	policia.retirar()
	trafico.retirar_todos()
	trafico.activo = false
	transporte.activo = false
	transporte.retirar_buses()
	lugares.visibles = false
	destino = -1
	_ruta_gps()
	carrera.en_red = red.activa()
	var e := carrera.empezar(def, op)
	if e != "":
		hud.avisar(e, 4.0)
		_dejar_carrera()
		return
	_ultima = [def, op]
	camara.reiniciar()
	hud.mapa.ruta = carrera.recorrido.linea
	hud.avisar(def.get("nombre", "Carrera"), 3.0)
	_aplicar_ajustes()

func _dejar_carrera() -> void:
	historia.actual = []
	_apuesta = 0
	carrera.abandonar()
	hud.mapa.ruta = PackedVector3Array()
	lugares.visibles = true
	_aplicar_ajustes()

func _al_terminar(d: Dictionary) -> void:
	Partida.sumar("terminadas")
	if red.activa():
		Partida.sumar("wifi")
	red.he_acabado(d["tiempo"])
	var h := historia.acabar(d)
	if not h.is_empty():
		d["historia"] = h
		_contar_coches()
	if _apuesta > 0:
		var gana: bool = d["puesto"] == 1
		Partida.ganar(_apuesta if gana else -mini(_apuesta, Partida.dinero), "Pique", 15 if gana else 0)
		d["historia"] = {"bien": gana, "texto": "Te llevas la apuesta:  +" + Partida.euros(_apuesta) if gana else "Pierdes la apuesta:  -" + Partida.euros(_apuesta)}
		if gana:
			Partida.sumar("piques")
		_apuesta = 0
	sonido.golpe("victoria" if (d["puesto"] == 1 if h.is_empty() else h["bien"]) else "derrota")
	hud.soltar()
	hud.grande("META", 1.6)
	await get_tree().create_timer(2.2).timeout
	if carrera.estado == Carrera.FIN:
		abrir_menu("resultado", d)

func _aceptar_pique() -> void:
	var p := piques.actual
	if p.is_empty():
		return
	if policia.nivel > 0:
		hud.avisar("Con la policía detrás, mejor no", 2.5)
		return
	var q := piques.carrera(mundo.a_absoluta(coche.global_position))
	if q.is_empty():
		hud.avisar("Aquí no hay calle para correr", 3.0)
		return
	var n: int = mini(p["apuesta"], Partida.dinero)
	hud.lugar = ""
	hud.soltar()
	_correr(q[0], q[1])
	_apuesta = n

func _entrar() -> void:
	var l := lugares.actual
	if l.is_empty():
		return
	Partida.sumar("talleres" if l["tipo"] == "t" else "tiendas")
	hud.soltar()
	hud.bloqueado = true
	hud.lugar = ""
	hud._distribuir()
	sonido.golpe("control")
	garaje.abrir("taller" if l["tipo"] == "t" else "tienda", l)

# Al cerrar el taller o el concesionario, el coche queda en el umbral mirando a la calle y con el portón abierto.
func _salir_del_local() -> void:
	if _local.is_empty():
		return
	var s := lugares.salida(_local)
	_local = {}
	reaparecer_en(s[0], s[1], "local")

# GPS o grúa hasta el taller o concesionario más cercano.
func _llevar(tipo: String, ya: bool) -> void:
	var l := lugares.cercano(tipo, mundo.a_absoluta(coche.global_position))
	if l.is_empty():
		hud.avisar("No hay ninguno en las zonas descargadas", 4.0)
		return
	var n: String = {"t": "Taller", "c": "Concesionario", "g": "Gasolinera"}[tipo]
	if not ya:
		_ir_a(n, l["p"].x, l["p"].z)
	elif policia.nivel > 0:
		hud.avisar("Con la policía detrás no viene la grúa", 3.0)
	elif Partida.pagar(200, "Grúa"):
		if l.has("u"):
			# la grúa deja el coche en la puerta, mirando hacia dentro
			reaparecer_en(lugares._umbral(l) - Vector3(sin(l["giro"]), 0, cos(l["giro"])) * 2.2, l["giro"], "grua")
			hud.avisar("Ya puedes entrar: el portón se abre solo", 3.0)
		else:
			reaparecer_en(l["p"], l["rumbo"], "grua")
	else:
		hud.avisar("No te llega para la grúa", 3.0)

func _al_cambiar_coche() -> void:
	var f: Dictionary = garaje.catalogo.fichas[garaje.catalogo.indice(garaje.actual)]
	sonido.poner_motor(f["arquetipo"])
	red.anunciar()

func _aplicar_ajustes() -> void:
	var a := Partida.ajustes
	coche.con_bordillo = a["bordillos"]
	ayuda.nivel = a["ayuda"]
	hud.ver_fps = a["ver_fps"]
	if camara.coche and camara.vista != a["vista"]:
		camara.poner_vista(a["vista"])
	calidad.modo(a["calidad"])
	var corre := carrera.activa()
	trafico.maximo = [0, 9, Trafico.N][a["trafico"]]
	trafico.activo = not corre and a["trafico"] > 0
	transporte.activo = trafico.activo
	if not trafico.activo:
		trafico.retirar_todos()
	semaforos.activos = a["semaforos"]
	policia.activa = a["policia"] and not corre and not red.activa()
	retos.activos = not corre and a["retos"]
	piques.activos = not corre and not red.activa() and not automatico and a["retos"]
	if not a["danos"]:
		visual.reparar()
	hud._distribuir()

func _ir_a(nombre: String, x: float, z: float) -> void:
	destino_nombre = nombre
	guia.nueva()
	destino_punto = Vector3(x, 0, z)
	if paseo.activo:
		paseo.parar()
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
	guia.ruta = hud.mapa.ruta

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
	lugares.olvidar()
	retos.olvidar()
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
	# en un callejón sin salida, mirando hacia la salida
	if grafo.unico[c["arista"]] == 0 and grafo.incidentes(grafo.extremo(via, true)).size() < 2:
		via ^= 1
		c["sentido"] = 1 - int(c["sentido"])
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
	acera.bajar()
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
	policia.limite = hud.limite
	policia.calma = paseo.activo
	limite.paso(p, dt)
	camara.paseo = paseo.activo
	ayuda.locales = lugares.locales
	hud.mision = encargos.texto() if encargos.activo() else retos.texto
	coche.agarre_suelo = 1.0 - 0.17 * clima.fuerza
	sonido.lluvia = clima.fuerza
	clima.densidad = noche.niebla
	# el coche del jugador lo ilumina la luz del motor: se apaga cuando un edificio le tapa el sol
	if Noche.dia_actual > 0.1 and Partida.ajustes["sombras"]:
		var q := PhysicsRayQueryParameters3D.create(coche.global_position + Vector3.UP, coche.global_position + Vector3.UP + Noche.sol * 90.0, 2)
		var tapa := 0.12 if not get_world_3d().direct_space_state.intersect_ray(q).is_empty() else 1.0
		if absf(noche.tapado - tapa) > 0.01:
			noche.tapado = move_toward(noche.tapado, tapa, 0.05)
			noche.aplicar(noche.hora)
	for r in carrera.rivales:
		r.agarre_suelo = coche.agarre_suelo
	if automatico:
		piloto.manda(coche, dt)
		if encadena and piloto.terminado():
			piloto.nueva(ruta_a(randi() % DESTINOS.size(), true))
	elif conductor.is_valid():
		conductor.call()
	elif hud.bloqueado or carrera.estado == Carrera.FIN:
		coche.in_giro = 0.0
		coche.in_gas = 0.0
		coche.in_nitro = false
		coche.in_freno = 1.0 if coche.vel > 0.5 else 0.0
	elif paseo.activo:
		paseo.limite = hud.limite if hud.limite > 0 else 30
		if hud.pide_mando() or paseo.a_mano > 0.0:
			if paseo.a_mano <= 0.0 and _aviso_paseo < 2:
				_aviso_paseo += 1
				hud.avisar("Conduces tú, con las normas. PASEO para salir", 3.0)
			paseo.con_mando(func(c): hud.mandar(c); ayuda.aplicar(c, null, 0.0, dt), hud.pide_mando(), dt)
		else:
			paseo.manda(dt)
	else:
		hud.mandar(coche)
		if not coche.bloqueado:
			ayuda.aplicar(coche, carrera.recorrido if carrera.corriendo() else null, carrera.s, dt)
	if lugares.en_porton and not carrera.activa():
		acera.bajar()
		coche.suelta_bordillo = true
	elif carrera.activa() and not automatico:
		acera.libre()
	else:
		acera.paso(not carrera.activa() and not automatico and not paseo.activo, dt)
	# si la celda siguiente aún no está montada, no se deja al coche entrar a ciegas
	if not mundo.lista(p + coche.v * 0.6):
		coche.v *= exp(-3.0 * dt)
	# rescate: pide avanzar y lleva 2,5 s sin moverse (cuña entre dos guardarraíles, por ejemplo)
	if coche.bloqueado or carrera.estado == Carrera.FIN or p.distance_to(_ancla) > 1.5 or maxf(coche.in_gas, coche.in_freno) < 0.1 or (coche.in_freno > 0.1 and coche.in_gas < 0.1 and not coche.marcha_atras):
		_ancla = p
		_t_ancla = 0.0
	else:
		_t_ancla += dt
		if _t_ancla > 2.5:
			_t_ancla = 0.0
			if carrera.corriendo():
				carrera.volver()
			else:
				reaparecer("atasco")
			if paseo.activo:
				paseo.piloto.reenganchar(mundo.a_absoluta(coche.global_position))
			if automatico:
				piloto.reenganchar(mundo.a_absoluta(coche.global_position))
	if not automatico and not conductor.is_valid() or medir_siempre:
		logros.medir(dt, _clase, hud.calle, Almacen.zona_de(p), clima.fuerza)
		monumentos.paso(p, dt)
	_t_calle -= dt
	if _t_calle <= 0.0:
		_t_calle = 0.35
		var c := grafo.cercana(p, coche.frente(), 60.0)
		if not c.is_empty() and c["distancia"] < 25.0:
			_clase = grafo.clase[c["arista"]]
			hud.calle = grafo.nombres[grafo.nombre[c["arista"]]]
			hud.limite = grafo.limite[c["arista"]]
			if coche.en_suelo:
				_seguro = c["punto"]
		# con bordillos activos nadie debería acabar fuera; si un golpe raro lo saca, vuelve solo
		var semi: float = grafo.ancho[c["arista"]] / 2.0 if not c.is_empty() else 0.0
		_fuera_t = _fuera_t + 0.35 if coche.con_bordillo and not carrera.activa() and not lugares.en_porton and (c.is_empty() or c["distancia"] > semi + 9.0) else 0.0
		if _fuera_t > 1.6:
			_fuera_t = 0.0
			reaparecer("fuera")
		guia.paso(p)
		_esperar_en_rojo(p)
		_iconos(p)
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
			if paseo.activo:
				paseo.parar()
			hud.avisar("Has llegado: " + destino_nombre)
			destino = -1
			_ruta_gps()

var medir_siempre := false       # para las pruebas
var _parado_rojo := 0.0
func _esperar_en_rojo(p: Vector3) -> void:
	if not automatico and semaforos.activos and coche.v.length() < 0.5 and semaforos.rojo_delante(p, coche.frente()) < 14.0:
		_parado_rojo += 0.35
		if _parado_rojo > 2.0 and _parado_rojo < 100.0:
			_parado_rojo = 100.0
			Partida.sumar("rojos")
	elif coche.v.length() > 4.0:
		_parado_rojo = 0.0

func _contar_coches() -> void:
	Partida.cuentas["coches"] = float(garaje.catalogo.fichas.filter(func(f): return Partida.comprados.has(f["id"])).size())

func _iconos(p: Vector3) -> void:
	var l := []
	if carrera.activa():
		for k in carrera.recorrido.controles.size():
			l.append([carrera.recorrido.punto(carrera.recorrido.controles[k]), Tema.AMBAR if k == carrera.recorrido.controles.size() - 1 else Tema.CIAN])
		for r in carrera.rivales:
			l.append([r.abs_pos(), Color(1, 0.35, 0.3)])
	else:
		for q in lugares.lista():
			if q.has("p") and Vector2(q["x"] - p.x, q["z"] - p.z).length() < 420.0:
				l.append([q["p"], Lugares.TIPOS[q["tipo"]][1]])
		# solo los que faltan por ver y caben en el plano: en el centro hay decenas
		for m in monumentos.cerca(p, 235.0):
			if not Partida.vistos.has(Monumentos.clave(m)):
				l.append([Vector3(m[2], p.y, m[3]), Color(0.86, 0.45, 1.0), 2.6])
		for q in retos.cerca(p, 250.0) if retos.activos else []:
			l.append([q["p"], Retos.COLOR[q["tipo"]], 3.4])
		if piques._r:
			l.append([piques.donde(), Color(1, 1, 1)])
		for q in policia.patrullas:
			l.append([mundo.a_absoluta(q.global_position), Color(0.3, 0.45, 1.0)])
	for id in red.jugadores:
		if red.jugadores[id].meta_p != Vector3.INF:
			l.append([red.jugadores[id].meta_p, Color(0.4, 1.0, 0.5)])
	hud.mapa.iconos = l

# Avisa antes de llegar al borde de una zona sin descargar.
func _vigilar_limite(_p: Vector3) -> void:
	_aviso_zona -= 0.35

func _ante_la_valla(zona: String, nombre: String) -> void:
	if _aviso_zona > 0.0 or menu.visible:
		return
	_aviso_zona = 14.0
	hud.avisar("Aquí acaba la provincia" if zona == "" else "%s no está descargada: MAPA → Descargar" % nombre, 5.0)

func _notification(que: int) -> void:
	if not listo:
		return
	if que == NOTIFICATION_WM_GO_BACK_REQUEST:      # botón atrás del móvil
		if foto.visible:
			foto.cerrar()
		elif garaje.visible:
			garaje.cerrar()
		elif mapa_ui.visible:
			mapa_ui.cerrar()
		elif not menu.visible:
			abrir_menu("inicio")
		elif menu.pagina != "inicio" and menu.pagina != "resultado":
			menu.abrir("inicio")
		elif menu.en_juego and menu.pagina == "inicio":
			menu.cerrar()
	elif que == NOTIFICATION_APPLICATION_PAUSED and menu.en_juego and not menu.visible and not garaje.visible and not red.activa() and not prueba.activa:
		abrir_menu("inicio")

func _exit_tree() -> void:
	if _hilo_grafo >= 0:
		WorkerThreadPool.wait_for_task_completion(_hilo_grafo)
