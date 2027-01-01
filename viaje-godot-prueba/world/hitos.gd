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
			var b := Basis(Vector3.UP, h["giro"])
			b.z.y = h.get("pend", 0.0)      # el tablero sigue la cuesta de la calle
			b.z *= 0.92
			n.transform = Transform3D(b, Vector3(h["x"], h["y"] - 1.35, h["z"]))
			n.visibility_range_end = 4000.0
			add_child(n)
		elif h["id"] == "rosaleda":
			_estadio(h)
		elif h.has("muralla"):
			_muralla(h["muralla"])
		elif h["id"] == "acueducto":
			_acueducto(h["linea"])
		elif (h["id"] as String).begins_with("x_"):
			_propio(h)
		elif (h["id"] as String).begins_with("m_"):
			_menor(h)

# Edificios famosos con modelo propio sobre su planta real: [frente, fondo, distancia, cajas de choque en proporción].
const PROPIOS := {
	"atarazanas": [42.0, 52.0, 1500.0, []], "ayuntamiento": [62.0, 46.0, 2500.0, []], "pompidou": [20.0, 20.0, 1500.0, []], "colomares": [26.0, 30.0, 2000.0, []],
	# el graderío choca; el patio de la escena queda abierto
	"teatro_romano": [62.0, 40.0, 900.0, [[Vector3(0, 3, 0.15), Vector3(0.96, 8, 0.68)]]]}

func _propio(h: Dictionary) -> void:
	var id: String = (h["id"] as String).substr(2)
	if not PROPIOS.has(id):
		return
	var d: Array = PROPIOS[id]
	var ex := clampf(h["corto"] / d[0], 0.55, 1.15)
	var ez := clampf(h["largo"] / d[1], 0.55, 1.15)
	var n := _pieza(id)
	n.transform = Transform3D(Basis(Vector3.UP, h["giro"]).scaled_local(Vector3(ex, 1, ez)), Vector3(h["x"], h["y"] - 0.15, h["z"]))
	n.visibility_range_end = d[2]
	add_child(n)
	var b := StaticBody3D.new()
	b.collision_layer = 2
	b.collision_mask = 0
	b.position = Vector3(h["x"], h["y"], h["z"])
	b.rotation.y = h["giro"]
	var cajas: Array = d[3] if not d[3].is_empty() else [[Vector3(0, 8, 0), Vector3(0.97, 18, 0.97)]]
	for q in cajas:
		var s := BoxShape3D.new()
		s.size = (q[1] as Vector3) * Vector3(d[0] * ex, 1, d[1] * ez)
		var f := CollisionShape3D.new()
		f.shape = s
		f.position = (q[0] as Vector3) * Vector3(d[0] * ex, 1, d[1] * ez)
		b.add_child(f)
	add_child(b)

# Monumentos pequeños que en el mapa son solo un punto: un modelo de su tipo, orientado a la calle.
# tipo -> [pieza, distancia a la que se ve, cajas de choque [centro, tamaño]]
const MENORES := {
	"m_dolmen": ["dolmen", 700.0, [[Vector3(0, 1.5, -2.6), Vector3(12, 4, 11)]]],
	"m_puerta": ["puerta", 900.0, [[Vector3(-3.2, 4, 0), Vector3(2.2, 8, 2.8)], [Vector3(3.2, 4, 0), Vector3(2.2, 8, 2.8)]]],
	"m_cruz": ["cruz", 350.0, [[Vector3(0, 2, 0), Vector3(2.4, 5, 2.4)]]],
	"m_molino": ["molino", 1400.0, [[Vector3(0, 4, 0), Vector3(5.6, 8, 5.6)]]],
	"m_ruinas": ["ruinas", 500.0, [[Vector3(0, 1, -4.4), Vector3(14, 3, 1)], [Vector3(0, 1, 3.2), Vector3(11, 3, 1.2)]]],
	"m_ermita": ["ermita", 900.0, [[Vector3(0, 3, 0), Vector3(7, 7, 10.5)]]],
	"m_torre": ["torre", 1600.0, [[Vector3(0, 6, 0), Vector3(5.6, 14, 5.6)]]]}

func _menor(h: Dictionary) -> void:
	if h["id"] == "m_castillo":
		var p := []
		for q in [[-8.0, -8.0], [8.0, -8.0], [8.0, 8.0], [-8.0, 8.0]]:
			var v := Vector2(q[0], q[1]).rotated(h["giro"])
			p.append([h["x"] + v.x, h["y"], h["z"] + v.y])
		_muralla(p)
		return
	if not MENORES.has(h["id"]):
		return
	var d: Array = MENORES[h["id"]]
	var n := _pieza(d[0])
	var e := 0.7 if h["id"] == "m_torre" else 1.0
	n.transform = Transform3D(Basis(Vector3.UP, h["giro"]).scaled_local(Vector3(e, e * 1.1 if e < 1.0 else 1.0, e)), Vector3(h["x"], h["y"] - 0.1, h["z"]))
	n.visibility_range_end = d[1]
	add_child(n)
	var b := StaticBody3D.new()
	b.collision_layer = 2
	b.collision_mask = 0
	b.position = Vector3(h["x"], h["y"], h["z"])
	b.rotation.y = h["giro"]
	for q in d[2]:
		var s := BoxShape3D.new()
		s.size = q[1]
		var f := CollisionShape3D.new()
		f.shape = s
		f.position = q[0]
		b.add_child(f)
	add_child(b)

# Arquería sobre su trazado real: la coronación va nivelada y cada vano baja hasta el terreno.
func _acueducto(l: Array) -> void:
	var t := []
	var alto := -INF
	# el canal cruza la hondonada a la altura de sus orillas; en llano, sobre arcos bajos
	var bajo := INF
	for p in l:
		alto = maxf(alto, p[1])
		bajo = minf(bajo, p[1])
	alto += 2.0 if alto - bajo > 5.0 else 5.5
	for k in l.size() - 1:
		var a := Vector3(l[k][0], alto, l[k][2])
		var b := Vector3(l[k + 1][0], alto, l[k + 1][2])
		var d := b - a
		var n := maxi(1, roundi(d.length() / 8.0))
		for q in n:
			t.append(Transform3D(Basis(Vector3.UP, atan2(-d.z, d.x)).scaled_local(Vector3(d.length() / n / 8.0, 1, 1)), a.lerp(b, (q + 0.5) / n)))
	_repetir("arco", t, 2500.0)

func _repetir(pieza: String, donde: Array, lejos: float) -> void:
	# el multimalla se centra en su primer elemento: así el alcance se mide desde donde está
	var o: Vector3 = (donde[0] as Transform3D).origin
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = Materiales.malla_de("res://assets/3d/hito_%s.glb" % pieza)
	mm.instance_count = donde.size()
	for k in donde.size():
		mm.set_instance_transform(k, Transform3D((donde[k] as Transform3D).basis, (donde[k] as Transform3D).origin - o))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.position = o
	mi.material_override = _mat
	mi.visibility_range_end = lejos
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	add_child(mi)
	Sombras.proyecta(mi)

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
	Sombras.proyecta(mi)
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
	_repetir("torre", torres, 4000.0)
	_repetir("lienzo", muros, 4000.0)
