class_name CocheArcade
extends CharacterBody3D
# Controlador arcade: suspensión por raycast en cada rueda, frenar-para-derrapar, nitro,
# deslizamiento tangencial en muros y reaparición limpia. No sabe nada de cámara, interfaz ni mundo.
# Morro = +Z. Rumbo 0 mira a +Z (sur).

var RUEDAS := [Vector3(0.835, 0, 1.38), Vector3(-0.835, 0, 1.38), Vector3(0.835, 0, -1.36), Vector3(-0.835, 0, -1.36)]
const NITRO_EXTRA := 11.0        # m/s por encima de la máxima
const EMPUJE := 12.5             # m/s2 en primera con motor 1,0
const FRENO := 21.0
const FRENO_MOTOR := 2.2
const AGARRE := 9.5              # rapidez con la que se anula el deslizamiento lateral
const AGARRE_DERRAPE := 1.9
const GIRO := 1.95               # rad/s a baja velocidad
const V_DERRAPE := 11.0
const GASTO_NITRO := 0.24
const RECARGA_NITRO := 0.035
const CAIDA := 22.0
const BORDILLO := 32             # capa del borde de la calzada

# entradas: las escribe quien conduce (interfaz, autopiloto o prueba)
var in_giro := 0.0               # +1 = derecha
var in_gas := 0.0
var in_freno := 0.0
var in_nitro := false

# quién es: solo el coche del jugador avisa a la cámara, al sonido y a los efectos
var propio := true
var agarre_suelo := 1.0          # lluvia
var con_bordillo := true: set = _poner_bordillo      # ajuste del jugador
var suelta_bordillo := false: set = _soltar_bordillo      # maniobrando despacio puede subirse (acera.gd)
var tope_giro := INF              # m/s que pide la ayuda para entrar en una calle (ayuda.gd)
var tope_acera := INF            # m/s mientras está subido
var bloqueado := false           # parrilla de salida
var empuje := 1.0                # cuánto mueve a otro coche al tocarlo: la policía frena, no embiste
var pinchado := 0.0              # segundos que le quedan con las ruedas tocadas
signal golpe_a_coche(contra: float)
signal choque(contra: float, punto: Vector3, normal: Vector3, bordillo: bool)

# estado de solo lectura
var rumbo := 0.0
var v := Vector3.ZERO            # velocidad en el plano
var vel := 0.0                   # componente hacia delante
var desliza := 0.0               # componente lateral
var derrapando := false
var con_nitro := false
var nitro := 1.0
var en_suelo := true
var caja := CajaCambios.new()
var alturas := PackedFloat32Array([0, 0, 0, 0])   # contacto de cada rueda respecto al chasis
var cabeceo := 0.0
var alabeo := 0.0
var giro_suave := 0.0
var marcha_atras := false
var roces := 0
# ajustes de tuning (0..1)
# ficha del coche (catálogo): multiplicadores y velocidad máxima en m/s
var f_motor := 1.0
var f_vmax := 61.0
var f_agarre := 1.0
var f_derrape := 1.0
var f_peso := 1.0
var mejora_motor := 0.0
var mejora_agarre := 0.0
var mejora_nitro := 0.0

var _vy := 0.0
var _batalla := 2.74
var _via := 1.67
var _parado := 0.0
var _choque := 0.0
var _suelta_freno := true
var _rayo := PhysicsRayQueryParameters3D.new()

func _init() -> void:
	motion_mode = CharacterBody3D.MOTION_MODE_FLOATING
	collision_layer = 4
	collision_mask = 2 | 8 | 16 | BORDILLO
	var c := CapsuleShape3D.new()
	c.radius = 0.92
	c.height = 4.45
	var f := CollisionShape3D.new()
	f.shape = c
	f.rotation.x = PI / 2
	f.position.y = 1.27
	add_child(f)
	_rayo.collision_mask = 1
	_rayo.hit_back_faces = true

func _poner_bordillo(x: bool) -> void:
	con_bordillo = x
	_capa_bordillo()

func _soltar_bordillo(x: bool) -> void:
	if x != suelta_bordillo:
		suelta_bordillo = x
		_capa_bordillo()

func _capa_bordillo() -> void:
	collision_mask = (collision_mask | BORDILLO) if con_bordillo and not suelta_bordillo else (collision_mask & ~BORDILLO)

