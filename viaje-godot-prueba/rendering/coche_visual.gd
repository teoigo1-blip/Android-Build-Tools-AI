class_name CocheVisual
extends Node3D
# Viste cualquier coche del catálogo: materiales PBR por papel, ruedas, luces, neón, alerón y llamas.
# No conoce modelos concretos: solo la estructura que devuelve FabricaCoches.
const CONTRATO := ["Body_Mesh", "Glass", "Trim_Mesh", "Headlight", "Taillight", "Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR",
	"Exhaust_L", "Exhaust_R", "Neon_Anchor", "Spoiler_Socket"]

var propio := true              # solo el del jugador escribe los parámetros globales (faros, neón) y lleva luz de relleno
var danio := 0.0
var motor: AudioStreamPlayer3D   # solo en los demás coches
var _golpes: Array = []
var coche: CocheArcade
var mundo: GestorCeldas
var chasis := Node3D.new()
var partes := {}
var ficha := {}
var _pintura: ShaderMaterial
var _llanta: ShaderMaterial
var _cristal: ShaderMaterial
var _negro: ShaderMaterial
var _carbono: ShaderMaterial
var _cromo: ShaderMaterial
var _goma: ShaderMaterial
var _pinza: ShaderMaterial
var _piloto := StandardMaterial3D.new()
var _faro := StandardMaterial3D.new()
var _placa := StandardMaterial3D.new()
var _neon_suelo: MeshInstance3D
var _neon_mat: ShaderMaterial
var _faros_suelo: MeshInstance3D
var _sombra: MeshInstance3D
var patrulla := false
var _llamas: Array[MeshInstance3D] = []
var _llama_mat: ShaderMaterial
var _aleron: Node3D
var _y_ruedas := PackedFloat32Array([0, 0, 0, 0])
var _radio := 0.335
var _rueda := 0.0
var _freno := 0.0
var _luz := 0.4
var _baja := 0.0
var _copias: Array[MeshInstance3D] = []
var _tubos: Node3D
var _rotulo: Label3D
var _giro_llanta := 0.0
var interior: Interior           # solo el del jugador

func preparar(c: CocheArcade, m: GestorCeldas) -> void:
	coche = c
	mundo = m
	add_child(chasis)
	var q := Materiales.cubo()
	_pintura = Materiales.crear("pintura", {"cubo": q, "vinilos": Materiales.tex("vinilos")})
	_llanta = Materiales.crear("pintura", {"cubo": q, "metal": 0.8, "rugoso": 0.25, "barniz": 0.6, "escamas": 0.0})
	_cristal = Materiales.crear("pintura", {"cubo": q, "color": Color(0.010, 0.014, 0.020), "metal": 0.0, "rugoso": 0.05, "escamas": 0.0, "barniz": 1.5})
	_negro = Materiales.crear("pintura", {"cubo": q, "color": Color(0.05, 0.05, 0.055), "metal": 0.0, "rugoso": 0.55, "barniz": 0.35, "escamas": 0.0})
	_carbono = Materiales.crear("pintura", {"cubo": q, "color": Color(0.075, 0.078, 0.085), "metal": 0.25, "rugoso": 0.3, "barniz": 0.8, "escamas": 0.0, "carbono": 0.45})
	_cromo = Materiales.crear("pintura", {"cubo": q, "color": Color(0.8, 0.82, 0.86), "metal": 1.0, "rugoso": 0.12, "barniz": 1.0, "escamas": 0.0})
	_goma = Materiales.crear("pintura", {"cubo": q, "color": Color(0.04, 0.04, 0.043), "metal": 0.0, "rugoso": 0.9, "barniz": 0.08, "escamas": 0.0})
	_pinza = Materiales.crear("pintura", {"cubo": q, "color": Color(0.85, 0.55, 0.05), "metal": 0.2, "rugoso": 0.35, "barniz": 0.6, "escamas": 0.0})
	_piloto.albedo_color = Color(0.25, 0.0, 0.0)
	_piloto.emission_enabled = true
	_piloto.emission = Color(1, 0.03, 0.015)
	_faro.emission_enabled = true
	_faro.emission = Color(0.86, 0.93, 1.0)
	_faro.emission_energy_multiplier = 4.0
	_placa.albedo_color = Color(0.7, 0.7, 0.68)
	_sombra = _plano(Vector2.ONE, Materiales.mancha(Color(0, 0, 0, 0.92), Materiales.radial(1.0, 0.85), false), Vector3(0, 0.030, 0))
	_faros_suelo = _plano(Vector2(7.0, 17.0), Materiales.mancha(Color(0.95, 0.97, 1.0, 0.13), Materiales.radial(0.9, 0.35), true), Vector3(0, 0.045, 9.6))
	_neon_mat = Materiales.crear("neon")
	_neon_suelo = _plano(Vector2.ONE, _neon_mat, Vector3(0, 0.052, 0))
	_llama_mat = Materiales.crear("llama")
	if not propio:
		return
	# una sola luz de relleno, exclusiva del coche (capa 2)
	var o := OmniLight3D.new()
	o.position = Vector3(1.8, 3.0, -3.4)
	o.light_color = Color(0.72, 0.76, 1.0)
	o.light_energy = 3.0
	o.omni_range = 8.0
	o.light_cull_mask = 2
	add_child(o)

