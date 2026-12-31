class_name ConstructorCelda
# Convierte un archivo .cel en arrays listos para subir. Se ejecuta entero en un hilo de trabajo.
const L := 200.0
const TEX := 128
const TONOS := [Color(0.62, 0.50, 0.36), Color(0.68, 0.62, 0.52), Color(0.58, 0.36, 0.26), Color(0.50, 0.51, 0.54), Color(0.66, 0.54, 0.44), Color(0.72, 0.69, 0.62), Color(0.60, 0.44, 0.24)]
const LONAS := [Color(0.55, 0.05, 0.06), Color(0.05, 0.22, 0.12), Color(0.55, 0.42, 0.2), Color(0.08, 0.12, 0.32), Color(0.5, 0.48, 0.44)]
const ACERA := Color(0.30, 0.27, 0.25, 0.0)
const HORMIGON := Color(0.30, 0.30, 0.31, 0.0)

static func leer(ruta: String) -> Dictionary:
	var b := FileAccess.get_file_as_bytes(ruta)
	if b.size() < 12:
		return {}
	var crudo := b.decode_u32(0)
	var tam := b.decode_u32(4)
	var tex := b.decode_u32(8)
	var texto := b.slice(12, 12 + tam).decompress(crudo, FileAccess.COMPRESSION_DEFLATE).get_string_from_utf8()
	var d: Dictionary = JSON.parse_string(texto)
	d["tex"] = b.slice(12 + tam).decompress(tex, FileAccess.COMPRESSION_DEFLATE)
	return d

static func luz(tex: PackedByteArray, x: float, z: float) -> float:
	var i := clampi(int(x / L * (TEX - 1) + 0.5), 0, TEX - 1)
	var j := clampi(int(z / L * (TEX - 1) + 0.5), 0, TEX - 1)
	return tex[(j * TEX + i) * 4] / 255.0

static func azar(n: int) -> float:
	return float(hash(n) % 10007) / 10007.0

