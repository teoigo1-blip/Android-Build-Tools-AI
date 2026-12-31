class_name GestorCeldas
extends Node3D
# Carga y descarga celdas de 200 m alrededor del jugador y mantiene el origen flotante.
# Posición absoluta = posición local + origen.
const L := 200.0
const RADIO_CARGA := 470.0
const RADIO_DESCARGA := 640.0
const SALTO_ORIGEN := 1000.0
const HILOS := 2

var origen := Vector3.ZERO
var vivas := {}            # Vector2i -> {nodo, tex}
var _existen := {}
var _pedidas := {}         # Vector2i -> id de tarea
var _listas := {}          # Vector2i -> Dictionary con los arrays
var _cola: Array = []      # etapas de montaje pendientes, una por fotograma
var _cerrojo := Mutex.new()
var _mallas := {}
var _mat_props: ShaderMaterial
var _mat_halo: ShaderMaterial
var _mat_estela: ShaderMaterial
var _quad := QuadMesh.new()
var _reloj := 0.0
const ALCANCE := {"farola": 270.0, "arbol": 250.0, "palmera": 250.0, "chevron": 190.0, "toldo": 110.0, "balcon": 80.0}

func preparar(celdas: Array) -> void:
	for c in celdas:
		_existen[Vector2i(c[0], c[1])] = true
	_mat_props = Materiales.props()
	_mat_halo = Materiales.halo()
	_mat_estela = Materiales.estela()
	_quad.size = Vector2.ONE
	for n in ALCANCE:
		_mallas[n] = Materiales.malla_de("res://assets/3d/%s.glb" % n)
	# red de seguridad: un plano infinito justo por debajo de la calzada
	var red := StaticBody3D.new()
	red.collision_layer = 1
	red.collision_mask = 0
	var f := CollisionShape3D.new()
	var plano := WorldBoundaryShape3D.new()
	f.shape = plano
	red.position.y = -0.05
	red.add_child(f)
	add_child(red)

func a_local(p: Vector3) -> Vector3:
	return p - origen

func a_absoluta(p: Vector3) -> Vector3:
	return p + origen

func celda_de(p: Vector3) -> Vector2i:
	return Vector2i(floori(p.x / L), floori(p.z / L))

func en_agua(abs_pos: Vector3) -> bool:
	var c := celda_de(abs_pos)
	if not vivas.has(c):
		return not _existen.has(c)
	var i := clampi(int((abs_pos.x - c.x * L) / L * 127.0 + 0.5), 0, 127)
	var j := clampi(int((abs_pos.z - c.y * L) / L * 127.0 + 0.5), 0, 127)
	return vivas[c]["tex"][(j * 128 + i) * 4 + 3] > 128

func lista(abs_pos: Vector3) -> bool:
	var c := celda_de(abs_pos)
	return vivas.has(c) or not _existen.has(c)

# Devuelve el desplazamiento aplicado si el origen ha saltado (o cero).
func recentrar(local: Vector3) -> Vector3:
	if absf(local.x) < SALTO_ORIGEN and absf(local.z) < SALTO_ORIGEN:
		return Vector3.ZERO
	var d := Vector3(roundf(local.x / L) * L, 0, roundf(local.z / L) * L)
	origen += d
	for c in vivas:
		if vivas[c].has("nodo"):
			vivas[c]["nodo"].position -= d
	return -d

# Fija el origen antes de cargar nada.
func recentrar_en(p: Vector3) -> void:
	origen = Vector3(floorf(p.x / L) * L, 0, floorf(p.z / L) * L)

func seguir(abs_pos: Vector3, velocidad: Vector3) -> void:
	var foco := abs_pos + velocidad * 2.0
	var c := celda_de(foco)
	var r := ceili(RADIO_CARGA / L)
	var quiero := []
	for i in range(-r, r + 1):
		for j in range(-r, r + 1):
			var q := c + Vector2i(i, j)
			if _existen.has(q) and not vivas.has(q) and not _pedidas.has(q):
				var d := _distancia(q, foco)
				if d < RADIO_CARGA:
					quiero.append([d, q])
	quiero.sort_custom(func(a, b): return a[0] < b[0])
	for q in quiero:
		if _pedidas.size() >= HILOS:
			break
		var id: Vector2i = q[1]
		_pedidas[id] = WorkerThreadPool.add_task(_trabajo.bind(id), true, "celda")
	for q in vivas.keys():
		if _distancia(q, abs_pos) > RADIO_DESCARGA and vivas[q].get("completa", false):
			vivas[q]["nodo"].queue_free()
			vivas.erase(q)
			Eventos.celda_descargada.emit(q)

func _distancia(c: Vector2i, p: Vector3) -> float:
	var x := maxf(maxf(c.x * L - p.x, p.x - (c.x + 1) * L), 0.0)
	var z := maxf(maxf(c.y * L - p.z, p.z - (c.y + 1) * L), 0.0)
	return Vector2(x, z).length()

