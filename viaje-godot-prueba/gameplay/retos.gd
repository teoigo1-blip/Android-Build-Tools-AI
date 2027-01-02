class_name Retos
extends Node3D
# Retos sueltos por las calles: radares de velocidad, zonas de derrape y rampas de salto. Salen del propio mapa: a cada cuadro
# de 1 km le toca siempre el mismo reto en el mismo sitio. Se guarda la mejor marca y sus estrellas.
signal logrado(tipo: String, texto: String, estrellas: int, nuevas: int)
const L := 1000.0
const VISTA := 380.0
const COLOR := {"radar": Color(1.0, 0.25, 0.75), "derrape": Color(0.55, 0.35, 1.0), "salto": Color(0.3, 1.0, 0.65)}
const TITULO := {"radar": "RADAR", "derrape": "ZONA DE DERRAPE", "salto": "SALTO"}
const PREMIO := 250
var mundo: GestorCeldas
var grafo: Grafo
var coche: CocheArcade
var activos := true
var texto := ""                   # lo que va marcando, para el HUD
var _cuadros := {}                # Vector2i -> [retos]
var _nodos := {}                  # id -> Node3D
var _t := 0.0
var _antes := {}                  # radar: a qué lado de la línea estaba
var _zona := {}                   # derrape en marcha
var _vuelo := {}
static var _rampa: ArrayMesh

func preparar(m: GestorCeldas, g: Grafo, c: CocheArcade) -> void:
	mundo = m
	grafo = g
	coche = c
	Eventos.origen_movido.connect(func(d):
		for k in _nodos:
			_nodos[k].position += d)

func olvidar() -> void:
	_cuadros.clear()
	for k in _nodos:
		_nodos[k].queue_free()
	_nodos.clear()
	_zona = {}

static func estrellas(id: String) -> int:
	return int(Partida.retos.get(id, [0, 0])[1])

static func marca(id: String) -> float:
	return float(Partida.retos.get(id, [0, 0])[0])

# Retos de un cuadro: uno de velocidad, uno de derrape y uno de salto si hay sitio.
func cuadro(c: Vector2i) -> Array:
	if _cuadros.has(c):
		return _cuadros[c]
	var r := []
	var l := []
	for x in range(c.x * 10, c.x * 10 + 10):
		for z in range(c.y * 10, c.y * 10 + 10):
			for k in grafo._cuadros.get(Vector2i(x, z), PackedInt32Array()):
				l.append(k)
	l.sort_custom(func(a, b): return hash(grafo.nodos[grafo.a[a]].round()) < hash(grafo.nodos[grafo.a[b]].round()))
	var h := absi(hash(c * 7 + Vector2i(3, 5)))
	for k: int in l:
		var tipo := ""
		var cl := grafo.clase[k]
		var largo := grafo.largo(k * 2)
		if not r.any(func(q): return q["tipo"] == "radar") and h % 3 != 0 and cl <= 4 and largo > 32.0 and grafo.limite[k] >= 40:
			tipo = "radar"
		elif not r.any(func(q): return q["tipo"] == "derrape") and h % 5 < 2 and cl >= 3 and cl <= 5 and grafo.ancho[k] > 5.5 and largo > 24.0:
			tipo = "derrape"
		elif not r.any(func(q): return q["tipo"] == "salto") and h % 2 == 0 and (cl == 6 or cl == 8) and largo > 48.0:
			tipo = "salto"
		if tipo == "":
			continue
		var q := _hacer(tipo, k)
		if not q.is_empty() and r.all(func(o): return (o["p"] as Vector3).distance_to(q["p"]) > 130.0):
			r.append(q)
		if r.size() >= 3:
			break
	_cuadros[c] = r
	return r

