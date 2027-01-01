class_name Noche
extends Node3D
# Hora del día: sol, cielo, niebla, alumbrado y luz de los coches. El mundo lee los parámetros globales `dia`, `luces`, `sol_dir` y `sol_color`.
const NIEBLA := Color(0.16, 0.11, 0.17)
const NIEBLA_DIA := Color(0.70, 0.77, 0.86)
const MINUTOS := 32.0            # lo que dura un día entero en modo automático
const FIJAS := {"noche": 23.0, "amanecer": 7.6, "dia": 13.5, "atardecer": 20.2}
static var sol := Vector3.UP      # hacia el sol
static var dia_actual := 0.0
var e: Environment
var hora := 21.6                 # 0..24
var forzada := -1.0              # modo foto
var dia := 0.0
var luces := 1.0
var niebla := 1.0                # densidad relativa: de día se ve más lejos
var horizonte: Horizonte
var _cielo: ShaderMaterial
var _sol := DirectionalLight3D.new()
var _luna := DirectionalLight3D.new()
var _puesta := -99.0
var tapado := 1.0                # 0 = el coche del jugador está a la sombra

func _ready() -> void:
	var s := Sky.new()
	_cielo = Materiales.crear("cielo", {"niebla": NIEBLA, "ruido": Materiales.tex("ruido")})
	s.sky_material = _cielo
	s.radiance_size = Sky.RADIANCE_SIZE_32
	s.process_mode = Sky.PROCESS_MODE_QUALITY
	e = Environment.new()
	e.background_mode = Environment.BG_SKY
	e.sky = s
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_white = 4.0
	e.glow_enabled = true
	e.glow_bloom = 0.03
	e.glow_hdr_threshold = 0.95
	e.fog_enabled = true
	e.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	e.fog_density = 0.0046
	e.fog_sky_affect = 0.0
	var w := WorldEnvironment.new()
	w.environment = e
	add_child(w)
	for l: DirectionalLight3D in [_luna, _sol]:
		l.shadow_enabled = false
		l.light_cull_mask = 2      # solo coches: el mundo se ilumina en sus shaders
		add_child(l)
	_luna.rotation = Vector3(-0.95, 0.7, 0)
	_luna.light_color = Color(0.55, 0.65, 1.0)
	aplicar(hora)

func _process(dt: float) -> void:
	var m: String = Partida.ajustes["hora"]
	if forzada >= 0.0:
		hora = forzada
	elif FIJAS.has(m):
		hora = FIJAS[m]
	else:
		hora = fposmod(hora + dt * 24.0 / (MINUTOS * 60.0), 24.0)
	if absf(hora - _puesta) > 0.012:
		aplicar(hora)

func texto() -> String:
	return "%02d:%02d" % [int(hora), int(fposmod(hora, 1.0) * 60.0)]

# Sale a las 7 y se pone a las 21, como en primavera; al mediodía mira desde el sur (+Z).
func aplicar(h: float) -> void:
	_puesta = h
	var a := (h - 7.0) / 14.0 * PI
	var alto := sin(a) if h > 5.0 and h < 23.0 else -0.4
	var s := Vector3(cos(a), alto * 1.15, 0.55).normalized()
	dia = smoothstep(-0.06, 0.22, alto)
	luces = 1.0 - smoothstep(0.03, 0.17, alto)
	sol = Vector3(s.x, maxf(s.y, 0.02), s.z).normalized()
	dia_actual = dia
	var tibio := smoothstep(0.50, 0.06, alto)
	var c := Vector3(1.0, 0.95, 0.86).lerp(Vector3(1.0, 0.52, 0.24), tibio) * smoothstep(-0.03, 0.16, alto)
	RenderingServer.global_shader_parameter_set("dia", dia)
	RenderingServer.global_shader_parameter_set("luces", luces)
	RenderingServer.global_shader_parameter_set("sol_dir", Vector3(s.x, maxf(s.y, 0.02), s.z).normalized())
	RenderingServer.global_shader_parameter_set("sol_color", c)
	var n := NIEBLA.lerp(NIEBLA_DIA.lerp(Color(0.80, 0.55, 0.44), tibio * 0.75), dia)
	e.fog_light_color = n
	_cielo.set_shader_parameter("niebla", n)
	if horizonte:
		horizonte.material_override.set_shader_parameter("niebla", n)
	e.ambient_light_color = Color(0.36, 0.40, 0.66).lerp(Color(0.78, 0.84, 0.95), dia)
	niebla = lerpf(1.0, 0.34, dia)
	e.ambient_light_energy = lerpf(0.9, 1.05, dia)
	e.tonemap_exposure = lerpf(1.35, 1.0, dia)
	e.glow_intensity = lerpf(0.65, 0.18, dia)
	_luna.light_energy = 0.6 * (1.0 - dia)
	_sol.light_energy = 1.7 * dia * tapado
	_sol.light_color = Color(c.x, c.y, c.z) if dia > 0.01 else Color.WHITE
	_sol.visible = dia > 0.02
	_sol.look_at_from_position(Vector3.ZERO, -s, Vector3.UP if absf(s.y) < 0.98 else Vector3.RIGHT)