static func construir(ruta: String) -> Dictionary:
	var d := leer(ruta)
	if d.is_empty():
		return {}
	var tex: PackedByteArray = d["tex"]
	var suelo := Lote.new()
	var via := Lote.new()
	var muro := Lote.new()
	var piso := PackedVector3Array()
	var pared := PackedVector3Array()
	var poste := PackedVector3Array()
	var detalle := Lote.new()
	var arriba := Vector3.UP
	suelo.cuadro(Vector3(0, -0.05, 0), Vector3(L, -0.05, 0), Vector3(L, -0.05, L), Vector3(0, -0.05, L), arriba, Color(0.24, 0.22, 0.21, 1.0))
	# aceras y bordillos
	var p: Array = d["av"]
	var base := suelo.v.size()
	for k in range(0, p.size(), 2):
		suelo.punto(Vector3(p[k], 0.14, p[k + 1]), arriba, ACERA)
	suelo.tapa(d["ai"], base)
	for l in d["bo"]:
		for k in range(0, l.size() - 2, 2):
			var a := Vector3(l[k], 0.14, l[k + 1])
			var b := Vector3(l[k + 2], 0.14, l[k + 3])
			var g := (b - a).normalized()
			suelo.cuadro(a, b, b - Vector3(0, 0.19, 0), a - Vector3(0, 0.19, 0), Vector3(g.z, 0, -g.x), Color(0.42, 0.40, 0.37, 0.0))
	suelo.caras(piso)
	# calzada a nivel
	p = d["v"]
	for k in range(0, p.size(), 2):
		via.punto(Vector3(p[k], 0, p[k + 1]), arriba, Color(0, 0, 0))
	via.tapa(d["i"], 0)
	# tableros elevados
	for e in d["e"]:
		var a := Vector3(e[3], e[1], e[4])
		var b := Vector3(e[5], e[1], e[6])
		var a2 := Vector3(e[7], e[2], e[8])
		var b2 := Vector3(e[9], e[2], e[10])
		var nor := (a2 - a).cross(b - a).normalized()
		via.cuadro(a, b, b2, a2, nor if nor.y > 0 else -nor, Color(0, 0, 0))
		for lado in [[a, a2], [b, b2]]:
			var q: Vector3 = lado[0]
			var r: Vector3 = lado[1]
			var s := Vector3(r.x, r.y - 0.9 if e[0] else -0.1, r.z)
			var t := Vector3(q.x, q.y - 0.9 if e[0] else -0.1, q.z)
			var g := (r - q).normalized()
			suelo.cuadro(q, r, s, t, Vector3(g.z, 0, -g.x), HORMIGON)
			if not e[0] and maxf(q.y, r.y) > 0.9:
				pared.append_array([q, r, s, q, s, t])
		if e[0]:
			var y := Vector3(0, -0.9, 0)
			suelo.cuadro(a + y, a2 + y, b2 + y, b + y, Vector3.DOWN, HORMIGON * 0.7)
	via.caras(piso)
	for q in d["p"]:
		var r := 0.6
		var h: float = q[2] - 0.85
		for k in 4:
			var u := Vector3(r, 0, r).rotated(arriba, k * PI / 2) + Vector3(q[0], 0, q[1])
			var w := Vector3(r, 0, r).rotated(arriba, (k + 1) * PI / 2) + Vector3(q[0], 0, q[1])
			suelo.cuadro(u, w, w + arriba * h, u + arriba * h, Vector3(0, 0, 1).rotated(arriba, (k + 1) * PI / 2), HORMIGON)
			pared.append_array([u, w, w + arriba * 3.0, u, w + arriba * 3.0, u + arriba * 3.0])
	# marcas viales: tipo, distancia inicial y puntos (x, z, altura)
	for m in d["m"]:
		var tipo := int(m[0])
		var s: float = m[1]
		var semi: float = [0.08, 0.07, 0.17, 0.26][tipo]
		var col := Color(1.0, 1.0 if tipo == 1 else 0.0, 1.0 if tipo == 2 else 0.0)
		for k in range(2, m.size() - 3, 3):
			var a := Vector3(m[k], m[k + 2] + 0.02, m[k + 1])
			var b := Vector3(m[k + 3], m[k + 5] + 0.02, m[k + 4])
			var g := b - a
			var largo := g.length()
			if largo < 0.05:
				continue
			var o := Vector3(-g.z, 0, g.x) / largo * semi
			via.cuadro(a - o, a + o, b + o, b - o, arriba, col, Vector2(-1, s), Vector2(1, s), Vector2(1, s + largo), Vector2(-1, s + largo))
			s += largo
	# guardarraíles
	for m in d["r"]:
		for k in range(0, m.size() - 3, 3):
			var a := Vector3(m[k], m[k + 2], m[k + 1])
			var b := Vector3(m[k + 3], m[k + 5], m[k + 4])
			var g := (b - a).normalized()
			var o := Vector3(-g.z, 0, g.x) * 0.11
			var y := Vector3(0, 0.82, 0)
			suelo.cuadro(a - o, b - o, b - o + y, a - o + y, -o.normalized(), Color(0.45, 0.45, 0.46, 0.0))
			suelo.cuadro(a + o, b + o, b + o + y, a + o + y, o.normalized(), Color(0.45, 0.45, 0.46, 0.0))
			suelo.cuadro(a - o + y, b - o + y, b + o + y, a + o + y, arriba, Color(0.5, 0.5, 0.5, 0.0))
			var t := Vector3(0, 1.9, 0)
			pared.append_array([a, b, b + t, a, b + t, a + t])
	# edificios
	var toldos := []
	var balcones := []
	for e in d["b"]:
		_edificio(e, muro, suelo, detalle, pared, toldos, balcones, tex)
	# objetos repetidos
	var farolas := []
	var arboles := []
	var palmeras := []
	var chevrones := []
	for q in d["l"]:
		_tronco(poste, q[0], q[1], 0.10)
		farolas.append([Transform3D(Basis(arriba, atan2(q[2], q[3])), Vector3(q[0], 0.0, q[1])), Color(luz(tex, q[0], q[1]), 1, 1, 1)])
	for q in d["t"]:
		var k := hash(Vector2(q[0], q[1]))
		_tronco(poste, q[0], q[1], 0.20)
		var t := Transform3D(Basis(arriba, azar(k) * TAU).scaled(Vector3.ONE * q[3]), Vector3(q[0], 0, q[1]))
		var f := 0.8 + 0.4 * azar(k + 1)
		(palmeras if int(q[2]) == 1 else arboles).append([t, Color(luz(tex, q[0], q[1]), f, f, f)])
	for q in d["c"]:
		# la cara del panel mira hacia quien se acerca; la flecha señala el giro
		var g := Vector3(q[2], 0, q[3])
		var b := Basis(Vector3(-g.z, 0, g.x) * float(q[4]), arriba, -g)
		chevrones.append([Transform3D(b, Vector3(q[0], 0.1, q[1])), Color(luz(tex, q[0], q[1]), 1, 1, 1)])
	return {"suelo": suelo.arrays(), "via": via.arrays(), "muro": muro.arrays(), "detalle": detalle.arrays(), "poste": poste, "piso": piso, "pared": pared, "tex": tex,
		"objetos": {"farola": farolas, "arbol": arboles, "palmera": palmeras, "chevron": chevrones, "toldo": toldos, "balcon": balcones},
		"hay": {"via": via.i.size() > 0, "muro": muro.i.size() > 0, "detalle": detalle.i.size() > 0}}

# Prisma de choque para farolas y troncos.
static func _tronco(p: PackedVector3Array, x: float, z: float, r: float) -> void:
	var e := [Vector3(x - r, 0, z - r), Vector3(x + r, 0, z - r), Vector3(x + r, 0, z + r), Vector3(x - r, 0, z + r)]
	var y := Vector3(0, 2.4, 0)
	for k in 4:
		var a: Vector3 = e[k]
		var b: Vector3 = e[(k + 1) % 4]
		p.append_array([a, b, b + y, a, b + y, a + y])

