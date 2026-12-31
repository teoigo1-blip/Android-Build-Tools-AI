class_name Calidad
extends Node
# Calidad automática: ajusta resolución 3D, resplandor y antialias para sostener el objetivo de fotogramas.
# La interfaz se dibuja siempre a resolución nativa.
const NIVELES := [
	{"alto": 480, "glow": false, "msaa": 0}, {"alto": 560, "glow": false, "msaa": 1}, {"alto": 640, "glow": false, "msaa": 1},
	{"alto": 720, "glow": true, "msaa": 1}, {"alto": 900, "glow": true, "msaa": 1}, {"alto": 1440, "glow": true, "msaa": 1}]
const BAJA := 53.0          # por debajo de esta media, un nivel menos
const SUBE := 58.5          # por encima durante ESPERA segundos, prueba uno más
const ESPERA := 9.0
const RUTA := "user://calidad.json"

var nivel := 2
var fija := false
var entorno: Environment
var _t := 0.0
var _n := 0
var _bien := 0.0
var _techo := NIVELES.size() - 1
var _castigo := 0.0

func preparar(e: Environment) -> void:
	entorno = e
	Engine.max_fps = 60
	if FileAccess.file_exists(RUTA):
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(RUTA))
		if d is Dictionary:
			nivel = clampi(int(d.get("nivel", 2)), 0, NIVELES.size() - 1)
	elif not OS.has_feature("mobile"):
		nivel = 4
		fija = true
	aplicar()

# "auto" busca los 60 fps; "baja" y "alta" fijan el nivel.
func modo(m: String) -> void:
	if not OS.has_feature("mobile") and m == "auto":
		return
	fija = m != "auto"
	if fija:
		nivel = 1 if m == "baja" else NIVELES.size() - 1
	elif nivel == NIVELES.size() - 1:
		nivel = 2
	aplicar()

func escala() -> float:
	return clampf(float(NIVELES[nivel]["alto"]) / maxf(get_window().size.y, 1.0), 0.35, 1.0)

func aplicar() -> void:
	var v := get_viewport()
	v.scaling_3d_mode = Viewport.SCALING_3D_MODE_BILINEAR
	v.scaling_3d_scale = escala()
	v.msaa_3d = Viewport.MSAA_2X if NIVELES[nivel]["msaa"] else Viewport.MSAA_DISABLED
	entorno.glow_enabled = NIVELES[nivel]["glow"]
	# un poco de nitidez en las texturas para compensar la escala
	v.texture_mipmap_bias = clampf(log(escala()) / log(2.0), -0.8, 0.0)

func _process(dt: float) -> void:
	if fija or entorno == null or dt > 0.25:
		return
	_t += dt
	_n += 1
	_castigo -= dt
	if _t < 1.5:
		return
	var f := _n / _t
	_t = 0.0
	_n = 0
	if f < BAJA and nivel > 0:
		_techo = nivel - 1          # este nivel no se sostiene: no se vuelve a probar en un rato
		_castigo = 45.0
		_poner(nivel - 1)
	elif f > SUBE:
		_bien += 1.5
		if _castigo < 0.0:
			_techo = NIVELES.size() - 1
		if _bien > ESPERA and nivel < _techo:
			_poner(nivel + 1)
	else:
		_bien = 0.0

func _poner(n: int) -> void:
	nivel = n
	_bien = 0.0
	aplicar()
	var a := FileAccess.open(RUTA, FileAccess.WRITE)
	if a:
		a.store_string(JSON.stringify({"nivel": nivel}))
