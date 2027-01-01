class_name Sombras
extends Node
# Sombras de día: un mapa de sombras propio que solo se vuelve a dibujar cuando el jugador avanza o el sol se mueve.
# Lo que proyecta sombra (edificios, puentes, árboles, monumentos) lleva una copia en la capa CAPA que solo ve esta cámara.
const CAPA := 1 << 10
const LADO := 250.0              # metros que cubre
const ALTO := 260.0              # fondo de la cámara
static var _mat: ShaderMaterial
static var _mat_coche: ShaderMaterial
var principal: Camera3D
var lado_px := 1024
var _vp := SubViewport.new()
var _cam := Camera3D.new()
var _centro := Vector3.INF
var _sol := Vector3.ZERO
var _espera := 0.0
var _sucio := true

static func material() -> ShaderMaterial:
	if _mat == null:
		_mat = Materiales.crear("sombra")
	return _mat

# Añade la copia que proyecta sombra, hija del objeto original.
static func proyecta(mi: GeometryInstance3D) -> void:
	var c: GeometryInstance3D
	if mi is MultiMeshInstance3D:
		c = MultiMeshInstance3D.new()
		c.multimesh = (mi as MultiMeshInstance3D).multimesh
	else:
		c = MeshInstance3D.new()
		c.mesh = (mi as MeshInstance3D).mesh
	c.material_override = material()
	c.layers = CAPA
	c.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	c.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	mi.add_child(c)

# Sombra de un coche: su propia malla aplastada sobre el suelo. Devuelve las copias; `plano` se actualiza con `apoyar`.
static func de_coche(raiz: Node3D, minimo := 0.25) -> Array[MeshInstance3D]:
	if _mat_coche == null:
		_mat_coche = Materiales.crear("sombra_coche")
		_mat_coche.render_priority = -1
	var r: Array[MeshInstance3D] = []
	var l: Array = raiz.find_children("*", "MeshInstance3D", true, false)
	if raiz is MeshInstance3D:
		l.append(raiz)
	for m: MeshInstance3D in l:
		if m.mesh == null or m.mesh.get_aabb().size.length() < minimo:
			continue
		var c := MeshInstance3D.new()
		c.mesh = m.mesh
		c.material_override = _mat_coche
		c.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		c.extra_cull_margin = 12.0
		c.visibility_range_end = 120.0
		c.visible = false
		m.add_child(c)
		r.append(c)
	return r

static func apoyar(copias: Array[MeshInstance3D], punto: Vector3, normal: Vector3) -> void:
	var si: bool = Noche.dia_actual > 0.15 and Partida.ajustes["sombras"]
	var p := Vector4(normal.x, normal.y, normal.z, normal.dot(punto))
	for c in copias:
		c.visible = si
		if si:
			c.set_instance_shader_parameter("plano", p)

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_vp.size = Vector2i(lado_px, lado_px)
	_vp.use_hdr_2d = true
	_vp.msaa_3d = Viewport.MSAA_DISABLED
	_vp.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_vp.positional_shadow_atlas_size = 0
	add_child(_vp)
	_cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	_cam.size = LADO
	_cam.near = 0.5
	_cam.far = ALTO
	_cam.cull_mask = CAPA
	_cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color.WHITE
	e.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	_cam.environment = e
	_vp.add_child(_cam)
	RenderingServer.global_shader_parameter_set("sombra_mapa", _vp.get_texture())
	RenderingServer.global_shader_parameter_set("sombra_si", 0.0)
	Eventos.celda_cargada.connect(func(_c): _sucio = true)
	Eventos.origen_movido.connect(func(_d): _centro = Vector3.INF)

func _process(dt: float) -> void:
	_espera -= dt
	var sol: Vector3 = Noche.sol
	if principal == null or not principal.is_inside_tree() or not Partida.ajustes["sombras"] or Noche.dia_actual < 0.12:
		if _sol != Vector3.ZERO:
			_sol = Vector3.ZERO
			RenderingServer.global_shader_parameter_set("sombra_si", 0.0)
		return
	var t := principal.get_global_transform_interpolated()
	var f := -t.basis.z
	var foco := t.origin + Vector3(f.x, 0, f.z).normalized() * 70.0
	var lejos := _centro == Vector3.INF or Vector2(foco.x - _centro.x, foco.z - _centro.z).length() > 26.0 or absf(foco.y - _centro.y) > 25.0
	if not (lejos or _espera <= 0.0 and (_sucio or sol.angle_to(_sol) > 0.012)):
		return
	_sucio = false
	_espera = 0.5
	_centro = foco
	_sol = sol
	# ajustada a la rejilla de píxeles para que los bordes no bailen al recolocarse
	var b := Basis.looking_at(-sol, Vector3.UP if absf(sol.y) < 0.98 else Vector3.RIGHT)
	var px := LADO / lado_px
	var q := b.inverse() * foco
	q.x = snappedf(q.x, px)
	q.y = snappedf(q.y, px)
	_cam.global_transform = Transform3D(b, b * q + sol * ALTO * 0.55)
	_vp.render_target_update_mode = SubViewport.UPDATE_ONCE
	var inv := _cam.global_transform.affine_inverse()
	# a coordenadas de textura en x, y; en z, profundidad 0..1
	var m := Projection(Vector4(1.0 / LADO, 0, 0, 0), Vector4(0, -1.0 / LADO, 0, 0), Vector4(0, 0, -1.0 / ALTO, 0), Vector4(0.5, 0.5, 0, 1)) * Projection(inv)
	RenderingServer.global_shader_parameter_set("sombra_mat", m)
	RenderingServer.global_shader_parameter_set("sombra_si", 1.0)