static func _edificio(e: Array, muro: Lote, suelo: Lote, detalle: Lote, pared: PackedVector3Array, toldos: Array, balcones: Array, tex: PackedByteArray) -> void:
	var sem := int(e[1])
	var calle := int(e[2]) == 1
	var plantas := maxi(1, roundi((float(e[0]) - 0.4) / 3.2))
	var alto := 0.4 + 3.2 * plantas
	var pts := PackedVector2Array()
	for k in range(3, e.size(), 2):
		pts.push_back(Vector2(e[k], e[k + 1]))
	var col: Color = TONOS[sem % TONOS.size()]
	col = col * (0.85 + 0.3 * azar(sem * 31 + pts.size()))
	# estilo de ventana (0-5); los bloques altos y grandes tiran a moderno
	var estilo: int = [0, 1, 1, 3, 0, 2][(sem / 7) % 6] if plantas < 9 else [2, 5, 0][sem % 3]
	col.a = estilo / 8.0
	var n := pts.size()
	for k in n:
		var a := pts[k]
		var b := pts[(k + 1) % n]
		var largo := a.distance_to(b)
		if largo < 0.1:
			continue
		var g := (b - a) / largo
		var fuera := Vector3(g.y, 0, -g.x)
		var a0 := Vector3(a.x, -0.05, a.y)
		var b0 := Vector3(b.x, -0.05, b.y)
		var sube := Vector3(0, alto + 0.05, 0)
		var huecos := roundi(largo / 3.0)
		# UV: x en huecos, y en plantas. UV2: x = semilla del muro, y = 1 si da a la calle y tiene bajos comerciales
		var t2 := Vector2(sem + k * 61, (1.0 if calle and huecos > 0 else 0.0) + (2.0 if huecos == 0 else 0.0))
		var ux := float(maxi(huecos, 1))
		var uy := float(plantas)
		muro.cuadro(a0, b0, b0 + sube, a0 + sube, fuera, col, Vector2(0, 0), Vector2(ux, 0), Vector2(ux, uy), Vector2(0, uy), t2)
		var y := Vector3(0, minf(alto, 7.0), 0)
		pared.append_array([a0, b0, b0 + y, a0, b0 + y, a0 + y])
		if not calle or largo < 1.0:
			continue
		# cornisas: rompen la rejilla de ventanas y dan sombra
		_franja(detalle, a0, b0, fuera, alto - 0.35, alto + 0.12, 0.30, Color(col.r, col.g, col.b, 0.0) * 1.15)
		if plantas > 1:
			_franja(detalle, a0, b0, fuera, 3.42, 3.62, 0.14, Color(col.r, col.g, col.b, 0.0) * 1.1)
		if huecos == 0:
			continue
		var ancho := largo / huecos
		var giro := Basis(Vector3.UP, atan2(fuera.x, fuera.z))
		for h in huecos:
			var c := a + g * (h + 0.5) * ancho
			var brillo := luz(tex, clampf(c.x, 0, L), clampf(c.y, 0, L))
			var r := azar(sem * 977 + k * 53 + h)
			if plantas > 1 and r < 0.42 and toldos.size() < 90 and brillo > 0.04:
				var lona: Color = LONAS[(sem + h / 3) % LONAS.size()]
				toldos.append([Transform3D(giro.scaled_local(Vector3(minf(1.0, ancho / 3.6), 1, 1)), Vector3(c.x, 0.0, c.y)), Color(brillo, lona.r * 1.6, lona.g * 1.6, lona.b * 1.6)])
			if (estilo == 1 or estilo == 3) and (h + sem) % 2 == 0 and balcones.size() < 160:
				for f in range(1, mini(plantas, 4)):
					balcones.append([Transform3D(giro, Vector3(c.x, 0.4 + 3.2 * f + 0.02, c.y)), Color(brillo * 0.5, 1, 1, 1)])
	var ind := Geometry2D.triangulate_polygon(pts)
	var base := suelo.v.size()
	for q in pts:
		suelo.punto(Vector3(q.x, alto, q.y), Vector3.UP, Color(0.09, 0.08, 0.08, 0.0))
	suelo.tapa(ind, base)

static func _franja(l: Lote, a: Vector3, b: Vector3, fuera: Vector3, y0: float, y1: float, sale: float, col: Color) -> void:
	var g := (b - a).normalized() * sale
	var p := Vector3(a.x, 0, a.z) - g + fuera * sale
	var q := Vector3(b.x, 0, b.z) + g + fuera * sale
	var u := Vector3(0, y0, 0)
	var w := Vector3(0, y1, 0)
	var m := Vector3(a.x, 0, a.z)
	var r := Vector3(b.x, 0, b.z)
	col.a = 0.0
	l.cuadro(p + u, q + u, q + w, p + w, fuera, col)
	l.cuadro(m + u, r + u, q + u, p + u, Vector3.DOWN, col * Color(0.5, 0.5, 0.5, 1))
	l.cuadro(m + w, r + w, q + w, p + w, Vector3.UP, col)
