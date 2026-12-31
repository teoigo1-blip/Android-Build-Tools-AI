extends Node3D
# Prueba de motor: Alameda Principal y Paseo del Parque de noche, con un coche, palmeras y farolas propios modelados con Sculta.

var datos: Dictionary
var rng := RandomNumberGenerator.new()
var coche := Node3D.new()
var camara := Camera3D.new()
var pos := Vector3.ZERO
var rumbo := 0.0
var vel := 0.0
var automatico := true
var dedos := {}
var nodos: Array[Vector2] = []
var vecinos := {}
var indice := {}
var meta := 0
var previo := 0
var farolas: Array[Vector3] = []
var luces: Array[OmniLight3D] = []
var casas: Array[PackedVector2Array] = []
var texto := Label.new()
var botones: Array[Button] = []
var ruido: NoiseTexture2D
var mapa_luz: ImageTexture
var estelas: Array[MeshInstance3D] = []
var reloj := 0.0
var cerca_delante: Array = []

func _ready() -> void:
	rng.seed = 7
	datos = JSON.parse_string(FileAccess.get_file_as_string("res://datos/malaga.json"))
	var n := FastNoiseLite.new()
	n.frequency = 0.035
	n.fractal_octaves = 4
	ruido = NoiseTexture2D.new()
	ruido.width = 256
	ruido.height = 256
	ruido.seamless = true
	ruido.noise = n
	_ambiente()
	_farolas()
	_hornear()
	_suelo_y_calles()
	_edificios()
	_arboles()
	_coche()
	_grafo()
	add_child(camara)
	camara.far = 700
	camara.fov = 62
	_hud()
	_salida()

func _ambiente() -> void:
	var cielo := ShaderMaterial.new()
	cielo.shader = load("res://cielo.gdshader")
	var s := Sky.new()
	s.sky_material = cielo
	s.radiance_size = Sky.RADIANCE_SIZE_128
	var e := Environment.new()
	e.background_mode = Environment.BG_SKY
	e.sky = s
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.3, 0.34, 0.55)
	e.ambient_light_energy = 1.3
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_white = 4.0
	e.tonemap_exposure = 1.35
	e.glow_enabled = true
	e.glow_intensity = 0.7
	e.glow_bloom = 0.04
	e.glow_hdr_threshold = 0.9
	e.fog_enabled = true
	e.fog_light_color = Color(0.085, 0.06, 0.085)
	e.fog_density = 0.0045
	e.fog_sky_affect = 0.0
	var w := WorldEnvironment.new()
	w.environment = e
	add_child(w)
	var luna := DirectionalLight3D.new()
	luna.rotation = Vector3(-0.9, 0.7, 0)
	luna.light_color = Color(0.5, 0.6, 1.0)
	luna.light_energy = 0.7
	add_child(luna)

func _p(a: Array) -> Vector2:
	return Vector2(a[0], a[1])

