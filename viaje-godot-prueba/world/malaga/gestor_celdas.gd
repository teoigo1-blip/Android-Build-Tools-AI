class_name GestorCeldas
extends Node3D
# Carga y descarga celdas de 200 m alrededor del jugador y mantiene el origen flotante.
# Posición absoluta = posición local + origen.
const L := 200.0
const RADIO_CARGA := 470.0
const RADIO_DESCARGA := 640.0
const SALTO_ORIGEN := 1000.0
const HILOS := 2
const CARAS_POR_ETAPA := 500

var origen := Vector3.ZERO
var vivas := {}            # Vector2i -> {nodo, tex}
var almacen: Almacen
var _vacias := {}          # celdas ilegibles: no se vuelven a pedir
var _pedidas := {}         # Vector2i -> id de tarea
var _listas := {}          # Vector2i -> Dictionary con los arrays
var _cola: Array = []      # etapas de montaje pendientes, una por fotograma
var _cerrojo := Mutex.new()
var _mallas := {}
var _mat_props: ShaderMaterial
var _mat_halo: ShaderMaterial
var _mat_senal: ShaderMaterial
var _mat_aparcado: ShaderMaterial
var _mat_halo_campo: ShaderMaterial
var _mat_campo: ShaderMaterial
var _mat_estela: ShaderMaterial
var _quad := QuadMesh.new()
var etapas_ms := PackedFloat32Array()      # duración de cada etapa de montaje, para QA
const ALCANCE := {"farola": 270.0, "arbol": 250.0, "palmera": 250.0, "chevron": 190.0, "senal": 130.0, "toldo": 110.0, "balcon": 80.0, "porteria": 220.0, "foco_campo": 420.0, "arbol_parque": 260.0, "aparcado_compacto": 130.0, "aparcado_berlina": 130.0}

func preparar(al: Almacen) -> void:
	almacen = al
	_mat_props = Materiales.props()
	ConstructorCelda.preparar_enseres()
	_mat_halo = Materiales.halo()
	_mat_halo_campo = Materiales.crear("halo", {"tono": Vector3(0.80, 0.92, 1.0), "tam": 1.25})
	_mat_campo = Materiales.crear("campo", {"ruido": Materiales.tex("ruido")})
	_mat_estela = Materiales.estela()
	_quad.size = Vector2.ONE
	for n in ALCANCE:
		_mallas[n] = Materiales.malla_de("res://assets/3d/%s.glb" % n) if n != "senal" else _malla_senal()
	_mat_aparcado = Materiales.crear("coche_aparcado", {"cubo": Materiales.cubo()})
	_mat_senal = Materiales.crear("senal", {"fichas": Materiales.tex("senales")})

func a_local(p: Vector3) -> Vector3:
	return p - origen

func a_absoluta(p: Vector3) -> Vector3:
	return p + origen

func celda_de(p: Vector3) -> Vector2i:
	return Vector2i(floori(p.x / L), floori(p.z / L))

func en_agua(abs_pos: Vector3) -> bool:
	var c := celda_de(abs_pos)
	if not vivas.has(c):
		return false
	var i := clampi(int((abs_pos.x - c.x * L) / L * 127.0 + 0.5), 0, 127)
	var j := clampi(int((abs_pos.z - c.y * L) / L * 127.0 + 0.5), 0, 127)
	return vivas[c]["tex"][(j * 128 + i) * 4 + 3] > 128

func luz(abs_pos: Vector3) -> float:
	var c := celda_de(abs_pos)
	return ConstructorCelda.luz(vivas[c]["tex"], abs_pos.x - c.x * L, abs_pos.z - c.y * L) if vivas.has(c) else 0.0

# Cota del terreno; NAN si la celda no está cargada.
func altura(abs_pos: Vector3) -> float:
	var c := celda_de(abs_pos)
	return ConstructorCelda.altura(vivas[c]["h"], abs_pos.x - c.x * L, abs_pos.z - c.y * L) if vivas.has(c) else NAN

# Metros hasta el próximo paso elevado o badén en el sentido de la marcha; 60 si no hay. Dentro de él, 0.
func resalto_delante(p: Vector3, f: Vector3) -> float:
	var mejor := 60.0
	var c := celda_de(p)
	for id: Vector2i in [c, celda_de(p + f * 30.0)]:
		for q: Array in vivas.get(id, {}).get("rs", []):
			var d := Vector2(q[0] + id.x * L - p.x, q[1] + id.y * L - p.z)
			var l := d.x * f.x + d.y * f.z
			if absf(q[2] * f.x + q[3] * f.z) > 0.8 and l > -4.0 and l < mejor + 3.5 and absf(d.x * f.z - d.y * f.x) < q[4] + 1.0:
				mejor = maxf(0.0, l - 3.5)
		if id == celda_de(p + f * 30.0):
			break
	return mejor