# Otro coche nos empuja.
func golpear(impulso: Vector3) -> void:
	v += impulso.limit_length(9.0) * 0.45 / f_peso

func poner_ficha(s: Dictionary) -> void:
	f_motor = s["motor"]
	f_vmax = s["vmax"] / 3.6
	f_agarre = s["agarre"]
	f_derrape = s["derrape"]
	f_peso = s["peso"]
	caja.escalar(f_vmax)

func poner_ruedas(p: Array) -> void:
	RUEDAS = p.map(func(q): return Vector3(q.x, 0, q.z))
	_batalla = maxf(1.5, RUEDAS[0].z - RUEDAS[2].z)
	_via = maxf(0.8, RUEDAS[0].x - RUEDAS[1].x)

func frente() -> Vector3:
	return Vector3(sin(rumbo), 0, cos(rumbo))

func derecha() -> Vector3:
	return Vector3(-cos(rumbo), 0, sin(rumbo))

func colocar(p: Vector3, nuevo_rumbo: float, motivo := "") -> void:
	global_position = p
	rumbo = nuevo_rumbo
	v = Vector3.ZERO
	vel = 0.0
	desliza = 0.0
	_vy = 0.0
	_parado = 0.0
	derrapando = false
	marcha_atras = false
	con_nitro = false
	cabeceo = 0.0
	alabeo = 0.0
	caja.reiniciar()
	rotation = Vector3(0, rumbo, 0)
	reset_physics_interpolation()
	if motivo != "" and propio:
		Eventos.reaparecido.emit(motivo)

func _physics_process(dt: float) -> void:
	if bloqueado:
		v = Vector3.ZERO
		vel = 0.0
		_suspension(dt)
		rotation = Vector3(0, rumbo, 0)
		caja.rpm = lerpf(caja.rpm, CajaCambios.RALENTI + 5200.0 * in_gas, 1.0 - exp(-7.0 * dt))
		return
	_conducir(dt)
	if v.length() > tope_acera:
		v = v.limit_length(maxf(tope_acera, v.length() - 14.0 * dt))
	if vel > tope_giro and not marcha_atras:
		v = v.limit_length(maxf(tope_giro, v.length() - 10.5 * dt))
	_mover(dt)
	_suspension(dt)
	rotation = Vector3(0, rumbo, 0)
	if caja.paso(vel, in_gas > 0.1, marcha_atras, dt) and propio:
		Eventos.marcha_cambiada.emit(caja.marcha)

