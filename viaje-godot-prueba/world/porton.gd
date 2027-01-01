class_name Porton
extends Node3D
# Taller o concesionario en el que se entra con el coche: nave de 8,6 x 9,6 m con portón seccional que sube solo.
# Origen en el centro del umbral, a ras de suelo; +Z hacia dentro.
const ANCHO := 8.6
const FONDO := 9.6
const ALTO := 4.5
const HUECO := 5.0
const DINTEL := 3.25
const LAMAS := 6
const DENTRO := 3.4                  # a partir de aquí el coche está dentro
static var _mallas := {}
static var _lama: ArrayMesh
var tipo := "t"
var abierto := 0.0
var quiere := false
var mundo: GestorCeldas
var _hojas: Array[MeshInstance3D] = []
var _tope: CollisionShape3D
var _luz: MeshInstance3D
var _mat: ShaderMaterial
var _son := AudioStreamPlayer3D.new()

static func _caja(s: SurfaceTool, a: Vector3, b: Vector3, c: Color) -> void:
	# caja por sus dos esquinas
	for e in 3:
		for l: float in [-1.0, 1.0]:
			var n := Vector3.ZERO
			n[e] = l
			var u := (e + 1) % 3
			var v := (e + 2) % 3
			var p := []
			for q in [[0, 0], [1, 0], [1, 1], [0, 1]]:
				var w := Vector3.ZERO
				w[e] = b[e] if l > 0.0 else a[e]
				w[u] = b[u] if q[0] else a[u]
				w[v] = b[v] if q[1] else a[v]
				p.append(w)
			for k in ([0, 2, 1, 0, 3, 2] if l > 0.0 else [0, 1, 2, 0, 2, 3]):
				s.set_normal(n)
				s.set_color(c)
				s.add_vertex(p[k])

static func _cubo(s: SurfaceTool, x: float, y: float, z: float, dx: float, dy: float, dz: float, c: Color) -> void:
	_caja(s, Vector3(x - dx / 2, y, z - dz / 2), Vector3(x + dx / 2, y + dy, z + dz / 2), c)

