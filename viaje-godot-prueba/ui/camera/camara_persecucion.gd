class_name CamaraPersecucion
extends Camera3D
# 0 persecución, 1 lejana, 2 capó, 3 interior. Con el coche parado se puede mirar alrededor (mirar); en modo foto orbita libre.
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
const VISTAS := ["Cerca", "Lejos", "Capó", "Interior"]
var visual: CocheVisual
var vista := 0
var libre_y := 0.0               # lo que se ha girado la mirada, en radianes
var libre_x := 0.0
var _quieta := 0.0
var foto := false
var foto_d := 6.0
var foto_y := 0.9

# El dedo arrastra la mirada. Solo cuenta con el coche parado o en modo foto.
var paseo := false            # el coche se lleva solo: se puede mirar alrededor en marcha
func puede_mirar() -> bool:
	return foto or paseo or absf(coche.vel) < 1.2

func mirar(d: Vector2) -> void:
	if puede_mirar():
		libre_y = wrapf(libre_y - d.x * 0.0055, -PI, PI)
		libre_x = clampf(libre_x + d.y * 0.0045, -0.42, 1.15)
		_quieta = 0.0

func poner_vista(n: int) -> void:
	vista = posmod(n, VISTAS.size())
	libre_y = 0.0
	libre_x = 0.0
	if visual and visual.interior:
		visual.por_dentro(vista == 3 and not foto)
	reiniciar()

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

# Cámaras pegadas al coche: capó e interior.
func _a_bordo(t: Transform3D, dt: float) -> void:
	var ch := t * visual.chasis.transform
	var o := Vector3(0, visual.partes["caja"].end.y - 0.27, 1.12) if vista == 2 else visual.interior.ojo
	var rap := clampf(coche.vel / 60.0, 0, 1)
	_temblor = move_toward(_temblor, 0.0, dt * 2.6)
	var tm := Time.get_ticks_msec() * 0.001
	o += Vector3(sin(tm * 61.0), sin(tm * 53.0 + 1.0), 0) * (_temblor * 0.03 + 0.0025 * rap * rap)
	near = 0.06
	# mirando por dentro: un poco hacia la curva, y lo que diga el dedo
	var y := libre_y - coche.giro_suave * (0.10 if vista == 3 else 0.0) * clampf(coche.vel / 8.0, 0, 1)
	global_transform = ch * Transform3D(Basis(Vector3.UP, PI + y) * Basis(Vector3.RIGHT, -clampf(libre_x, -0.42, 0.7) - 0.02), o)
	fov = lerpf(fov, (72.0 if vista == 3 else 66.0) + 12.0 * smoothstep(0.1, 1.0, rap) + (7.0 if coche.con_nitro else 0.0), 1.0 - exp(-4.0 * dt))

func _colocar(dt: float) -> void:
	var t := coche.get_global_transform_interpolated()
	var p := t.origin
	if not foto:
		# al arrancar, la mirada vuelve al frente
		_quieta += dt
		if absf(coche.vel) > 1.2:
			libre_y = lerp_angle(libre_y, 0.0, 1.0 - exp(-5.0 * dt))
			libre_x = lerpf(libre_x, 0.0, 1.0 - exp(-5.0 * dt))
		if vista >= 2 and visual and not visual.partes.is_empty() and visual.interior:
			_a_bordo(t, dt)
			return
	near = 0.16
	# en derrape la cámara mira más hacia donde va el coche que hacia donde apunta
	var quiero := coche.rumbo
	if coche.v.length() > 6.0 and not coche.marcha_atras:
		quiero = lerp_angle(coche.rumbo, atan2(coche.v.x, coche.v.z), 0.45)
	_rumbo = lerp_angle(_rumbo, quiero, 1.0 - exp(-6.5 * dt))
	_y = lerpf(_y, p.y, 1.0 - exp(-11.0 * dt))
	_y = clampf(_y, p.y - 0.5, p.y + 0.5)
	var f := Vector3(sin(_rumbo + libre_y), 0, cos(_rumbo + libre_y))
	var rap := clampf(coche.vel / 60.0, 0, 1)
	var largo := DISTANCIA * (1.55 if vista == 1 else 1.0) + 0.7 * rap + (0.5 if coche.con_nitro else 0.0)
	var alto := ALTURA * (1.5 if vista == 1 else 1.0) + 0.12 * rap
	if foto:
		largo = foto_d
		alto = foto_y
	var sube := sin(libre_x) * largo
	if libre_x != 0.0:
		alto += sube
		largo *= cos(libre_x)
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
	# al girar la mirada, el punto de mira se acerca al coche para no perderlo
	var lejos := 0.0 if foto else 6.0 * clampf(1.0 - absf(libre_x) * 1.2, 0.15, 1.0)
	look_at(Vector3(p.x, _y + (0.62 if foto else 0.98), p.z) + f * lejos)
	_inclina = lerpf(_inclina, coche.giro_suave * rap * -0.035, 1.0 - exp(-4.0 * dt))
	rotate_object_local(Vector3.BACK, _inclina)
	var campo := 62.0 + 15.0 * smoothstep(0.1, 1.0, rap) + (9.0 if coche.con_nitro else 0.0)
	if foto:
		fov = 52.0
		return
	fov = lerpf(fov, campo, 1.0 - exp(-(5.0 if coche.con_nitro else 2.6) * dt))