func fuera_de_mapa(abs_pos: Vector3) -> bool:
	return not almacen.hay(celda_de(abs_pos))

func lista(abs_pos: Vector3) -> bool:
	var c := celda_de(abs_pos)
	return vivas.get(c, {}).get("completa", false) or not almacen.hay(c)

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
			if almacen.hay(q) and not vivas.has(q) and not _pedidas.has(q) and not _vacias.has(q):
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
	var d := ConstructorCelda.construir(almacen.celda(id))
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
		var t := Time.get_ticks_usec()
		(_cola.pop_front() as Callable).call()
		if etapas_ms.size() < 20000:
			var ms := (Time.get_ticks_usec() - t) / 1000.0
			etapas_ms.push_back(ms)
			if OS.has_environment("ETAPAS") and ms > 5.0:
				print("   etapa lenta %.1f ms, quedan %d en cola" % [ms, _cola.size()])

func ocupado() -> bool:
	return not _pedidas.is_empty() or not _cola.is_empty()

func _encolar(id: Vector2i, d: Dictionary) -> void:
	if d.is_empty():
		_vacias[id] = true
		return
	var nodo := Node3D.new()
	nodo.name = "Celda_%d_%d" % [id.x, id.y]
	vivas[id] = {"nodo": nodo, "tex": d["tex"], "h": d["alturas"], "rs": d["resaltos"]}
	_cola.append(func():
		nodo.position = Vector3(id.x * L, 0, id.y * L) - origen
		add_child(nodo)
		nodo.reset_physics_interpolation()
		var tex := ImageTexture.create_from_image(Image.create_from_data(128, 128, false, Image.FORMAT_RGBA8, d["tex"]))
		d["mats"] = Materiales.de_celda(tex)
		_malla(nodo, d["suelo"], d["mats"][0]))
	if d["hay"]["via"]:
		_cola.append(func(): _malla(nodo, d["via"], d["mats"][1]))
	if d["hay"]["campo"]:
		_cola.append(func(): _malla(nodo, d["campo"], _mat_campo))
	if d["hay"]["detalle"]:
		_cola.append(func(): _malla(nodo, d["detalle"], d["mats"][0], 190.0))
	if d["hay"]["muro"]:
		_cola.append(func(): Sombras.proyecta(_malla(nodo, d["muro"], d["mats"][2])))
	if not (d["tapa"] as PackedVector3Array).is_empty():
		_cola.append(func():
			var t := []
			t.resize(Mesh.ARRAY_MAX)
			t[Mesh.ARRAY_VERTEX] = d["tapa"]
			var mi := _malla(nodo, t, Sombras.material())
			mi.layers = Sombras.CAPA)
	# las colisiones se trocean: construir una malla de choque grande de una vez es lo que más frena un fotograma
	for q in [["piso", 1], ["pared", 2], ["poste", 16], ["borde", 32]]:
		var caras: PackedVector3Array = d[q[0]]
		for k in range(0, caras.size(), CARAS_POR_ETAPA * 3):
			_cola.append(_solido.bind(nodo, caras.slice(k, k + CARAS_POR_ETAPA * 3), q[1]))
	_cola.append(func(): _objetos(nodo, d["objetos"], ["farola", "chevron", "arbol"]); _luces(nodo, d["objetos"]["farola"]))
	_cola.append(func():
		_repetir(nodo, _mallas["senal"], _mat_senal, d["objetos"]["senal"], ALCANCE["senal"])
		for q in d["pueblos"]:
			_cartel(nodo, q[0], q[1])
		for q in d["paneles"]:
			_panel(nodo, q))
	_cola.append(func():
		_objetos(nodo, d["objetos"], ["palmera", "toldo", "balcon", "porteria", "foco_campo", "arbol_parque"])
		for n in ["aparcado_compacto", "aparcado_berlina"]:
			_repetir(nodo, _mallas[n], _mat_aparcado, d["objetos"][n], ALCANCE[n])
		_luces_campo(nodo, d["objetos"]["foco_campo"])
		vivas[id]["completa"] = true
		Eventos.celda_cargada.emit(id))