func _plano(tam: Vector2, mat: Material, donde: Vector3) -> MeshInstance3D:
	var p := PlaneMesh.new()
	p.size = tam
	var mi := MeshInstance3D.new()
	mi.mesh = p
	mi.material_override = mat
	mi.position = donde
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi

# Cambia de coche. Devuelve false (y conserva el actual) si el modelo no se puede montar.
func poner(f: Dictionary) -> bool:
	var p := FabricaCoches.montar(f)
	if p.is_empty():
		return false
	if partes.has("raiz"):
		partes["raiz"].queue_free()
	_llamas.clear()
	_aleron = null
	_tubos = null
	_rotulo = null
	partes = p
	ficha = f
	chasis.add_child(p["raiz"])
	_copias = Sombras.de_coche(p["raiz"], 0.55)
	var por := {"body": _pintura, "glass": _cristal, "lens": _cristal, "trim": _negro, "carbon": _carbono, "chrome": _cromo, "rim": _llanta, "tyre": _goma, "caliper": _pinza, "tail": _piloto, "head": _faro, "plate": _placa}
	for r in p["piezas"]:
		if por.has(r):
			for x in p["piezas"][r]:
				(x[0] as MeshInstance3D).set_surface_override_material(x[1], por[r])
	var c: AABB = p["caja"]
	(_sombra.mesh as PlaneMesh).size = Vector2(c.size.x * 1.5, c.size.z * 1.3)
	(_neon_suelo.mesh as PlaneMesh).size = Vector2(c.size.x + 1.35, c.size.z + 1.35)
	_neon_mat.set_shader_parameter("tam", Vector2(c.size.x + 1.35, c.size.z + 1.35))
	_faros_suelo.position.z = c.end.z + 7.4
	if propio and interior == null:
		interior = Interior.new()
		interior.visible = false
		chasis.add_child(interior)
	if interior:
		interior.montar(coche, c, _negro, _carbono, _pintura, ficha)
		por_dentro(interior.visible)
	_radio = 0.335
	if p["ruedas"].size() == 4:
		var w: Array = p["ruedas"]
		_radio = w[0].get_meta("radio")
		for k in 4:
			_y_ruedas[k] = w[k].position.y
		coche.poner_ruedas([w[0].position, w[1].position, w[2].position, w[3].position])
	for n in ["Exhaust_L", "Exhaust_R"]:
		for g in [0.0, PI / 2]:
			var q := QuadMesh.new()
			q.size = Vector2(0.40, 0.85)
			var mi := MeshInstance3D.new()
			mi.mesh = q
			mi.material_override = _llama_mat
			mi.transform = Transform3D(Basis(Vector3.FORWARD, g) * Basis(Vector3.RIGHT, -PI / 2), Vector3(0, 0, -0.45))
			mi.visible = false
			p["anclas"][n].add_child(mi)
			_llamas.append(mi)
	return true

