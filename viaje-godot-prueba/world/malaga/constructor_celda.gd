class_name ConstructorCelda
# Convierte un archivo .cel en arrays listos para subir. Se ejecuta entero en un hilo de trabajo.
const L := 200.0
const TEX := 128
const TONOS := [Color(0.62, 0.50, 0.36), Color(0.68, 0.62, 0.52), Color(0.58, 0.36, 0.26), Color(0.50, 0.51, 0.54), Color(0.66, 0.54, 0.44), Color(0.72, 0.69, 0.62), Color(0.60, 0.44, 0.24)]
const LONAS := [Color(0.55, 0.05, 0.06), Color(0.05, 0.22, 0.12), Color(0.55, 0.42, 0.2), Color(0.08, 0.12, 0.32), Color(0.5, 0.48, 0.44)]
const G := 10.0
const UV0 := Vector2.ZERO
const TIERRA := Color(0.24, 0.22, 0.21, 1.0)
const ACERA := Color(0.30, 0.27, 0.25, 0.0)
const HORMIGON := Color(0.30, 0.30, 0.31, 0.0)

static func leer(b: PackedByteArray) -> Dictionary:
	if b.size() < 12:
		return {}
	var crudo := b.decode_u32(0)
	var tam := b.decode_u32(4)
	var tex := b.decode_u32(8)
	var texto := b.slice(12, 12 + tam).decompress(crudo, FileAccess.COMPRESSION_DEFLATE).get_string_from_utf8()
	var d: Variant = JSON.parse_string(texto)
	if not d is Dictionary:
		return {}
	d["tex"] = b.slice(12 + tam).decompress(tex, FileAccess.COMPRESSION_DEFLATE)
	return d

static func luz(tex: PackedByteArray, x: float, z: float) -> float:
	var i := clampi(int(x / L * (TEX - 1) + 0.5), 0, TEX - 1)
	var j := clampi(int(z / L * (TEX - 1) + 0.5), 0, TEX - 1)
	return tex[(j * TEX + i) * 4] / 255.0

static func azar(n: int) -> float:
	return float(hash(n) % 10007) / 10007.0

# Altura sobre la malla de 10 m, con la diagonal de (0,0) a (1,1): la misma con la que se cortó la calzada.
static func altura(h: PackedFloat32Array, x: float, z: float) -> float:
	var u := clampf(x / G, 0.0, 19.9999)
	var w := clampf(z / G, 0.0, 19.9999)
	var i := int(u)
	var j := int(w)
	u -= i
	w -= j
	var k := j * 21 + i
	if u >= w:
		return h[k] + (h[k + 1] - h[k]) * u + (h[k + 22] - h[k + 1]) * w
	return h[k] + (h[k + 22] - h[k + 21]) * u + (h[k + 21] - h[k]) * w

# Parte un segmento por las aristas de la malla para que siga el terreno sin hundirse ni flotar.
static func partir(a: Vector2, b: Vector2) -> PackedVector2Array:
	var t := [0.0, 1.0]
	var g := b - a
	for eje in 3:
		var p: float = [a.x, a.y, a.x - a.y][eje] / G
		var q: float = [b.x, b.y, b.x - b.y][eje] / G
		if absf(q - p) < 0.0001:
			continue
		for k in range(ceili(minf(p, q) + 0.001), floori(maxf(p, q) - 0.001) + 1):
			t.append((k - p) / (q - p))
	if t.size() > 2:
		t.sort()
	var r := PackedVector2Array()
	for k in t:
		var p := a + g * float(k)
		if r.is_empty() or r[-1].distance_to(p) > 0.04:
			r.push_back(p)
	if r.size() == 1:
		r.push_back(b)
	return r

