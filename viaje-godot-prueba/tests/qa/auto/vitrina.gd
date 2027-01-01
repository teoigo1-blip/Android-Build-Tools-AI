extends SceneTree
# Vitrina para repasar modelos sueltos: godot --path . -s tests/qa/auto/vitrina.gd -- salida.png modelo.glb distancia giro altura [modelo.glb x z giro_modelo]...
func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	var sh := Shader.new()
	sh.code = """shader_type spatial; render_mode unshaded, cull_back;
varying vec3 n; varying vec3 m; uniform bool taxi = false;
void vertex() { n = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz); m = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() { float k = COLOR.a; vec3 c = COLOR.rgb; if (taxi && k > 0.8 && k < 0.95) c = vec3(0.8); else if (k > 0.8 && k < 0.95) c = vec3(0.10, 0.42, 0.75);
	vec3 v = normalize(CAMERA_POSITION_WORLD - m); float f = pow(1.0 - max(dot(v, n), 0.0), 4.0);
	float l = 0.38 + 0.62 * max(dot(n, normalize(vec3(0.5, 0.8, 0.6))), 0.0) + 0.12 * n.y;
	if (k < 0.02) c *= 0.25; if (k > 0.2 && k < 0.45) l = 1.2;
	ALBEDO = c * l + vec3(0.5, 0.65, 0.85) * f * (k < 0.8 ? 0.7 : 0.15); }"""
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mat.set_shader_parameter("taxi", "taxi" in " ".join(a))
	var r := Node3D.new()
	root.add_child(r)
	for k in range(4, a.size(), 4):
		var d := GLTFDocument.new()
		var e := GLTFState.new()
		d.append_from_file(a[k], e)
		var n := d.generate_scene(e)
		for q in n.find_children("*", "MeshInstance3D", true, false) + ([n] if n is MeshInstance3D else []):
			q.material_override = mat
		n.position = Vector3(float(a[k + 1]), 0, float(a[k + 2]))
		n.rotation.y = deg_to_rad(float(a[k + 3]))
		r.add_child(n)
	var w := WorldEnvironment.new()
	w.environment = Environment.new()
	w.environment.background_mode = Environment.BG_COLOR
	w.environment.background_color = Color(0.55, 0.62, 0.70)
	r.add_child(w)
	var c := Camera3D.new()
	c.fov = 32
	r.add_child(c)
	var g := deg_to_rad(float(a[2]))
	var l := float(a[1])
	c.look_at_from_position(Vector3(sin(g) * l, float(a[3]), cos(g) * l), Vector3(0, 1.5, 0))
	c.make_current()
	for i in 6:
		await process_frame
	root.get_texture().get_image().save_png(a[0])
	quit()