func _trabajo(id: Vector2i) -> void:
	var d := ConstructorCelda.construir("res://datos/celdas/%d_%d.cel" % [id.x, id.y])
	_cerrojo.lock()
	_listas[id] = d
	_cerrojo.unlock()

func _process(_dt: float) -> void:
	montar(1)

# Ejecuta hasta `n` etapas de montaje en el hilo principal.
func montar(n: int) -> void:
	if _cola.is_empty() and not _pedidas.is_empty():
		_cerrojo.lock()
		var ids := _listas.keys()
		for id in ids:
			WorkerThreadPool.wait_for_task_completion(_pedidas[id])
			_pedidas.erase(id)
			_encolar(id, _listas[id])
			_listas.erase(id)
		_cerrojo.unlock()
	for q in n:
		if _cola.is_empty():
			return
		(_cola.pop_front() as Callable).call()

func ocupado() -> bool:
	return not _pedidas.is_empty() or not _cola.is_empty()

func _encolar(id: Vector2i, d: Dictionary) -> void:
	if d.is_empty():
		_existen.erase(id)
		return
	var nodo := Node3D.new()
	nodo.name = "Celda_%d_%d" % [id.x, id.y]
	vivas[id] = {"nodo": nodo, "tex": d["tex"]}
	_cola.append(func():
		nodo.position = Vector3(id.x * L, 0, id.y * L) - origen
		add_child(nodo)
		nodo.reset_physics_interpolation()
		var tex := ImageTexture.create_from_image(Image.create_from_data(128, 128, false, Image.FORMAT_RGBA8, d["tex"]))
		d["mats"] = Materiales.de_celda(tex)
		_malla(nodo, d["suelo"], d["mats"][0]))
	if d["hay"]["via"]:
		_cola.append(func(): _malla(nodo, d["via"], d["mats"][1]))
	if d["hay"]["detalle"]:
		_cola.append(func(): _malla(nodo, d["detalle"], d["mats"][0], 190.0))
	if d["hay"]["muro"]:
		_cola.append(func(): _malla(nodo, d["muro"], d["mats"][2]))
	_cola.append(func(): _solido(nodo, d["piso"], 1))
	_cola.append(func(): _solido(nodo, d["pared"], 2))
	_cola.append(func(): _solido(nodo, d["poste"], 16))
	_cola.append(func(): _objetos(nodo, d["objetos"], ["farola", "chevron", "arbol"]); _luces(nodo, d["objetos"]["farola"]))
	_cola.append(func():
		_objetos(nodo, d["objetos"], ["palmera", "toldo", "balcon"])
		vivas[id]["completa"] = true
		Eventos.celda_cargada.emit(id))

func _malla(nodo: Node3D, arrays: Array, mat: Material, alcance := 0.0) -> void:
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = mat
	if alcance > 0.0:
		mi.visibility_range_end = alcance + 100.0
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	nodo.add_child(mi)

func _solido(nodo: Node3D, caras: PackedVector3Array, capa: int) -> void:
	if caras.size() < 3:
		return
	var s := ConcavePolygonShape3D.new()
	s.backface_collision = true
	s.set_faces(caras)
	var f := CollisionShape3D.new()
	f.shape = s
	var b := StaticBody3D.new()
	b.collision_layer = capa
	b.collision_mask = 0
	b.add_child(f)
	nodo.add_child(b)

func _objetos(nodo: Node3D, todos: Dictionary, cuales: Array) -> void:
	for n in cuales:
		_repetir(nodo, _mallas[n], _mat_props, todos[n], ALCANCE[n])

func _luces(nodo: Node3D, farolas: Array) -> void:
	var cabezas := []
	for f in farolas:
		cabezas.append([Transform3D(Basis(), (f[0] as Transform3D) * Vector3(0, 7.85, 1.75)), Color.WHITE])
	_repetir(nodo, _quad, _mat_halo, cabezas, 420.0)
	_repetir(nodo, _quad, _mat_estela, cabezas, 150.0)

func _repetir(nodo: Node3D, malla: Mesh, mat: Material, donde: Array, alcance: float) -> void:
	if donde.is_empty():
		return
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	# con datos propios hay que activar también el color: si no, COLOR llega a cero y los objetos salen negros
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = malla
	mm.instance_count = donde.size()
	for k in donde.size():
		mm.set_instance_transform(k, donde[k][0])
		var d: Color = donde[k][1]
		mm.set_instance_custom_data(k, Color(d.r, 0, 0, 0))
		mm.set_instance_color(k, Color(d.g, d.b, d.a, 1.0))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# el alcance se mide al centro de la celda: se suma su radio
	mi.visibility_range_end = alcance + 100.0
	if mat == _mat_halo or mat == _mat_estela:
		mi.extra_cull_margin = 14.0
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	nodo.add_child(mi)

func _exit_tree() -> void:
	for id in _pedidas:
		WorkerThreadPool.wait_for_task_completion(_pedidas[id])