static func construir(bytes: PackedByteArray) -> Dictionary:
	var d := leer(bytes)
	if d.is_empty():
		return {}
	var tex: PackedByteArray = d["tex"]
	var h := PackedFloat32Array()
	for q in d["h"]:
		h.push_back(q * 0.01)
	var suelo := Lote.new()
	var via := Lote.new()
	var muro := Lote.new()
	var detalle := Lote.new()
	var piso := PackedVector3Array()
	var pared := PackedVector3Array()
	var poste := PackedVector3Array()
	var arriba := Vector3.UP
	# terreno
	var nor := PackedVector3Array()
	for j in 21:
		for i in 21:
			var dx := h[j * 21 + mini(i + 1, 20)] - h[j * 21 + maxi(i - 1, 0)]
			var dz := h[mini(j + 1, 20) * 21 + i] - h[maxi(j - 1, 0) * 21 + i]
			var n := Vector3(-dx / (20.0 if i > 0 and i < 20 else 10.0), 1.0, -dz / (20.0 if j > 0 and j < 20 else 10.0)).normalized()
			nor.push_back(n)
			suelo.punto(Vector3(i * G, h[j * 21 + i] - 0.05, j * G), n, TIERRA)
	var huecos := {}
	for q in d.get("x", []):
		huecos[int(q)] = true
	for j in 20:
		for i in 20:
			var k := j * 21 + i
			var t := (j * 20 + i) * 2
			if not huecos.has(t):
				suelo.i.append_array([k, k + 1, k + 22])
			if not huecos.has(t + 1):
				suelo.i.append_array([k, k + 22, k + 21])
	# aceras y bordillos
	var p: Array = d.get("av", [])
	var base := suelo.v.size()
	for k in range(0, p.size(), 2):
		suelo.punto(Vector3(p[k], altura(h, p[k], p[k + 1]) + 0.14, p[k + 1]), _normal(nor, p[k], p[k + 1]), ACERA)
	suelo.tapa(d.get("ai", []), base)
	for l in d.get("bo", []):
		for k in range(0, l.size() - 2, 2):
			var c := partir(Vector2(l[k], l[k + 1]), Vector2(l[k + 2], l[k + 3]))
			for q in c.size() - 1:
				var a := Vector3(c[q].x, altura(h, c[q].x, c[q].y) + 0.14, c[q].y)
				var b := Vector3(c[q + 1].x, altura(h, c[q + 1].x, c[q + 1].y) + 0.14, c[q + 1].y)
				var g := (b - a).normalized()
				suelo.cuadro(a, b, b - Vector3(0, 0.19, 0), a - Vector3(0, 0.19, 0), Vector3(g.z, 0, -g.x), Color(0.42, 0.40, 0.37, 0.0))
	suelo.caras(piso)
	# calzada a nivel
	p = d.get("v", [])
	for k in range(0, p.size(), 2):
		via.punto(Vector3(p[k], altura(h, p[k], p[k + 1]), p[k + 1]), _normal(nor, p[k], p[k + 1]), Color(0, 0, 0))
	via.tapa(d.get("i", []), 0)
	# tableros: 0 talud, 1 puente, 2 túnel o trinchera
	for e in d.get("e", []):
		var a := Vector3(e[3], e[1], e[4])
		var b := Vector3(e[5], e[1], e[6])
		var a2 := Vector3(e[7], e[2], e[8])
		var b2 := Vector3(e[9], e[2], e[10])
		var n := (a2 - a).cross(b - a).normalized()
		via.cuadro(a, b, b2, a2, n if n.y > 0 else -n, Color(0, 0, 0))
		var tipo := int(e[0])
		var ta := altura(h, (a.x + b.x) / 2, (a.z + b.z) / 2)
		var tb := altura(h, (a2.x + b2.x) / 2, (a2.z + b2.z) / 2)
		if tipo == 2:
			_tunel(suelo, pared, piso, a, b, a2, b2, ta, tb, h)
			continue
		for lado in [[a, a2], [b, b2]]:
			var q: Vector3 = lado[0]
			var r: Vector3 = lado[1]
			var s := Vector3(r.x, r.y - 0.9 if tipo else altura(h, r.x, r.z) - 0.4, r.z)
			var t := Vector3(q.x, q.y - 0.9 if tipo else altura(h, q.x, q.z) - 0.4, q.z)
			var g := (r - q).normalized()
			suelo.cuadro(q, r, s, t, Vector3(g.z, 0, -g.x), HORMIGON, UV0, UV0, UV0, UV0, Vector2(0, maxf(0.0, q.y - ta)))
			if tipo == 0 and maxf(q.y - ta, r.y - tb) > 0.9:
				pared.append_array([q, r, s, q, s, t])
		if tipo:
			var y := Vector3(0, -0.9, 0)
			suelo.cuadro(a + y, a2 + y, b2 + y, b + y, Vector3.DOWN, HORMIGON * Color(0.7, 0.7, 0.7, 1), UV0, UV0, UV0, UV0, Vector2(0, 5.0))
	via.caras(piso)
	for q in d.get("p", []):
		var r := 0.6
		var y0 := altura(h, q[0], q[1]) - 0.5
		var alto: float = q[2] - 0.85 - y0
		for k in 4:
			var u := Vector3(r, 0, r).rotated(arriba, k * PI / 2) + Vector3(q[0], y0, q[1])
			var w := Vector3(r, 0, r).rotated(arriba, (k + 1) * PI / 2) + Vector3(q[0], y0, q[1])
			suelo.cuadro(u, w, w + arriba * alto, u + arriba * alto, Vector3(0, 0, 1).rotated(arriba, (k + 1) * PI / 2), HORMIGON)
			pared.append_array([u, w, w + arriba * 3.5, u, w + arriba * 3.5, u + arriba * 3.5])
	# marcas viales: tipo, distancia inicial y puntos (x, z, cota o SOBRE_SUELO)
	for m in d.get("m", []):
		var tipo := int(m[0])
		var s: float = m[1]
		var semi: float = [0.08, 0.07, 0.17, 0.26][tipo]
		var col := Color(1.0, 1.0 if tipo == 1 else 0.0, 1.0 if tipo == 2 else 0.0)
		for k in range(2, m.size() - 3, 3):
			s = _raya(via, h, nor, m, k, s, semi, col)
	# guardarraíles y barreras
	for m in d.get("r", []):
		for k in range(0, m.size() - 3, 3):
			var c := PackedVector2Array([Vector2(m[k], m[k + 1]), Vector2(m[k + 3], m[k + 4])])
			var propia: bool = m[k + 2] > -9000.0
			if not propia:
				c = partir(c[0], c[1])
			for q in c.size() - 1:
				var a := Vector3(c[q].x, m[k + 2] if propia else altura(h, c[q].x, c[q].y), c[q].y)
				var b := Vector3(c[q + 1].x, m[k + 5] if propia else altura(h, c[q + 1].x, c[q + 1].y), c[q + 1].y)
				var g := (b - a).normalized()
				var o := Vector3(-g.z, 0, g.x).normalized() * 0.11
				var y := Vector3(0, 0.82, 0)
				a.y -= 0.08
				b.y -= 0.08
				suelo.cuadro(a - o, b - o, b - o + y, a - o + y, -o.normalized(), Color(0.45, 0.45, 0.46, 0.0))
				suelo.cuadro(a + o, b + o, b + o + y, a + o + y, o.normalized(), Color(0.45, 0.45, 0.46, 0.0))
				suelo.cuadro(a - o + y, b - o + y, b + o + y, a + o + y, arriba, Color(0.5, 0.5, 0.5, 0.0))
				var t := Vector3(0, 2.0, 0)
				pared.append_array([a, b, b + t, a, b + t, a + t])
	# borde de la calzada: una pared invisible que solo ven los coches de carreras y el del jugador
	var borde := PackedVector3Array()
	for m in d.get("q", []):
		for k in range(0, m.size() - 3, 3):
			var c := PackedVector2Array([Vector2(m[k], m[k + 1]), Vector2(m[k + 3], m[k + 4])])
			var propia: bool = m[k + 2] > -9000.0
			if not propia:
				c = partir(c[0], c[1])
			for q in c.size() - 1:
				var a := Vector3(c[q].x, m[k + 2] if propia else altura(h, c[q].x, c[q].y), c[q].y)
				var b := Vector3(c[q + 1].x, m[k + 5] if propia else altura(h, c[q + 1].x, c[q + 1].y), c[q + 1].y)
				# en un tablero la pared nace por encima de él: por debajo puede pasar otra calle
				var pie := 0.4 if propia else -0.8
				a.y += pie
				b.y += pie
				var t := Vector3(0, 1.8 - pie, 0)
				borde.append_array([a, b, b + t, a, b + t, a + t])
	# edificios
	var toldos := []
	var balcones := []
	for e in d.get("bb", []):
		Edificios.poner(e, h, muro, suelo, detalle, pared, toldos, balcones, tex)
	# campos de fútbol: ya vienen cortados por la malla del terreno
	var campo := Lote.new()
	for q in d.get("cp", []):
		var u := Vector2(q[2], q[3])
		var col := Color(q[6] / 4.0, q[7], 0.0, 1.0)
		var semi := Vector2(q[4], q[5]) * 0.5
		var pts: Array = q[8]
		var ini := campo.v.size()
		for k in range(0, pts.size(), 2):
			var r := Vector2(pts[k] - q[0], pts[k + 1] - q[1])
			campo.punto(Vector3(pts[k], altura(h, pts[k], pts[k + 1]) + 0.05, pts[k + 1]), _normal(nor, pts[k], pts[k + 1]), col, semi)
			campo.uv[-1] = Vector2(r.dot(u), r.dot(Vector2(-u.y, u.x)))
		campo.tapa(q[9], ini)
	var porterias := []
	var focos := []
	for q in d.get("po", []):
		porterias.append([Transform3D(Basis(arriba, q[3]).scaled_local(Vector3.ONE * float(q[4])), Vector3(q[0], q[2], q[1])), Color(0.55, 1.5, 1.6, 1.75)])
	for q in d.get("fo", []):
		_tronco(poste, q[0], q[2], q[1], 0.2)
		focos.append([Transform3D(Basis(arriba, q[3]).scaled_local(Vector3.ONE * float(q[4])), Vector3(q[0], q[2], q[1])), Color(0.2, 1, 1, 1)])
	# objetos repetidos
	var farolas := []
	var arboles := []
	var palmeras := []
	var chevrones := []
	for q in d.get("l", []):
		var y := altura(h, q[0], q[1])
		_tronco(poste, q[0], y, q[1], 0.10)
		farolas.append([Transform3D(Basis(arriba, atan2(q[2], q[3])), Vector3(q[0], y, q[1])), Color(luz(tex, q[0], q[1]), 1, 1, 1)])
	for q in d.get("t", []):
		var k := hash(Vector2(q[0], q[1]))
		var y := altura(h, q[0], q[1])
		_tronco(poste, q[0], y, q[1], 0.20)
		var t := Transform3D(Basis(arriba, azar(k) * TAU).scaled(Vector3.ONE * q[3]), Vector3(q[0], y - 0.05, q[1]))
		var f := 0.8 + 0.4 * azar(k + 1)
		(palmeras if int(q[2]) == 1 else arboles).append([t, Color(luz(tex, q[0], q[1]), f, f, f)])
	for q in d.get("c", []):
		# la cara del panel mira hacia quien se acerca; la flecha señala el giro
		var g := Vector3(q[2], 0, q[3])
		var b := Basis(Vector3(-g.z, 0, g.x) * float(q[4]), arriba, -g)
		chevrones.append([Transform3D(b, Vector3(q[0], altura(h, q[0], q[1]) + 0.1, q[1])), Color(luz(tex, q[0], q[1]), 1, 1, 1)])
	return {"suelo": suelo.arrays(), "via": via.arrays(), "muro": muro.arrays(), "detalle": detalle.arrays(), "campo": campo.arrays(), "poste": poste, "borde": borde, "piso": piso, "pared": pared, "tex": tex, "alturas": h,
		"objetos": {"farola": farolas, "arbol": arboles, "palmera": palmeras, "chevron": chevrones, "toldo": toldos, "balcon": balcones, "porteria": porterias, "foco_campo": focos},
		"hay": {"via": via.i.size() > 0, "muro": muro.i.size() > 0, "detalle": detalle.i.size() > 0, "campo": campo.i.size() > 0}}

