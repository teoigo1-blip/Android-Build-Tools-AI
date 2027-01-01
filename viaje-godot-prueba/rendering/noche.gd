class_name Noche
extends Node3D
# Perfil de iluminación nocturna.
var e: Environment
const NIEBLA := Color(0.16, 0.11, 0.17)

func _ready() -> void:
	var s := Sky.new()
	s.sky_material = Materiales.crear("cielo", {"niebla": NIEBLA, "ruido": Materiales.tex("ruido")})
	s.radiance_size = Sky.RADIANCE_SIZE_32
	s.process_mode = Sky.PROCESS_MODE_QUALITY
	e = Environment.new()
	e.background_mode = Environment.BG_SKY
	e.sky = s
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.36, 0.40, 0.66)
	e.ambient_light_energy = 0.9
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_exposure = 1.35
	e.tonemap_white = 4.0
	e.glow_enabled = true
	e.glow_intensity = 0.65
	e.glow_bloom = 0.03
	e.glow_hdr_threshold = 0.95
	e.fog_enabled = true
	e.fog_mode = Environment.FOG_MODE_EXPONENTIAL
	e.fog_light_color = NIEBLA
	e.fog_density = 0.0046
	e.fog_sky_affect = 0.0
	var w := WorldEnvironment.new()
	w.environment = e
	add_child(w)
	var luna := DirectionalLight3D.new()
	luna.rotation = Vector3(-0.95, 0.7, 0)
	luna.light_color = Color(0.55, 0.65, 1.0)
	luna.light_energy = 0.6
	luna.shadow_enabled = false
	luna.light_cull_mask = 2      # solo coches: el mundo se ilumina en sus shaders
	add_child(luna)
