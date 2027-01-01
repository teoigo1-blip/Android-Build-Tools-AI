class_name Hitos
extends Node3D
# Monumentos de Málaga con modelo propio, iluminados de noche. Se ven desde lejos: no dependen de las celdas cargadas.
const MODELO := {"catedral": Vector2(54, 110), "farola": Vector2(21, 21), "plaza_toros": Vector2(93.6, 93.6)}
var mundo: GestorCeldas
var _mat: ShaderMaterial

func preparar(m: GestorCeldas, lista: Array) -> void:
	mundo = m
	_mat = Materiales.crear("hito")
	position = -m.origen
	Eventos.origen_movido.connect(func(d): position += d)
	for h in lista:
		if MODELO.has(h["id"]):
			var n := _pieza("faro" if h["id"] == "farola" else h["id"])
			var e: Vector2 = Vector2(h["corto"], h["largo"]) / MODELO[h["id"]]
			if h["id"] == "farola":
				e = Vector2.ONE
			n.transform = Transform3D(Basis(Vector3.UP, h["giro"]).scaled_local(Vector3(clampf(e.x, 0.6, 1.3), 1, clampf(e.y, 0.6, 1.3))), Vector3(h["x"], h.get("y", 5.0) - 0.4, h["z"]))
			add_child(n)
			var b := StaticBody3D.new()
			b.collision_layer = 2
			var f := CollisionShape3D.new()
			if h["id"] == "catedral":
				var s := BoxShape3D.new()
				s.size = Vector3(h["corto"] - 2.0, 30, h["largo"] - 4.0)
				f.shape = s
			else:
				var s := CylinderShape3D.new()
				s.radius = 10.0 if h["id"] == "farola" else minf(h["corto"], h["largo"]) / 2.0 - 0.5
				s.height = 30.0
				f.shape = s
			b.position = Vector3(h["x"], h.get("y", 5.0) + 14.0, h["z"])
			b.rotation.y = h["giro"]
			b.add_child(f)
			add_child(b)
		elif h["id"] == "faro" or h["id"] == "torre_vigia":
			_torre(h)
		elif h["id"] == "puente_nuevo":
			var n := _pieza("puente_nuevo")
			n.transform = Transform3D(Basis(Vector3.UP, h["giro"]), Vector3(h["x"], h["y"] - 0.95, h["z"]))
			n.visibility_range_end = 4000.0
			add_child(n)
		elif h["id"] == "rosaleda":
			_estadio(h)
		elif h.has("muralla"):
			_muralla(h["muralla"])

# Faros y torres vigía de la costa, a la altura que da el mapa.
func _torre(h: Dictionary) -> void:
	var faro: bool = h["id"] == "faro"
	var e: float = h["corto"] / (38.0 if faro else 13.0)
	var a := e if faro else 0.72
	var n := _pieza("faro" if faro else "torre")
	n.transform = Transform3D(Basis.IDENTITY.scaled(Vector3(a, e, a)), Vector3(h["x"], h["y"] - 0.3, h["z"]))
	n.visibility_range_end = 5000.0
	add_child(n)
	var s := CylinderShape3D.new()
	s.radius = 10.4 * a if faro else 3.4
	s.height = 30.0
	var f := CollisionShape3D.new()
	f.shape = s
	var b := StaticBody3D.new()
	b.collision_layer = 2
	b.position = Vector3(h["x"], h["y"] + 12.0, h["z"])
	b.add_child(f)
	add_child(b)

# La Rosaleda: gradas modeladas con city-3d sobre su planta real; el césped lo pone la celda, como en los demás campos.
func _estadio(h: Dictionary) -> void:
	var o := Vector3(h["x"], h["y"], h["z"])
	var n := _pieza("rosaleda")
	n.position = o
	add_child(n)
	var c := PackedVector3Array()
	var p: Array = h["planta"]
	for k in p.size():
		var a := Vector3(p[k][0], h["y"] - 4.0, p[k][1])
		var b := Vector3(p[(k + 1) % p.size()][0], h["y"] - 4.0, p[(k + 1) % p.size()][1])
		var y := Vector3(0, 24, 0)
		c.append_array([a, b, b + y, a, b + y, a + y])
	var s := ConcavePolygonShape3D.new()
	s.backface_collision = true
	s.set_faces(c)
	var f := CollisionShape3D.new()
	f.shape = s
	var m := StaticBody3D.new()
	m.collision_layer = 2
	m.add_child(f)
	add_child(m)
	# el nombre, en los dos laterales
	var centro := o + Vector3(1.2, 0, 60.6)
	var eje := Vector3(-0.07, 0, 0.9975).normalized()
	for l: float in [-1.0, 1.0]:
		var fuera: Vector3 = Vector3(-eje.z, 0, eje.x) * l
		var t := Label3D.new()
		t.text = "LA ROSALEDA"
		t.font_size = 96
		t.outline_size = 0
		t.pixel_size = 0.034
		t.modulate = Color(1.0, 1.0, 1.0)
		t.double_sided = false
		t.position = centro + fuera * 66.35 + Vector3(0, 16.9, 0)
		t.rotation.y = atan2(fuera.x, fuera.z)
		t.visibility_range_end = 700.0
		t.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		add_child(t)

func _pieza(n: String) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = Materiales.malla_de("res://assets/3d/hito_%s.glb" % n)
	mi.material_override = _mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	return mi

# Fortaleza: torres en los vértices de su perímetro real y lienzos entre ellas, siguiendo la cota del terreno.
func _muralla(p: Array) -> void:
	var torres := []
	var muros := []
	for k in p.size():
		var a := Vector3(p[k][0], p[k][1], p[k][2])
		var b := Vector3(p[(k + 1) % p.size()][0], p[(k + 1) % p.size()][1], p[(k + 1) % p.size()][2])
		var d := b - a
		var l := Vector2(d.x, d.z).length()
		var r := atan2(-d.z, d.x)
		torres.append(Transform3D(Basis(Vector3.UP, r), a))
		var n := maxi(1, roundi(l / 10.0))
		for q in n:
			muros.append(Transform3D(Basis(Vector3.UP, r).scaled_local(Vector3(l / n / 10.0, 1, 1)), a.lerp(b, (q + 0.5) / n)))
	for g in [["torre", torres], ["lienzo", muros]]:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = Materiales.malla_de("res://assets/3d/hito_%s.glb" % g[0])
		mm.instance_count = g[1].size()
		for k in g[1].size():
			mm.set_instance_transform(k, g[1][k])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = _mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		add_child(mi)