func _malla(nodo: Node3D, arrays: Array, mat: Material, alcance := 0.0) -> MeshInstance3D:
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = mat
	if alcance > 0.0:
		mi.visibility_range_end = alcance + 100.0
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	nodo.add_child(mi)
	return mi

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

# Poste con su placa: la placa lleva UV de 0 a 1 y el poste, UV.x = -1.
static func _malla_senal() -> ArrayMesh:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var cara := func(a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3, uv: Array) -> void:
		for k in [0, 1, 2, 0, 2, 3]:
			s.set_normal(n)
			s.set_uv(uv[k])
			s.add_vertex([a, b, c, d][k])
	var no := Vector2(-1, 0)
	for k in 4:
		var n := Vector3(0, 0, 1).rotated(Vector3.UP, k * PI / 2)
		var l := n.cross(Vector3.UP) * 0.03
		var o := n * 0.03 + Vector3(0, 0, -0.05)
		cara.call(o + l, o + l + Vector3(0, 2.72, 0), o - l + Vector3(0, 2.72, 0), o - l, n, [no, no, no, no])
	var r := 0.36
	var y := 2.36
	# 32 fichas por instancia: el shader desplaza la UV; por detrás se ve la chapa gris
	cara.call(Vector3(-r, y - r, 0), Vector3(-r, y + r, 0), Vector3(r, y + r, 0), Vector3(r, y - r, 0), Vector3(0, 0, 1), [Vector2(0, 1), Vector2(0, 0), Vector2(1, 0), Vector2(1, 1)])
	return s.commit()

# Cartel de entrada a una población.
func _cartel(nodo: Node3D, t: Transform3D, nombre: String) -> void:
	var o := Node3D.new()
	o.transform = t
	nodo.add_child(o)
	var e := Label3D.new()
	e.text = nombre.to_upper()
	e.font_size = 64
	e.outline_size = 0
	e.pixel_size = 0.0052
	e.modulate = Color(0.04, 0.04, 0.05)
	e.double_sided = false
	e.position = Vector3(0, 2.15, 0.05)
	var w := maxf(1.5, ThemeDB.fallback_font.get_string_size(e.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 64).x * 0.0052 + 0.35)
	for q in [[w + 0.10, 0.68, 0.0, Color(0.52, 0.03, 0.04)], [w, 0.58, 0.02, Color(0.60, 0.60, 0.58)]]:
		var b := BoxMesh.new()
		b.size = Vector3(q[0], q[1], 0.02)
		var mi := MeshInstance3D.new()
		mi.mesh = b
		mi.material_override = _liso(q[3])
		mi.position = Vector3(0, 2.15, q[2])
		mi.visibility_range_end = 160.0
		o.add_child(mi)
	for x: float in [-w * 0.36, w * 0.36]:
		var b := BoxMesh.new()
		b.size = Vector3(0.07, 2.1, 0.07)
		var mi := MeshInstance3D.new()
		mi.mesh = b
		mi.material_override = _liso(Color(0.16, 0.16, 0.17))
		mi.position = Vector3(x, 1.05, -0.04)
		mi.visibility_range_end = 120.0
		o.add_child(mi)
	e.visibility_range_end = 160.0
	o.add_child(e)
	for x in o.get_children():
		x.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF

# Panel de dirección con texto: 0 lateral, 1 salida inmediata, 2 pórtico sobre la calzada, 3 hito kilométrico, 4 carretera.
const AZUL_VIA := Color(0.0, 0.115, 0.42)
const GRIS_VIA := Color(0.20, 0.20, 0.21)
static var _mat_panel: StandardMaterial3D

static func _caja(s: SurfaceTool, c: Vector3, t: Vector3, col: Color) -> void:
	for n: Vector3 in [Vector3.RIGHT, Vector3.LEFT, Vector3.UP, Vector3.DOWN, Vector3.BACK, Vector3.FORWARD]:
		var u := Vector3(n.y, n.z, n.x)
		var w := n.cross(u)
		var q := []
		for k: Vector2 in [Vector2(-1, -1), Vector2(-1, 1), Vector2(1, 1), Vector2(1, -1)]:
			q.append(c + (n + u * k.x + w * k.y) * t / 2.0)
		for k in [0, 1, 2, 0, 2, 3]:
			s.set_color(col * (Color(1, 1, 1) if n.z > 0.5 else Color(0.6, 0.6, 0.6)))
			s.add_vertex(q[k])

