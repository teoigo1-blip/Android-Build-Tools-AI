class_name Interior
extends Node3D
# Habitáculo que se ve desde dentro: salpicadero, volante que gira, relojes con aguja, asientos, pilares, techo y retrovisor con imagen real.
# Cada coche tiene el suyo (COCHES) y se ajusta a su caja; el conductor va a la izquierda (+X).
const CADA := 3                  # fotogramas entre dos imágenes del retrovisor
var coche: CocheArcade
var ojo := Vector3.ZERO          # dónde va la cabeza del conductor, en el espacio del chasis
var _volante: Node3D
var _espejo: SubViewport
var _cam: Camera3D
var _n := 0
var _agujas: Array = []          # [nodo, "vel" o "rpm", tope]
var _cifras: Label3D

# Salpicadero: 0 consola girada hacia el conductor, 1 plano y ancho, 2 compacto con pantalla, 3 de carreras, 4 superdeportivo, 5 clásico, 6 berlina con madera.
# [salpicadero, radios del volante, aro (0 redondo, 1 achatado, 2 grande y fino), color del aro, adornos, asientos, luz de los relojes, extras]
# Extras: j jaula, m manómetros en el pilar, p palanca secuencial alta, f freno de mano de derrape, v pantalla, n botella de nitro, a arco de techo forrado
const COCHES := {
	"kaze_rs": [0, 3, 0, "#16161a", "#3a3d44", "#a01018", "#ff7a18", "m"], "ascua": [1, 3, 0, "#1a1512", "#5a5048", "#26221f", "#ff3a1a", "v"],
	"mamba": [0, 4, 0, "#14161a", "#20303a", "#101c2c", "#19c8ff", "vm"], "carmin": [2, 3, 0, "#1c1c1e", "#7a1420", "#7a1420", "#ffd0a0", ""],
	"mercurio": [0, 4, 0, "#202226", "#9aa0a8", "#3a3c40", "#7cff9a", ""], "avispa": [0, 3, 1, "#141414", "#d8a400", "#1a1a1a", "#ffb000", "mp"],
	"cobre": [1, 3, 0, "#241a14", "#8a4a22", "#3a2418", "#ff8a30", ""], "cobalto": [3, 3, 1, "#0c1a3a", "#103a9a", "#0e2a7a", "#ffffff", "jpm"],
	"forja": [1, 3, 2, "#1a1a1a", "#8f9296", "#141414", "#e8fff0", "p"], "granate": [2, 4, 0, "#1c1416", "#54121c", "#2a1014", "#ff5040", "v"],
	"papel": [0, 3, 0, "#f0f0ee", "#e8e8e4", "#1c1c1c", "#40e060", "fm"], "indigo": [3, 3, 1, "#1a1440", "#4a2a9a", "#241a5a", "#b080ff", "jfn"],
	"grillo": [3, 3, 1, "#101a10", "#4a9a20", "#1a2a14", "#a0ff40", "jp"], "kaze_drift": [3, 3, 0, "#3a0c10", "#a01018", "#a01018", "#ff4a20", "jfmn"],
	"kaze_s": [0, 4, 0, "#18181c", "#6a6f78", "#4a4c52", "#ffe0a0", ""], "raiko_t": [0, 3, 0, "#16161a", "#484c55", "#202228", "#ff6a10", "mv"],
	"raiko_z": [0, 3, 1, "#101012", "#303238", "#a8120e", "#ffffff", "mvp"], "raiko_noche": [0, 3, 0, "#08080c", "#14203c", "#0c1020", "#2a7cff", "mn"],
	"tora_4": [2, 3, 0, "#141418", "#2c3038", "#22303c", "#ff3030", "m"], "tora_wagen": [3, 3, 1, "#14140e", "#c8b020", "#2a2a22", "#ffe040", "jp"],
	"tora_vip": [6, 4, 0, "#3a2414", "#5a3418", "#c8b090", "#a0e8ff", "va"], "bronco_427": [5, 3, 2, "#4a2a12", "#7a4a20", "#3a2010", "#c8ffd8", "p"],
	"coyote_ss": [1, 3, 0, "#161616", "#b01a10", "#201414", "#ff9030", "v"], "coyote_noir": [1, 2, 0, "#0c0c0c", "#1c1c20", "#0e0e10", "#ff2018", "va"],
	"coyote_drag": [3, 2, 1, "#161616", "#70747a", "#161616", "#40ff60", "jpmn"], "pico_gti": [2, 3, 0, "#1a1a1c", "#a01414", "#54181c", "#ff5030", ""],
	"pico_cup": [3, 3, 1, "#1c1c20", "#e0e0e0", "#1a2a6a", "#ffffff", "jp"], "pico_urban": [2, 2, 0, "#2a2c30", "#3aa8a0", "#5a6068", "#60ffe0", "v"],
	"alster_c": [5, 3, 0, "#1a1a1c", "#50545a", "#5a3a24", "#ffffff", "v"], "alster_gt": [5, 3, 1, "#1c1a18", "#c84a10", "#1c1c1e", "#ffffff", "jp"],
	"alster_classic": [5, 4, 2, "#3a2010", "#6a3c1c", "#7a4a28", "#e0ffd0", ""], "saeta_v10": [4, 3, 1, "#121214", "#e09a00", "#1a1a1c", "#ffb020", "vm"],
	"saeta_corsa": [4, 2, 1, "#1a0c0c", "#c01010", "#b01414", "#ff2020", "vj"], "saeta_hielo": [4, 3, 1, "#e8eef2", "#a8c4d4", "#dfe8ee", "#50d0ff", "va"],
	"berrocal_gt": [4, 3, 0, "#22180f", "#8a5a30", "#a8743c", "#ffe0a0", "va"], "berrocal_s": [4, 3, 1, "#101010", "#40c020", "#101410", "#70ff30", "vp"],
	"berrocal_n": [4, 2, 1, "#0a0a0c", "#3a1a5a", "#14101c", "#c050ff", "v"]}