func _conducir(dt: float) -> void:
	var f := frente()
	vel = v.dot(f)
	desliza = v.dot(derecha())
	var rapidez := v.length()
	_choque -= dt
	giro_suave = move_toward(giro_suave, clampf(in_giro, -1, 1), dt * (7.0 if signf(in_giro) != signf(giro_suave) else 4.5))

	# marcha atrás: solo parado y volviendo a pisar o manteniendo el freno; nunca por un golpe
	if in_freno < 0.1:
		_suelta_freno = true
	if absf(vel) < 0.6 and in_freno > 0.1 and in_gas < 0.1:
		_parado += dt
	else:
		_parado = 0.0
	if not marcha_atras and _parado > 0.35 and _choque < 0.0:
		marcha_atras = true
	elif marcha_atras and (in_gas > 0.1 or (in_freno < 0.1 and vel > -0.4)):
		marcha_atras = false

	# nitro
	var pide := in_nitro and nitro > 0.02 and vel > 5.0 and not marcha_atras
	if pide != con_nitro:
		con_nitro = pide
		if propio:
			Eventos.nitro.emit(pide)
	nitro = clampf(nitro + (-GASTO_NITRO / (1.0 + mejora_nitro) if con_nitro else RECARGA_NITRO * (2.6 if derrapando else 1.0)) * dt, 0, 1)

	# derrape: un toque de freno girando lo inicia; se mantiene mientras haya giro o deslizamiento
	var angulo := atan2(absf(desliza), maxf(absf(vel), 0.1))
	var antes := derrapando
	if not derrapando and en_suelo and vel > V_DERRAPE and in_freno > 0.1 and absf(giro_suave) > 0.35:
		derrapando = true
		v += derecha() * -signf(giro_suave) * minf(vel * 0.16, 4.5)
	elif derrapando and (vel < V_DERRAPE * 0.55 or not en_suelo or (absf(giro_suave) < 0.15 and angulo < 0.10)):
		derrapando = false
	if antes != derrapando and propio:
		Eventos.derrape.emit(derrapando)

	# empuje y freno a lo largo del coche
	var a := 0.0
	var tope := (f_vmax + (NITRO_EXTRA if con_nitro else 0.0)) * (1.0 + 0.08 * mejora_motor)
	if pinchado > 0.0:
		pinchado -= dt
		tope = minf(tope, 11.0)
	if marcha_atras:
		a = -7.0 if vel > -8.5 else 0.0
	else:
		if in_gas > 0.05:
			var k := 1.0 - pow(clampf(vel / tope, 0, 1), 3.0)
			a = EMPUJE * f_motor * (1.0 + 0.3 * mejora_motor) * caja.empuje() * in_gas * k
		else:
			a = -signf(vel) * minf(FRENO_MOTOR, absf(vel) / dt)
		if con_nitro:
			a += 9.0 * (1.0 - clampf(vel / tope, 0, 1))
		if vel > tope:
			a = -5.0
		if in_freno > 0.05 and vel > 0.0:
			a = -minf((5.0 if derrapando else FRENO * lerpf(1.0, agarre_suelo, 0.6)) * in_freno, vel / dt)
	if vel < 0.0 and not marcha_atras and in_gas < 0.05:
		a = minf(FRENO, -vel / dt)
	if en_suelo:
		v += f * a * dt

	# dirección: más cerrada despacio, estable deprisa
	var k := clampf(absf(vel) / 6.0, 0, 1) * GIRO / (1.0 + maxf(rapidez - 6.0, 0.0) / 24.0)
	if derrapando:
		k *= 1.45 * lerpf(1.0, f_derrape, 0.5)
	var gira := giro_suave * k * (-1.0 if vel < -0.3 else 1.0)
	if not en_suelo:
		gira *= 0.35
	rumbo = wrapf(rumbo - gira * dt, -PI, PI)

	# agarre lateral: el derrape conserva la rapidez en vez de frenar el coche
	f = frente()
	var d := derecha()
	var lon := v.dot(f)
	var lat := v.dot(d)
	var g := ((AGARRE_DERRAPE / f_derrape if derrapando else AGARRE * f_agarre * (1.0 + 0.35 * mejora_agarre)) * agarre_suelo) if en_suelo else 0.3
	var nuevo := lat * exp(-g * dt)
	if lon > 0.0:
		lon += (absf(lat) - absf(nuevo)) * (0.55 if derrapando else 0.25)
	v = f * lon + d * nuevo
	vel = lon
	desliza = nuevo

func _mover(dt: float) -> void:
	var resto := v * dt
	var pedido := resto.length()
	var salida := global_position
	for q in 4:
		if resto.length_squared() < 1e-8:
			break
		var c := move_and_collide(resto, false, 0.03)
		if c == null:
			break
		var otro := c.get_collider()
		if otro is StaticBody3D and otro.collision_layer == 16:
			_apartar(c)
			resto = c.get_remainder() * 0.8
			continue
		var n := c.get_normal()
		n.y = 0.0
		# canto bajo (bordillo alto, talud): la normal es casi vertical y se toma la dirección de avance
		n = n.normalized() if n.length_squared() > 0.02 else -resto.normalized()
		var contra := -v.dot(n)
		var borde: bool = otro is StaticBody3D and otro.collision_layer == BORDILLO
		if contra > 0.0:
			var rapidez := maxf(v.length(), 0.01)
			var frontal := contra / rapidez           # 0 = roce, 1 = de frente
			# se elimina solo la parte que entra en el muro; el roce apenas resta velocidad
			v += n * contra
			v *= 1.0 - (0.16 if borde else 0.30) / f_peso * frontal * frontal
			if contra > 1.2:
				_choque = 0.6
				roces += 1
				choque.emit(contra, c.get_position(), n, borde)
				if propio and not borde:
					Eventos.impacto.emit(c.get_position(), n, contra)
			if frontal > 0.8 and contra > 4.0:
				v += n * minf(contra * 0.10, 1.8)
			if otro and otro.has_method("golpear"):
				otro.golpear(-n * contra * empuje)
				golpe_a_coche.emit(contra)
		_alinear(n, dt)
		resto = c.get_remainder()
		resto -= n * minf(resto.dot(n), 0.0)

	# encajado entre dos muros: la velocidad no puede quedarse acumulada
	if pedido > 0.02 and global_position.distance_to(salida) < pedido * 0.04:
		v *= 0.8