# Vista interior: se enseña el habitáculo y se esconde la carrocería.
func por_dentro(si: bool) -> void:
	interior.visible = si
	partes["raiz"].visible = not si

const MAX_GOLPES := 8
# Abolla la chapa alrededor de un punto (coordenadas del mundo). El golpe más flojo deja sitio al nuevo.
func abollar(punto: Vector3, fuerza: float) -> void:
	if partes.is_empty() or fuerza < 5.0:
		return
	var c: AABB = partes["caja"]
	var l := to_local(punto)
	l = Vector3(clampf(l.x, c.position.x, c.end.x), clampf(l.y, 0.45, 0.85), clampf(l.z, c.position.z, c.end.z))
	var h := clampf(fuerza / 110.0, 0.04, 0.17)
	danio = minf(1.0, danio + fuerza / 160.0)
	for k in _golpes.size():
		if (_golpes[k] as Vector4).distance_to(Vector4(l.x, l.y, l.z, (_golpes[k] as Vector4).w)) < 0.45:
			_golpes[k].w = minf(0.24, _golpes[k].w + h * 0.5)
			_pasar_golpes()
			return
	if _golpes.size() >= MAX_GOLPES:
		_golpes.sort_custom(func(a, b): return a.w > b.w)
		_golpes.pop_back()
	_golpes.append(Vector4(l.x, l.y, l.z, h))
	_pasar_golpes()

func reparar() -> void:
	_golpes = []
	danio = 0.0
	_pasar_golpes()

func _pasar_golpes() -> void:
	var a := PackedVector4Array()
	for g in _golpes:
		a.push_back(g)
	while a.size() < MAX_GOLPES:
		a.push_back(Vector4.ZERO)
	for m in [_pintura, _cristal, _negro, _carbono, _cromo]:
		m.set_shader_parameter("golpes", a)
		m.set_shader_parameter("n_golpes", _golpes.size())

func poner_librea(n: String) -> void:
	patrulla = true
	_pintura.set_shader_parameter("librea", Materiales.tex(n))
	_pintura.set_shader_parameter("con_librea", true)

func aplicar(t: Dictionary) -> void:
	if partes.is_empty():
		return
	var solido: bool = t["acabado"] == "solido"
	_pintura.set_shader_parameter("color", Color(t["pintura"]))
	_pintura.set_shader_parameter("color2", Color(t["vinilo_color"]))
	_pintura.set_shader_parameter("vinilo", int(t["vinilo"]))
	_pintura.set_shader_parameter("metal", 0.0 if solido else 0.55)
	_pintura.set_shader_parameter("escamas", 0.0 if solido else 1.0)
	_llanta.set_shader_parameter("color", Color(t["llantas"]))
	var c2 := Color(t["vinilo_color"])
	var c3: Color = Color(t["vinilo_color2"]) if t["vinilo_color2"] != "" else (c2.lightened(0.45) if c2.get_luminance() < 0.5 else c2.darkened(0.45))
	_pintura.set_shader_parameter("color3", c3)
	_pinza.set_shader_parameter("color", Color(t["pinzas"]) if t["pinzas"] != "" else Color(0.85, 0.55, 0.05))
	_faro.emission = Color(t["faros"]) if t["faros"] != "" else Color(0.86, 0.93, 1.0)
	_faro.albedo_color = _faro.emission
	var hay: bool = t["neon"] != ""
	_neon_suelo.visible = hay
	var nc := Color(t["neon"]).srgb_to_linear() if hay else Color.BLACK
	if propio:
		RenderingServer.global_shader_parameter_set("neon_color", Vector3(nc.r, nc.g, nc.b))
	if hay:
		_neon_mat.set_shader_parameter("color", Color(t["neon"]))
	_detalles(t)
	if _aleron:
		_aleron.queue_free()
		_aleron = null
	if t["aleron"] != "":
		_aleron = load("res://assets/cars/aleron_%s.glb" % t["aleron"]).instantiate()
		partes["anclas"]["Spoiler_Socket"].add_child(_aleron)
		for m: MeshInstance3D in FabricaCoches.mallas(_aleron):
			m.layers = 1 | 2
			m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			for s in m.mesh.get_surface_count():
				var r := FabricaCoches.rol(m.mesh.surface_get_material(s).resource_name)
				m.set_surface_override_material(s, _pintura if r == "body" else (_carbono if r == "carbon" else _negro))