func _hacer(tipo: String, k: int) -> Dictionary:
	var via := k * 2
	var g := grafo.direccion(via)
	var u := grafo.nodos[grafo.a[k]]
	var v := grafo.nodos[grafo.b[k]]
	var id := "%s_%d_%d" % [tipo, roundi((u.x + v.x) / 2.0), roundi((u.z + v.z) / 2.0)]
	var q := {"id": id, "tipo": tipo, "g": g, "ancho": grafo.ancho[k], "calle": grafo.nombres[grafo.nombre[k]]}
	match tipo:
		"radar":
			q["p"] = u.lerp(v, 0.5)
			var lim := float(grafo.limite[k])
			q["metas"] = [minf(lim * 1.5, 150.0), minf(lim * 2.0, 195.0), minf(lim * 2.6, 235.0)]
		"derrape":
			# hacia delante por la calle más recta, hasta unos 260 m
			var l := PackedVector3Array([u])
			var n := 0.0
			var w := via
			for paso in 14:
				l.push_back(grafo.nodos[grafo.extremo(w, true)])
				n += grafo.largo(w)
				if n > 260.0:
					break
				var mejor := -1
				var nota := 0.2
				for s in grafo.salidas[grafo.extremo(w, true)]:
					if s >> 1 != w >> 1 and grafo.clase[s >> 1] < 6 and grafo.direccion(s).dot(grafo.direccion(w)) > nota:
						nota = grafo.direccion(s).dot(grafo.direccion(w))
						mejor = s
				if mejor < 0:
					break
				w = mejor
			if n < 150.0:
				return {}
			q["p"] = u
			q["linea"] = l
			q["largo"] = n
			q["metas"] = [n * 0.12, n * 0.28, n * 0.48]
		"salto":
			if absf(u.y - v.y) > largo_plano(u, v) * 0.05:
				return {}
			q["p"] = u.lerp(v, 0.22)
			q["metas"] = [10.0, 18.0, 28.0]
	return q

static func largo_plano(u: Vector3, v: Vector3) -> float:
	return Vector2(u.x - v.x, u.z - v.z).length()

func cerca(p: Vector3, radio: float) -> Array:
	var r := []
	for x in range(floori((p.x - radio) / L), floori((p.x + radio) / L) + 1):
		for z in range(floori((p.z - radio) / L), floori((p.z + radio) / L) + 1):
			for q in cuadro(Vector2i(x, z)):
				if Vector2(q["p"].x - p.x, q["p"].z - p.z).length() < radio:
					r.append(q)
	return r

func _physics_process(dt: float) -> void:
	if mundo == null:
		return
	texto = ""
	var yo := mundo.a_absoluta(coche.global_position)
	_t -= dt
	if _t <= 0.0:
		_t = 0.5
		var l := cerca(yo, VISTA) if activos else []
		var ids := {}
		for q in l:
			ids[q["id"]] = true
			if not _nodos.has(q["id"]) and mundo.lista(q["p"]) and not is_nan(mundo.altura(q["p"])):
				_nodos[q["id"]] = _montar(q)
		for k in _nodos.keys():
			if not ids.has(k):
				_nodos[k].queue_free()
				_nodos.erase(k)
				_antes.erase(k)
	if not activos:
		return
	for id in _nodos:
		var q: Dictionary = _nodos[id].get_meta("reto")
		var d := yo - (q["p"] as Vector3)
		if absf(d.y) > 4.0 or d.length() > 90.0:
			continue
		var s := d.dot(q["g"])
		var w := absf(d.dot(Vector3(-q["g"].z, 0, q["g"].x)))
		if q["tipo"] == "radar":
			var lado := signf(s)
			if _antes.has(id) and _antes[id] != lado and w < q["ancho"] / 2.0 + 1.5 and absf(s) < 6.0:
				_apuntar(q, absf(coche.vel) * 3.6)
			_antes[id] = lado
		elif q["tipo"] == "derrape" and _zona.is_empty():
			var lado := signf(s)
			if _antes.has(id) and _antes[id] < 0.0 and lado > 0.0 and w < q["ancho"] / 2.0 + 1.5 and absf(s) < 6.0:
				_zona = {"q": q, "m": 0.0, "fuera": 0.0}
			_antes[id] = lado
	_derrapar(yo, dt)
	_saltar(yo, dt)