func _panel(nodo: Node3D, q: Array) -> void:
	var clase: int = q[0]
	var lineas: Array = q[3]
	var letra: float = [0.60, 0.50, 0.68, 0.24, 0.42][clase]
	var o := Node3D.new()
	o.transform = q[1]
	nodo.add_child(o)
	var e := Label3D.new()
	e.text = "\n".join(lineas)
	e.font_size = 72
	e.outline_size = 0
	e.pixel_size = letra / 72.0
	e.line_spacing = 4
	e.modulate = Color(0.95, 0.95, 0.93)
	e.double_sided = false
	var an := 0.0
	for t in lineas:
		an = maxf(an, ThemeDB.fallback_font.get_string_size(str(t), HORIZONTAL_ALIGNMENT_LEFT, -1, 72).x * e.pixel_size)
	an += letra * 1.1
	var al := lineas.size() * letra * 1.42 + letra * 0.5
	var pie: float = [2.1, 1.5, 5.7, 0.55, 1.9][clase]
	var x := 0.0
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	if clase == 2:
		var semi: float = q[2] + 1.0
		x = clampf(semi - 1.0 - an / 2.0, -semi, semi)      # sobre el carril de la derecha
		for l: float in [-semi, semi]:
			_caja(s, Vector3(l, 3.6, -0.25), Vector3(0.34, 7.6, 0.34), GRIS_VIA)
		for y: float in [6.2, 7.3]:
			_caja(s, Vector3(0, y, -0.25), Vector3(semi * 2.0, 0.20, 0.20), GRIS_VIA)
	else:
		for l: float in ([-an * 0.32, an * 0.32] if an > 1.3 else [0.0]):
			_caja(s, Vector3(l, (pie + al) / 2.0, -0.08), Vector3(0.10, pie + al, 0.10), GRIS_VIA)
	_caja(s, Vector3(x, pie + al / 2.0, 0), Vector3(an + 0.14, al + 0.14, 0.05), Color(0.72, 0.72, 0.70))
	_caja(s, Vector3(x, pie + al / 2.0, 0.02), Vector3(an, al, 0.05), AZUL_VIA)
	if _mat_panel == null:
		_mat_panel = StandardMaterial3D.new()
		_mat_panel.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_mat_panel.vertex_color_use_as_albedo = true
	var mi := MeshInstance3D.new()
	mi.mesh = s.commit()
	mi.material_override = _mat_panel
	e.position = Vector3(x, pie + al / 2.0, 0.06)
	for w: GeometryInstance3D in [mi, e]:
		w.visibility_range_end = [380.0, 260.0, 460.0, 110.0, 260.0][clase]
		w.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		o.add_child(w)

var _lisos := {}
func _liso(c: Color) -> StandardMaterial3D:
	if not _lisos.has(c):
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color = c
		_lisos[c] = m
	return _lisos[c]

func _luces(nodo: Node3D, farolas: Array) -> void:
	var cabezas := []
	for f in farolas:
		cabezas.append([Transform3D(Basis(Vector3.RIGHT, Vector3((f[0] as Transform3D).origin.y, 1, 0), Vector3.BACK), (f[0] as Transform3D) * Vector3(0, 7.85, 1.75)), Color.WHITE])
	_repetir(nodo, _quad, _mat_halo, cabezas, 420.0)
	_repetir(nodo, _quad, _mat_estela, cabezas, 150.0)

func _luces_campo(nodo: Node3D, focos: Array) -> void:
	var cabezas := []
	for f in focos:
		for x in [-1.1, 0.0, 1.1]:
			cabezas.append([Transform3D(Basis.IDENTITY, (f[0] as Transform3D) * Vector3(x, 15.1, 0.5)), Color.WHITE])
	_repetir(nodo, _quad, _mat_halo_campo, cabezas, 480.0)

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
		if mat == _mat_aparcado:
			mm.set_instance_custom_data(k, d)
			mm.set_instance_color(k, Color.WHITE)
			continue
		mm.set_instance_custom_data(k, Color(d.r, d.g if mat == _mat_senal else 0.0, 0, 0))
		mm.set_instance_color(k, Color(d.g, d.b, d.a, 1.0))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# el alcance se mide al centro de la celda: se suma su radio
	mi.visibility_range_end = alcance + 100.0
	if mat == _mat_halo or mat == _mat_halo_campo or mat == _mat_estela:
		mi.extra_cull_margin = 14.0
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	nodo.add_child(mi)
	if mat == _mat_props and alcance > 200.0:
		Sombras.proyecta(mi)

func _exit_tree() -> void:
	for id in _pedidas:
		WorkerThreadPool.wait_for_task_completion(_pedidas[id])