const LUNAS := {"": Color(0.010, 0.014, 0.020), "espejo": Color(0.30, 0.33, 0.37), "azul": Color(0.006, 0.040, 0.13), "ambar": Color(0.15, 0.065, 0.008), "violeta": Color(0.060, 0.010, 0.11)}
# Suspensión, escapes, lunas y matrícula.
func _detalles(t: Dictionary) -> void:
	_baja = [0.0, 0.025, 0.05, 0.075][t.get("altura", 0)]
	_cristal.set_shader_parameter("color", LUNAS.get(t.get("lunas", ""), LUNAS[""]))
	_cristal.set_shader_parameter("metal", 0.7 if t.get("lunas", "") == "espejo" else 0.0)
	if _tubos:
		_tubos.queue_free()
		_tubos = null
	var e: int = t.get("escape", 0)
	if e > 0:
		_tubos = Node3D.new()
		partes["raiz"].add_child(_tubos)
		var l: Vector3 = partes["anclas"]["Exhaust_L"].position
		var r: Vector3 = partes["anclas"]["Exhaust_R"].position
		var donde := []
		match e:
			1:
				for o: Vector3 in [l, r]:
					donde.append([o + Vector3(0.062, 0, 0), 0.052])
					donde.append([o + Vector3(-0.062, 0, 0), 0.052])
			2:
				for x: float in [-0.075, 0.075]:
					donde.append([Vector3(x, l.y + 0.02, minf(l.z, r.z)), 0.066])
			3:
				for o: Vector3 in [l, r]:
					donde.append([o, 0.092])
		for d in donde:
			for q in [[1.0, 0.24, _cromo, 0.0], [0.80, 0.02, _negro, -0.122]]:
				var c := CylinderMesh.new()
				c.top_radius = d[1] * q[0]
				c.bottom_radius = d[1] * q[0]
				c.height = q[1]
				c.radial_segments = 14
				c.rings = 1
				var mi := MeshInstance3D.new()
				mi.mesh = c
				mi.material_override = q[2]
				mi.layers = 1 | 2
				mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				mi.transform = Transform3D(Basis(Vector3.RIGHT, PI / 2), (d[0] as Vector3) + Vector3(0, 0, 0.02 + q[3]))
				_tubos.add_child(mi)
	if not propio or not partes["piezas"].has("plate"):
		return
	if _rotulo == null:
		# la trasera: el extremo de atrás de las placas del modelo
		var b := AABB()
		var hay := false
		for x in partes["piezas"]["plate"]:
			var m: MeshInstance3D = x[0]
			var v: PackedVector3Array = m.mesh.surface_get_arrays(x[1])[Mesh.ARRAY_VERTEX]
			var tr := FabricaCoches._relativa(m, partes["raiz"])
			for p in v:
				var w := tr * p
				if w.z < 0.0:
					b = b.expand(w) if hay else AABB(w, Vector3.ZERO)
					hay = true
		if not hay:
			return
		_rotulo = Label3D.new()
		_rotulo.font_size = 64
		_rotulo.outline_size = 0
		_rotulo.modulate = Color(0.03, 0.03, 0.04)
		_rotulo.double_sided = false
		_rotulo.position = Vector3(b.get_center().x, b.get_center().y, b.position.z - 0.006)
		_rotulo.rotation.y = PI
		_rotulo.set_meta("ancho", maxf(b.size.x, 0.25))
		partes["raiz"].add_child(_rotulo)
	var h := absi(hash(ficha.get("id", "")))
	var txt: String = t.get("matricula", "")
	_rotulo.text = txt if txt != "" else "%04d %s%s%s" % [h % 10000, "BCDFGHJKLMNPRSTVWXYZ"[h / 7 % 20], "BCDFGHJKLMNPRSTVWXYZ"[h / 311 % 20], "BCDFGHJKLMNPRSTVWXYZ"[h / 9973 % 20]]
	_rotulo.pixel_size = minf(float(_rotulo.get_meta("ancho")) * 0.88 / ThemeDB.fallback_font.get_string_size(_rotulo.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 64).x, 0.0016)

