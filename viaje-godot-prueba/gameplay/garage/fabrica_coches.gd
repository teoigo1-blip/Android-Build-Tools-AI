class_name FabricaCoches
extends RefCounted
# Canal único para cualquier .glb (propio, CC0 o importado). Devuelve un Node3D normalizado con la misma estructura:
#   piezas:  {rol: [[MeshInstance3D, superficie], ...]}   roles: body glass wheel tyre rim caliper trim carbon chrome head tail plate
#   ruedas:  [FL, FR, RL, RR] (pivotes) · anclas: {Exhaust_L, Exhaust_R, Neon_Anchor, Spoiler_Socket, Headlight_L/R, Taillight_L/R}
# El papel de cada malla se decide por su nombre de nodo y, si no basta, por el de su material.
const LARGO_MIN := 2.6
const LARGO_MAX := 6.5

const PISTAS := [
	["neon", ["neon"]], ["trim", ["trim"]], ["caliper", ["caliper", "pinza"]],
	["tyre", ["tyre", "tire", "neumatico", "goma", "rubber"]], ["rim", ["rim", "llanta", "alloy", "spoke", "disc", "rotor"]],
	["wheel", ["wheel", "rueda"]],
	["tail", ["taillight", "tail_light", "tail", "rearlight", "rear_light", "brakelight", "piloto", "stoplight"]],
	["head", ["headlight", "head_light", "head", "frontlight", "faro", "drl", "xenon"]],
	["lens", ["lens"]], ["glass", ["glass", "window", "windshield", "windscreen", "cristal", "vidrio", "luna"]],
	["chrome", ["exhaust", "escape", "chrome", "cromo", "muffler"]], ["plate", ["plate", "matricula", "license"]],
	["trim", ["trim", "plastic", "negro", "black", "grill", "bumper_low", "interior", "seat", "under", "chassis"]],
	["body", ["body", "paint", "carroceria", "carpaint", "car_paint", "hood", "door", "fender", "bonnet", "roof", "pintura"]]]

static func rol(texto: String) -> String:
	if texto.to_lower() in ["carbon", "carbono"]:
		return "carbon"
	var t := texto.to_lower().replace("-", "_").replace(" ", "_").replace("detail", "").replace("primary", "")
	for p in PISTAS:
		for k in p[1]:
			if t.contains(k):
				return p[0]
	return ""

# `ruta` puede ser res:// (recurso importado), user:// o content:// (archivo del usuario).
static func abrir(ruta: String) -> Node3D:
	if ruta.begins_with("res://"):
		var r: Resource = load(ruta) if ResourceLoader.exists(ruta) else null
		return r.instantiate() if r is PackedScene else null
	var b := FileAccess.get_file_as_bytes(ruta)
	if b.size() < 20 or b.slice(0, 4).get_string_from_ascii() != "glTF":
		return null
	var doc := GLTFDocument.new()
	var est := GLTFState.new()
	if doc.append_from_buffer(b, "", est) != OK:
		return null
	return doc.generate_scene(est) as Node3D

static func mallas(n: Node) -> Array:
	var l := n.find_children("*", "MeshInstance3D", true, false)
	if n is MeshInstance3D:
		l.append(n)
	return l

static func _relativa(n: Node3D, raiz: Node3D) -> Transform3D:
	var t := Transform3D()
	var x: Node = n
	while x != null and x != raiz:
		if x is Node3D:
			t = (x as Node3D).transform * t
		x = x.get_parent()
	return t

static func _caja(l: Array, raiz: Node3D) -> AABB:
	var c := AABB()
	var primera := true
	for m: MeshInstance3D in l:
		if m.mesh == null:
			continue
		var b := _relativa(m, raiz) * m.mesh.get_aabb()
		c = b if primera else c.merge(b)
		primera = false
	return c

