extends SceneTree
# Capturas para revisión en ordenador. Uso: godot --path . --fixed-fps 60 -s tests/qa/auto/captura.gd -- carpeta plan
# plan: "seg:nombre[:modo],..." modo = normal | cerca | trasera | derrape | garaje
# Solo dibuja los fotogramas previos a cada captura (necesita --fixed-fps; quitar si se añaden GPUParticles).
var m: Node
var plan := []
var t := -1.0
var espera := 0
var dir := ""

func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	dir = a[0]
	for q in a[1].split(","):
		plan.append(q.split(":"))
	RenderingServer.render_loop_enabled = false
	m = load("res://main.tscn").instantiate()
	root.add_child(m)

func _process(dt: float) -> bool:
	if not m.listo:
		return false
	if t < 0:
		t = 0.0
		print("listo; celdas ", m.mundo.vivas.size())
	t += dt
	if plan.is_empty():
		return true
	var q: PackedStringArray = plan[0]
	var modo := q[2] if q.size() > 2 else "normal"
	if t >= float(q[0]):
		espera += 1
		RenderingServer.render_loop_enabled = espera > -6
		if modo == "derrape" or modo == "nitro":
			m.automatico = false
			m.hud.bloqueado = false
			m.set_physics_process(false)
			m.mundo.seguir(m.mundo.a_absoluta(m.coche.global_position), m.coche.v)
			m.coche.in_gas = 1.0
			m.coche.in_giro = 0.75 if modo == "derrape" else 0.0
			m.coche.in_nitro = modo == "nitro"
			m.coche.in_freno = 1.0 if modo == "derrape" and espera > 14 and espera < 24 else 0.0
		if modo.begins_with("en_") and espera == 1:      # en_x_z: salta a ese punto de la ciudad
			var v := modo.split("_")
			m.reaparecer_en(Vector3(float(v[1]), 0, float(v[2])), 0.0, "captura")
			var e: Dictionary = m.grafo.cercana(Vector3(float(v[1]), float(v[3]) if v.size() > 3 else 0.0, float(v[2])), Vector3.ZERO, 900.0)
			var via: int = e["arista"] * 2
			var g: Vector3 = m.grafo.direccion(via)
			m.reaparecer_en(m.grafo.punto_carril(via, 0, 2.0), atan2(g.x, g.z), "captura")
			m.piloto.nueva(m.grafo.ruta_carril(m.mundo.a_absoluta(m.coche.global_position), m.coche.frente(), m.grafo.nodo_de_calle("Alameda Principal", Vector3.ZERO)))
			espera = -900
			q[2] = "ya"
			plan[0] = q
			RenderingServer.render_loop_enabled = false
		if modo.begins_with("coche_") and espera == 1:
			m.garaje.poner(modo.trim_prefix("coche_"), false)
			m.garaje.aplicar(false)
			m.camara.reiniciar()
		if modo.begins_with("coche_") or modo.begins_with("pose_"):
			m.camara.set_process(false)
			var g2: Transform3D = m.coche.get_global_transform_interpolated()
			m.camara.position = g2.origin + g2.basis * (Vector3(-3.6, 1.5, 4.0) if int(q[0]) % 2 else Vector3(3.4, 1.7, -4.4))
			m.camara.look_at(g2.origin + Vector3(0, 0.55, 0))
			m.camara.fov = 46
		if modo == "mapa" and espera == 1:
			m._al_pulsar("mapa")
		if modo == "garaje" and espera == 1:
			m._al_pulsar("garaje")
		if modo == "cerca" or modo == "trasera" or modo == "alto":
			m.camara.set_process(false)
			var o := {"cerca": Vector3(-3.4, 1.35, 4.4), "trasera": Vector3(-2.6, 1.5, -4.6), "alto": Vector3(-40, 60, -60)}[modo] as Vector3
			var g: Transform3D = m.coche.get_global_transform_interpolated()
			m.camara.position = g.origin + g.basis * o
			m.camara.look_at(g.origin + Vector3(0, 0.6, 0))
			m.camara.fov = 50
		if espera >= (60 if modo in ["derrape", "nitro"] else 5):
			root.get_texture().get_image().save_png("%s/%s.png" % [dir, q[1]])
			print(q[1], " dibujos ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME), " triangulos ", RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME), " calle ", m.hud.calle, " km/h ", int(m.coche.vel * 3.6))
			m.camara.set_process(true)
			m.automatico = true
			m.piloto.reenganchar(m.mundo.a_absoluta(m.coche.global_position))
			m.set_physics_process(true)
			espera = 0
			plan.pop_front()
			RenderingServer.render_loop_enabled = false
	return false