func _physics_process(dt: float) -> void:
	if coche == null or partes.is_empty():
		return
	chasis.position.y = -_baja
	chasis.rotation = Vector3(coche.cabeceo, 0, coche.alabeo)
	var plano := Vector3(coche.cabeceo, 0, coche.alabeo) if absf(coche.cabeceo) + absf(coche.alabeo) > 0.05 else Vector3.ZERO
	var alza := maxf(maxf(coche.alturas[0], coche.alturas[1]), maxf(coche.alturas[2], coche.alturas[3]))
	alza = clampf(alza, 0.0, 0.12)
	for q in [_neon_suelo, _faros_suelo, _sombra]:
		q.rotation = plano
	_neon_suelo.position.y = 0.052 + alza
	_faros_suelo.position.y = 0.045 + alza
	var w: Array = partes["ruedas"]
	if w.size() == 4:
		_rueda = wrapf(_rueda + coche.vel / _radio * dt, -PI, PI)
		var giro := -coche.giro_suave * 0.52 + (atan2(coche.desliza, maxf(coche.vel, 1.0)) * -0.7 if coche.derrapando else 0.0)
		for k in 4:
			w[k].basis = (Basis(Vector3.UP, clampf(giro, -0.7, 0.7)) if k < 2 else Basis()) * Basis(Vector3.RIGHT, _rueda)
			w[k].position.y = _y_ruedas[k] + coche.alturas[k] * 0.6 + _baja
	var t := coche.global_transform
	Sombras.apoyar(_copias, t.origin, t.basis.y)
	if propio:
		RenderingServer.global_shader_parameter_set("faro_pos", t * Vector3(0, 0.8, 1.6))
		RenderingServer.global_shader_parameter_set("faro_dir", (t.basis * Basis(Vector3.RIGHT, coche.cabeceo) * Vector3(0, -0.085, 1.0)).normalized())
	if motor:
		motor.pitch_scale = clampf(coche.caja.rpm / 2800.0 if coche.is_physics_processing() else 0.6 + fposmod(absf(coche.vel), 14.0) / 11.0, 0.4, 2.4)
	var frena := (coche.in_freno > 0.1 and coche.vel > 0.5) or coche.vel > coche.tope_giro + 0.6
	_freno = move_toward(_freno, 1.0 if frena else 0.0, dt * 9.0)
	_piloto.emission_energy_multiplier = lerpf(1.3, 6.5, _freno)
	for l in _llamas:
		l.visible = coche.con_nitro and not patrulla
	var a := mundo.a_absoluta(coche.global_position)
	_luz = lerpf(_luz, mundo.luz(a), 1.0 - exp(-8.0 * dt))
	for m in [_pintura, _llanta, _negro, _carbono]:
		m.set_shader_parameter("luz_calle", _luz)