func _derrapar(yo: Vector3, dt: float) -> void:
	if _zona.is_empty():
		return
	var q: Dictionary = _zona["q"]
	var l: PackedVector3Array = q["linea"]
	var d := INF
	for k in l.size() - 1:
		d = minf(d, Geometry3D.get_closest_point_to_segment(yo, l[k], l[k + 1]).distance_to(yo))
	if coche.derrapando:
		_zona["m"] += coche.v.length() * dt
	_zona["fuera"] = _zona["fuera"] + dt if d > q["ancho"] + 4.0 or coche.v.length() < 2.0 else 0.0
	texto = "Derrape  %d m" % int(_zona["m"])
	if yo.distance_to(l[-1]) < q["ancho"] * 0.8 + 3.0 or _zona["fuera"] > 2.5:
		var m: float = _zona["m"]
		_zona = {}
		if m > 3.0:
			_apuntar(q, m)

# El vuelo cuenta desde que las ruedas dejan una rampa hasta que tocan el suelo.
func _saltar(yo: Vector3, dt: float) -> void:
	if _vuelo.is_empty():
		for id in _nodos:
			var q: Dictionary = _nodos[id].get_meta("reto")
			if q["tipo"] == "salto" and not coche.en_suelo and coche.v.length() > 6.0 and yo.distance_to(q["p"]) < 9.0:
				_vuelo = {"q": q, "p": yo, "t": 0.0}
		return
	_vuelo["t"] += dt
	var m := Vector2(yo.x - _vuelo["p"].x, yo.z - _vuelo["p"].z).length()
	texto = "Salto  %d m" % int(m)
	if coche.en_suelo and _vuelo["t"] > 0.15 or _vuelo["t"] > 5.0:
		var q: Dictionary = _vuelo["q"]
		_vuelo = {}
		if m > 4.0:
			_apuntar(q, m)

func _apuntar(q: Dictionary, x: float) -> void:
	var e := 0
	for m in q["metas"]:
		e += int(x >= m)
	var antes := estrellas(q["id"])
	var mejor := marca(q["id"])
	var n := maxi(0, e - antes)
	if x > mejor:
		Partida.retos[q["id"]] = [snappedf(x, 0.1), maxi(e, antes)]
	if n > 0:
		Partida.ganar(PREMIO * n, "Reto", 8 * n)
	var u := " km/h" if q["tipo"] == "radar" else " m"
	logrado.emit(q["tipo"], "%s  %d%s%s" % [TITULO[q["tipo"]].capitalize(), int(x), u, "  ¡récord!" if x > mejor and mejor > 0.0 else ""], e, n)
	if _nodos.has(q["id"]):
		_rotular(_nodos[q["id"]], q)

func total() -> Array:
	var n := 0
	for k in Partida.retos:
		n += int(Partida.retos[k][1])
	return [Partida.retos.size(), n]

func _rotular(n: Node3D, q: Dictionary) -> void:
	var e := n.get_node("rotulo") as Label3D
	var u := " km/h" if q["tipo"] == "radar" else " m"
	var s := estrellas(q["id"])
	e.text = "%s\n%s\n%s" % [TITULO[q["tipo"]], "★".repeat(s) + "☆".repeat(3 - s), ("Tu marca: %d%s" % [int(marca(q["id"])), u]) if marca(q["id"]) > 0.0 else "Siguiente ★  %d%s" % [int(q["metas"][mini(s, 2)]), u]]

