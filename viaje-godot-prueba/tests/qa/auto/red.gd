extends Node
# Dos copias del juego en la misma máquina: ROL=anfitrion y ROL=invitado. Comprueba búsqueda, conexión y una carrera juntos.
var m: Node

func di(t: String) -> void:
	print("[%s] %s" % [OS.get_environment("ROL"), t])

func _ready() -> void:
	Partida.ruta = "user://partida_red.json"
	Partida.cargar()
	Partida.nombre = OS.get_environment("ROL")
	m = load("res://main.tscn").instantiate()
	add_child(m)
	while not m.listo:
		await get_tree().process_frame
	m.menu.cerrar()
	Partida.ajustes["policia"] = false
	m._aplicar_ajustes()
	m.conductor = _conduce
	var fin := [{}]
	m.carrera.terminada.connect(func(d): fin[0] = d)
	if OS.get_environment("ROL") == "anfitrion":
		di("crear: %s en %s" % [m.red.crear(), m.red.mi_ip()])
		var t := Time.get_ticks_msec()
		while m.red.jugadores.is_empty() and Time.get_ticks_msec() - t < 60000:
			await get_tree().process_frame
		di("jugadores: %s" % [m.red.nombres()])
		await get_tree().create_timer(1.5).timeout
		m._al_elegir("empezar", [m.menu.predefinidas[0], {"modo": "carrera", "vueltas": 1, "rivales": 3, "dificultad": 1}])
	else:
		for k in 12:
			m.red.buscar()
			await get_tree().create_timer(1.0).timeout
			if not m.red.halladas.is_empty():
				break
		di("halladas: %s" % [m.red.halladas])
		if not m.red.halladas.is_empty():
			m.red.unirse(m.red.halladas.keys()[0])
	var t := Time.get_ticks_msec()
	var visto := 0.0
	while fin[0].is_empty() and Time.get_ticks_msec() - t < 100000:
		await get_tree().process_frame
		for id in m.red.jugadores:
			var r = m.red.jugadores[id]
			if m.carrera.corriendo() and r.meta_p != Vector3.INF:
				visto = maxf(visto, r.global_position.distance_to(m.mundo.a_local(r.meta_p)))
	di("fin: %s · rivales en red %s · desfase máximo %.1f m" % [fin[0], m.carrera.remotos, visto])
	await get_tree().create_timer(4.0).timeout
	get_tree().quit()

func _conduce() -> void:
	var ca: Carrera = m.carrera
	var c: CocheArcade = m.coche
	if not ca.corriendo():
		c.in_gas = 0.0
		return
	var p: Vector3 = m.mundo.a_absoluta(c.global_position)
	var d := ca.recorrido.punto(ca.s + 7.0 + c.vel * 0.42) - p
	var tope := ca.recorrido.velocidad(ca.s + c.vel * 0.12) * (0.8 if OS.get_environment("ROL") == "anfitrion" else 0.7)
	c.in_giro = clampf(-wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI) * 2.9, -1, 1)
	c.in_gas = 1.0 if c.vel < tope else 0.0
	c.in_freno = 0.6 if c.vel > tope + 2.0 else 0.0