static func malla(t: String) -> ArrayMesh:
	if _mallas.has(t):
		return _mallas[t]
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tienda := t == "c"
	var w := ANCHO / 2.0
	var fuera := Color(0.20, 0.22, 0.26) if tienda else Color(0.46, 0.43, 0.38)
	var dentro := Color(0.62, 0.63, 0.66, 0.5) if tienda else Color(0.56, 0.55, 0.50, 0.5)
	var marca := Color(0.05, 0.34, 0.52) if tienda else Color(0.62, 0.30, 0.04)
	# paredes: cara de fuera y cara de dentro
	for l: float in [-1.0, 1.0]:
		_cubo(s, l * (w - 0.08), -1.2, FONDO / 2, 0.16, ALTO + 1.5, FONDO, fuera)
		_cubo(s, l * (w - 0.18), 0.0, FONDO / 2, 0.06, ALTO, FONDO - 0.3, dentro)
		_cubo(s, l * (w - 0.215), 0.0, FONDO / 2, 0.03, 1.05, FONDO - 0.35, Color(marca.r * 0.8, marca.g * 0.8, marca.b * 0.8, 0.5))
		# machón de fachada, con escaparate en el concesionario
		var x := l * (w + HUECO / 2) / 2.0
		var an := w - HUECO / 2
		_cubo(s, x, -1.2, 0.12, an, ALTO + 1.2, 0.24, fuera)
		_cubo(s, x, 0.0, 0.26, an, ALTO, 0.03, dentro)
		if tienda:
			_cubo(s, x, 0.45, -0.02, an - 0.35, 2.5, 0.06, Color(0.30, 0.62, 0.85, 0.0))
			_cubo(s, x, 0.45, -0.05, 0.05, 2.5, 0.05, Color(0.05, 0.05, 0.06))
			_cubo(s, x, 1.65, -0.05, an - 0.35, 0.05, 0.05, Color(0.05, 0.05, 0.06))
		else:
			_cubo(s, x, 0.0, -0.02, an - 0.15, 0.9, 0.06, marca)
			_cubo(s, x, 1.9, -0.12, 0.28, 0.16, 0.2, Color(1.0, 0.78, 0.45, 0.0))
	_cubo(s, 0, -1.2, FONDO - 0.08, ANCHO, ALTO + 1.5, 0.16, fuera)
	_cubo(s, 0, 0.0, FONDO - 0.19, ANCHO - 0.4, ALTO, 0.06, dentro)
	_cubo(s, 0, DINTEL, 0.12, HUECO, ALTO - DINTEL, 0.24, fuera)
	_cubo(s, 0, DINTEL, 0.26, HUECO, ALTO - DINTEL, 0.03, dentro)
	_cubo(s, 0, ALTO + 0.0, FONDO / 2, ANCHO, 0.18, FONDO, Color(0.22, 0.22, 0.23))
	_cubo(s, 0, ALTO - 0.03, FONDO / 2, ANCHO - 0.4, 0.03, FONDO - 0.4, dentro)
	_cubo(s, 0, ALTO + 0.18, 0.1, ANCHO + 0.1, 0.35, 0.25, marca)
	# banda del rótulo
	_cubo(s, 0, 3.45, -0.07, ANCHO - 0.2, 0.95, 0.18, Color(0.03, 0.035, 0.05))
	for y: float in [3.43, 4.38]:
		_cubo(s, 0, y, -0.15, ANCHO - 0.2, 0.05, 0.06, Color(0.30, 0.80, 1.0, 0.0) if tienda else Color(1.0, 0.56, 0.12, 0.0))
	# marco del portón a rayas
	for l: float in [-1.0, 1.0]:
		for k in 8:
			_cubo(s, l * (HUECO / 2 + 0.06), k * DINTEL / 8.0, -0.02, 0.14, DINTEL / 8.0, 0.30, Color(0.62, 0.45, 0.03) if k % 2 == 0 else Color(0.04, 0.04, 0.045))
	# tubos del techo
	for l: float in [-1.0, 1.0]:
		for z: float in [3.8, 6.2, 8.4]:
			_cubo(s, l * 2.3, ALTO - 0.16, z, 0.16, 0.08, 1.7, Color(1.0, 0.98, 0.92, 0.0))
	if tienda:
		# mostrador, paneles de luz y plantas
		_cubo(s, 0, 0.0, 9.0, 3.0, 1.05, 0.5, Color(0.30, 0.32, 0.36, 0.5))
		_cubo(s, 0, 1.05, 9.0, 3.1, 0.05, 0.6, Color(0.75, 0.75, 0.76, 0.5))
		for x: float in [-2.4, 0.0, 2.4]:
			_cubo(s, x, 1.9, 9.36, 1.9, 1.3, 0.05, Color(0.16, 0.48, 0.70, 0.0))
			_cubo(s, x, 2.0, 9.33, 1.7, 1.1, 0.04, Color(0.04, 0.10, 0.20, 0.5))
		for l: float in [-1.0, 1.0]:
			for z: float in [1.3, 8.6]:
				_cubo(s, l * 3.6, 0.0, z, 0.5, 0.5, 0.5, Color(0.70, 0.70, 0.70, 0.5))
				_cubo(s, l * 3.6, 0.5, z, 0.62, 0.9, 0.62, Color(0.05, 0.18, 0.06, 0.5))
			for z: float in [3.2, 6.0]:
				_cubo(s, l * 4.02, 1.3, z, 0.05, 1.5, 2.2, Color(0.30, 0.66, 0.90, 0.0))
				_cubo(s, l * 3.99, 1.36, z, 0.05, 1.38, 2.08, Color(0.08, 0.10, 0.14, 0.5))
	else:
		# panel de herramientas, armarios, banco, neumáticos y elevador de dos columnas
		_cubo(s, 0, 0.0, 9.0, 4.4, 0.92, 0.6, Color(0.36, 0.05, 0.04, 0.5))
		_cubo(s, 0, 0.92, 9.0, 4.5, 0.07, 0.68, Color(0.36, 0.26, 0.15, 0.5))
		for k in 6:
			_cubo(s, -1.85 + k * 0.74, 0.12, 8.68, 0.62, 0.68, 0.03, Color(0.46, 0.08, 0.05, 0.5))
		_cubo(s, 0, 1.35, 9.34, 4.4, 1.35, 0.06, Color(0.24, 0.27, 0.30, 0.5))
		for k in 13:
			_cubo(s, -1.95 + k * 0.325, 1.65 + 0.08 * (k % 3), 9.28, 0.07 + 0.03 * (k % 2), 0.72 - 0.12 * (k % 4), 0.05, [Color(0.62, 0.62, 0.64, 0.5), Color(0.60, 0.10, 0.06, 0.5), Color(0.58, 0.44, 0.05, 0.5)][k % 3])
		for l: float in [-1.0, 1.0]:
			_cubo(s, l * 3.25, 0.0, 5.2, 0.36, 3.1, 0.42, Color(0.55, 0.38, 0.03, 0.5))
			_cubo(s, l * 3.25, 0.0, 5.2, 0.62, 0.06, 0.9, Color(0.16, 0.16, 0.17, 0.5))
			_cubo(s, l * 3.02, 0.28, 5.2, 0.14, 0.4, 0.5, Color(0.12, 0.12, 0.13, 0.5))
		for k in 4:
			_cubo(s, 3.65, 0.24 * k, 2.0, 0.66, 0.21, 0.66, Color(0.045, 0.045, 0.05, 0.5))
			if k < 3:
				_cubo(s, 3.65, 0.24 * k, 2.8, 0.66, 0.21, 0.66, Color(0.05, 0.05, 0.055, 0.5))
		_cubo(s, -3.68, 0.0, 2.2, 0.62, 1.0, 1.1, Color(0.05, 0.20, 0.42, 0.5))
		_cubo(s, -3.68, 0.0, 7.6, 0.58, 0.9, 0.58, Color(0.05, 0.26, 0.12, 0.5))
	var m := s.commit()
	_mallas[t] = m
	return m