# Farola o árbol: el coche lo esquiva de lado y pierde velocidad, pero nunca se clava.
func _apartar(c: KinematicCollision3D) -> void:
	var d := derecha()
	var lado := -1.0 if (c.get_position() - global_position).dot(d) > 0.0 else 1.0
	if v.length() > 4.0 and _choque < 0.3:
		choque.emit(v.length() * 0.4, c.get_position(), c.get_normal(), false)
		if propio:
			Eventos.impacto.emit(c.get_position(), c.get_normal(), v.length() * 0.4)
		_choque = 0.6
		v *= 0.72
	global_position += d * lado * 0.22
	v += d * lado * 1.2

# Gira el morro hacia la tangente del muro para que el coche siempre salga de él.
func _alinear(n: Vector3, dt: float) -> void:
	var f := frente() * (-1.0 if marcha_atras else 1.0)
	var entra := -f.dot(n)
	if entra <= 0.02:
		return
	var t := Vector3(-n.z, 0, n.x)
	var lado := t.dot(f)
	if absf(lado) < 0.12 and absf(in_giro) > 0.1:
		lado = t.dot(derecha()) * in_giro
	if lado < 0.0:
		t = -t
	var falta := f.signed_angle_to(t, Vector3.UP)
	var ritmo := (1.6 + 3.2 * entra) * dt
	rumbo = wrapf(rumbo + clampf(falta, -ritmo, ritmo), -PI, PI)

func _suspension(dt: float) -> void:
	var espacio := get_world_3d().direct_space_state
	var base := Basis(Vector3.UP, rumbo)
	var p := global_position
	var h := PackedFloat32Array([0, 0, 0, 0])
	var suma := 0.0
	var toca := 0
	for k in 4:
		var o := p + base * (RUEDAS[k] as Vector3)
		_rayo.from = o + Vector3(0, 1.1, 0)
		_rayo.to = o - Vector3(0, 6.0, 0)
		var r := espacio.intersect_ray(_rayo)
		h[k] = r["position"].y if not r.is_empty() else p.y - 6.0
		if not r.is_empty():
			toca += 1
		suma += h[k]
	# junta entre tableros o borde de un puente: con dos ruedas bien apoyadas, las que no encuentran suelo no tiran del coche hacia abajo
	var firme := -INF
	var buenas := 0
	for k in 4:
		if absf(h[k] - p.y) < 0.6:
			firme = maxf(firme, h[k])
			buenas += 1
	if buenas > 1 and buenas < 4:
		suma = 0.0
		for k in 4:
			if firme - h[k] > 0.9:
				h[k] = firme
			suma += h[k]
	var suelo := suma / 4.0
	var hueco := p.y - suelo
	if hueco <= 0.10 or (en_suelo and hueco < 0.28 and _vy <= 0.6):
		var y := lerpf(p.y, suelo, 1.0 - exp(-20.0 * dt))
		if y < suelo - 0.12:
			y = suelo - 0.12
		_vy = clampf((y - p.y) / dt, -9.0, 5.0)
		p.y = y
		en_suelo = toca > 1
	else:
		en_suelo = false
		_vy -= CAIDA * dt
		p.y += _vy * dt
		if p.y < suelo:
			p.y = suelo
			_vy = 0.0
			en_suelo = true
	global_position.y = p.y
	# cabeceo y balanceo: pendiente del terreno más transferencia de pesos
	var lon := atan2((h[2] + h[3] - h[0] - h[1]) / 2.0, _batalla) if en_suelo else 0.0
	var tra := atan2((h[0] + h[2] - h[1] - h[3]) / 2.0, _via) if en_suelo else 0.0
	var pesos := (in_gas * 0.018 - (in_freno * 0.032 if vel > 1.0 else 0.0) + (0.014 if con_nitro else 0.0))
	var curva := clampf(giro_suave * absf(vel) / 40.0, -1, 1) * 0.045
	cabeceo = lerpf(cabeceo, lon - pesos, 1.0 - exp(-9.0 * dt))
	alabeo = lerpf(alabeo, tra - curva, 1.0 - exp(-8.0 * dt))
	for k in 4:
		alturas[k] = clampf(h[k] - p.y, -0.12, 0.12)
