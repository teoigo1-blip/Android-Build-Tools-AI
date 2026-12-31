class_name CocheVisual
extends Node3D
# Monta el .glb según el contrato de nodos y le pone materiales, ruedas, luces, neón y llamas.
const CONTRATO := ["Body_Mesh", "Glass_Mesh", "Trim_Mesh", "Lights_Mesh", "Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR",
	"Exhaust_L", "Exhaust_R", "Headlight_L", "Headlight_R", "Taillight_L", "Taillight_R", "Neon_Anchor", "Spoiler_Socket"]

var coche: CocheArcade
var mundo: GestorCeldas
var chasis := Node3D.new()
var modelo: Node3D
var nodos := {}
var _pintura: ShaderMaterial
var _llanta: ShaderMaterial
var _piloto: StandardMaterial3D
var _cristal: ShaderMaterial
var _neon_suelo: MeshInstance3D
var _neon_mat: ShaderMaterial
var _llamas: Array[MeshInstance3D] = []
var _llama_mat: ShaderMaterial
var _rueda := 0.0
var _freno := 0.0
var _luz := 0.4
var _faros_suelo: MeshInstance3D

func montar(c: CocheArcade, m: GestorCeldas) -> void:
	coche = c
	mundo = m
	add_child(chasis)
	modelo = load("res://assets/3d/deportivo.glb").instantiate()
	chasis.add_child(modelo)
	for n in CONTRATO + ["Spoiler_Mesh", "Caliper_FL", "Caliper_FR", "Caliper_RL", "Caliper_RR"]:
		var x := modelo.find_child(n, true, false)
		if x:
			nodos[n] = x
		elif n in CONTRATO:
			push_error("Contrato del coche: falta el nodo " + n)
	var ent := Materiales.cubo()
	_pintura = Materiales.crear("pintura", {"cubo": ent})
	_llanta = Materiales.crear("pintura", {"cubo": ent, "color": Color(0.55, 0.57, 0.62), "metal": 0.8, "rugoso": 0.25, "barniz": 0.6, "escamas": 0.0})
	_cristal = Materiales.crear("pintura", {"cubo": ent, "color": Color(0.012, 0.016, 0.022), "metal": 0.0, "rugoso": 0.05, "escamas": 0.0, "barniz": 1.0})
	var negro := Materiales.crear("pintura", {"cubo": ent, "color": Color(0.012, 0.012, 0.014), "metal": 0.0, "rugoso": 0.55, "barniz": 0.35, "escamas": 0.0})
	var cromo := Materiales.crear("pintura", {"cubo": ent, "color": Color(0.8, 0.82, 0.86), "metal": 1.0, "rugoso": 0.12, "barniz": 1.0, "escamas": 0.0})
	_piloto = StandardMaterial3D.new()
	_piloto.albedo_color = Color(0.25, 0.0, 0.0)
	_piloto.emission_enabled = true
	_piloto.emission = Color(1, 0.03, 0.015)
	var faro := StandardMaterial3D.new()
	faro.emission_enabled = true
	faro.emission = Color(0.86, 0.93, 1.0)
	faro.emission_energy_multiplier = 5.0
	var por := {"paint": _pintura, "glass": _cristal, "lens": _cristal, "trim": negro, "chrome": cromo, "rim": _llanta, "tail": _piloto, "head": faro}
	for mi: MeshInstance3D in modelo.find_children("*", "MeshInstance3D", true, false):
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.layers = 1 | 2
		for s in mi.mesh.get_surface_count():
			var n := mi.mesh.surface_get_material(s).resource_name
			if por.has(n):
				mi.set_surface_override_material(s, por[n])
	# sombra de contacto, luz de faros en el suelo y neón, siempre bajo el chasis
	_plano(Vector2(2.9, 5.9), Materiales.mancha(Color(0, 0, 0, 0.92), Materiales.radial(1.0, 0.85), false), Vector3(0, 0.030, 0))
	_faros_suelo = _plano(Vector2(7.0, 17.0), Materiales.mancha(Color(0.95, 0.97, 1.0, 0.20), Materiales.radial(0.9, 0.35), true), Vector3(0, 0.045, 9.6))
	_neon_mat = Materiales.crear("neon")
	_neon_suelo = _plano(Vector2(3.3, 5.9), _neon_mat, Vector3(0, 0.052, 0))
	# relleno que solo ilumina el coche (capa 2)
	for d in [[Vector3(2.4, 3.2, -3.4), Color(0.55, 0.68, 1.0), 2.6], [Vector3(-2.6, 2.6, 1.6), Color(1.0, 0.74, 0.48), 2.2]]:
		var o := OmniLight3D.new()
		o.position = d[0]
		o.light_color = d[1]
		o.light_energy = d[2]
		o.omni_range = 7.5
		o.light_cull_mask = 2
		add_child(o)
	_llama_mat = Materiales.crear("llama")
	for n in ["Exhaust_L", "Exhaust_R"]:
		for g in [0.0, PI / 2]:
			var q := QuadMesh.new()
			q.size = Vector2(0.40, 0.85)
			var mi := MeshInstance3D.new()
			mi.mesh = q
			mi.material_override = _llama_mat
			# el quad crece hacia atrás desde la boca del escape
			mi.transform = Transform3D(Basis(Vector3.FORWARD, g) * Basis(Vector3.RIGHT, -PI / 2), Vector3(0, 0, -0.45))
			mi.visible = false
			nodos[n].add_child(mi)
			_llamas.append(mi)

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