func _mat(color: Color, rugoso := 0.8, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rugoso
	m.metallic = metal
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m

func _malla(st: SurfaceTool, material: Material) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = material
	add_child(mi)

func _st() -> SurfaceTool:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	return st

func _quad(st: SurfaceTool, v: Array, uv: Array, normal: Vector3, uv2 := Vector2.ZERO, color := Color.WHITE) -> void:
	var orden := [0, 1, 2, 0, 2, 3]
	if (v[1] - v[0]).cross(v[2] - v[0]).dot(normal) > 0:
		orden = [0, 2, 1, 0, 3, 2]
	for i in orden:
		st.set_normal(normal)
		st.set_uv(uv[i])
		st.set_uv2(uv2)
		st.set_color(color)
		st.add_vertex(v[i])

func _cinta(st: SurfaceTool, pts: Array, semi: float, y: float, carriles: float) -> void:
	var recorrido := 0.0
	for i in pts.size() - 1:
		var a := _p(pts[i])
		var b := _p(pts[i + 1])
		var largo := a.distance_to(b)
		if largo < 0.05:
			continue
		var d := (b - a) / largo
		var l := Vector2(-d.y, d.x) * semi
		var ea := a - d * 0.4
		var eb := b + d * 0.4
		var h := y + (i % 3) * 0.0015
		_quad(st, [Vector3(ea.x - l.x, h, ea.y - l.y), Vector3(ea.x + l.x, h, ea.y + l.y), Vector3(eb.x + l.x, h, eb.y + l.y), Vector3(eb.x - l.x, h, eb.y - l.y)],
			[Vector2(-semi, recorrido), Vector2(semi, recorrido), Vector2(semi, recorrido + largo), Vector2(-semi, recorrido + largo)],
			Vector3.UP, Vector2(semi, carriles))
		recorrido += largo

func _suelo_y_calles() -> void:
	var suelo := PlaneMesh.new()
	suelo.size = Vector2(1600, 1200)
	var mi := MeshInstance3D.new()
	mi.mesh = suelo
	mi.position.y = -0.06
	mi.material_override = _liso(Color(0.09, 0.085, 0.09), 0.9)
	add_child(mi)
	var aceras := _st()
	var asfalto := _st()
	var calles: Array = datos["calles"]
	calles.sort_custom(func(a, b): return a["a"] < b["a"])
	var k := 0
	for c in calles:
		_cinta(aceras, c["p"], c["a"] / 2.0 + 2.6, -0.02 - (k % 5) * 0.001, 1)
		_cinta(asfalto, c["p"], c["a"] / 2.0, 0.01 + k * 0.0002, maxf(1, c["c"]) * (1.0 if c["u"] else -1.0))
		k += 1
	_malla(aceras, _liso(Color(0.2, 0.17, 0.15), 0.45))
	_malla(asfalto, _con_luz("res://asfalto.gdshader"))

func _edificios() -> void:
	var fachada := _con_luz("res://fachada.gdshader")
	var techo_mat := _mat(Color(0.05, 0.045, 0.05), 0.9)
	var tonos := [Color(0.30, 0.22, 0.15), Color(0.34, 0.30, 0.24), Color(0.27, 0.13, 0.09), Color(0.22, 0.23, 0.26), Color(0.33, 0.25, 0.20)]
	var trozos := {}
	for casa in datos["casas"]:
		var pts := PackedVector2Array()
		for q in casa["p"]:
			pts.append(_p(q))
		if pts.size() > 3 and pts[0].distance_to(pts[pts.size() - 1]) < 0.1:
			pts.remove_at(pts.size() - 1)
		if pts.size() < 3:
			continue
		var clave := Vector2i((pts[0] / 80.0).floor())
		if not trozos.has(clave):
			trozos[clave] = [_st(), _st()]
		var muro: SurfaceTool = trozos[clave][0]
		var techo: SurfaceTool = trozos[clave][1]
		var alto: float = casa["h"]
		var color: Color = tonos[rng.randi() % tonos.size()]
		color.a = rng.randf()
		var s := 0.0
		for i in pts.size():
			var a := pts[i]
			var b := pts[(i + 1) % pts.size()]
			var largo := a.distance_to(b)
			var d := (b - a).normalized()
			_quad(muro, [Vector3(a.x, 0, a.y), Vector3(b.x, 0, b.y), Vector3(b.x, alto, b.y), Vector3(a.x, alto, a.y)],
				[Vector2(s, 0), Vector2(s + largo, 0), Vector2(s + largo, alto), Vector2(s, alto)], Vector3(d.y, 0, -d.x), Vector2.ZERO, color)
			s += largo
		var indices := Geometry2D.triangulate_polygon(pts)
		for i in indices:
			techo.set_normal(Vector3.UP)
			techo.add_vertex(Vector3(pts[i].x, alto, pts[i].y))
	for t in trozos.values():
		_malla(t[0], fachada)
		t[1].index()
		_malla(t[1], techo_mat)

func _multi(mesh: Mesh, material: Material, donde: Array) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = donde.size()
	for i in donde.size():
		mm.set_instance_transform(i, donde[i])
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = material
	add_child(mi)

# Devuelve las piezas (malla, transformación y material) de un modelo hecho con Sculta.
func _piezas(ruta: String) -> Array:
	var raiz: Node3D = load(ruta).instantiate()
	var salida := []
	var cola := [[raiz, Transform3D()]]
	while not cola.is_empty():
		var par: Array = cola.pop_back()
		var n: Node = par[0]
		var t: Transform3D = par[1]
		if n is Node3D:
			t = t * n.transform
		if n is MeshInstance3D:
			salida.append([n.mesh, t, n.mesh.surface_get_material(0)])
		for h in n.get_children():
			cola.append([h, t])
	raiz.free()
	return salida

func _repetir(ruta: String, donde: Array) -> void:
	for pieza in _piezas(ruta):
		var base: StandardMaterial3D = pieza[2]
		var material: Material
		if base.emission_enabled:
			base.emission_energy_multiplier = 3.0
			material = base
		else:
			material = _liso(base.albedo_color, base.roughness)
		_multi(pieza[0], material, donde.map(func(x): return x * pieza[1]))

func _copa() -> ArrayMesh:
	var esfera := SphereMesh.new()
	esfera.radius = 1.0
	esfera.height = 2.0
	esfera.radial_segments = 12
	esfera.rings = 8
	var arr := esfera.get_mesh_arrays()
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var n := FastNoiseLite.new()
	n.frequency = 1.3
	for i in v.size():
		v[i] *= 1.0 + 0.55 * n.get_noise_3dv(v[i])
	arr[Mesh.ARRAY_VERTEX] = v
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m

func _arboles() -> void:
	var troncos := []
	var copas := []
	var palmeras := []
	var cual := 0
	for q in datos["arboles"]:
		var p := _p(q)
		cual += 1
		# uno de cada tres es palmera (reparto aproximado, OSM no dice la especie)
		if cual % 3 == 0:
			var k := rng.randf_range(0.85, 1.25)
			palmeras.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(k, k, k)), Vector3(p.x, 0, p.y)))
			continue
		var e := rng.randf_range(0.8, 1.35)
		troncos.append(Transform3D(Basis().scaled(Vector3(1, e, 1)), Vector3(p.x, 1.5 * e, p.y)))
		copas.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(2.0, 1.6, 2.0) * e), Vector3(p.x, 3.9 * e, p.y)))
	var t := CylinderMesh.new()
	t.top_radius = 0.14
	t.bottom_radius = 0.22
	t.height = 3.0
	t.radial_segments = 6
	_multi(t, _liso(Color(0.16, 0.11, 0.07), 0.9), troncos)
	_multi(_copa(), _liso(Color(0.1, 0.24, 0.09), 0.85), copas)
	_repetir("res://modelos/palmera.glb", palmeras)