func _montar(q: Dictionary) -> Node3D:
	var n := Node3D.new()
	n.set_meta("reto", q)
	var p: Vector3 = q["p"]
	p.y = mundo.altura(p) if absf(mundo.altura(p) - p.y) < 1.5 else p.y
	n.position = mundo.a_local(p)
	n.rotation.y = atan2(q["g"].x, q["g"].z)
	add_child(n)
	var c: Color = COLOR[q["tipo"]]
	var w: float = q["ancho"]
	var e := Label3D.new()
	e.name = "rotulo"
	e.font_size = 72
	e.outline_size = 18
	e.pixel_size = 0.008
	e.modulate = c.lightened(0.45)
	e.billboard = BaseMaterial3D.BILLBOARD_FIXED_Y
	e.position = Vector3(0, 5.4, 0)
	e.visibility_range_begin = 16.0      # encima del coche taparía la pantalla
	e.visibility_range_end = 170.0
	n.add_child(e)
	_rotular(n, q)
	if q["tipo"] == "salto":
		_poner_rampa(n, minf(w - 0.4, 3.6))
	else:
		for l: float in [-1.0, 1.0]:
			var m := MeshInstance3D.new()
			m.mesh = Materiales.malla_de("res://assets/3d/pilona.glb")
			m.material_override = _mat(c)
			m.position.x = l * (w / 2.0 + 0.35)
			n.add_child(m)
		var s := PlaneMesh.new()
		s.size = Vector2(w, 1.6)
		var mi := MeshInstance3D.new()
		mi.mesh = s
		mi.position.y = 0.08
		mi.material_override = Materiales.crear("marca_suelo", {"color": c})
		n.add_child(mi)
	for x in n.get_children():
		if x is GeometryInstance3D:
			x.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			if x.visibility_range_end == 0.0:
				x.visibility_range_end = 260.0
		x.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	return n

static var _mats := {}
static func _mat(c: Color) -> StandardMaterial3D:
	if not _mats.has(c):
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color = c
		_mats[c] = m
	return _mats[c]

# Cuña de 8 m con salida a 1,35 m, pintada a franjas.
func _poner_rampa(n: Node3D, ancho: float) -> void:
	var largo := 8.0
	var alto := 1.35
	var perfil := func(t: float) -> float: return alto * (0.35 * t + 0.65 * t * t)
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var caras := PackedVector3Array()
	var w := ancho / 2.0
	for k in 8:
		var a := k / 8.0
		var b := (k + 1) / 8.0
		var p := [Vector3(-w, perfil.call(a) - 0.05, a * largo - largo / 2), Vector3(w, perfil.call(a) - 0.05, a * largo - largo / 2), Vector3(w, perfil.call(b) - 0.05, b * largo - largo / 2), Vector3(-w, perfil.call(b) - 0.05, b * largo - largo / 2)]
		var nn: Vector3 = ((p[3] as Vector3) - p[0]).cross((p[1] as Vector3) - p[0]).normalized()
		for i in [0, 3, 2, 0, 2, 1]:
			s.set_normal(nn)
			s.set_color(Color(0.62, 0.42, 0.05) if k % 2 == 0 else Color(0.06, 0.06, 0.065))
			s.add_vertex(p[i])
			caras.push_back(p[i])
		for l in [[0, 3, Vector3.LEFT], [1, 2, Vector3.RIGHT]]:
			var u: Vector3 = p[l[0]]
			var v: Vector3 = p[l[1]]
			for i: Vector3 in [u, v, Vector3(v.x, -0.6, v.z), u, Vector3(v.x, -0.6, v.z), Vector3(u.x, -0.6, u.z)]:
				s.set_normal(l[2])
				s.set_color(Color(0.20, 0.20, 0.21))
				s.add_vertex(i)
	for i: Vector3 in [Vector3(-w, alto - 0.05, largo / 2), Vector3(-w, -0.6, largo / 2), Vector3(w, -0.6, largo / 2), Vector3(-w, alto - 0.05, largo / 2), Vector3(w, -0.6, largo / 2), Vector3(w, alto - 0.05, largo / 2)]:
		s.set_normal(Vector3.BACK)
		s.set_color(Color(0.16, 0.16, 0.17))
		s.add_vertex(i)
	var mi := MeshInstance3D.new()
	mi.mesh = s.commit()
	mi.material_override = Materiales.props()
	(mi.material_override as ShaderMaterial).render_priority = 0
	n.add_child(mi)
	var f := ConcavePolygonShape3D.new()
	f.backface_collision = true
	f.set_faces(caras)
	var c := CollisionShape3D.new()
	c.shape = f
	var b := StaticBody3D.new()
	b.collision_layer = 1
	b.collision_mask = 0
	b.add_child(c)
	n.add_child(b)