# Prisma de choque para farolas y troncos.
static func _tronco(p: PackedVector3Array, x: float, y0: float, z: float, r: float) -> void:
	var e := [Vector3(x - r, y0, z - r), Vector3(x + r, y0, z - r), Vector3(x + r, y0, z + r), Vector3(x - r, y0, z + r)]
	var y := Vector3(0, 2.4, 0)
	for k in 4:
		var a: Vector3 = e[k]
		var b: Vector3 = e[(k + 1) % 4]
		p.append_array([a, b, b + y, a, b + y, a + y])

static func _normal(nor: PackedVector3Array, x: float, z: float) -> Vector3:
	return nor[clampi(int(z / G + 0.5), 0, 20) * 21 + clampi(int(x / G + 0.5), 0, 20)]

# Cinta de pintura pegada al terreno (o a su tablero). Devuelve la distancia acumulada.
static func _raya(via: Lote, h: PackedFloat32Array, nor: PackedVector3Array, m: Array, k: int, s: float, semi: float, col: Color) -> float:
	var c := PackedVector2Array([Vector2(m[k], m[k + 1]), Vector2(m[k + 3], m[k + 4])])
	var propia: bool = m[k + 2] > -9000.0
	if not propia:
		c = partir(c[0], c[1])
	for q in c.size() - 1:
		var g := c[q + 1] - c[q]
		var largo := g.length()
		if largo < 0.03:
			continue
		var o := Vector2(-g.y, g.x) / largo * semi
		var e := [c[q] - o, c[q] + o, c[q + 1] + o, c[q + 1] - o]
		var v := []
		for w in 4:
			var y: float = (m[k + 2] if w < 2 else m[k + 5]) if propia else altura(h, e[w].x, e[w].y)
			v.append(Vector3(e[w].x, y + 0.022, e[w].y))
		via.cuadro(v[0], v[1], v[2], v[3], Vector3.UP if propia else _normal(nor, c[q].x, c[q].y), col, Vector2(-1, s), Vector2(1, s), Vector2(1, s + largo), Vector2(-1, s + largo))
		s += largo
	return s