func _degradado(colores: PackedColorArray, puntos: PackedFloat32Array) -> GradientTexture2D:
	var g := Gradient.new()
	g.colors = colores
	g.offsets = puntos
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 128
	t.height = 128
	return t

func _aditivo(tono: Color, cartel := false) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_color = tono
	m.albedo_texture = _degradado([Color(1, 1, 1, 1), Color(1, 1, 1, 0.35), Color(1, 1, 1, 0)], [0.0, 0.4, 1.0])
	m.disable_fog = true
	if cartel:
		m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	return m

func _plano(tam: Vector2) -> PlaneMesh:
	var p := PlaneMesh.new()
	p.size = tam
	return p

const ZONA := Rect2(-640, -320, 1280, 640)

func _hornear() -> void:
	var ancho := 2048
	var alto := 1024
	var img := Image.create(ancho, alto, false, Image.FORMAT_R8)
	var paso := ZONA.size.x / ancho
	var r := int(18.0 / paso)
	for f in farolas:
		var cx := int((f.x - ZONA.position.x) / paso)
		var cy := int((f.z - ZONA.position.y) / paso)
		for y in range(maxi(cy - r, 0), mini(cy + r, alto)):
			for x in range(maxi(cx - r, 0), mini(cx + r, ancho)):
				var d := Vector2(x - cx, y - cy).length() * paso
				if d < 18.0:
					var k := 1.0 - d / 18.0
					img.set_pixel(x, y, Color(minf(1.0, img.get_pixel(x, y).r + k * k * 0.95), 0, 0))
	mapa_luz = ImageTexture.create_from_image(img)

