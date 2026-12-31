class_name CamaraPersecucion
extends Camera3D
# Cámara de persecución: barre una esfera desde el coche hasta su sitio para no atravesar muros ni taludes.
const RADIO := 0.38
const DISTANCIA := 5.3
const ALTURA := 1.72

var coche: CocheArcade
var excluidos: Array[RID] = []
var _rumbo := 0.0
var _dist := DISTANCIA
var _y := 0.0
var _esfera := SphereShape3D.new()
var _barrido := PhysicsShapeQueryParameters3D.new()
var _rayo := PhysicsRayQueryParameters3D.new()
var _temblor := 0.0
var _inclina := 0.0

func preparar(c: CocheArcade) -> void:
	coche = c
	near = 0.16
	far = 16000.0
	fov = 62.0
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_esfera.radius = RADIO
	_barrido.shape = _esfera
	_barrido.collision_mask = 1 | 2
	_rayo.collision_mask = 1
	_rayo.hit_back_faces = true
	Eventos.impacto.connect(func(_p, _n, f): _temblor = maxf(_temblor, clampf(f / 14.0, 0.0, 1.0)))
	reiniciar()

func reiniciar() -> void:
	_rumbo = coche.rumbo
	_dist = DISTANCIA
	_y = coche.global_position.y
	_colocar(1.0)

func desplazar(d: Vector3) -> void:
	position += d

func _process(dt: float) -> void:
	if coche:
		_colocar(minf(dt, 0.05))

func _colocar(dt: float) -> void:
	var t := coche.get_global_transform_interpolated()
	var p := t.origin
	# en derrape la cámara mira más hacia donde va el coche que hacia donde apunta
	var quiero := coche.rumbo
	if coche.v.length() > 6.0 and not coche.marcha_atras:
		quiero = lerp_angle(coche.rumbo, atan2(coche.v.x, coche.v.z), 0.45)
	_rumbo = lerp_angle(_rumbo, quiero, 1.0 - exp(-6.5 * dt))
	_y = lerpf(_y, p.y, 1.0 - exp(-11.0 * dt))
	_y = clampf(_y, p.y - 0.5, p.y + 0.5)
	var f := Vector3(sin(_rumbo), 0, cos(_rumbo))
	var rap := clampf(coche.vel / 60.0, 0, 1)
	var largo := DISTANCIA + 0.7 * rap + (0.5 if coche.con_nitro else 0.0)
	var alto := ALTURA + 0.12 * rap
	# origen del barrido: dentro del coche, por encima del techo
	var ini := Vector3(p.x, _y + 1.55, p.z)
	var fin := Vector3(p.x, _y + alto, p.z) - f * largo
	var esp := get_world_3d().direct_space_state
	_barrido.transform = Transform3D(Basis(), ini)
	_barrido.motion = fin - ini
	var r := esp.cast_motion(_barrido)
	var libre := largo * (r[0] if r.size() > 0 else 1.0)
	# se acerca al instante y se aleja despacio
	_dist = libre if libre < _dist else lerpf(_dist, libre, 1.0 - exp(-3.2 * dt))
	var k := _dist / largo
	var c := ini.lerp(fin, k)
	c.y += (1.0 - k) * 0.55
	_rayo.from = Vector3(c.x, _y + 2.4, c.z)
	_rayo.to = c - Vector3(0, 3.0, 0)
	var s := esp.intersect_ray(_rayo)
	if not s.is_empty():
		c.y = maxf(c.y, s["position"].y + 0.75)
	_temblor = move_toward(_temblor, 0.0, dt * 2.6)
	var tm := Time.get_ticks_msec() * 0.001
	var mueve := _temblor * 0.09 + (0.010 if coche.con_nitro else 0.0) + 0.004 * rap * rap
	c += Vector3(sin(tm * 61.0), sin(tm * 53.0 + 1.0), 0) * mueve
	position = c
	look_at(Vector3(p.x, _y + 0.98, p.z) + f * 6.0)
	_inclina = lerpf(_inclina, coche.giro_suave * rap * -0.035, 1.0 - exp(-4.0 * dt))
	rotate_object_local(Vector3.BACK, _inclina)
	var campo := 62.0 + 15.0 * smoothstep(0.1, 1.0, rap) + (9.0 if coche.con_nitro else 0.0)
	fov = lerpf(fov, campo, 1.0 - exp(-(5.0 if coche.con_nitro else 2.6) * dt))
