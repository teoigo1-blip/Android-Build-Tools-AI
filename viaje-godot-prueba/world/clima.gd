class_name Clima
extends MultiMeshInstance3D
# Lluvia: trazos dibujados enteramente en el shader alrededor de la cámara, un solo dibujo. "auto" alterna ratos secos y de lluvia.
var fuerza := 0.0
var quiero := 0.0
var entorno: Environment
var _t := 70.0
var _niebla := 0.0
var densidad := 1.0              # de día la niebla es más tenue (main.gd)

func preparar(e: Environment) -> void:
	entorno = e
	_niebla = e.fog_density
	var q := QuadMesh.new()
	q.size = Vector2(0.02, 0.75)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = q
	mm.instance_count = 520
	multimesh = mm
	material_override = Materiales.crear("lluvia")
	custom_aabb = AABB(Vector3(-15, -10, -15), Vector3(30, 20, 30))
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	visible = false

func _process(dt: float) -> void:
	match Partida.ajustes["clima"]:
		"seco": quiero = 0.0
		"lluvia": quiero = 1.0
		_:
			_t -= dt
			if _t <= 0.0:
				quiero = 0.0 if quiero > 0.0 else randf_range(0.5, 1.0)
				_t = randf_range(90.0, 170.0) if quiero > 0.0 else randf_range(150.0, 320.0)
	fuerza = move_toward(fuerza, quiero, dt * 0.12)
	RenderingServer.global_shader_parameter_set("lluvia", fuerza)
	visible = fuerza > 0.03
	entorno.fog_density = _niebla * (1.0 + 0.8 * fuerza) * densidad
	if visible:
		var c := get_viewport().get_camera_3d()
		if c:
			global_position = c.global_position
		material_override.set_shader_parameter("fuerza", fuerza)