const DE_TIPO := {"jdm": "kaze_rs", "muscle": "forja", "euro": "pico_gti", "super": "saeta_v10"}

static func _caja(s: SurfaceTool, c: Vector3, t: Vector3, b := Basis()) -> void:
	for e in 3:
		for l: float in [-1.0, 1.0]:
			var n := Vector3.ZERO
			n[e] = l
			var u := Vector3.ZERO
			u[(e + 1) % 3] = t[(e + 1) % 3] / 2.0
			var v := Vector3.ZERO
			v[(e + 2) % 3] = t[(e + 2) % 3] / 2.0
			var o := n * t[e] / 2.0
			var p := [o - u - v, o + u - v, o + u + v, o - u + v]
			for k in ([0, 2, 1, 0, 3, 2] if l > 0.0 else [0, 1, 2, 0, 2, 3]):
				s.set_normal(b * n)
				s.add_vertex(c + b * (p[k] as Vector3))

static func _barra(s: SurfaceTool, a: Vector3, b: Vector3, g: float) -> void:
	var d := b - a
	var z := d.normalized()
	var x := Vector3.UP.cross(z).normalized()
	_caja(s, (a + b) / 2.0, Vector3(g, g, d.length()), Basis(x, z.cross(x), z))

static func _liso(c: Color, rugoso := 0.75, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rugoso
	m.metallic = metal
	return m

static func _luz(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = c
	return m

# Esfera con su escala, sus cifras y una aguja que se mueve.
func _esfera(p: Vector3, r: float, que: String, tope: float, marcas: int, luz: Color, fondo: Color) -> void:
	var o := Node3D.new()
	o.transform = Transform3D(Basis(Vector3.RIGHT, -0.28), p)
	add_child(o)
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	for k in 24:
		var a := k * TAU / 24.0
		var b := (k + 1) * TAU / 24.0
		for v in [Vector3.ZERO, Vector3(cos(b), sin(b), 0) * r, Vector3(cos(a), sin(a), 0) * r]:
			s.set_normal(Vector3.FORWARD)
			s.add_vertex(v)
	_pieza(s, _luz(fondo), o)
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	for k in marcas * 2 + 1:
		var a := lerpf(-0.75, 0.75, k / (marcas * 2.0)) * PI
		var d := Vector3(-sin(a), cos(a), 0)
		_caja(s, d * r * (0.84 if k % 2 == 0 else 0.90) + Vector3(0, 0, -0.002), Vector3(0.0035 if k % 2 == 0 else 0.002, r * (0.20 if k % 2 == 0 else 0.10), 0.001), Basis(Vector3.BACK, a))
	_pieza(s, _luz(luz), o)
	var ag := Node3D.new()
	ag.position.z = -0.006
	o.add_child(ag)
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	_caja(s, Vector3(0, r * 0.34, 0), Vector3(0.005, r * 0.92, 0.002))
	_caja(s, Vector3.ZERO, Vector3(0.016, 0.016, 0.004))
	_pieza(s, _luz(Color(1.0, 0.22, 0.10)), ag)
	_agujas.append([ag, que, tope])

func montar(c: CocheArcade, caja: AABB, negro: Material, carbono: Material, pintura: Material, ficha := {}) -> void:
	coche = c
	_agujas.clear()
	_cifras = null
	for x in get_children():
		x.free()
	var q0: Array = COCHES.get(ficha.get("id", ""), COCHES[DE_TIPO.get(ficha.get("arquetipo", ""), "kaze_s")])
	var tipo: int = q0[0]
	var luz := Color(q0[6])
	var extra: String = q0[7]
	var m_aro := _liso(Color(q0[3]), 0.65)
	var m_adorno := _liso(Color(q0[4]), 0.35 if tipo in [1, 4, 6] else 0.5, 0.35 if tipo in [1, 4] else 0.0)
	var m_asiento := _liso(Color(q0[5]), 0.9)
	var m_base: Material = negro if tipo != 5 else _liso(Color(0.06, 0.05, 0.045), 0.9)
	var w := caja.size.x / 2.0
	var top := caja.end.y
	var z0 := 0.30
	var bajo := 0.04 if tipo == 4 else 0.0
	ojo = Vector3(w * 0.40, top - 0.27, -0.22)
	var mesa := top - 0.62 - bajo
	var cx := w * 0.40
	var s := SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var ad := SurfaceTool.new()
	ad.begin(Mesh.PRIMITIVE_TRIANGLES)
	# ---- salpicadero
	match tipo:
		0:
			_caja(s, Vector3(0, mesa - 0.16, z0 + 0.40), Vector3(w * 1.78, 0.30, 0.48))
			_caja(s, Vector3(0, mesa + 0.005, z0 + 0.50), Vector3(w * 1.74, 0.05, 0.56), Basis(Vector3.RIGHT, 0.10))
			_caja(s, Vector3(cx, mesa + 0.065, z0 + 0.25), Vector3(0.50, 0.13, 0.22), Basis(Vector3.RIGHT, -0.25))
			# el centro mira al conductor
			_caja(s, Vector3(0.02, mesa - 0.10, z0 + 0.14), Vector3(0.34, 0.34, 0.16), Basis(Vector3.UP, 0.42))
			_caja(ad, Vector3(0.0, mesa - 0.10, z0 + 0.06), Vector3(0.27, 0.27, 0.014), Basis(Vector3.UP, 0.42))
		1:
			_caja(s, Vector3(0, mesa - 0.13, z0 + 0.38), Vector3(w * 1.80, 0.26, 0.50))
			_caja(s, Vector3(0, mesa + 0.02, z0 + 0.46), Vector3(w * 1.80, 0.06, 0.66))
			_caja(ad, Vector3(0, mesa - 0.10, z0 + 0.125), Vector3(w * 1.72, 0.115, 0.014))
			_caja(s, Vector3(cx, mesa + 0.07, z0 + 0.28), Vector3(0.46, 0.10, 0.26))
		2:
			_caja(s, Vector3(0, mesa - 0.15, z0 + 0.40), Vector3(w * 1.78, 0.28, 0.46))
			_caja(s, Vector3(0, mesa + 0.01, z0 + 0.52), Vector3(w * 1.74, 0.07, 0.60), Basis(Vector3.RIGHT, 0.16))
			_caja(s, Vector3(cx, mesa + 0.055, z0 + 0.24), Vector3(0.36, 0.11, 0.16), Basis(Vector3.RIGHT, -0.3))
			_caja(s, Vector3(0, mesa - 0.08, z0 + 0.20), Vector3(0.30, 0.34, 0.12))
			_caja(ad, Vector3(-w * 0.50, mesa - 0.06, z0 + 0.165), Vector3(w * 0.66, 0.045, 0.012))
			for x: float in [w * 0.80, -w * 0.80]:
				_caja(ad, Vector3(x, mesa - 0.04, z0 + 0.165), Vector3(0.12, 0.10, 0.014))
		3:
			# de carreras: chapa vista, solo lo imprescindible
			_caja(s, Vector3(0, mesa - 0.06, z0 + 0.52), Vector3(w * 1.74, 0.10, 0.44), Basis(Vector3.RIGHT, 0.12))
			_caja(s, Vector3(0, mesa - 0.40, z0 + 0.60), Vector3(w * 1.80, 0.62, 0.05))
			_caja(s, Vector3(0, mesa - 0.66, z0 + 0.0), Vector3(w * 1.80, 0.04, 1.3))
			_caja(s, Vector3(cx, mesa + 0.03, z0 + 0.26), Vector3(0.34, 0.17, 0.10), Basis(Vector3.RIGHT, -0.25))
			_caja(ad, Vector3(-0.02, mesa - 0.14, z0 + 0.14), Vector3(0.30, 0.20, 0.02), Basis(Vector3.UP, 0.25))
			for k in 6:
				_caja(s, Vector3(-0.11 + (k % 3) * 0.085, mesa - 0.10 - (k / 3) * 0.08, z0 + 0.12), Vector3(0.022, 0.03, 0.03))
		4:
			_caja(s, Vector3(0, mesa - 0.14, z0 + 0.46), Vector3(w * 1.80, 0.20, 0.46), Basis(Vector3.RIGHT, 0.20))
			_caja(s, Vector3(cx, mesa + 0.05, z0 + 0.25), Vector3(0.42, 0.10, 0.18), Basis(Vector3.RIGHT, -0.35))
			_caja(s, Vector3(0, mesa - 0.27, z0 + 0.02), Vector3(0.36, 0.30, 0.90), Basis(Vector3.RIGHT, -0.20))
			_caja(ad, Vector3(-w * 0.48, mesa - 0.07, z0 + 0.215), Vector3(w * 0.84, 0.03, 0.012), Basis(Vector3.RIGHT, 0.2))
			_caja(ad, Vector3(0, mesa - 0.10, z0 + 0.10), Vector3(0.38, 0.012, 0.55), Basis(Vector3.RIGHT, -0.20))
		5:
			_caja(s, Vector3(0, mesa - 0.10, z0 + 0.44), Vector3(w * 1.78, 0.20, 0.36))
			_caja(s, Vector3(0, mesa + 0.01, z0 + 0.46), Vector3(w * 1.80, 0.045, 0.50))
			_caja(ad, Vector3(-w * 0.44, mesa - 0.07, z0 + 0.255), Vector3(w * 0.88, 0.10, 0.012))
			_caja(s, Vector3(cx, mesa + 0.03, z0 + 0.27), Vector3(0.60, 0.17, 0.12), Basis(Vector3.RIGHT, -0.22))
		6:
			_caja(s, Vector3(0, mesa - 0.15, z0 + 0.38), Vector3(w * 1.78, 0.30, 0.52))
			_caja(s, Vector3(0, mesa + 0.02, z0 + 0.48), Vector3(w * 1.78, 0.07, 0.60), Basis(Vector3.RIGHT, 0.06))
			_caja(ad, Vector3(0, mesa - 0.10, z0 + 0.115), Vector3(w * 1.74, 0.075, 0.014))
			_caja(ad, Vector3(0, mesa - 0.225, z0 - 0.12), Vector3(0.25, 0.014, 0.80))
			_caja(s, Vector3(0, mesa - 0.02, z0 + 0.20), Vector3(0.62, 0.20, 0.16))
	if tipo != 4:
		_caja(s, Vector3(0, mesa - 0.36, z0 - 0.10), Vector3(0.20 if tipo == 3 else 0.26, 0.28, 0.95))
	# ---- puertas, pilares y techo
	for l: float in [-1.0, 1.0]:
		_caja(s, Vector3(l * (w - 0.10), mesa - 0.24, -0.35), Vector3(0.10, 0.52, 1.75))
		_caja(ad, Vector3(l * (w - 0.155), mesa - (0.12 if tipo % 2 == 0 else 0.20), -0.15), Vector3(0.014, 0.05 if tipo != 6 else 0.09, 0.95))
		_barra(s, Vector3(l * (w * 0.70), top - 0.10, z0 - 0.02), Vector3(l * (w * 0.90), mesa + 0.02, z0 + 0.74), 0.045 if tipo == 5 else 0.065)
		_barra(s, Vector3(l * (w * 0.72), top - 0.09, -0.95), Vector3(l * (w * 0.70), top - 0.10, z0 - 0.02), 0.06)
		_barra(s, Vector3(l * (w * 0.72), top - 0.09, -0.42), Vector3(l * (w - 0.10), mesa, -0.46), 0.10)
	_caja(s, Vector3(0, top - 0.095, z0), Vector3(w * 1.42, 0.05, 0.09))
	_caja(s, Vector3(0, top - 0.155, z0 - 0.02), Vector3(0.28, 0.095, 0.025))
	_pieza(s, m_base, self)
	_pieza(ad, carbono if tipo == 4 and not "a" in extra or tipo == 3 and "n" in extra else m_adorno, self)
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	_caja(s, Vector3(0, top - 0.075, -0.45), Vector3(w * 1.44, 0.03, 1.0))
	_pieza(s, m_asiento if "a" in extra else m_base, self)
	# ---- asientos
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var baquet := tipo in [3, 4]
	for x: float in ([-cx] if tipo != 3 or "f" in extra else []) + [cx]:
		var z := -0.62
		_caja(s, Vector3(x, mesa - 0.42, z + 0.22), Vector3(0.50, 0.14, 0.52))
		_caja(s, Vector3(x, mesa - 0.10, z - 0.08), Vector3(0.46, 0.62, 0.12), Basis(Vector3.RIGHT, -0.22))
		for l: float in [-1.0, 1.0]:
			_caja(s, Vector3(x + l * 0.23, mesa - 0.10, z), Vector3(0.07, 0.50 if baquet else 0.34, 0.20), Basis(Vector3.RIGHT, -0.22))
			_caja(s, Vector3(x + l * 0.24, mesa - 0.35, z + 0.26), Vector3(0.07, 0.10, 0.46))
		_caja(s, Vector3(x, mesa + 0.27, z - 0.17), Vector3(0.30 if baquet else 0.24, 0.18, 0.09), Basis(Vector3.RIGHT, -0.15))
	_pieza(s, m_asiento, self)
	# ---- extras
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	if "j" in extra:
		for l: float in [-1.0, 1.0]:
			_barra(s, Vector3(l * (w * 0.68), top - 0.085, z0 - 0.03), Vector3(l * (w * 0.80), mesa - 0.45, z0 + 0.42), 0.038)
			_barra(s, Vector3(l * (w * 0.68), top - 0.15, -0.85), Vector3(l * (w * 0.68), top - 0.085, z0 - 0.03), 0.038)
			_barra(s, Vector3(l * (w * 0.68), top - 0.15, -0.85), Vector3(l * (w * 0.80), mesa - 0.5, -0.88), 0.038)
			_barra(s, Vector3(l * (w * 0.80), mesa - 0.02, -0.85), Vector3(l * (w * 0.80), mesa - 0.22, z0 + 0.20), 0.034)
		_barra(s, Vector3(-w * 0.68, top - 0.15, -0.85), Vector3(w * 0.68, top - 0.151, -0.85), 0.038)
		_barra(s, Vector3(-w * 0.68, top - 0.085, z0 - 0.03), Vector3(w * 0.68, top - 0.086, z0 - 0.03), 0.038)
	if "p" in extra:
		_barra(s, Vector3(0.02, mesa - 0.22, z0 - 0.16), Vector3(0.05, mesa + 0.02, z0 - 0.20), 0.022)
	else:
		_barra(s, Vector3(0.02, mesa - 0.22, z0 - 0.20), Vector3(0.03, mesa - 0.11, z0 - 0.22), 0.020)
	if "f" in extra:
		_barra(s, Vector3(-0.05, mesa - 0.20, z0 - 0.26), Vector3(-0.05, mesa + 0.05, z0 - 0.34), 0.026)
	_pieza(s, pintura if "j" in extra else _liso(Color(0.5, 0.5, 0.52), 0.3, 0.8), self)
	var pomo := MeshInstance3D.new()
	var bola := SphereMesh.new()
	bola.radius = 0.030
	bola.height = 0.060
	bola.radial_segments = 10
	bola.rings = 6
	pomo.mesh = bola
	pomo.material_override = m_adorno
	pomo.position = Vector3(0.05, mesa + 0.03, z0 - 0.20) if "p" in extra else Vector3(0.03, mesa - 0.10, z0 - 0.22)
	add_child(pomo)
	if "n" in extra:
		var bo := CylinderMesh.new()
		bo.top_radius = 0.085
		bo.bottom_radius = 0.085
		bo.height = 0.50
		var mi0 := MeshInstance3D.new()
		mi0.mesh = bo
		mi0.material_override = _liso(Color(0.05, 0.25, 0.75), 0.25, 0.3)
		mi0.position = Vector3(-cx, mesa - 0.24, 0.02)
		mi0.rotation.z = 0.35
		add_child(mi0)
	# capó propio, abombado: el de la carrocería se esconde porque por dentro es macizo
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	var hondo := caja.end.z - (z0 + 0.72)
	var capo := func(i: int, j: int) -> Vector3:
		var x := i / 4.0 - 1.0
		var q := j / 6.0
		return Vector3(x * w * lerpf(0.97, 0.90, q), mesa - 0.02 - 0.20 * q * q - 0.07 * x * x + (0.018 if absf(absf(x) - 0.5) < 0.1 else 0.0), z0 + 0.72 + hondo * q * 0.97)
	for i in 8:
		for j in 6:
			var p := [capo.call(i, j), capo.call(i + 1, j), capo.call(i + 1, j + 1), capo.call(i, j + 1)]
			var n: Vector3 = ((p[3] as Vector3) - p[0]).cross((p[1] as Vector3) - p[0]).normalized()
			for k in [0, 1, 2, 0, 2, 3]:
				s.set_normal(n)
				s.add_vertex(p[k])
	_pieza(s, pintura, self)
	# ---- relojes
	var fondo := Color(0.012, 0.012, 0.016) if q0[3] != "#f0f0ee" else Color(0.55, 0.55, 0.52)
	var yr := mesa + 0.055
	var zr := z0 + 0.128
	match tipo:
		4:
			# cuadro digital
			s = SurfaceTool.new()
			s.begin(Mesh.PRIMITIVE_TRIANGLES)
			_caja(s, Vector3(cx, yr, zr + 0.02), Vector3(0.34, 0.115, 0.004), Basis(Vector3.RIGHT, -0.28))
			_pieza(s, _luz(Color(0.010, 0.012, 0.020)), self)
			_esfera(Vector3(cx, yr + 0.002, zr + 0.012), 0.056, "rpm", 9000.0, 9, luz, Color(0.02, 0.02, 0.03))
			_cifras = Label3D.new()
			_cifras.pixel_size = 0.0008
			_cifras.font_size = 72
			_cifras.outline_size = 0
			_cifras.modulate = luz.lerp(Color.WHITE, 0.4)
			_cifras.position = Vector3(cx + 0.115, yr, zr + 0.010)
			_cifras.rotation = Vector3(0.28, PI, 0)
			add_child(_cifras)
		5:
			for k in 5:
				_esfera(Vector3(cx + 0.22 - k * 0.11, yr - 0.010, z0 + 0.198), 0.062 if k == 2 else 0.050, ["fijo", "fijo", "rpm", "vel", "fijo"][k], [1.0, 1.0, 8000.0, 300.0, 1.0][k], 8 if k == 2 else 6, luz, fondo)
		3:
			_esfera(Vector3(cx, yr + 0.005, z0 + 0.195), 0.075, "rpm", 9000.0, 9, luz, fondo)
			_esfera(Vector3(cx + 0.125, yr - 0.03, z0 + 0.19), 0.036, "vel", 300.0, 6, luz, fondo)
		2:
			_esfera(Vector3(cx + 0.085, yr - 0.005, zr + 0.015), 0.060, "rpm", 8000.0, 8, luz, fondo)
			_esfera(Vector3(cx - 0.085, yr - 0.005, zr + 0.015), 0.060, "vel", 260.0, 8, luz, fondo)
		1:
			_esfera(Vector3(cx + 0.11, yr + 0.005, z0 + 0.145), 0.066, "rpm", 7000.0, 7, luz, fondo)
			_esfera(Vector3(cx - 0.11, yr + 0.005, z0 + 0.145), 0.066, "vel", 280.0, 7, luz, fondo)
			for k in 3:
				_esfera(Vector3(-0.09 + k * 0.09, mesa - 0.10, z0 + 0.112), 0.034, "fijo", 1.0, 4, luz, fondo)
		_:
			_esfera(Vector3(cx + 0.055, yr + 0.008, zr), 0.066, "rpm", 9000.0, 9, luz, fondo)
			_esfera(Vector3(cx - 0.085, yr, zr), 0.056, "vel", 320.0, 8, luz, fondo)
			_esfera(Vector3(cx + 0.170, yr - 0.008, zr), 0.036, "fijo", 1.0, 4, luz, fondo)
	if "m" in extra:
		for k in 2:
			_esfera(Vector3(w * 0.80 - k * 0.012, mesa + 0.10 + k * 0.095, z0 + 0.40 - k * 0.07), 0.036, ["rpm", "fijo"][k], [11000.0, 1.0][k], 5, luz, Color(0.012, 0.012, 0.016))
	if "v" in extra:
		s = SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		var g := Basis(Vector3.UP, 0.42) if tipo == 0 else Basis.IDENTITY
		var ce := Vector3(0.0, mesa - 0.05, z0 + 0.045) if tipo == 0 else Vector3(0, mesa + 0.085, z0 + 0.20) if tipo in [1, 2, 6] else Vector3(0, mesa - 0.02, z0 + 0.16)
		_caja(s, ce, Vector3(0.25, 0.135, 0.018), g)
		_pieza(s, negro, self)
		s = SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		_caja(s, ce - g * Vector3(0, 0, 0.010), Vector3(0.235, 0.12, 0.002), g)
		_pieza(s, _luz(luz.lerp(Color(0.03, 0.05, 0.09), 0.86)), self)
		s = SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		for k in 7:
			_caja(s, ce + g * Vector3(-0.09 + k * 0.03, -0.045 + 0.014 * (1 + (k * 5) % 4), -0.012), Vector3(0.018, 0.028 * (1 + (k * 5) % 4), 0.001), g)
		_pieza(s, _luz(luz * 0.7), self)
	# ---- volante
	_volante = Node3D.new()
	_volante.transform = Transform3D(Basis(Vector3.RIGHT, -0.42), Vector3(cx, mesa + 0.02, z0 + 0.02))
	add_child(_volante)
	var gira := Node3D.new()
	gira.name = "gira"
	_volante.add_child(gira)
	var gordo: float = [0.030, 0.034, 0.020][q0[2]]
	var radio: float = [0.170, 0.168, 0.188][q0[2]]
	if q0[2] == 1:
		# achatado por abajo: el aro se hace a tramos
		s = SurfaceTool.new()
		s.begin(Mesh.PRIMITIVE_TRIANGLES)
		var pt := []
		for k in 25:
			var a := k * TAU / 24.0
			pt.append(Vector3(cos(a) * radio, maxf(sin(a) * radio, -radio * 0.72), 0))
		for k in 24:
			var d: Vector3 = pt[k + 1] - pt[k]
			if d.length() > 0.002:
				_caja(s, (pt[k] + pt[k + 1]) / 2.0, Vector3(d.length() + 0.008, gordo, gordo), Basis(Vector3.BACK, atan2(d.y, d.x)))
		_pieza(s, m_aro, gira)
	else:
		var t := TorusMesh.new()
		t.inner_radius = radio - gordo / 2
		t.outer_radius = radio + gordo / 2
		t.rings = 28
		t.ring_segments = 8
		var mi := MeshInstance3D.new()
		mi.mesh = t
		mi.rotation.x = PI / 2
		mi.material_override = m_aro
		gira.add_child(mi)
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	for a: float in {2: [0.0, PI], 3: [0.0, PI, -PI / 2], 4: [0.25, PI - 0.25, -0.75, PI + 0.75]}[int(q0[1])]:
		_caja(s, Vector3(cos(a), sin(a), 0) * 0.105, Vector3(0.125, 0.020 if q0[2] == 2 else 0.030, 0.012), Basis(Vector3.BACK, a))
	_pieza(s, _liso(Color(0.55, 0.56, 0.58), 0.3, 0.7) if q0[2] == 2 or tipo == 1 else carbono if tipo in [3, 4] else negro, gira)
	s = SurfaceTool.new()
	s.begin(Mesh.PRIMITIVE_TRIANGLES)
	_caja(s, Vector3(0, 0, 0.004), Vector3(0.12, 0.09, 0.034) if q0[1] != 3 or tipo in [2, 6] else Vector3(0.075, 0.075, 0.03))
	if q0[2] == 1:
		_caja(s, Vector3(0, radio, -0.004), Vector3(0.022, gordo * 1.1, gordo * 1.1))
	_pieza(s, m_adorno, gira)
	# espejo
	_espejo = SubViewport.new()
	_espejo.size = Vector2i(288, 88)
	_espejo.render_target_update_mode = SubViewport.UPDATE_DISABLED
	_espejo.msaa_3d = Viewport.MSAA_DISABLED
	add_child(_espejo)
	_cam = Camera3D.new()
	_cam.near = 0.3
	_cam.far = 190.0
	_cam.fov = 24.0
	_cam.cull_mask &= ~Sombras.CAPA
	_cam.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_espejo.add_child(_cam)
	_cam.position = Vector3(0, top - 0.1, caja.position.z - 0.2)
	var q := QuadMesh.new()
	q.size = Vector2(0.255, 0.075)
	var v := MeshInstance3D.new()
	v.mesh = q
	var mt := StandardMaterial3D.new()
	mt.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mt.disable_fog = true
	mt.albedo_texture = _espejo.get_texture()
	mt.uv1_scale = Vector3(-1, 1, 1)
	mt.uv1_offset = Vector3(1, 0, 0)
	v.material_override = mt
	v.position = Vector3(0, top - 0.155, z0 - 0.036)
	v.rotation.y = PI
	v.layers = 2
	add_child(v)

func _pieza(s: SurfaceTool, m: Material, padre: Node3D) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = s.commit()
	mi.material_override = m
	mi.layers = 1 | 2
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	padre.add_child(mi)

func _process(_dt: float) -> void:
	if not visible or coche == null:
		return
	(_volante.get_node("gira") as Node3D).rotation.z = coche.giro_suave * 1.9
	for q in _agujas:
		var v: float = coche.vel * 3.6 if q[1] == "vel" else coche.caja.rpm if q[1] == "rpm" else 0.42
		(q[0] as Node3D).rotation.z = lerpf(-0.75, 0.75, clampf(absf(v) / q[2], 0.0, 1.0)) * PI
	if _cifras:
		_cifras.text = str(int(absf(coche.vel) * 3.6))
	_n += 1
	if _n % CADA == 0 and Partida.ajustes["espejo"]:
		var t := coche.get_global_transform_interpolated()
		_cam.global_transform = Transform3D(t.basis * Basis(Vector3.RIGHT, -0.03), t * Vector3(0, ojo.y + 0.1, -2.5))
		_espejo.render_target_update_mode = SubViewport.UPDATE_ONCE
