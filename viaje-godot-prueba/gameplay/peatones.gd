class_name Peatones
extends MultiMeshInstance3D
# Gente paseando por las aceras. No son un obstáculo: van por dentro del bordillo y se apartan si algo se acerca.
const N := 30
const ALCANCE := 130.0
var mundo: GestorCeldas
var coche: CocheArcade
var activos := true
var _g: Array = []               # {l: puntos absolutos, i, s, dir, rap, fase, aparta, p}
var _t := 0.0

func preparar(m: GestorCeldas, c: CocheArcade) -> void:
	mundo = m
	coche = c
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = Materiales.malla_de("res://assets/3d/peaton.glb")
	mm.instance_count = N
	multimesh = mm
	material_override = Materiales.crear("peaton")
	custom_aabb = AABB(Vector3(-300, -200, -300), Vector3(600, 500, 600))
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	for k in N:
		_g.append({})
		mm.set_instance_transform(k, Transform3D(Basis().scaled(Vector3.ONE * 0.001), Vector3(0, -100, 0)))
		mm.set_instance_color(k, Color.WHITE)

func _nacer(k: int, yo: Vector3) -> void:
	var a := randf() * TAU
	var c := mundo.celda_de(yo + Vector3(sin(a), 0, cos(a)) * randf_range(20.0, ALCANCE))
	var l: Array = mundo.vivas.get(c, {}).get("paseo", [])
	if l.is_empty() or not mundo.vivas[c].get("completa", false):
		return
	var q: Array = l[randi() % l.size()]
	var pts := PackedVector2Array()
	for i in range(0, q.size(), 2):
		pts.push_back(Vector2(q[i] + c.x * 200.0, q[i + 1] + c.y * 200.0))
	var i := randi() % (pts.size() - 1)
	var p := pts[i].lerp(pts[i + 1], randf())
	var d := p.distance_to(Vector2(yo.x, yo.z))
	# nunca aparecen a la vista de cerca
	if d > ALCANCE or d < (75.0 if (p - Vector2(yo.x, yo.z)).dot(Vector2(coche.frente().x, coche.frente().z)) > 0 else 25.0):
		return
	_g[k] = {"l": pts, "i": i, "p": p, "dir": 1 if randf() < 0.5 else -1, "rap": randf_range(1.0, 1.6), "fase": randf() * 6.0, "aparta": Vector2.ZERO, "r": 0.0}
	multimesh.set_instance_custom_data(k, Color(_g[k]["fase"], _g[k]["rap"], randf(), mundo.luz(Vector3(p.x, 0, p.y))))

func _process(dt: float) -> void:
	if mundo == null:
		return
	visible = activos
	if not activos:
		return
	var yo := mundo.a_absoluta(coche.get_global_transform_interpolated().origin)
	_t -= dt
	var nace := _t <= 0.0
	if nace:
		_t = 0.12
	for k in N:
		var g: Dictionary = _g[k]
		if g.is_empty():
			if nace:
				_nacer(k, yo)
				nace = false
			continue
		var p: Vector2 = g["p"]
		var l: PackedVector2Array = g["l"]
		var j: int = g["i"] + (1 if g["dir"] > 0 else 0)
		var d := l[j] - p
		if d.length() < 0.4:
			g["i"] += g["dir"]
			if g["i"] < 0 or g["i"] >= l.size() - 1:
				g["dir"] = -g["dir"]
				g["i"] = clampi(g["i"], 0, l.size() - 2)
			d = l[g["i"] + (1 if g["dir"] > 0 else 0)] - p
		var e := p - Vector2(yo.x, yo.z)
		var lejos := e.length()
		var corre := lejos < 5.0 and coche.v.length() > 4.0
		g["aparta"] = (g["aparta"] as Vector2).lerp(e.normalized() * 1.1 if corre else Vector2.ZERO, 1.0 - exp(-6.0 * dt))
		p += d.normalized() * minf(d.length(), g["rap"] * (2.2 if corre else 1.0) * dt)
		g["p"] = p
		g["r"] = lerp_angle(g["r"], atan2(d.x, d.y), 1.0 - exp(-7.0 * dt))
		var q := p + (g["aparta"] as Vector2)
		var y := mundo.altura(Vector3(q.x, 0, q.y))
		if lejos > ALCANCE + 30.0 or is_nan(y):
			_g[k] = {}
			multimesh.set_instance_transform(k, Transform3D(Basis().scaled(Vector3.ONE * 0.001), Vector3(0, -100, 0)))
			continue
		multimesh.set_instance_transform(k, Transform3D(Basis(Vector3.UP, g["r"]), mundo.a_local(Vector3(q.x, y + 0.14, q.y)) - global_position))
	global_position = coche.global_position.snapped(Vector3.ONE * 50.0) if global_position.distance_to(coche.global_position) > 100.0 else global_position
