class_name Interior
extends Node3D
# Habitáculo que se ve desde dentro: salpicadero, volante que gira, pilares, techo y retrovisor con imagen real.
# Se ajusta a la caja de cada coche; el conductor va a la izquierda (+X).
const CADA := 3                  # fotogramas entre dos imágenes del retrovisor
var coche: CocheArcade
var ojo := Vector3.ZERO          # dónde va la cabeza del conductor, en el espacio del chasis
var _volante: Node3D
var _espejo: SubViewport
var _cam: Camera3D
var _n := 0

static func _caja(s: SurfaceTool, c: Vector3, t: Vector3, b := Basis()) -> void:
	for e in 3:
		for l: float in [-1.0, 1.0]:
			var n := Vector3.ZERO
			n[e] = l
			var u := Vector3.ZERO
			u[(e + 1) % 3] = t[(e + 1) % 3] / 2.0
			var v := Vector3.ZERO
			v[(e + 2) % 3] = t[(e + 2) % 3] / 2.0
			var o := n * t[e] / 2.0
			var p := [o - u - v, o + u - v, o + u + v, o - u + v]
			for k in ([0, 2, 1, 0, 3, 2] if l > 0.0 else [0, 1, 2, 0, 2, 3]):
				s.set_normal(b * n)
				s.add_vertex(c + b * (p[k] as Vector3))

static func _barra(s: SurfaceTool, a: Vector3, b: Vector3, g: float) -> void:
	var d := b - a
	var z := d.normalized()
	var x := Vector3.UP.cross(z).normalized()
	_caja(s, (a + b) / 2.0, Vector3(g, g, d.length()), Basis(x, z.cross(x), z))

