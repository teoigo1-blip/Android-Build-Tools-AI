class_name Sonido
extends Node
# Mezcla de sonido: motor del jugador en cuatro capas según las vueltas, neumáticos, viento, nitro, turbo, golpes, lluvia y música.
const RPM := [1100, 2800, 5000, 7400]
const PISTAS := ["Nocturna", "Cadencia andaluza", "Paseo marítimo"]
const TIPO := {"jdm": "i4", "euro": "v6", "super": "v8", "muscle": "v8"}
var coche: CocheArcade
var _motor: Array[AudioStreamPlayer] = []
var _bucles := {}
var _golpes: Array[AudioStreamPlayer] = []
var _musica := AudioStreamPlayer.new()
var _gi := 0
var _tipo := ""
var _turbo := 0.0
var _gas := 0.0
var lluvia := 0.0
var callado := false             # menú de inicio: solo música
static var _cache := {}

static func pista(n: String, bucle := false) -> AudioStream:
	var k := n + ("*" if bucle else "")
	if not _cache.has(k):
		var s: AudioStreamWAV = load("res://assets/sonido/%s.wav" % n)
		if bucle:
			s = s.duplicate()
			s.loop_mode = AudioStreamWAV.LOOP_FORWARD
			s.loop_begin = 0
			s.loop_end = int(s.get_length() * s.mix_rate)
		_cache[k] = s
	return _cache[k]

# Motor de otro coche, con distancia y dirección.
static func motor_lejano(padre: Node3D, arq: String) -> AudioStreamPlayer3D:
	var p := AudioStreamPlayer3D.new()
	p.stream = pista("motor_%s_2800" % TIPO.get(arq, "i4"), true)
	p.bus = "Motor"
	p.unit_size = 5.0
	p.max_distance = 90.0
	p.volume_db = -4.0
	p.position.y = 0.6
	padre.add_child(p)
	p.play()
	return p

static func canales() -> void:
	for n in ["Motor", "Efectos", "Musica"]:
		if AudioServer.get_bus_index(n) < 0:
			AudioServer.add_bus()
			AudioServer.set_bus_name(AudioServer.bus_count - 1, n)
			AudioServer.set_bus_send(AudioServer.bus_count - 1, "Master")

func preparar(c: CocheArcade) -> void:
	coche = c
	canales()
	process_mode = Node.PROCESS_MODE_ALWAYS
	var l := AudioEffectHardLimiter.new()
	l.ceiling_db = -0.8
	if AudioServer.get_bus_effect_count(0) == 0:
		AudioServer.add_bus_effect(0, l)
	for k in 4:
		var p := AudioStreamPlayer.new()
		p.bus = "Motor"
		add_child(p)
		_motor.append(p)
	for n in ["derrape", "viento", "nitro", "turbo", "lluvia"]:
		var p := AudioStreamPlayer.new()
		p.stream = pista(n, true)
		p.bus = "Motor" if n == "turbo" else "Efectos"
		p.volume_db = -80.0
		add_child(p)
		p.play()
		_bucles[n] = p
	for k in 6:
		var p := AudioStreamPlayer.new()
		p.bus = "Efectos"
		add_child(p)
		_golpes.append(p)
	_musica.bus = "Musica"
	add_child(_musica)
	_musica.finished.connect(func(): _musica.play())
	poner_motor("jdm")
	Eventos.marcha_cambiada.connect(func(m):
		if m > 1 and _turbo > 0.45 and not callado:
			golpe("soplido", -9.0 + 5.0 * _turbo, randf_range(0.9, 1.1))
		_turbo *= 0.35)
	coche.choque.connect(func(f, _p, _n, borde):
		if borde:
			golpe("bordillo", clampf(-18.0 + f * 1.3, -18.0, 2.0), randf_range(0.85, 1.15))
		else:
			golpe("golpe_%d" % (randi() % 3), clampf(-20.0 + f * 1.4, -20.0, 3.0), randf_range(0.85, 1.12)))
	Partida.ajustes_cambiados.connect(volumenes)
	volumenes()

