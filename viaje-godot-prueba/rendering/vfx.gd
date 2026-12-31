class_name Vfx
extends Node3D
# Humo, chispas y marcas de derrape con reservas fijas: no se crea ni destruye nada durante la carrera.
const N_HUMO := 72
const N_CHISPA := 64
const N_HUELLA := 420

var coche: CocheArcade
var _humo: MultiMeshInstance3D
var _chispa: MultiMeshInstance3D
var _huella: MultiMeshInstance3D
var _ih := 0
var _ic := 0
var _im := 0
var _t := 0.0
var _pendiente := 0.0
var _antes := [null, null]
var _rng := RandomNumberGenerator.new()

func preparar(c: CocheArcade) -> void:
	coche = c
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	_humo = _reserva(q, Materiales.crear("particula", {"humo": Materiales.tex("humo")}), N_HUMO)
	_chispa = _reserva(q, Materiales.crear("chispa"), N_CHISPA)
	var p := PlaneMesh.new()
	p.size = Vector2.ONE
	_huella = _reserva(p, Materiales.crear("huella"), N_HUELLA)
	Eventos.impacto.connect(_al_chocar)
	Eventos.origen_movido.connect(func(d): 
		for m in [_humo, _chispa, _huella]:
			m.position += d
		_antes = [null, null])
	Eventos.reaparecido.connect(func(_m): _antes = [null, null])

func _reserva(malla: Mesh, mat: Material, n: int) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = malla
	mm.instance_count = n
	for k in n:
		mm.set_instance_transform(k, Transform3D(Basis(), Vector3(0, -50, 0)))
		mm.set_instance_custom_data(k, Color(-1000, 1, 1, 0))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.custom_aabb = AABB(Vector3(-4000, -60, -4000), Vector3(8000, 200, 8000))
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	add_child(mi)
	return mi

func _process(dt: float) -> void:
	_t += dt
	for m in [_humo, _chispa, _huella]:
		m.material_override.set_shader_parameter("ahora", _t)

func _physics_process(dt: float) -> void:
	if coche == null:
		return
	var b := Basis(Vector3.UP, coche.rumbo)
	var p := coche.global_position
	var marca := coche.en_suelo and ((coche.derrapando and absf(coche.desliza) > 1.6) or (coche.in_freno > 0.6 and coche.vel > 9.0 and not coche.derrapando))
	for k in 2:
		var r := p + b * (CocheArcade.RUEDAS[k + 2] as Vector3) + Vector3(0, 0.032, 0)
		if not marca:
			_antes[k] = null
			continue
		if _antes[k] == null:
			_antes[k] = r
		elif (_antes[k] as Vector3).distance_to(r) > 0.55:
			var u: Vector3 = _antes[k]
			var g := r - u
			var largo := g.length()
			var z := g / largo
			var x := Vector3.UP.cross(z).normalized()
			var t := Transform3D(Basis(x * 0.24, z.cross(x), z * (largo + 0.03)), (u + r) / 2 - _huella.position)
			_huella.multimesh.set_instance_transform(_im, t)
			_huella.multimesh.set_instance_custom_data(_im, Color(_t, 0.85 if coche.derrapando else 0.5, 0, 0))
			_im = (_im + 1) % N_HUELLA
			_antes[k] = r
	# humo según el ángulo de derrape
	var ang := clampf(absf(coche.desliza) / 5.5, 0, 1) if coche.derrapando and coche.en_suelo else 0.0
	_pendiente += ang * 38.0 * dt
	while _pendiente >= 1.0:
		_pendiente -= 1.0
		var k := _rng.randi() % 2
		var r := p + b * (CocheArcade.RUEDAS[k + 2] as Vector3) + Vector3(_rng.randf_range(-0.15, 0.15), 0.22, _rng.randf_range(-0.15, 0.15))
		var w := coche.v * 0.18 + Vector3(_rng.randf_range(-1, 1), _rng.randf_range(0.2, 0.9), _rng.randf_range(-1, 1))
		_soltar(_humo, _ih, r, w, 0.62 + 0.38 * ang, _rng.randf_range(0.9, 1.5), _rng.randf_range(0.7, 1.15))
		_ih = (_ih + 1) % N_HUMO

func _soltar(m: MultiMeshInstance3D, k: int, p: Vector3, w: Vector3, alfa: float, vida: float, tam: float) -> void:
	m.multimesh.set_instance_transform(k, Transform3D(Basis(w, Vector3(alfa, 0, 0), Vector3.ZERO), p - m.position))
	m.multimesh.set_instance_custom_data(k, Color(_t, vida, tam, _rng.randf() * TAU))

func _al_chocar(p: Vector3, n: Vector3, fuerza: float) -> void:
	for q in clampi(int(fuerza * 1.6), 4, 18):
		var w := coche.v * _rng.randf_range(0.3, 0.8) + n * _rng.randf_range(0.5, 3.5) + Vector3(_rng.randf_range(-2, 2), _rng.randf_range(0.5, 4.5), _rng.randf_range(-2, 2))
		_soltar(_chispa, _ic, p, w, 1.0, _rng.randf_range(0.25, 0.6), 1.0)
		_ic = (_ic + 1) % N_CHISPA