func montar(c: CocheArcade, caja: AABB, negro: Material, carbono: Material, pintura: Material) -> void:
	coche = c
	for x in get_children():
		x.free()
	var w := caja.size.x / 2.0
	var top := caja.end.y
	var z0 := 0.30
	ojo = Vector3(w * 0.40, top - 0.27, -0.22)
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var mesa := top - 0.62
	_caja(s, Vector3(0, mesa - 0.16, z0 + 0.38), Vector3(w * 1.78, 0.30, 0.52))
	_caja(s, Vector3(0, mesa + 0.005, z0 + 0.50), Vector3(w * 1.74, 0.05, 0.56), Basis(Vector3.RIGHT, 0.10))
	_caja(s, Vector3(w * 0.40, mesa + 0.065, z0 + 0.24), Vector3(0.44, 0.13, 0.20), Basis(Vector3.RIGHT, -0.25))     # visera de los relojes
	_caja(s, Vector3(0, mesa - 0.36, z0 - 0.10), Vector3(0.26, 0.28, 0.95))                                            # consola
	for l: float in [-1.0, 1.0]:
		_caja(s, Vector3(l * (w - 0.10), mesa - 0.24, -0.35), Vector3(0.10, 0.52, 1.75))                                  # puertas
		_barra(s, Vector3(l * (w * 0.70), top - 0.10, z0 - 0.02), Vector3(l * (w * 0.90), mesa + 0.02, z0 + 0.74), 0.065)   # pilares
		_barra(s, Vector3(l * (w * 0.72), top - 0.09, -0.95), Vector3(l * (w * 0.70), top - 0.10, z0 - 0.02), 0.06)
		_barra(s, Vector3(l * (w * 0.72), top - 0.09, -0.42), Vector3(l * (w - 0.10), mesa, -0.46), 0.10)
	_caja(s, Vector3(0, top - 0.075, -0.45), Vector3(w * 1.44, 0.03, 1.0))
	_caja(s, Vector3(0, top - 0.095, z0), Vector3(w * 1.42, 0.05, 0.09))
	_caja(s, Vector3(0, top - 0.155, z0 - 0.02), Vector3(0.28, 0.095, 0.025))                                          # marco del espejo
	_pieza(s, negro, self)
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	_caja(s, Vector3(-w * 0.34, mesa - 0.06, z0 + 0.115), Vector3(w * 0.9, 0.09, 0.012))
	_caja(s, Vector3(0, mesa - 0.215, z0 - 0.08), Vector3(0.20, 0.012, 0.7))
	_pieza(s, carbono, self)
	# capó propio, abombado: el de la carrocería se esconde porque por dentro es macizo
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var hondo := caja.end.z - (z0 + 0.72)
	var capo := func(i: int, j: int) -> Vector3:
		var x := i / 4.0 - 1.0
		var q := j / 6.0
		return Vector3(x * w * lerpf(0.97, 0.90, q), mesa - 0.02 - 0.20 * q * q - 0.07 * x * x + (0.018 if absf(absf(x) - 0.5) < 0.1 else 0.0), z0 + 0.72 + hondo * q * 0.97)
	for i in 8:
		for j in 6:
			var p := [capo.call(i, j), capo.call(i + 1, j), capo.call(i + 1, j + 1), capo.call(i, j + 1)]
			var n: Vector3 = ((p[3] as Vector3) - p[0]).cross((p[1] as Vector3) - p[0]).normalized()
			for k in [0, 1, 2, 0, 2, 3]:
				s.set_normal(n)
				s.add_vertex(p[k])
	_pieza(s, pintura, self)
	# relojes encendidos
	var r := SurfaceTool.new()
	r.begin(Mesh.PRIMITIVE_TRIANGLES)
	for x: float in [-0.10, 0.10]:
		_caja(r, Vector3(w * 0.40 + x, mesa + 0.045, z0 + 0.137), Vector3(0.13, 0.075, 0.004), Basis(Vector3.RIGHT, -0.25))
	_caja(r, Vector3(0, mesa - 0.045, z0 + 0.112), Vector3(0.22, 0.10, 0.006))
	var luz := StandardMaterial3D.new()
	luz.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	luz.albedo_color = Color(0.10, 0.42, 0.55)
	_pieza(r, luz, self)
	# volante: aro, tres radios y centro
	_volante = Node3D.new()
	_volante.transform = Transform3D(Basis(Vector3.RIGHT, -0.42), Vector3(w * 0.40, mesa + 0.02, z0 + 0.02))
	add_child(_volante)
	var gira := Node3D.new()
	gira.name = "gira"
	_volante.add_child(gira)
	var t := TorusMesh.new()
	t.inner_radius = 0.155
	t.outer_radius = 0.185
	t.rings = 28
	t.ring_segments = 8
	var mi := MeshInstance3D.new()
	mi.mesh = t
	mi.rotation.x = PI / 2
	mi.material_override = negro
	gira.add_child(mi)
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	_caja(s, Vector3(0, 0, 0.01), Vector3(0.11, 0.09, 0.03))
	for a: float in [0.0, PI, -PI / 2]:
		var d := Vector3(cos(a), sin(a), 0)
		_caja(s, d * 0.11, Vector3(0.12, 0.028, 0.012), Basis(Vector3.BACK, a))
	_pieza(s, carbono, gira)
	# espejo
	_espejo = SubViewport.new()
	_espejo.size = Vector2i(288, 88)
	_espejo.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_espejo.msaa_3d = Viewport.MSAA_DISABLED
	add_child(_espejo)
	_cam = Camera3D.new()
	_cam.near = 0.3
	_cam.far = 190.0
	_cam.fov = 24.0
	_cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_espejo.add_child(_cam)
	_cam.position = Vector3(0, top - 0.1, caja.position.z - 0.2)
	var q := QuadMesh.new()
	q.size = Vector2(0.255, 0.075)
	var v := MeshInstance3D.new()
	v.mesh = q
	var mt := StandardMaterial3D.new()
	mt.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mt.disable_fog = true
	mt.albedo_texture = _espejo.get_texture()
	mt.uv1_scale = Vector3(-1, 1, 1)
	mt.uv1_offset = Vector3(1, 0, 0)
	v.material_override = mt
	v.position = Vector3(0, top - 0.155, z0 - 0.036)
	v.rotation.y = PI
	v.layers = 2
	add_child(v)

func _pieza(s: SurfaceTool, m: Material, padre: Node3D) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = s.commit()
	mi.material_override = m
	mi.layers = 1 | 2
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	padre.add_child(mi)

func _process(_dt: float) -> void:
	if not visible or coche == null:
		return
	(_volante.get_node("gira") as Node3D).rotation.z = coche.giro_suave * 1.9
	_n += 1
	if _n % CADA == 0 and Partida.ajustes["espejo"]:
		var t := coche.get_global_transform_interpolated()
		_cam.global_transform = Transform3D(t.basis * Basis(Vector3.RIGHT, -0.03), t * Vector3(0, ojo.y + 0.1, -2.5))
		_espejo.render_target_update_mode = SubViewport.UPDATE_ONCE
