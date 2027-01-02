class_name LimiteMapa
extends Node3D
# Donde la carretera pasa a una zona que no está descargada (o se acaba la provincia) hay una valla de lado a lado,
# con un cartel encima que dice qué mapa falta. Al descargar la zona, desaparece.
signal cerca(zona: String, nombre: String)

const VER := 520.0
var mundo: GestorCeldas
var almacen: Almacen
var _puestas := {}               # clave -> nodo
var _t := 0.0
var _malla: Mesh
var _mat: StandardMaterial3D

func preparar(m: GestorCeldas, a: Almacen) -> void:
	mundo = m
	almacen = a
	_malla = Materiales.malla_de("res://assets/3d/valla.glb")
	_mat = StandardMaterial3D.new()
	_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_mat.vertex_color_use_as_albedo = true
	Eventos.origen_movido.connect(func(d):
		for k in _puestas:
			_puestas[k].position += d
			_puestas[k].reset_physics_interpolation())

func cerrada(zona: String) -> bool:
	return zona == "" or not almacen.instaladas.has(zona)

func paso(p: Vector3, dt: float) -> void:
	_t -= dt
	if _t > 0.0:
		return
	_t = 0.4
	var ver := {}
	var mejor := 90.0
	var aviso := ""
	var hay := false
	for id in almacen.fronteras:
		for q in almacen.fronteras[id]:
			var d := Vector2(q[0] - p.x, q[2] - p.z).length()
			if d > VER or not cerrada(q[6]) or not mundo.vivas.has(mundo.celda_de(Vector3(q[0], 0, q[2]))):
				continue
			var k := "%s/%s/%s" % [q[0], q[2], q[6]]
			ver[k] = true
			if not _puestas.has(k):
				_puestas[k] = _poner(q)
			if d < mejor:
				mejor = d
				aviso = q[6]
				hay = true
	for k in _puestas.keys():
		if not ver.has(k):
			_puestas[k].queue_free()
			_puestas.erase(k)
	if hay:
		cerca.emit(aviso, almacen.ficha(aviso).get("nombre", "") if aviso != "" else "")

# ¿Hay una valla cerrada a menos de `r` metros de un punto? Para que el tráfico no aparezca ni pase por ahí.
func cortada(p: Vector3, r: float) -> bool:
	for k in _puestas:
		if mundo.a_absoluta(_puestas[k].position).distance_to(p) < r:
			return true
	return false

func _poner(q: Array) -> Node3D:
	var g := Vector3(q[3], 0, q[4])
	var w := Vector3(-g.z, 0, g.x)           # a la derecha del que llega
	var ancho := float(q[5]) + 7.0           # calzada y aceras
	var o := Node3D.new()
	var p := Vector3(q[0], q[1], q[2])
	var y := mundo.altura(p)
	if not is_nan(y) and absf(y - p.y) < 1.2:
		p.y = y
	# el frente (+Z) mira al que llega
	o.transform = Transform3D(Basis(-w, Vector3.UP, (-w).cross(Vector3.UP)), mundo.a_local(p))
	add_child(o)
	var n := maxi(2, ceili(ancho / 3.0))
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = _malla
	mm.instance_count = n
	for k in n:
		mm.set_instance_transform(k, Transform3D(Basis.IDENTITY.scaled(Vector3(ancho / n / 3.0, 1, 1)), Vector3((k + 0.5) * ancho / n - ancho / 2.0, 0, 0)))
		mm.set_instance_color(k, Color.WHITE)
		mm.set_instance_custom_data(k, Color(0.45, 0, 0, 0))
	var v := MultiMeshInstance3D.new()
	v.multimesh = mm
	v.material_override = mundo._mat_props
	o.add_child(v)
	var lineas := ["CARRETERA CORTADA", "Fin de la provincia de Málaga"] if str(q[6]) == "" else ["Descarga el mapa de", str(almacen.ficha(q[6]).get("nombre", q[6])), "Menú: MAPA y Descargar"]
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var letra := [0.34, 0.62, 0.26] if lineas.size() == 3 else [0.50, 0.30]
	var an := 2.0
	var al := 0.35
	for k in lineas.size():
		an = maxf(an, ThemeDB.fallback_font.get_string_size(lineas[k], HORIZONTAL_ALIGNMENT_LEFT, -1, 72).x * letra[k] / 72.0 + 0.7)
		al += letra[k] * 1.45
	var pie := 2.5
	for l: float in [-an * 0.36, an * 0.36]:
		GestorCeldas._caja(s, Vector3(l, (pie + al) / 2.0, -0.35), Vector3(0.12, pie + al, 0.12), GestorCeldas.GRIS_VIA)
	GestorCeldas._caja(s, Vector3(0, pie + al / 2.0, -0.26), Vector3(an + 0.18, al + 0.18, 0.05), Color(0.72, 0.03, 0.03))
	GestorCeldas._caja(s, Vector3(0, pie + al / 2.0, -0.24), Vector3(an, al, 0.05), Color(0.95, 0.62, 0.03))
	# franjas rojas y blancas bajo el cartel
	var m := ceili(ancho / 0.9)
	for k in m:
		GestorCeldas._caja(s, Vector3((k + 0.5) * ancho / m - ancho / 2.0, 1.25, 0.14), Vector3(ancho / m, 0.26, 0.04), Color(0.72, 0.03, 0.03) if k % 2 == 0 else Color(0.85, 0.85, 0.85))
	var mi := MeshInstance3D.new()
	mi.mesh = s.commit()
	mi.material_override = _mat
	o.add_child(mi)
	var alto := pie + al - 0.18
	for k in lineas.size():
		var e := Label3D.new()
		e.text = lineas[k]
		e.font_size = 72
		e.outline_size = 0
		e.pixel_size = letra[k] / 72.0
		e.modulate = Color(0.03, 0.03, 0.03)
		e.double_sided = false
		alto -= letra[k] * 0.72
		e.position = Vector3(0, alto, -0.19)
		alto -= letra[k] * 0.73
		o.add_child(e)
	var c := StaticBody3D.new()
	c.collision_layer = 2
	c.collision_mask = 0
	var f := CollisionShape3D.new()
	var x := BoxShape3D.new()
	x.size = Vector3(ancho + 6.0, 4.0, 0.8)
	f.shape = x
	f.position.y = 1.2
	c.add_child(f)
	o.add_child(c)
	return o