static func _malla_lama() -> ArrayMesh:
	if _lama == null:
		var h := (DINTEL + 0.1) / LAMAS
		var s := SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		_caja(s, Vector3(-HUECO / 2, -h / 2 + 0.01, -0.03), Vector3(HUECO / 2, h / 2 - 0.01, 0.03), Color(0.50, 0.51, 0.53))
		for y: float in [-0.13, 0.0, 0.13]:
			_caja(s, Vector3(-HUECO / 2 + 0.05, y - 0.02, -0.045), Vector3(HUECO / 2 - 0.05, y + 0.02, -0.03), Color(0.36, 0.37, 0.39))
		_lama = s.commit()
	return _lama

func preparar(m: GestorCeldas, t: String) -> void:
	mundo = m
	tipo = t
	var c := Color(0.25, 0.75, 1.0) if t == "c" else Color(1.0, 0.58, 0.14)
	_mat = Materiales.crear("local", {"rotulo": c})
	var n := MeshInstance3D.new()
	n.mesh = malla(t)
	n.material_override = _mat
	n.visibility_range_end = 320.0
	add_child(n)
	_suelo()
	for k in LAMAS:
		var h := MeshInstance3D.new()
		h.mesh = _malla_lama()
		h.material_override = _mat
		h.visibility_range_end = 220.0
		add_child(h)
		_hojas.append(h)
	var e := Label3D.new()
	e.text = "TALLER" if t == "t" else "CONCESIONARIO"
	e.font_size = 128
	e.outline_size = 0
	e.pixel_size = 0.0062 if t == "t" else 0.0050
	e.modulate = c.lightened(0.55) * 1.25
	e.double_sided = false
	e.position = Vector3(0, 3.92, -0.18)
	e.rotation.y = PI
	e.visibility_range_end = 260.0
	add_child(e)
	# luz que sale a la acera cuando se abre
	_luz = MeshInstance3D.new()
	var p := PlaneMesh.new()
	p.size = Vector2(8.5, 9.0)
	_luz.mesh = p
	_luz.material_override = Materiales.mancha(Color(1.0, 0.92, 0.75, 0.5), Materiales.radial(0.9, 0.3), true)
	_luz.position = Vector3(0, 0.12, -1.6)
	add_child(_luz)
	var b := StaticBody3D.new()
	b.collision_layer = 2
	b.collision_mask = 0
	add_child(b)
	var w := ANCHO / 2
	for q in [[Vector3(-w + 0.12, 1.5, FONDO / 2), Vector3(0.24, 5, FONDO)], [Vector3(w - 0.12, 1.5, FONDO / 2), Vector3(0.24, 5, FONDO)], [Vector3(0, 1.5, FONDO - 0.5), Vector3(ANCHO, 5, 1.0)],
			[Vector3(-(w + HUECO / 2) / 2, 1.5, 0.12), Vector3(w - HUECO / 2, 5, 0.24)], [Vector3((w + HUECO / 2) / 2, 1.5, 0.12), Vector3(w - HUECO / 2, 5, 0.24)], [Vector3(0, 1.5, 0.1), Vector3(HUECO, 5, 0.16)]]:
		var s := BoxShape3D.new()
		s.size = q[1]
		var f := CollisionShape3D.new()
		f.shape = s
		f.position = q[0]
		b.add_child(f)
		_tope = f
	_son.stream = Sonido.pista("porton")
	_son.bus = "Efectos"
	_son.unit_size = 9.0
	_son.max_distance = 70.0
	add_child(_son)
	_colocar_hojas()
	for x in get_children():
		if x is GeometryInstance3D:
			x.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		x.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF

# Pavimento del local: sigue el terreno para que las ruedas apoyen donde se ve.
func _suelo() -> void:
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var g := func(i: int, j: int) -> Vector3:
		var p := Vector3((i / 4.0 - 0.5) * (ANCHO - 0.3), 0, 0.05 + j / 4.0 * (FONDO - 0.2))
		var y := mundo.altura(mundo.a_absoluta(transform * p))
		p.y = 0.03 if is_nan(y) else mundo.a_local(Vector3(0, y, 0)).y - position.y + 0.03
		return p
	for i in 4:
		for j in 4:
			var q := [g.call(i, j), g.call(i + 1, j), g.call(i + 1, j + 1), g.call(i, j + 1)]
			var c := (Color(0.46, 0.47, 0.49, 0.5) if (i + j) % 2 == 0 else Color(0.30, 0.31, 0.34, 0.5)) if tipo == "c" else (Color(0.25, 0.25, 0.26, 0.5) if (i + j) % 2 == 0 else Color(0.28, 0.28, 0.285, 0.5))
			for k in [0, 1, 2, 0, 2, 3]:
				s.set_normal(Vector3.UP)
				s.set_color(c)
				s.add_vertex(q[k])
	var mi := MeshInstance3D.new()
	mi.mesh = s.commit()
	mi.material_override = _mat
	mi.visibility_range_end = 200.0
	add_child(mi)

func _colocar_hojas() -> void:
	var h := (DINTEL + 0.1) / LAMAS
	for k in LAMAS:
		var s := (k + 0.5) * h + abierto * (DINTEL + 0.05)
		var r := 0.45
		var t := Transform3D()
		if s < DINTEL - r * 0.5:
			t.origin = Vector3(0, s, 0.36)
		else:
			var a := clampf((s - (DINTEL - r * 0.5)) / (r * PI / 2), 0.0, 1.0) * PI / 2
			var l := maxf(0.0, s - (DINTEL - r * 0.5) - r * PI / 2)
			t = Transform3D(Basis(Vector3.RIGHT, a), Vector3(0, DINTEL - r * 0.5 + sin(a) * r, 0.36 + (1.0 - cos(a)) * r + l))
		_hojas[k].transform = t

# Posición del coche vista desde el umbral.
func donde(abs_p: Vector3) -> Vector3:
	return global_transform.affine_inverse() * mundo.a_local(abs_p)

func _process(dt: float) -> void:
	var meta := 1.0 if quiere else 0.0
	_luz.visible = abierto > 0.03
	if abierto == meta:
		return
	if (abierto == 0.0 or abierto == 1.0) and not _son.playing:
		_son.play()
	abierto = move_toward(abierto, meta, dt / (0.85 if quiere else 1.6))
	_tope.disabled = abierto > 0.55
	(_luz.material_override as StandardMaterial3D).albedo_color.a = 0.5 * abierto
	_colocar_hojas()