func aplicar(t: Dictionary) -> void:
	_pintura.set_shader_parameter("color", Color(t["pintura"]))
	_pintura.set_shader_parameter("metal", 0.0 if t.get("acabado", "metalizado") == "solido" else 0.55)
	_pintura.set_shader_parameter("escamas", 0.0 if t.get("acabado", "metalizado") == "solido" else 1.0)
	_llanta.set_shader_parameter("color", Color(t["llantas"]))
	var hay: bool = t["neon"] != ""
	_neon_suelo.visible = hay
	var nc := Color(t["neon"]).srgb_to_linear() if hay else Color.BLACK
	RenderingServer.global_shader_parameter_set("neon_color", Vector3(nc.r, nc.g, nc.b))
	if hay:
		_neon_mat.set_shader_parameter("color", Color(t["neon"]))
	nodos["Spoiler_Mesh"].visible = t["aleron"]

func _physics_process(dt: float) -> void:
	if coche == null:
		return
	chasis.rotation = Vector3(coche.cabeceo, 0, coche.alabeo)
	var plano := Vector3(coche.cabeceo, 0, coche.alabeo) if absf(coche.cabeceo) > 0.045 else Vector3.ZERO
	_neon_suelo.rotation = plano
	_faros_suelo.rotation = plano
	# al subir un bordillo el neón y la luz se apoyan en la rueda más alta
	var alza := maxf(maxf(coche.alturas[0], coche.alturas[1]), maxf(coche.alturas[2], coche.alturas[3]))
	_neon_suelo.position.y = 0.052 + maxf(alza, 0.0)
	_faros_suelo.position.y = 0.045 + maxf(alza, 0.0)
	_rueda = wrapf(_rueda + coche.vel / 0.335 * dt, -PI, PI)
	var giro := -coche.giro_suave * 0.52 + (atan2(coche.desliza, maxf(coche.vel, 1.0)) * -0.7 if coche.derrapando else 0.0)
	var k := 0
	for n in ["FL", "FR", "RL", "RR"]:
		var r: Node3D = nodos["Wheel_" + n]
		var y := Basis(Vector3.UP, clampf(giro, -0.7, 0.7)) if k < 2 else Basis()
		r.basis = y * Basis(Vector3.RIGHT, _rueda)
		r.position.y = 0.335 + coche.alturas[k] * 0.6
		if nodos.has("Caliper_" + n):
			nodos["Caliper_" + n].basis = y
			nodos["Caliper_" + n].position.y = r.position.y
		k += 1
	var t := coche.global_transform
	RenderingServer.global_shader_parameter_set("faro_pos", t * Vector3(0, 0.8, 1.6))
	RenderingServer.global_shader_parameter_set("faro_dir", (t.basis * Vector3(0, -0.085, 1.0)).normalized())
	var frena := coche.in_freno > 0.1 and coche.vel > 0.5
	_freno = move_toward(_freno, 1.0 if frena else 0.0, dt * 9.0)
	_piloto.emission_energy_multiplier = lerpf(1.5, 6.0, _freno)
	for l in _llamas:
		l.visible = coche.con_nitro
	# luz de farola recibida en este punto de la celda
	var a := mundo.a_absoluta(coche.global_position)
	var c := mundo.celda_de(a)
	if mundo.vivas.has(c):
		_luz = lerpf(_luz, ConstructorCelda.luz(mundo.vivas[c]["tex"], a.x - c.x * 200.0, a.z - c.y * 200.0), 1.0 - exp(-8.0 * dt))
		_pintura.set_shader_parameter("luz_calle", _luz)
