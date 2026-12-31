class_name Lugares
extends Node3D
# Talleres, concesionarios y gasolineras en su sitio real (OpenStreetMap). Al parar encima se entra.
signal en_lugar(tipo: String, sitio: Dictionary)      # "" al salir
signal repostado
const TIPOS := {"t": ["TALLER", Color(1.0, 0.62, 0.12)], "c": ["CONCESIONARIO", Color(0.2, 0.75, 1.0)], "g": ["GASOLINERA", Color(0.3, 1.0, 0.45)]}
const VISTA := 420.0
const RADIO := 7.0
var mundo: GestorCeldas
var grafo: Grafo
var coche: CocheArcade
var visibles := true
var actual := {}
var _todos: Array = []           # {tipo, x, z, p (ya colocado sobre la calle) o null, calle}
var _nodos := {}
var _t := 0.0
var _repuesto := 0.0

func preparar(m: GestorCeldas, g: Grafo, c: CocheArcade, extras: Dictionary) -> void:
	mundo = m
	grafo = g
	coche = c
	for q in [["t", "talleres"], ["c", "concesionarios"], ["g", "gasolineras"]]:
		for x in extras.get(q[1], []):
			_todos.append({"tipo": q[0], "x": float(x[0]), "z": float(x[1]), "n": _todos.size()})
	Eventos.origen_movido.connect(func(d):
		for k in _nodos:
			_nodos[k].position += d)

# Lleva el lugar a la calle más próxima, por el lado derecho. Falso si no hay calle descargada cerca.
func situar(l: Dictionary) -> bool:
	if l.has("p"):
		return true
	var mejor := {}
	var d := INF
	var q := Vector3(l["x"], 0, l["z"])
	for k in grafo.cerca(q, 110.0):
		if grafo.clase[k] < 2 or grafo.largo(k * 2) < 4.0:
			continue
		var u := grafo.nodos[grafo.a[k]]
		var v := grafo.nodos[grafo.b[k]]
		var g := Vector2(v.x - u.x, v.z - u.z)
		var t := clampf(Vector2(q.x - u.x, q.z - u.z).dot(g) / maxf(g.length_squared(), 0.01), 0.15, 0.85)
		var p := u.lerp(v, t)
		var e := Vector2(p.x - q.x, p.z - q.z).length()
		if e < d:
			d = e
			mejor = {"k": k, "p": p, "dir": Vector3(g.x, 0, g.y).normalized()}
	if mejor.is_empty():
		return false
	l["p"] = mejor["p"]
	l["dir"] = mejor["dir"]
	l["ancho"] = grafo.ancho[mejor["k"]]
	l["calle"] = grafo.nombres[grafo.nombre[mejor["k"]]]
	return true

func olvidar() -> void:          # al cambiar las zonas instaladas
	for l in _todos:
		l.erase("p")

func cercano(tipo: String, desde: Vector3) -> Dictionary:
	var l := _todos.filter(func(q): return q["tipo"] == tipo)
	l.sort_custom(func(a, b): return Vector2(a["x"] - desde.x, a["z"] - desde.z).length_squared() < Vector2(b["x"] - desde.x, b["z"] - desde.z).length_squared())
	for q in l.slice(0, 12):
		if situar(q):
			return q
	return {}

func lista() -> Array:
	return _todos

func _process(dt: float) -> void:
	if mundo == null:
		return
	_repuesto -= dt
	var yo := mundo.a_absoluta(coche.global_position)
	if visibles and coche.vel < 6.0:
		var h := {}
		for k in _nodos:
			var l: Dictionary = _todos[k]
			if Vector2(l["p"].x - yo.x, l["p"].z - yo.z).length() < RADIO and absf(l["p"].y - yo.y) < 4.0:
				h = l
		if h.get("n", -1) != actual.get("n", -1):
			actual = h
			en_lugar.emit(h.get("tipo", ""), h)
	elif not actual.is_empty():
		actual = {}
		en_lugar.emit("", {})
	if visibles and _repuesto <= 0.0 and coche.nitro < 0.95:
		for k in _nodos:
			var l: Dictionary = _todos[k]
			if l["tipo"] == "g" and Vector2(l["p"].x - yo.x, l["p"].z - yo.z).length() < RADIO:
				coche.nitro = 1.0
				_repuesto = 20.0
				repostado.emit()
	_t -= dt
	if _t > 0.0:
		return
	_t = 0.6
	for l in _todos:
		var cerca: bool = visibles and Vector2(l["x"] - yo.x, l["z"] - yo.z).length() < VISTA
		var k: int = l["n"]
		if cerca and not _nodos.has(k) and situar(l):
			_nodos[k] = _marca(l)
		elif not cerca and _nodos.has(k):
			_nodos[k].queue_free()
			_nodos.erase(k)

func _marca(l: Dictionary) -> Node3D:
	var t: Array = TIPOS[l["tipo"]]
	var n := Node3D.new()
	n.position = mundo.a_local(l["p"])
	add_child(n)
	var suelo := PlaneMesh.new()
	suelo.size = Vector2(l["ancho"] - 0.6, 9.0)
	var mi := MeshInstance3D.new()
	mi.mesh = suelo
	mi.position.y = 0.09
	mi.rotation.y = atan2(l["dir"].x, l["dir"].z)
	mi.material_override = Materiales.crear("marca_suelo", {"color": t[1]})
	n.add_child(mi)
	var h := MeshInstance3D.new()
	var q := CylinderMesh.new()
	q.top_radius = 0.5
	q.bottom_radius = 0.5
	q.height = 34.0
	q.cap_top = false
	q.cap_bottom = false
	q.radial_segments = 12
	q.rings = 1
	h.mesh = q
	h.position.y = 17.0
	h.material_override = Materiales.crear("haz", {"color": t[1]})
	n.add_child(h)
	var e := Label3D.new()
	e.text = t[0]
	e.font_size = 150
	e.pixel_size = 0.008
	e.outline_size = 34
	e.modulate = (t[1] as Color).lightened(0.35)
	e.billboard = BaseMaterial3D.BILLBOARD_FIXED_Y
	e.position.y = 5.2
	n.add_child(e)
	for x in [mi, h]:
		x.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.reset_physics_interpolation()
	return n