func _con_luz(ruta: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load(ruta)
	m.set_shader_parameter("mapa_luz", mapa_luz)
	m.set_shader_parameter("ruido", ruido)
	return m

func _liso(color: Color, rugoso: float) -> ShaderMaterial:
	var m := _con_luz("res://liso.gdshader")
	m.set_shader_parameter("tono", Vector3(color.r, color.g, color.b))
	m.set_shader_parameter("rugoso", rugoso)
	return m

func _farolas() -> void:
	for casa in datos["casas"]:
		var pts := PackedVector2Array()
		for q in casa["p"]:
			pts.append(_p(q))
		casas.append(pts)
	for c in datos["calles"]:
		if c["n"] == "":
			continue
		var falta := 12.0
		var lado := 1.0
		var pts: Array = c["p"]
		for i in pts.size() - 1:
			var a := _p(pts[i])
			var b := _p(pts[i + 1])
			var largo := a.distance_to(b)
			var d := (b - a) / maxf(largo, 0.01)
			while falta < largo:
				var fuera: Vector2 = Vector2(-d.y, d.x) * (c["a"] / 2.0 + 1.6) * lado
				var p := a + d * falta + fuera
				var luz := Vector3(p.x - fuera.normalized().x * 1.4, 6.0, p.y - fuera.normalized().y * 1.4)
				if not _dentro(p) and farolas.all(func(f): return Vector2(f.x - luz.x, f.z - luz.z).length() > 11):
					farolas.append(luz)
				falta += 19.0
				lado = -lado
			falta -= largo
	var palos := []
	var halos := []
	for f in farolas:
		palos.append(Transform3D(Basis().scaled(Vector3(1.4, 1.4, 1.4)), Vector3(f.x, 0, f.z)))
		halos.append(Transform3D(Basis(), Vector3(f.x, 5.5, f.z)))
	_repetir("res://modelos/farola.glb", palos)
	var q := QuadMesh.new()
	q.size = Vector2(3.6, 3.6)
	_multi(q, _aditivo(Color(1, 0.62, 0.3, 0.55), true), halos)
	# estelas de reflejo en el suelo mojado: apuntan siempre hacia la cámara
	var reflejo := _aditivo(Color(1, 0.66, 0.34, 0.75))
	for i in 20:
		var e := MeshInstance3D.new()
		e.mesh = _plano(Vector2(1.7, 18.0))
		e.material_override = reflejo
		add_child(e)
		estelas.append(e)
	for i in 5:
		var o := OmniLight3D.new()
		o.light_color = Color(1, 0.72, 0.42)
		o.light_energy = 2.2
		o.omni_range = 16
		add_child(o)
		luces.append(o)

func _coche() -> void:
	for pieza in _piezas("res://modelos/coche.glb"):
		var mat: StandardMaterial3D = pieza[2].duplicate()
		match mat.resource_name:
			"pintura":
				mat.metallic = 0.7
				mat.roughness = 0.24
				mat.clearcoat_enabled = true
				mat.clearcoat = 1.0
				mat.clearcoat_roughness = 0.03
			"cristal":
				mat.metallic = 0.8
				mat.roughness = 0.02
			"faro":
				mat.emission_energy_multiplier = 3.0
			"piloto":
				mat.emission_energy_multiplier = 2.5
		var mi := MeshInstance3D.new()
		mi.mesh = pieza[0]
		mi.transform = pieza[1]
		mi.material_override = mat
		coche.add_child(mi)
	# luces que solo acompañan al coche, para que la carrocería no se pierda en la noche
	for d in [[Vector3(2.6, 3.0, -2.5), Color(0.55, 0.68, 1.0), 3.5], [Vector3(-2.8, 2.4, 1.5), Color(1.0, 0.75, 0.5), 3.0]]:
		var o := OmniLight3D.new()
		o.position = d[0]
		o.light_color = d[1]
		o.light_energy = d[2]
		o.omni_range = 7.0
		o.light_cull_mask = 2
		coche.add_child(o)
	for h in coche.get_children():
		if h is MeshInstance3D:
			h.layers = 3
	var sombra := _aditivo(Color(0, 0, 0, 0.85))
	sombra.blend_mode = BaseMaterial3D.BLEND_MODE_MIX
	sombra.albedo_texture = _degradado([Color(1, 1, 1, 1), Color(1, 1, 1, 0.85), Color(1, 1, 1, 0)], [0.0, 0.55, 1.0])
	_hijo(_plano(Vector2(3.0, 5.8)), sombra, Vector3(0, 0.09, 0))
	_hijo(_plano(Vector2(6.0, 14.0)), _aditivo(Color(1, 0.93, 0.78, 0.2)), Vector3(0, 0.11, 8.0))
	_hijo(_plano(Vector2(4.0, 3.2)), _aditivo(Color(1, 0.04, 0.02, 0.25)), Vector3(0, 0.12, -2.7))
	add_child(coche)

func _hijo(mesh: Mesh, material: Material, donde: Vector3) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = material
	mi.position = donde
	coche.add_child(mi)

func _nodo(p: Vector2) -> int:
	var clave := Vector2i((p * 2.0).round())
	if not indice.has(clave):
		indice[clave] = nodos.size()
		vecinos[nodos.size()] = []
		nodos.append(p)
	return indice[clave]

func _grafo() -> void:
	for c in datos["calles"]:
		if c["n"] == "":
			continue
		for i in c["p"].size() - 1:
			var a := _nodo(_p(c["p"][i]))
			var b := _nodo(_p(c["p"][i + 1]))
			if a != b:
				vecinos[a].append(b)
				if not c["u"]:
					vecinos[b].append(a)

func _salida() -> void:
	# empieza en el tramo más largo de la Alameda
	var mejor := 0.0
	for c in datos["calles"]:
		if c["n"] != "Alameda Principal":
			continue
		for i in c["p"].size() - 1:
			var a := _p(c["p"][i])
			var b := _p(c["p"][i + 1])
			if a.distance_to(b) > mejor:
				mejor = a.distance_to(b)
				pos = Vector3(a.x, 0, a.y)
				rumbo = atan2(b.x - a.x, b.y - a.y)
				previo = _nodo(a)
				meta = _nodo(b)
	_colocar_camara(1.0)

func _siguiente() -> void:
	var aqui := nodos[meta]
	var dir := (aqui - nodos[previo]).normalized()
	var mejor := -1
	var nota := -2.0
	for v in vecinos[meta]:
		if v == previo:
			continue
		var n: float = (nodos[v] - aqui).normalized().dot(dir) + rng.randf() * 0.15
		if n > nota:
			nota = n
			mejor = v
	if mejor < 0:
		mejor = previo
	previo = meta
	meta = mejor

func _dentro(p: Vector2) -> bool:
	for c in casas:
		if absf(c[0].x - p.x) < 120 and absf(c[0].y - p.y) < 120 and Geometry2D.is_point_in_polygon(p, c):
			return true
	return false

func _hud() -> void:
	var capa := CanvasLayer.new()
	add_child(capa)
	texto.position = Vector2(24, 16)
	texto.add_theme_font_size_override("font_size", 24)
	capa.add_child(texto)
	var sitios := [["◀", 0.0, 24.0], ["▶", 0.0, 164.0], ["▼", 1.0, -280.0], ["▲", 1.0, -140.0]]
	for s in sitios:
		var b := Button.new()
		b.text = s[0]
		b.anchor_left = s[1]
		b.anchor_right = s[1]
		b.anchor_top = 1.0
		b.anchor_bottom = 1.0
		b.offset_left = s[2]
		b.offset_right = s[2] + 116
		b.offset_top = -132
		b.offset_bottom = -16
		b.modulate.a = 0.6
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_theme_font_size_override("font_size", 40)
		capa.add_child(b)
		botones.append(b)

func _input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			dedos[e.index] = e.position
			automatico = false
		else:
			dedos.erase(e.index)
	elif e is InputEventScreenDrag:
		dedos[e.index] = e.position

func _pulsado(i: int) -> bool:
	for p in dedos.values():
		if botones[i].get_global_rect().has_point(p):
			return true
	return false

func _process(dt: float) -> void:
	dt = minf(dt, 0.05)
	if automatico:
		var p := Vector2(pos.x, pos.z)
		if p.distance_to(nodos[meta]) < 5.0:
			_siguiente()
		var hacia := nodos[meta] - p
		var quiero := atan2(hacia.x, hacia.y)
		rumbo += clampf(wrapf(quiero - rumbo, -PI, PI), -2.2 * dt, 2.2 * dt)
		var tope := 6.0 + 10.0 * maxf(0.0, cos(wrapf(quiero - rumbo, -PI, PI)))
		vel = move_toward(vel, tope, 6.0 * dt)
	else:
		var giro := float(_pulsado(0)) - float(_pulsado(1))
		if _pulsado(3):
			vel = move_toward(vel, 45.0, 11.0 * dt)
		elif _pulsado(2):
			vel = move_toward(vel, -7.0, 24.0 * dt)
		else:
			vel = move_toward(vel, 0.0, 3.0 * dt)
		rumbo += giro * clampf(vel / 7.0, -1.0, 1.0) * 1.7 / (1.0 + absf(vel) / 30.0) * dt
	var nuevo := pos + Vector3(sin(rumbo), 0, cos(rumbo)) * vel * dt
	var morro := Vector2(nuevo.x, nuevo.z) + Vector2(sin(rumbo), cos(rumbo)) * 2.2 * signf(vel)
	if not automatico and _dentro(morro):
		vel *= -0.2
	else:
		pos = nuevo
	coche.position = pos
	coche.rotation.y = rumbo
	_colocar_camara(1.0 - exp(-7.0 * dt))
	camara.fov = lerpf(camara.fov, 60.0 + minf(16.0, absf(vel) * 0.3), 1.0 - exp(-4.0 * dt))
	reloj -= dt
	if reloj <= 0:
		reloj = 0.4
		var cerca := farolas.duplicate()
		cerca.sort_custom(func(a, b): return a.distance_squared_to(pos) < b.distance_squared_to(pos))
		for i in mini(luces.size(), cerca.size()):
			luces[i].position = cerca[i] - Vector3(0, 0.6, 0)
		var delante := Vector3(sin(rumbo), 0, cos(rumbo))
		cerca = cerca.filter(func(a): return (a - pos).dot(delante) > -5.0)
		cerca_delante = cerca.slice(0, estelas.size())
	for i in estelas.size():
		estelas[i].visible = i < cerca_delante.size()
		if estelas[i].visible:
			var f: Vector3 = cerca_delante[i]
			var hacia := Vector2(camara.position.x - f.x, camara.position.z - f.z)
			var d := hacia.normalized()
			var lejos := minf(9.0, hacia.length() * 0.3)
			estelas[i].position = Vector3(f.x + d.x * lejos, 0.14, f.z + d.y * lejos)
			estelas[i].rotation.y = atan2(d.x, d.y)
	texto.text = "%d km/h   %d fps%s" % [int(absf(vel) * 3.6), Engine.get_frames_per_second(), "   · automático (toca para conducir)" if automatico else ""]

func _colocar_camara(k: float) -> void:
	var atras := Vector3(sin(rumbo), 0, cos(rumbo))
	var quiero := pos - atras * 5.6 + Vector3(0, 2.15, 0)
	var libre := 5.6
	while libre > 2.0 and _dentro(Vector2(quiero.x, quiero.z)):
		libre -= 0.8
		quiero = pos - atras * libre + Vector3(0, 2.15 + (5.6 - libre) * 0.5, 0)
	camara.position = camara.position.lerp(quiero, k) if camara.is_inside_tree() else quiero
	if camara.is_inside_tree():
		camara.look_at(pos + atras * 7.0 + Vector3(0, 0.95, 0))
