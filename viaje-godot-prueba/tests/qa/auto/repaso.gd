extends Node
# Repaso de las calzadas: recorre carril a carril todas las calles de un círculo y apunta huecos, escalones, muros, postes y bordillos en medio.
# godot --headless --path . res://tests/qa/auto/repaso.tscn -- x z radio [clase máxima]
func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	var c0 := Vector3(float(a[0]), 0, float(a[1]))
	var radio := float(a[2])
	var peor := int(a[3]) if a.size() > 3 else 5
	var al := Almacen.new()
	al.preparar()
	var g := Grafo.new()
	g.cargar(al)
	var m := GestorCeldas.new()
	add_child(m)
	m.preparar(al)
	m.recentrar_en(c0)
	var por := {}
	for k in g.a.size():
		if g.clase[k] > peor:
			continue
		var p := (g.nodos[g.a[k]] + g.nodos[g.b[k]]) * 0.5
		if Vector2(p.x - c0.x, p.z - c0.z).length() > radio:
			continue
		var q := m.celda_de(p)
		if not por.has(q):
			por[q] = []
		por[q].append(k)
	var ids := por.keys()
	ids.sort_custom(func(u, v): return u.x < v.x or u.x == v.x and (u.y < v.y if u.x % 2 == 0 else u.y > v.y))
	print("celdas ", ids.size())
	var esp := m.get_world_3d().direct_space_state
	var ray := PhysicsRayQueryParameters3D.new()
	ray.collision_mask = 1
	var f := PhysicsShapeQueryParameters3D.new()
	var caja := BoxShape3D.new()
	caja.size = Vector3(1.5, 0.8, 1.4)
	f.shape = caja
	var mal := []
	var metros := 0.0
	for id: Vector2i in ids:
		var cen := Vector3((id.x + 0.5) * 200.0, 0, (id.y + 0.5) * 200.0)
		var t := 0
		while t < 4000:
			m.seguir(cen, Vector3.ZERO)
			m.montar(400)
			var falta := false
			for i in range(-1, 2):
				for j in range(-1, 2):
					falta = falta or not m.lista(cen + Vector3(i * 200.0, 0, j * 200.0))
			if not falta:
				break
			OS.delay_msec(3)
			t += 1
		await get_tree().physics_frame
		await get_tree().physics_frame
		for k: int in por[id]:
			for s in (1 if g.unico[k] else 2):
				var via := k * 2 + s
				var largo := g.largo(via)
				var dir := g.direccion(via)
				for ca in g.carriles_sentido(k):
					var antes := NAN
					var d := 0.3
					while d < largo:
						var p := g.punto_carril(via, ca, d)
						metros += 1.5
						ray.from = m.a_local(p) + Vector3(0, 1.7, 0)
						ray.to = ray.from - Vector3(0, 6.0, 0)
						var toca := esp.intersect_ray(ray)
						var que := ""
						var val := 0.0
						if toca.is_empty():
							que = "hueco"
							antes = NAN
						else:
							var y: float = toca["position"].y
							val = y - p.y
							if absf(val) > 0.6:
								que = "cota"
							elif not is_nan(antes) and absf(y - antes) > 0.30 + absf(g.nodos[g.a[k]].y - g.nodos[g.b[k]].y) / maxf(largo, 1.0) * 1.5:
								que = "escalon"
								val = y - antes
							antes = y
							f.transform = Transform3D(Basis(Vector3.UP, atan2(dir.x, dir.z)), toca["position"] + Vector3(0, 0.95, 0))
							for capa in [[2, "muro"], [16, "poste"], [32, "bordillo"]]:
								f.collision_mask = capa[0]
								if que == "" and not esp.intersect_shape(f, 1).is_empty():
									que = capa[1]
						if que != "":
							mal.append([que, p, val, g.nombres[g.nombre[k]], g.clase[k]])
						d += 1.5
	var grupos := []
	for x in mal:
		var hecho := false
		for y in grupos:
			if y[0] == x[0] and (y[1] as Vector3).distance_to(x[1]) < 18.0:
				y[5] += 1
				hecho = true
				break
		if not hecho:
			grupos.append(x + [1])
	var cu := {}
	for y in grupos:
		cu[y[0]] = cu.get(y[0], 0) + 1
	print("REPASO ", snappedf(metros / 1000.0, 0.1), " km de carril; sitios ", cu)
	grupos.sort_custom(func(u, v): return u[5] > v[5])
	for y in grupos:
		print("%s;%d;%d;%d;%.2f;%s;%d;%d" % [y[0], y[1].x, y[1].z, y[1].y, y[2], y[3], y[4], y[5]])
	get_tree().quit()