# Túnel: paredes, techo y una tira de luz. Donde el terreno aún no lo cubre es una trinchera abierta.
static func _tunel(suelo: Lote, pared: PackedVector3Array, piso: PackedVector3Array, a: Vector3, b: Vector3, a2: Vector3, b2: Vector3, ta: float, tb: float, h: PackedFloat32Array) -> void:
	var techo := minf(ta - a.y, tb - a2.y) > 6.0
	var centro := (a + b) / 2.0
	for lado in [[a, a2], [b, b2]]:
		var q: Vector3 = lado[0]
		var r: Vector3 = lado[1]
		var y1 := Vector3(0, 6.0 if techo else clampf(maxf(altura(h, q.x, q.z), ta) - q.y + 0.4, 0.8, 7.5), 0)
		var y2 := Vector3(0, 6.0 if techo else clampf(maxf(altura(h, r.x, r.z), tb) - r.y + 0.4, 0.8, 7.5), 0)
		var g := (r - q).normalized()
		var n := Vector3(g.z, 0, -g.x)
		if n.dot(centro - q) < 0.0:
			n = -n
		suelo.cuadro(q, r, r + y2, q + y1, n, Color(0.52, 0.43, 0.35, 0.0) if techo else HORMIGON)
		pared.append_array([q, r, r + y2, q, r + y2, q + y1])
		if techo:
			var z := n * 0.03
			suelo.cuadro(q + z + Vector3(0, 4.4, 0), r + z + Vector3(0, 4.4, 0), r + z + Vector3(0, 4.65, 0), q + z + Vector3(0, 4.65, 0), n, Color(1.0, 0.72, 0.42, 0.5))
	if techo:
		var y := Vector3(0, 6.0, 0)
		suelo.cuadro(a + y, b + y, b2 + y, a2 + y, Vector3.DOWN, HORMIGON * Color(0.6, 0.6, 0.6, 1))
		pared.append_array([a + y, b + y, b2 + y, a + y, b2 + y, a2 + y])

static func _franja(l: Lote, a: Vector3, b: Vector3, fuera: Vector3, y0: float, y1: float, sale: float, rel: float, col: Color) -> void:
	var g := (b - a).normalized() * sale
	var p := Vector3(a.x, 0, a.z) - g + fuera * sale
	var q := Vector3(b.x, 0, b.z) + g + fuera * sale
	var u := Vector3(0, y0, 0)
	var w := Vector3(0, y1, 0)
	var m := Vector3(a.x, 0, a.z)
	var r := Vector3(b.x, 0, b.z)
	col.a = 0.0
	l.cuadro(p + u, q + u, q + w, p + w, fuera, col, UV0, UV0, UV0, UV0, Vector2(0, rel))
	l.cuadro(m + u, r + u, q + u, p + u, Vector3.DOWN, col * Color(0.5, 0.5, 0.5, 1), UV0, UV0, UV0, UV0, Vector2(0, rel))
	l.cuadro(m + w, r + w, q + w, p + w, Vector3.UP, col, UV0, UV0, UV0, UV0, Vector2(0, rel))