# Monta la ficha del catálogo. Devuelve {} si el archivo no sirve.
static func montar(ficha: Dictionary) -> Dictionary:
	var escena := abrir(ficha["modelo"])
	if escena == null:
		return {}
	var raiz := Node3D.new()
	raiz.name = "Coche"
	var ajuste := Node3D.new()
	raiz.add_child(ajuste)
	ajuste.add_child(escena)
	for q in escena.find_children("*", "AnimationPlayer", true, false) + escena.find_children("*", "Light3D", true, false) + escena.find_children("*", "Camera3D", true, false):
		q.queue_free()
	var todas := mallas(escena)
	if todas.is_empty():
		raiz.free()
		return {}
	# orientación y tamaño: solo se tocan si no vienen ya en metros con el morro a +Z
	var c := _caja(todas, raiz)
	if c.size.x > c.size.z * 1.15:
		ajuste.rotation.y = PI / 2
		c = _caja(todas, raiz)
	if ficha.get("girado", false):
		ajuste.rotation.y += PI
		c = _caja(todas, raiz)
	if c.size.z < LARGO_MIN or c.size.z > LARGO_MAX:
		ajuste.scale = Vector3.ONE * (4.4 / maxf(c.size.z, 0.001))
		c = _caja(todas, raiz)
	if ficha.has("escala"):
		var e: Array = ficha["escala"]
		ajuste.scale *= Vector3(e[0], e[1], e[2])
		c = _caja(todas, raiz)
	if absf(c.position.y) > 0.12 or absf(c.get_center().x) > 0.1 or absf(c.get_center().z) > 0.5:
		ajuste.position -= Vector3(c.get_center().x, c.position.y, c.get_center().z)
		c = _caja(todas, raiz)
	var piezas := {}
	var de_rueda := []
	for m: MeshInstance3D in todas:
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		m.layers = 1 | 2
		if m.mesh == null:
			continue
		var por_nombre := rol(m.name)
		if por_nombre == "" and m.get_parent() != null and m.get_parent() != ajuste:
			por_nombre = rol(m.get_parent().name)
		if por_nombre in ["wheel", "tyre", "rim"]:
			de_rueda.append(m)
		for s in m.mesh.get_surface_count():
			var mat := m.mesh.surface_get_material(s)
			var r := rol(mat.resource_name) if mat else ""
			# el material manda cuando es explícito; el nombre del nodo decide lo demás
			if r == "" or (por_nombre in ["glass", "tail", "head"] and r in ["body", "trim"]):
				r = por_nombre
			if r == "wheel":
				r = "tyre" if por_nombre == "" else "rim"
			if r == "" and mat is BaseMaterial3D and (mat as BaseMaterial3D).transparency != BaseMaterial3D.TRANSPARENCY_DISABLED:
				r = "glass"
			if r == "":
				r = "body" if m.mesh.get_aabb().size.length() > c.size.length() * 0.45 and not (mat is BaseMaterial3D and (mat as BaseMaterial3D).albedo_texture) else "resto"
			if not piezas.has(r):
				piezas[r] = []
			piezas[r].append([m, s])
	return {"raiz": raiz, "piezas": piezas, "ruedas": _ruedas(raiz, escena, de_rueda, c), "anclas": _anclas(raiz, escena, c), "caja": c}

# Devuelve cuatro pivotes centrados en cada rueda. Si la malla no trae el origen en su centro, se crea uno.
static func _ruedas(raiz: Node3D, escena: Node3D, sueltas: Array, c: AABB) -> Array:
	var sal := [null, null, null, null]
	var nombres := ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"]
	for k in 4:
		for n in escena.find_children("*", "Node3D", true, false):
			if n.name.to_lower().begins_with(nombres[k]) and n is MeshInstance3D:
				sal[k] = n
				break
	if not sal.has(null):
		# con el contrato completo basta con recolocar los pivotes bajo la raíz
		for k in 4:
			sal[k] = _pivote(raiz, [sal[k]])
		return sal
	# sin nombres estándar: agrupa las mallas de rueda por cuadrante
	var g := [[], [], [], []]
	for m: MeshInstance3D in sueltas:
		var b := _relativa(m, raiz) * m.mesh.get_aabb()
		if b.size.x > c.size.x * 0.6 or b.size.z > c.size.z * 0.5:
			return []             # las cuatro ruedas en una sola malla: se quedan fijas
		var p := b.get_center()
		g[(0 if p.z > c.get_center().z else 2) + (0 if p.x > c.get_center().x else 1)].append(m)
	for k in 4:
		if g[k].is_empty():
			return []
		sal[k] = _pivote(raiz, g[k])
	return sal

static func _pivote(raiz: Node3D, l: Array) -> Node3D:
	var b := _caja(l, raiz)
	var p := Node3D.new()
	p.position = b.get_center()
	p.set_meta("radio", b.size.y / 2.0)
	raiz.add_child(p)
	for m: Node3D in l:
		var t := _relativa(m, raiz)
		m.get_parent().remove_child(m)
		m.owner = null
		p.add_child(m)
		m.transform = Transform3D(Basis(), -p.position) * t
	return p

static func _anclas(raiz: Node3D, escena: Node3D, c: AABB) -> Dictionary:
	var a := c.position
	var b := c.end
	var x := c.size.x
	var defecto := {"Exhaust_L": Vector3(x * 0.26, a.y + 0.28, a.z), "Exhaust_R": Vector3(-x * 0.26, a.y + 0.28, a.z), "Neon_Anchor": Vector3(0, 0.12, c.get_center().z),
		"Spoiler_Socket": Vector3(0, a.y + c.size.y * 0.70, a.z + 0.12), "Headlight_L": Vector3(x * 0.33, c.size.y * 0.48, b.z), "Headlight_R": Vector3(-x * 0.33, c.size.y * 0.48, b.z),
		"Taillight_L": Vector3(x * 0.33, c.size.y * 0.62, a.z), "Taillight_R": Vector3(-x * 0.33, c.size.y * 0.62, a.z)}
	var sal := {}
	for n in defecto:
		var nodo := Node3D.new()
		nodo.name = n
		var hay := escena.find_child(n, true, false)
		nodo.position = _relativa(hay, raiz).origin if hay is Node3D else defecto[n]
		raiz.add_child(nodo)
		sal[n] = nodo
	return sal
