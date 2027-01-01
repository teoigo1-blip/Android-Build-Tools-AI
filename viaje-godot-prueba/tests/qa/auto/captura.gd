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
		m.menu.cerrar()
		m.automatico = true
		m.hud.aviso = ""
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
		if espera == 1:
			var v := modo.split("_")
			match v[0]:
				"menu":
					m.abrir_menu(v[1])
				"puntos":
					m.abrir_menu("editor")
					m.menu._paradas = []
					m.menu._circuito = true
					for pt in [Vector3(-150, 0, 60), Vector3(330, 0, -110), Vector3(600, 0, 100), Vector3(330, 0, -700)]:
						m.menu._poner_parada(pt)
					m.menu._mapa.encuadrar(m.menu._mapa.ruta)
				"cierra":
					m.menu.cerrar()
					m.garaje.visible = false
					m.hud.bloqueado = false
				"ponme":      # ponme_id: monta ese coche sin salir de la calle
					m.garaje.poner(modo.trim_prefix("ponme_"), false)
				"ojea":      # ojea_pixeles: gira la cabeza con el coche parado
					m.conductor = Callable()
					m.automatico = false
					m.hud.bloqueado = true
					m.coche.v = Vector3.ZERO
					m.coche.vel = 0.0
					m.coche.bloqueado = true
					m.camara.mirar(Vector2(float(v[1]), 0))
				"reto":      # reto_salto | reto_radar | reto_derrape: planta el coche delante del más cercano
					var l2: Array = m.retos.cerca(m.mundo.a_absoluta(m.coche.global_position), 2500.0).filter(func(x): return x["tipo"] == v[1])
					m.automatico = false
					m.reaparecer_en(l2[0]["p"] - l2[0]["g"] * 16.0, atan2(l2[0]["g"].x, l2[0]["g"].z), "prueba")
				"pique":
					for k in 20:
						if m.piques._r == null:
							m.piques._poner(m.mundo.a_absoluta(m.coche.global_position))
					if m.piques._r:
						var pg: Vector3 = m.piques._r.global_basis.z
						m.automatico = false
						m.reaparecer_en(m.piques.donde() - pg * 9.0 + Vector3(pg.z, 0, -pg.x) * 3.0, atan2(pg.x, pg.z), "prueba")
				"testa", "zaga", "bus", "busd":      # de cerca: cabeza y cola del tren más próximo, y el autobús por sus dos costados
					var b7: Node3D = null
					if v[0] in ["testa", "zaga"]:
						for t7 in m.transporte.trenes:
							if t7.rec:
								b7 = t7.coches[0 if v[0] == "testa" else t7.n - 1]
					else:
						for t7 in m.transporte.buses:
							if t7.rec and (b7 == null or t7.global_position.distance_to(m.coche.global_position) < b7.global_position.distance_to(m.coche.global_position)):
								b7 = t7
					if b7 == null:
						print("no hay ", v[0])
					else:
						var z7 := b7.global_basis.z * (-1.0 if v[0] == "zaga" else 1.0)
						var h7 := 13.0 if v[0] in ["testa", "zaga"] else 5.0
						m.camara.set_process(false)
						m.camara.position = b7.global_position + z7 * (h7 + 8.0) + b7.global_basis.x * (-6.0 if v[0] == "busd" else 6.0) + Vector3(0, 3.2, 0)
						m.camara.look_at(b7.global_position + z7 * (h7 - 4.0) + Vector3(0, 1.6, 0))
						m.camara.fov = 48
				"paseo":       # el coche se lleva solo
					m.automatico = false
					m.hud.bloqueado = false
					m._al_pulsar("paseo")
				"taxis":       # dos taxis parados delante, para verlos de cerca
					m.trafico.activo = false
					for k5 in 2:
						var x5 = m.trafico.moviles[[3, 6][k5]]
						var f5: Vector3 = m.coche.frente()
						x5.position = m.coche.global_position + f5 * (11.0 + k5 * 7.0) + Vector3(f5.z, 0, -f5.x) * 1.0 * k5
						x5.rotation = Vector3(0, m.coche.rumbo, 0)
						x5.luz = 0.5
						x5.reset_physics_interpolation()
					var f6: Vector3 = m.coche.frente()
					var l6 := Vector3(f6.z, 0, -f6.x) * (1.0 if v.size() < 2 else -1.0)
					m.camara.set_process(false)
					m.camara.position = m.coche.global_position + f6 * 23.5 + l6 * 5.5 + Vector3(0, 2.1, 0)
					m.camara.look_at(m.coche.global_position + f6 * 14.0 + Vector3(0, 0.7, 0))
					m.camara.fov = 42
				"tren", "avion", "barco":      # cámara fija junto al más cercano
					var yo2: Vector3 = m.mundo.a_absoluta(m.coche.global_position)
					var o2 := Vector3.ZERO
					var mira := Vector3.ZERO
					if v[0] == "tren":      # tren_C1 | tren_bus | tren_11: el reloj se pone a su paso por aquí
						var LI = load("res://world/lineas.gd")
						var tt = m.transporte
						while not tt.listo():
							OS.delay_msec(20)
						LI.dia_fijo = "L"
						var xs: Array = tt.lineas.todos.filter(func(x): return (x.nombre == v[1] or v[1] == "bus" and not x.tren) and x.viajes.has("L") and not LI.cerca(x, yo2, 120.0).is_empty())
						print("pasan ", xs.map(func(x): return x.nombre))
						var x3 = xs[0]
						var s3 := 0.0
						for k3 in x3.p.size():
							if x3.p[k3].distance_to(yo2) < x3.en(s3).distance_to(yo2):
								s3 = x3.ac[k3]
						var kv: int = (x3.viajes["L"].size() / 4) * 2
						var d3 := 0.0
						while x3.donde(int(x3.viajes["L"][kv + 1]), d3) < s3 and d3 < 20000.0:
							d3 += 0.25
						LI.fijo = fposmod(float(x3.viajes["L"][kv]) + d3 + 0.5, 86400.0)
						if x3.tren:
							for z3 in tt.trenes:
								tt._retirar_tren(z3)
							tt._k = tt.lineas.todos.find(x3)
							tt._buscar(x3, yo2, LI.fijo)
						mira = x3.en(s3)
						var g3: Vector3 = (x3.en(s3 + 6.0) - x3.en(s3 - 6.0)).normalized()
						o2 = mira + Vector3(0, 7, 0) + g3 * 24.0 + Vector3(-g3.z, 0, g3.x) * 17.0
					elif v[0] == "avion":
						m.vida._t = float(v[1])
						m.vida._process(0.0)
						mira = m.vida.aviones[0].position
						o2 = mira + m.vida.aviones[0].basis * Vector3(40, 6, 46)
					else:
						mira = m.vida.barcos[int(v[1])][0].position + Vector3(0, 4, 0)
						var l3 := 22.0 if m.vida.barcos[int(v[1])][3] < 2000.0 else 130.0
						o2 = mira + Vector3(l3, l3 * 0.25, l3 * 0.6)
					m.camara.set_process(false)
					m.camara.position = m.mundo.a_local(o2)
					m.camara.look_at(m.mundo.a_local(mira))
					m.camara.fov = 55
				"vista":
					m.camara.poner_vista(int(v[1]))
				"foto":
					m._al_elegir("foto", null)
				"piques":
					m.piques._poner(m.mundo.a_absoluta(m.coche.global_position))
				"detalle":
					m.garaje.datos().merge({"altura": 2, "escape": 1, "lunas": "espejo", "matricula": "JAVIER"}, true)
					m.garaje.aplicar(false)
				"historia":
					m._al_elegir("historia", [int(v[1]), int(v[2])])
					m.conductor = _conduce
				"hora":
					m.get_node("/root/Partida").ajustes["hora"] = "auto"
					m.noche.hora = float(v[1])
				"ajuste":      # ajuste_clave_valor
					m.get_node("/root/Partida").ajustes[v[1]] = str_to_var(v[2]) if v[2].is_valid_int() or v[2] in ["true", "false"] else v[2]
					m._aplicar_ajustes()
				"carrera":
					m._correr(m.menu.predefinidas[int(v[1])], {"modo": v[2] if v.size() > 2 else "carrera", "vueltas": 2, "rivales": 4, "dificultad": 1})
					m.conductor = _conduce
				"deja":
					m.conductor = Callable()
					m._al_elegir("abandonar", null)
				"lugar":
					m._llevar(v[1], true)
					m.automatico = false
				"entra":
					m._entrar()
				"policia":
					m.policia._empezar()
				"cuerpo":      # cuerpo_nacional | cuerpo_civil: pone esa patrulla junto al jugador
					m.policia.retirar()
					m.policia.forzar = v[1]
					m.policia._empezar()
				"mis":
					m._al_elegir("garaje", null)
				"taller":      # abre el taller donde esté el coche
					m.hud.bloqueado = true
					m.garaje.abrir("taller")
				"pestana":
					m.garaje._pestana = int(v[1])
					m.garaje._construir()
				"fin":
					m.abrir_menu("resultado", {"puesto": 1, "de": 4, "tiempo": 83.4, "premio": 1480, "record": true, "modo": "carrera", "puntos": 0, "nombre": "Vuelta al centro"})
				"golpes":
					for k in 6:
						m.visual.abollar(m.coche.global_position + m.coche.frente() * [2.2, 1.6, -2.0, 0.2, 2.2, -1.0][k] + m.coche.derecha() * [0.3, 0.9, 0.5, 0.95, -0.6, 0.9][k] + Vector3(0, 0.6, 0), 22.0)
		if modo.begins_with("lugar") or modo.begins_with("menu") or modo.begins_with("entra") or modo.begins_with("mis") or modo.begins_with("pestana"):
			m.automatico = false
		if modo == "mapa" and espera == 1:
			m._al_pulsar("mapa")
		if modo == "garaje" and espera == 1:
			m._al_pulsar("garaje")
		if modo.begins_with("patrulla") and m.policia.patrullas.size() > 0:
			m.camara.set_process(false)
			var g3: Transform3D = m.policia.patrullas[0].get_global_transform_interpolated()
			m.camara.position = g3.origin + g3.basis * (Vector3(3.4, 1.7, -4.4) if modo.ends_with("2") else Vector3(-3.6, 1.6, 4.4))
			m.camara.look_at(g3.origin + Vector3(0, 0.6, 0))
		if modo.begins_with("mira_"):      # mira_x_y_z_dx_dy_dz: cámara fija en un punto, mirando a otro
			var w := modo.split("_")
			m.camara.set_process(false)
			m.camara.position = m.mundo.a_local(Vector3(float(w[1]), float(w[2]), float(w[3])))
			m.camara.look_at(m.mundo.a_local(Vector3(float(w[4]), float(w[5]), float(w[6]))))
			m.camara.fov = 55
			m.hud.visible = false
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
			m.automatico = not m.conductor.is_valid() and not modo.begins_with("lugar") and not m.garaje.visible and not m.menu.visible
			m.piloto.reenganchar(m.mundo.a_absoluta(m.coche.global_position))
			m.set_physics_process(true)
			espera = 0
			plan.pop_front()
			RenderingServer.render_loop_enabled = false
	return false

func _conduce() -> void:
	var ca: Node = m.carrera
	if not ca.corriendo():
		return
	var c: Node = m.coche
	var p: Vector3 = m.mundo.a_absoluta(c.global_position)
	var d: Vector3 = ca.recorrido.punto(ca.s + 7.0 + c.vel * 0.42) - p
	var falta := wrapf(atan2(d.x, d.z) - c.rumbo, -PI, PI)
	var tope: float = ca.recorrido.velocidad(ca.s + c.vel * 0.12) * 0.8
	c.in_giro = clampf(-falta * 2.9, -1, 1)
	c.in_gas = 1.0 if c.vel < tope else 0.0
	c.in_freno = 0.6 if c.vel > tope + 2.0 else 0.0
	c.in_nitro = false