func volumenes() -> void:
	for q in [["Motor", "vol_motor"], ["Efectos", "vol_efectos"], ["Musica", "vol_musica"]]:
		var v: float = Partida.ajustes[q[1]]
		var b := AudioServer.get_bus_index(q[0])
		AudioServer.set_bus_volume_db(b, linear_to_db(maxf(v, 0.0001)) - (5.5 if q[0] == "Motor" else 0.0))
		AudioServer.set_bus_mute(b, v < 0.01)
	var n: int = clampi(Partida.ajustes["pista"], 0, PISTAS.size() - 1)
	var ruta := "res://assets/sonido/musica_%d.ogg" % (n + 1)
	if _musica.stream == null or _musica.stream.resource_path != ruta:
		_musica.stream = load(ruta)
		_musica.play()

func poner_motor(arq: String) -> void:
	var t: String = TIPO.get(arq, "i4")
	if t == _tipo:
		return
	_tipo = t
	for k in 4:
		_motor[k].stream = pista("motor_%s_%d" % [t, RPM[k]], true)
		_motor[k].volume_db = -80.0
		_motor[k].play()

func golpe(n: String, db := 0.0, tono := 1.0) -> void:
	var p := _golpes[_gi]
	_gi = (_gi + 1) % _golpes.size()
	p.stream = pista(n)
	p.volume_db = db
	p.pitch_scale = tono
	p.play()

func _vol(p: AudioStreamPlayer, x: float, dt: float) -> void:
	var v := lerpf(db_to_linear(p.volume_db), x, 1.0 - exp(-14.0 * dt))
	p.volume_db = linear_to_db(maxf(v, 0.0001))

func _process(dt: float) -> void:
	if coche == null:
		return
	var mudo := callado or get_tree().paused
	var rpm := coche.caja.rpm
	_gas = lerpf(_gas, 1.0 if coche.in_gas > 0.1 or coche.con_nitro else 0.0, 1.0 - exp(-10.0 * dt))
	for k in 4:
		var c := 0.0
		if k == 0 and rpm <= RPM[0]:
			c = 1.0
		elif k == 3 and rpm >= RPM[3]:
			c = 1.0
		elif k > 0 and rpm >= RPM[k - 1] and rpm < RPM[k]:
			c = inverse_lerp(RPM[k - 1], RPM[k], rpm)
		elif k < 3 and rpm >= RPM[k] and rpm < RPM[k + 1]:
			c = 1.0 - inverse_lerp(RPM[k], RPM[k + 1], rpm)
		_motor[k].pitch_scale = clampf(rpm / RPM[k], 0.4, 2.2)
		_vol(_motor[k], 0.0 if mudo else sqrt(c) * lerpf(0.34, 0.80, _gas), dt)
	_turbo = move_toward(_turbo, _gas * smoothstep(2600.0, 6200.0, rpm), dt * 1.3)
	_bucles["turbo"].pitch_scale = 0.6 + _turbo * 0.75
	_vol(_bucles["turbo"], 0.0 if mudo else _turbo * 0.10, dt)
	var rapidez := coche.v.length()
	var chirria := 0.0
	if coche.en_suelo and rapidez > 5.0:
		chirria = clampf(absf(coche.desliza) / 7.0, 0, 1) if coche.derrapando else (0.5 if coche.in_freno > 0.6 and rapidez > 9.0 else 0.0)
	_bucles["derrape"].pitch_scale = clampf(0.82 + rapidez / 130.0, 0.8, 1.25)
	_vol(_bucles["derrape"], 0.0 if mudo else chirria * lerpf(0.5, 0.2, lluvia), dt)
	_bucles["viento"].pitch_scale = 0.7 + rapidez / 80.0
	_vol(_bucles["viento"], 0.0 if mudo else pow(clampf(rapidez / 70.0, 0, 1), 1.6) * 0.5, dt)
	_vol(_bucles["nitro"], 0.6 if coche.con_nitro and not mudo else 0.0, dt)
	_vol(_bucles["lluvia"], 0.0 if get_tree().paused else lluvia * 0.35, dt)
