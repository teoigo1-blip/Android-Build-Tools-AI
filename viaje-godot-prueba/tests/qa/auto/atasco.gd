extends Node
# Conduce solo por Málaga y cuenta los coches del tráfico que se quedan parados sin motivo.
var m: Node3D
func _ready() -> void:
	Lineas.suelto = true
	m = load("res://main.tscn").instantiate()
	add_child(m)
	while not m.listo:
		await get_tree().process_frame
	for k in 60:
		await get_tree().physics_frame
	m.automatico = true
	m.encadena = false
	m.piloto.tope = 30.0
	var vistos := {}
	var total := 0
	for v in [[Vector3(2189, 11.7, -852), Vector3(560, 0, -3796)], [Vector3(2600, 5, -525), Vector3(560, 0, -3796)], [Vector3(560, 114, -3796), Vector3(-167, 0, 57)], [Vector3(-167, 3.5, 57), Vector3(-2400, 0, 250)]]:
		var via: Dictionary = m.grafo.cercana(v[0], Vector3.ZERO, 70.0, 5)
		var sitio: Vector3 = m.grafo.punto_carril(via["arista"] * 2, 0, 1.0)
		var dir: Vector3 = m.grafo.direccion(via["arista"] * 2)
		m.reaparecer_en(sitio, atan2(dir.x, dir.z), "prueba")
		await get_tree().physics_frame
		var r: PackedVector3Array = m.grafo.ruta_carril(m.mundo.a_absoluta(m.coche.global_position), m.coche.frente(), m.grafo.nodo_cercano(v[1] + Vector3(0, 200, 0)))
		m.piloto.nueva(r)
		var t := 0
		while not m.piloto.terminado() and t < 60 * 700:
			await get_tree().physics_frame
			t += 1
			if t % 60 == 0:
				for x in m.trafico.moviles:
					if x.via >= 0 and x.quieto > 12.0 and not vistos.has(x):
						vistos[x] = true
						total += 1
						var p: Vector3 = m.mundo.a_absoluta(x.position)
						var yo: Vector3 = m.mundo.a_absoluta(m.coche.global_position)
						var f := Vector3(sin(x.rumbo), 0, cos(x.rumbo))
						print("QUIETO ", p, " rumbo ", snappedf(rad_to_deg(x.rumbo), 1), " jugador a ", snappedf(p.distance_to(yo), 0.1), " delante ", m.trafico._delante(p, f, yo), " rumbo jugador ", snappedf(rad_to_deg(m.coche.global_rotation.y), 1))
					elif x.quieto < 1.0:
						vistos.erase(x)
		print("LLEGA " if m.piloto.terminado() else "NO LLEGA ", v[1], " en ", t / 60, " s, en ", m.mundo.a_absoluta(m.coche.global_position))
	print("QUIETOS ", total)
	get_tree().quit()
