extends Node
# Persecución de verdad: el jugador va por la calle sin parar y se mide si la policía lo frena sin embestirlo.
# godot --headless --path . --fixed-fps 60 res://tests/qa/auto/cerco.tscn
func _ready() -> void:
	seed(OS.get_environment("SEMILLA").to_int())
	var m: Node = load("res://main.tscn").instantiate()
	m.medir_siempre = false
	add_child(m)
	while not m.listo:
		await get_tree().process_frame
	if m.menu.visible:
		m.menu.cerrar()
	Partida.ajustes["policia"] = true
	Partida.ajustes["trafico"] = 0
	m._aplicar_ajustes()
	var c: CocheArcade = m.coche
	var golpes := []
	c.choque.connect(func(x, _a, _b, borde): 
		if not borde:
			golpes.append(snappedf(x, 0.1)))
	var fin := [""]
	m.policia.atrapado.connect(func(_x): fin[0] = "detenido")
	m.policia.escapado.connect(func(_x): fin[0] = "escapa")
	m.policia.control.connect(func(): print("  control a ", snappedf(m.policia._persecucion, 1)))
	m.policia.pinchos.connect(func(): print("  pinchos"))
	m.reaparecer_en(m._punto_salida()[0], m._punto_salida()[1], "prueba")
	for k in 90:
		await get_tree().physics_frame
	m.policia._empezar()
	m.policia._poner_nivel(int(OS.get_environment("NIVEL")) if OS.has_environment("NIVEL") else 1)
	m.automatico = true
	m.encadena = true
	m.piloto.nueva(m.ruta_a(1, true))
	var t := 0.0
	var v := 0.0
	while t < 100.0 and fin[0] == "":
		await get_tree().physics_frame
		t += 1.0 / 60.0
		v += c.vel / 60.0
		if int(t * 60) % 240 == 0:
			print("  t ", int(t), " v ", snappedf(c.vel * 3.6, 1), " ", m.policia.patrullas.map(func(x): return [x.papel, x.delante, snappedf((x.global_position - c.global_position).dot(c.frente()), 0.1), snappedf((x.global_position - c.global_position).dot(c.derecha()), 0.1), snappedf(x.vel * 3.6, 1)]))
	print("CERCO ", fin[0], " en ", snappedf(t, 0.1), " s, media ", snappedf(v / t * 3.6, 0.1), " km/h, golpes ", golpes)
	get_tree().quit()
