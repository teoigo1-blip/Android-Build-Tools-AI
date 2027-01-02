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
# firmes que no se conducen: losa, asfalto, tierra, carril bici, balasto, (piscina), goma, hormigón, césped cuidado y arena
const FIRME := [Color(0.35, 0.31, 0.27, 0.0), Color(0.105, 0.105, 0.115, 0.1), Color(0.29, 0.22, 0.145, 0.1), Color(0.23, 0.095, 0.07, 0.1), Color(0.21, 0.195, 0.18, 0.1), Color(0, 0, 0, 0.75),
	Color(0.30, 0.13, 0.075, 0.1), Color(0.31, 0.31, 0.30, 0.1), Color(0.10, 0.19, 0.065, 0.1), Color(0.45, 0.37, 0.25, 0.1)]
# mismo orden que OB en herramientas/geo/provincia.py; desde el 15 son grandes y se ven de lejos
const FICHA := {0: 0, 1: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 7, 9: 6}
const ENSERES := ["banco", "contenedor", "fuente", "marquesina", "estatua", "juegos", "valla_publi", "kiosco", "bandera", "coche_aparcado", "velero", "lancha", "canasta", "red_tenis", "jaula_padel",
	"torre_electrica", "aerogenerador", "antena", "deposito", "chimenea", "grua", "papelera", "hidrante", "buzon", "armario", "aparcabici"]
const CHAPAS := [Color(0.60, 0.61, 0.63), Color(0.08, 0.08, 0.09), Color(0.24, 0.25, 0.27), Color(0.40, 0.05, 0.04), Color(0.06, 0.12, 0.30), Color(0.62, 0.60, 0.55), Color(0.20, 0.23, 0.18)]
const CUBAS := [Color(0.07, 0.24, 0.10), Color(0.05, 0.14, 0.38), Color(0.58, 0.44, 0.04), Color(0.20, 0.21, 0.22)]
const APARCADOS := [Color(0.78, 0.79, 0.80), Color(0.60, 0.62, 0.65), Color(0.36, 0.38, 0.41), Color(0.82, 0.82, 0.80), Color(0.12, 0.20, 0.44), Color(0.50, 0.06, 0.05), Color(0.07, 0.07, 0.08), Color(0.66, 0.66, 0.68), Color(0.52, 0.46, 0.36), Color(0.14, 0.30, 0.24)]
static var plantillas := []      # arrays de cada enser, leídos una vez en el hilo principal
const RODADO := {2: Color(0.52, 0.40, 0.26, 0.12)}      # tierra pisada de los carriles
const HORMIGON := Color(0.30, 0.30, 0.31, 0.0)

# Celda: JSON comprimido + mallas y alturas en enteros de 16 bits (diferencias, un plano por byte) + textura RGBA. Ver `empaquetar` en provincia.py.
static func leer(b: PackedByteArray) -> Dictionary:
	if b.size() < 20:
		return {}
	var crudo := b.decode_u32(0)
	var tam := b.decode_u32(4)
	var crudo2 := b.decode_u32(8)
	var tam2 := b.decode_u32(12)
	var tex := b.decode_u32(16)
	var d: Variant = JSON.parse_string(b.slice(20, 20 + tam).decompress(crudo, FileAccess.COMPRESSION_DEFLATE).get_string_from_utf8())
	if not d is Dictionary:
		return {}
	var w := b.slice(20 + tam, 20 + tam + tam2).decompress(crudo2, FileAccess.COMPRESSION_DEFLATE)
	d["tex"] = b.slice(20 + tam + tam2).decompress(tex, FileAccess.COMPRESSION_DEFLATE)
	var n := w.size() / 2
	if n < 441:
		return {}
	var h := PackedInt32Array()
	h.resize(441)
	for k in 441:
		var x := w[k] | w[k + n] << 8
		if x > 32767:
			x -= 65536
		if k == 0:
			x = int(d["h0"])
		elif k < 21:
			x += h[k - 1]
		elif k % 21 == 0:
			x += h[k - 21]
		else:
			x += h[k - 1] + h[k - 21] - h[k - 22]
		h[k] = x
	d["h"] = h
	var o := 441
	var nf := int(d.get("nf", 0))
	if nf > 0:
		# cuadros de 2,5 m: número de cuadro y 25 diferencias de altura, un plano por nudo
		var f := PackedInt32Array()
		f.resize(nf * 26)
		for e in 26:
			var s := 0
			for k in nf:
				var x := w[o + k] | w[o + k + n] << 8
				s += x - 65536 if x > 32767 else x
				f[k * 26 + e] = s
			o += nf
		d["f"] = f
	for g: Array in d["g"]:
		var nv := int(g[1])
		var nt := int(g[2])
		var v := PackedFloat32Array()
		v.resize(nv * 2)
		for e in 2:
			var s := 0
			for k in nv:
				var x := w[o + k] | w[o + k + n] << 8
				s += x - 65536 if x > 32767 else x
				v[k * 2 + e] = s * 0.01
			o += nv
		var ix := PackedInt32Array()
		ix.resize(nt * 3)
		var s := 0
		for k in nt:
			var x := w[o + k] | w[o + k + n] << 8
			s += x - 65536 if x > 32767 else x
			ix[k * 3] = s
			for e in [1, 2]:
				x = w[o + nt * e + k] | w[o + nt * e + k + n] << 8
				ix[k * 3 + e] = s + (x - 65536 if x > 32767 else x)
		o += nt * 3
		var clave: String = g[0]
		if clave == "v":
			d["v"] = v
			d["i"] = ix
		elif clave == "av":
			d["av"] = v
			d["ai"] = ix
		else:
			var q := clave.left(2)
			if not d.has(q):
				d[q] = []
			d[q].append([int(clave.substr(2)), v, ix])
	return d

static func luz(tex: PackedByteArray, x: float, z: float) -> float:
	var i := clampi(int(x / L * (TEX - 1) + 0.5), 0, TEX - 1)
	var j := clampi(int(z / L * (TEX - 1) + 0.5), 0, TEX - 1)
	return tex[(j * TEX + i) * 4] / 255.0

static func azar(n: int) -> float:
	return float(hash(n) % 10007) / 10007.0

# Alturas de la celda: 441 nudos de 10 m, 400 índices (dónde empieza el cuadro fino, o -1) y 25 nudos de 2,5 m por cuadro fino.
static func relieve(d: Dictionary) -> PackedFloat32Array:
	var h := PackedFloat32Array()
	var f: PackedInt32Array = d.get("f", PackedInt32Array())
	h.resize(841 + f.size() / 26 * 25)
	for k in 441:
		h[k] = d["h"][k] * 0.01
	for k in 400:
		h[441 + k] = -1.0
	for b in f.size() / 26:
		var q := f[b * 26]
		var k := q / 20 * 21 + q % 20
		var o := 841 + b * 25
		for e in 25:
			var u := (e % 5) * 0.25
			var w := (e / 5) * 0.25
			var y := h[k] + (h[k + 1] - h[k]) * u + (h[k + 22] - h[k + 1]) * w if u >= w else h[k] + (h[k + 22] - h[k + 21]) * u + (h[k + 21] - h[k]) * w
			h[o + e] = y + f[b * 26 + 1 + e] * 0.01
		h[441 + q] = o
	return h

# Altura sobre la malla, con la diagonal de (0,0) a (1,1): la misma con la que se cortó la calzada.
static func altura(h: PackedFloat32Array, x: float, z: float) -> float:
	var u := clampf(x / G, 0.0, 19.9999)
	var w := clampf(z / G, 0.0, 19.9999)
	var i := int(u)
	var j := int(w)
	u -= i
	w -= j
	var k := j * 21 + i
	var f := int(h[441 + j * 20 + i])
	if f > 0:
		u *= 4.0
		w *= 4.0
		i = int(u)
		j = int(w)
		u -= i
		w -= j
		k = f + j * 5 + i
		if u >= w:
			return h[k] + (h[k + 1] - h[k]) * u + (h[k + 6] - h[k + 1]) * w
		return h[k] + (h[k + 6] - h[k + 5]) * u + (h[k + 5] - h[k]) * w
	if u >= w:
		return h[k] + (h[k + 1] - h[k]) * u + (h[k + 22] - h[k + 1]) * w
	return h[k] + (h[k + 22] - h[k + 21]) * u + (h[k + 21] - h[k]) * w

# Parte un segmento por las aristas de la malla para que siga el terreno sin hundirse ni flotar.
static func partir(a: Vector2, b: Vector2, h: PackedFloat32Array) -> PackedVector2Array:
	var r := _cortar(a, b, G)
	if h.size() == 841:
		return r
	var t := PackedVector2Array([r[0]])
	for k in r.size() - 1:
		var m := (r[k] + r[k + 1]) / 2.0
		if h[441 + clampi(int(m.y / G), 0, 19) * 20 + clampi(int(m.x / G), 0, 19)] > 0.0:
			var c := _cortar(r[k], r[k + 1], G / 4.0)
			for q in range(1, c.size()):
				t.push_back(c[q])
		else:
			t.push_back(r[k + 1])
	return t

static func _cortar(a: Vector2, b: Vector2, paso: float) -> PackedVector2Array:
	var t := [0.0, 1.0]
	var g := b - a
	for eje in 3:
		var p: float = [a.x, a.y, a.x - a.y][eje] / paso
		var q: float = [b.x, b.y, b.x - b.y][eje] / paso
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
	var h := relieve(d)
	var suelo := Lote.new()
	var via := Lote.new()
	var muro := Lote.new()
	var detalle := Lote.new()
	var piso := PackedVector3Array()
	var pared := PackedVector3Array()
	var poste := PackedVector3Array()
	var tapa := PackedVector3Array()      # tableros que dan sombra de día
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
			var fino := int(h[441 + j * 20 + i])
			if fino > 0:
				var b0 := suelo.v.size()
				for e in 25:
					var x := i * G + (e % 5) * 2.5
					var z := j * G + (e / 5) * 2.5
					suelo.punto(Vector3(x, h[fino + e] - 0.05, z), _normal(nor, x, z, h), TIERRA)
				t = 800 + (fino - 841) / 25 * 32
				for e in 16:
					var q := b0 + e / 4 * 5 + e % 4
					if not huecos.has(t + e * 2):
						suelo.i.append_array([q, q + 1, q + 6])
					if not huecos.has(t + e * 2 + 1):
						suelo.i.append_array([q, q + 6, q + 5])
				continue
			if not huecos.has(t):
				suelo.i.append_array([k, k + 1, k + 22])
			if not huecos.has(t + 1):
				suelo.i.append_array([k, k + 22, k + 21])
	# los triángulos abiertos por una trinchera, recortados hasta su pared
	if d.has("xr"):
		var xr: Array = d["xr"][0]
		var xb := suelo.v.size()
		for k in range(0, xr.size(), 2):
			suelo.punto(Vector3(xr[k], altura(h, xr[k], xr[k + 1]) - 0.05, xr[k + 1]), _normal(nor, xr[k], xr[k + 1], h), TIERRA)
		suelo.tapa(d["xr"][1], xb)
	# aceras y bordillos
	var p: PackedFloat32Array = d.get("av", PackedFloat32Array())
	var base := suelo.v.size()
	for k in range(0, p.size(), 2):
		suelo.punto(Vector3(p[k], altura(h, p[k], p[k + 1]) + 0.14, p[k + 1]), _normal(nor, p[k], p[k + 1], h), ACERA)
	suelo.tapa(d.get("ai", []), base)
	for l in d.get("bo", []):
		for k in range(0, l.size() - 2, 2):
			var c := partir(Vector2(l[k], l[k + 1]), Vector2(l[k + 2], l[k + 3]), h)
			for q in c.size() - 1:
				var a := Vector3(c[q].x, altura(h, c[q].x, c[q].y) + 0.14, c[q].y)
				var b := Vector3(c[q + 1].x, altura(h, c[q + 1].x, c[q + 1].y) + 0.14, c[q + 1].y)
				var g := (b - a).normalized()
				suelo.cuadro(a, b, b - Vector3(0, 0.19, 0), a - Vector3(0, 0.19, 0), Vector3(g.z, 0, -g.x), Color(0.42, 0.40, 0.37, 0.0))
	# firmes por los que también se conduce: losa de las peatonales, tierra de los carriles, hormigón de las entradas
	for q in d.get("fr", []):
		var col: Color = RODADO.get(int(q[0]), FIRME[int(q[0])])
		var pts: PackedFloat32Array = q[1]
		var ini := suelo.v.size()
		for k in range(0, pts.size(), 2):
			suelo.punto(Vector3(pts[k], altura(h, pts[k], pts[k + 1]), pts[k + 1]), _normal(nor, pts[k], pts[k + 1], h), col)
		suelo.tapa(q[2], ini)
	suelo.caras(piso)
	# calzada a nivel
	p = d.get("v", PackedFloat32Array())
	for k in range(0, p.size(), 2):
		via.punto(Vector3(p[k], altura(h, p[k], p[k + 1]), p[k + 1]), _normal(nor, p[k], p[k + 1], h), Color(0, 0, 0))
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
		if tipo >= 2:
			_tunel(suelo, pared, piso, a, b, a2, b2, ta, tb, h, tipo == 3, int(e[11]) if e.size() > 11 else 0)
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
			tapa.append_array([a, b, b2, a, b2, a2])
			var y := Vector3(0, -0.9, 0)
			suelo.cuadro(a + y, a2 + y, b2 + y, b + y, Vector3.DOWN, HORMIGON * Color(0.7, 0.7, 0.7, 1), UV0, UV0, UV0, UV0, Vector2(0, 5.0))
	for q in d.get("rs", []):
		_resalto(via, h, q)
	via.caras(piso)
	for q in d.get("rs", []):
		_cebra_alta(via, h, q)
	for e in d.get("pp", []):
		_tablero(suelo, pared, tapa, h, e)
	for e in d.get("es", []):
		_escalera(suelo, pared, tapa, h, e)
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
		# 4 línea de detención, 5 línea de ceda el paso (trazos cortos: discontinua y doble a la vez)
		var semi: float = [0.08, 0.07, 0.17, 0.26, 0.20, 0.20][tipo]
		var col := Color(1.0, 1.0 if tipo == 1 or tipo == 5 else 0.0, 1.0 if tipo == 2 or tipo == 5 else 0.0)
		for k in range(2, m.size() - 3, 3):
			s = _raya(via, h, nor, m, k, s, semi, col)
	for q in d.get("de", []):
		_pintura(via, h, nor, q)
	# guardarraíles y barreras
	for m in d.get("r", []):
		for k in range(0, m.size() - 3, 3):
			var c := PackedVector2Array([Vector2(m[k], m[k + 1]), Vector2(m[k + 3], m[k + 4])])
			var propia: bool = m[k + 2] > -9000.0
			if not propia:
				c = partir(c[0], c[1], h)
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
				c = partir(c[0], c[1], h)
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
	var tiendas := {}      # comercios que trae el mapa: edificio -> [pared, hueco, rótulo]
	for q in d.get("ti", []):
		if not tiendas.has(int(q[0])):
			tiendas[int(q[0])] = []
		tiendas[int(q[0])].append([int(q[1]), int(q[2]), int(q[3])])
	var ie := 0
	for e in d.get("bb", []):
		Edificios.poner(e, h, muro, suelo, detalle, pared, toldos, balcones, tex, tiendas.get(ie, []))
		ie += 1
	# plazas, calles peatonales, aparcamientos, caminos, vías de tren...
	for q in d.get("fi", []):
		var col: Color = FIRME[int(q[0])]
		var pts: PackedFloat32Array = q[1]
		var ini := suelo.v.size()
		for k in range(0, pts.size(), 2):
			suelo.punto(Vector3(pts[k], altura(h, pts[k], pts[k + 1]) + 0.005, pts[k + 1]), _normal(nor, pts[k], pts[k + 1], h), col)
		suelo.tapa(q[2], ini)
	for q in d.get("pi", []):
		_piscina(detalle, h, q)
	for q in d.get("mu", []):
		_lineal(detalle, h, q)
	var aparcados := [[], []]
	for q in d.get("ob", []):
		var t := int(q[0])
		if t == 9:
			# los mismos coches que circulan, no un bulto genérico
			var y := altura(h, q[1], q[2])
			var suerte := absi(hash(Vector2(q[1], q[2])))
			var pin: Color = APARCADOS[suerte / 7 % APARCADOS.size()].srgb_to_linear()
			pin.a = luz(tex, q[1], q[2])
			var giro := Basis(arriba, q[3])
			aparcados[suerte % 2].append([Transform3D(giro, Vector3(q[1], y, q[2])), pin])
			var ax := giro.x * 0.85
			var az := giro.z * (1.95 if suerte % 2 == 0 else 2.2)
			var p0 := Vector3(q[1], y - 0.1, q[2])
			var up := Vector3(0, 1.45, 0)
			var e4 := [p0 + ax + az, p0 - ax + az, p0 - ax - az, p0 + ax - az]
			for k in 4:
				pared.append_array([e4[k], e4[(k + 1) % 4], e4[(k + 1) % 4] + up, e4[k], e4[(k + 1) % 4] + up, e4[k] + up])
		elif t < plantillas.size():
			var y := altura(h, q[1], q[2])
			_hornear(suelo if t > 14 and t < 21 else detalle, plantillas[t], Transform3D(Basis(arriba, q[3]).scaled_local(Vector3.ONE * float(q[4])), Vector3(q[1], y, q[2])), CHAPAS[hash(Vector2(q[1], q[2])) % CHAPAS.size()] if t == 9 else CUBAS[hash(Vector2(q[1], q[2])) % CUBAS.size()] if t == 1 else Color(0, 0, 0, 0))
	# campos de fútbol: ya vienen cortados por la malla del terreno
	var campo := Lote.new()
	for q in d.get("cp", []):
		var u := Vector2(q[2], q[3])
		var col := Color(q[6] / 4.0, q[7], (q[10] if q.size() > 10 else 0) / 8.0, 1.0)
		var semi := Vector2(q[4], q[5]) * 0.5
		var pts: Array = q[8]
		var ini := campo.v.size()
		for k in range(0, pts.size(), 2):
			var r := Vector2(pts[k] - q[0], pts[k + 1] - q[1])
			campo.punto(Vector3(pts[k], altura(h, pts[k], pts[k + 1]) + 0.05, pts[k + 1]), _normal(nor, pts[k], pts[k + 1], h), col, semi)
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
	var senales := []
	var pueblos := []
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
	var parque := _arbolado(d, h, tex)
	for q in d.get("c", []):
		# la cara del panel mira hacia quien se acerca; la flecha señala el giro
		var g := Vector3(q[2], 0, q[3])
		var b := Basis(Vector3(-g.z, 0, g.x) * float(q[4]), arriba, -g)
		chevrones.append([Transform3D(b, Vector3(q[0], altura(h, q[0], q[1]) + 0.1, q[1])), Color(luz(tex, q[0], q[1]), 1, 1, 1)])
	for q in d.get("se", []):
		# tipo de la provincia -> ficha de senales.png; el 7 es el cartel con el nombre de la población
		var y := altura(h, q[1], q[2])
		var t := Transform3D(Basis(arriba, q[3]).scaled(Vector3.ONE * (float(q[5]) if q.size() > 5 else 1.0)), Vector3(q[1], y, q[2]))
		if int(q[0]) == 7:
			pueblos.append([t, str(q[4])])
		else:
			var f: int = (8 + clampi(int(q[4]) / 10 - 2, 0, 10)) if int(q[0]) == 2 else int(q[0]) + 9 if int(q[0]) > 9 else FICHA[int(q[0])]
			senales.append([t, Color(luz(tex, q[1], q[2]), f / 64.0, 1, 1)])
	var paneles := []
	for q in d.get("pn", []):
		paneles.append([int(q[0]), Transform3D(Basis(arriba, q[3]), Vector3(q[1], altura(h, q[1], q[2]), q[2])), float(q[4]), q.slice(5)])
		var lados := [-float(q[4]) - 1.0, float(q[4]) + 1.0] if int(q[0]) == 2 else []
		for l: float in lados:
			var p0: Vector3 = (paneles[-1][1] as Transform3D) * Vector3(l, 0, 0)
			_tronco(poste, clampf(p0.x, 0, L), p0.y - 0.3, clampf(p0.z, 0, L), 0.18)
	return {"pueblos": pueblos, "paneles": paneles, "suelo": suelo.arrays(), "via": via.arrays(), "muro": muro.arrays(), "detalle": detalle.arrays(), "campo": campo.arrays(), "poste": poste, "borde": borde, "piso": piso, "pared": pared, "tapa": tapa, "tex": tex, "alturas": h, "resaltos": d.get("rs", []),
		"objetos": {"farola": farolas, "arbol": arboles, "palmera": palmeras, "chevron": chevrones, "senal": senales, "toldo": toldos, "balcon": balcones, "porteria": porterias, "foco_campo": focos, "arbol_parque": parque, "aparcado_compacto": aparcados[0], "aparcado_berlina": aparcados[1]},
		"hay": {"via": via.i.size() > 0, "muro": muro.i.size() > 0, "detalle": detalle.i.size() > 0, "campo": campo.i.size() > 0}}

# Tablero de tren (0 en talud, 1 en puente) o de pasarela (2): [tipo, cota 1, cota 2, izquierda y derecha de cada extremo].
static func _tablero(s: Lote, pared: PackedVector3Array, sombra: PackedVector3Array, h: PackedFloat32Array, e: Array) -> void:
	var t := int(e[0])
	var a := Vector3(e[3], e[1], e[4])
	var b := Vector3(e[5], e[1], e[6])
	var a2 := Vector3(e[7], e[2], e[8])
	var b2 := Vector3(e[9], e[2], e[10])
	var ta := altura(h, (a.x + b.x) / 2, (a.z + b.z) / 2)
	var alto := Vector2(0, maxf(0.0, a.y - ta))
	var col: Color = Color(0.46, 0.46, 0.47, 0.0) if t == 2 else FIRME[4]
	s.cuadro(a, b, b2, a2, Vector3.UP, col, UV0, UV0, UV0, UV0, alto)
	var g := (a2 - a).normalized()
	var n := Vector3(-g.z, 0, g.x).normalized()
	var canto := 0.45 if t == 2 else 1.1
	for q in [[a, a2], [b, b2]]:
		var u: Vector3 = q[0]
		var w: Vector3 = q[1]
		var fuera := n if (u - (a + b) / 2).dot(n) > 0.0 else -n
		var y1 := canto
		var y2 := canto
		if t == 0:
			y1 = maxf(0.1, u.y - altura(h, u.x, u.z) + 0.4)
			y2 = maxf(0.1, w.y - altura(h, w.x, w.z) + 0.4)
		s.cuadro(u, w, w - Vector3(0, y2, 0), u - Vector3(0, y1, 0), fuera, HORMIGON if t else Color(0.17, 0.19, 0.10, 0.0), UV0, UV0, UV0, UV0, alto)
		if t == 0 and y1 > 1.3:
			pared.append_array([u, w, w - Vector3(0, y2, 0), u, w - Vector3(0, y2, 0), u - Vector3(0, y1, 0)])
		if t > 0:
			# pretil: se ve por los dos lados
			var v := Vector3(0, 1.1 if t == 2 else 0.5, 0)
			var c := Color(0.20, 0.29, 0.36, 0.0) if t == 2 else Color(0.40, 0.40, 0.41, 0.0)
			s.cuadro(u, w, w + v, u + v, fuera, c, UV0, UV0, UV0, UV0, alto)
			s.cuadro(u - fuera * 0.09, w - fuera * 0.09, w - fuera * 0.09 + v, u - fuera * 0.09 + v, -fuera, c, UV0, UV0, UV0, UV0, alto)
			s.cuadro(u + v, w + v, w - fuera * 0.09 + v, u - fuera * 0.09 + v, Vector3.UP, c * 1.3, UV0, UV0, UV0, UV0, alto)
	if t > 0:
		var y := Vector3(0, -canto, 0)
		s.cuadro(a + y, a2 + y, b2 + y, b + y, Vector3.DOWN, HORMIGON * Color(0.7, 0.7, 0.7, 1), UV0, UV0, UV0, UV0, Vector2(0, 5.0))
		sombra.append_array([a, b, b2, a, b2, a2])
	if t < 2:
		var m := (a + b) / 2 + Vector3(0, 0.07, 0)
		var m2 := (a2 + b2) / 2 + Vector3(0, 0.07, 0)
		for l: float in [-0.83, 0.83]:
			s.cuadro(m + n * (l - 0.05), m + n * (l + 0.05), m2 + n * (l + 0.05), m2 + n * (l - 0.05), Vector3.UP, Color(0.34, 0.33, 0.33, 0.0), UV0, UV0, UV0, UV0, alto)

# Escalera de una pasarela: [x, z, dirección en que baja, ancho, cota de arriba]. Sin dirección = torre de ascensor.
static func _escalera(s: Lote, pared: PackedVector3Array, sombra: PackedVector3Array, h: PackedFloat32Array, e: Array) -> void:
	var o := Vector3(e[0], e[5], e[1])
	var d := Vector3(e[2], 0, e[3])
	var gris := Color(0.44, 0.44, 0.45, 0.0)
	var caja := func(c: Vector3, t: Vector3, x: Vector3, col: Color, solida: bool) -> void:
		var z := x.cross(Vector3.UP)
		var p := []
		for k: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
			p.append(c + x * k.x * t.x / 2 + z * k.y * t.z / 2)
		var v := Vector3(0, t.y, 0)
		for k in 4:
			var u: Vector3 = p[k]
			var w: Vector3 = p[(k + 1) % 4]
			s.cuadro(u, w, w + v, u + v, ((u + w) / 2 - c).normalized(), col, UV0, UV0, UV0, UV0, Vector2(0, 3.0))
			if solida:
				pared.append_array([u, w, w + v, u, w + v, u + v])
		s.cuadro(p[0] + v, p[1] + v, p[2] + v, p[3] + v, Vector3.UP, col, UV0, UV0, UV0, UV0, Vector2(0, 3.0))
		sombra.append_array([p[0] + v, p[1] + v, p[2] + v, p[0] + v, p[2] + v, p[3] + v])
	var suelo := altura(h, o.x, o.z)
	if d.length() < 0.5:
		caja.call(Vector3(o.x, suelo - 0.3, o.z), Vector3(2.5, o.y - suelo + 2.9, 2.5), Vector3.RIGHT, Color(0.36, 0.40, 0.44, 0.0), true)
		return
	var n := Vector3(-d.z, 0, d.x)
	caja.call(o + Vector3(0, -0.45, 0), Vector3(2.4, 0.45, 2.3), d, gris, false)
	caja.call(Vector3(o.x, suelo - 0.3, o.z), Vector3(0.5, o.y - suelo - 0.15, 0.5), d, HORMIGON, true)
	var a := o + d * 1.2
	var largo := maxf(0.5, (o.y - altura(h, a.x, a.z)) * 1.75)
	for k in 3:
		largo = maxf(0.5, (o.y - altura(h, a.x + d.x * largo, a.z + d.z * largo)) * 1.75)
	var pasos := maxi(2, int(largo / 0.62))
	var semi := 1.05
	for k in pasos:
		var q := a + d * largo * k / pasos - Vector3(0, largo / 1.75 * (k + 1) / pasos, 0)
		var f := d * largo / pasos
		var v := Vector3(0, largo / 1.75 / pasos, 0)
		s.cuadro(q - n * semi, q + n * semi, q + n * semi + f, q - n * semi + f, Vector3.UP, gris, UV0, UV0, UV0, UV0, Vector2(0, 2.0))
		s.cuadro(q - n * semi, q + n * semi, q + n * semi + v, q - n * semi + v, d, gris * 0.8, UV0, UV0, UV0, UV0, Vector2(0, 2.0))
	var fin := a + d * largo - Vector3(0, largo / 1.75, 0)
	for l: float in [-1.0, 1.0]:
		var u := a + n * semi * l
		var w := fin + n * semi * l
		var c := Color(0.20, 0.29, 0.36, 0.0)
		s.cuadro(u - Vector3(0, 0.5, 0), w - Vector3(0, 0.5, 0), w + Vector3(0, 1.0, 0), u + Vector3(0, 1.0, 0), n * l, c, UV0, UV0, UV0, UV0, Vector2(0, 2.0))
		s.cuadro(u, w, w + Vector3(0, 1.0, 0), u + Vector3(0, 1.0, 0), -n * l, c, UV0, UV0, UV0, UV0, Vector2(0, 2.0))
		pared.append_array([u - Vector3(0, 0.5, 0), w - Vector3(0, 0.5, 0), w + Vector3(0, 1.0, 0), u - Vector3(0, 0.5, 0), w + Vector3(0, 1.0, 0), u + Vector3(0, 1.0, 0)])
	s.cuadro(a - n * semi - Vector3(0, 0.5, 0), a + n * semi - Vector3(0, 0.5, 0), fin + n * semi - Vector3(0, 0.5, 0), fin - n * semi - Vector3(0, 0.5, 0), Vector3.DOWN, HORMIGON, UV0, UV0, UV0, UV0, Vector2(0, 3.0))
	sombra.append_array([a - n * semi, a + n * semi, fin + n * semi, a - n * semi, fin + n * semi, fin - n * semi])

# Completa los parques donde el mapa no trae cada árbol: puntos sobre la máscara de césped, lejos de caminos, edificios, campos y de los árboles reales.
static func _arbolado(d: Dictionary, h: PackedFloat32Array, tex: PackedByteArray) -> Array:
	var r := []
	var libre := PackedByteArray()
	libre.resize(100 * 100)      # cuadros de 2 m
	var verdes := 0
	var campo := 0
	for j in 100:
		for i in 100:
			var k := (int((j + 0.5) * 2.0 / L * (TEX - 1) + 0.5) * TEX + int((i + 0.5) * 2.0 / L * (TEX - 1) + 0.5)) * 4
			if tex[k + 1] > 240 and tex[k + 3] < 90:
				libre[j * 100 + i] = 1
				verdes += 1
			elif tex[k + 1] > 170 and tex[k + 3] < 90 and tex[k + 2] < 60:
				libre[j * 100 + i] = 2
				campo += 1
	if verdes < 60 and campo < 400:
		return r
	var tapa := func(x: float, z: float, m: float) -> void:
		for j in range(maxi(0, int((z - m) / 2.0)), mini(99, int((z + m) / 2.0)) + 1):
			for i in range(maxi(0, int((x - m) / 2.0)), mini(99, int((x + m) / 2.0)) + 1):
				libre[j * 100 + i] = 0
	var grupos := [[d.get("v", []), d.get("i", [])], [d.get("av", []), d.get("ai", [])]]
	for q in d.get("fr", []):
		grupos.append([q[1], q[2]])
	for q in d.get("fi", []):
		if int(q[0]) != 2:
			grupos.append([q[1], q[2]])
	for q in d.get("cp", []):
		grupos.append([q[8], q[9]])
	for g in grupos:
		var v: Variant = g[0]
		var ix: Variant = g[1]
		for k in range(0, ix.size() - 2, 3):
			var a := Vector2(v[ix[k] * 2], v[ix[k] * 2 + 1])
			var b := Vector2(v[ix[k + 1] * 2], v[ix[k + 1] * 2 + 1])
			var c := Vector2(v[ix[k + 2] * 2], v[ix[k + 2] * 2 + 1])
			var n := maxi(1, int(maxf(a.distance_to(b), maxf(a.distance_to(c), b.distance_to(c))) / 2.5))
			for p in n + 1:
				for q in n + 1 - p:
					var w := a + (b - a) * (float(p) / n) + (c - a) * (float(q) / n)
					tapa.call(w.x, w.y, 1.3)
	for e in d.get("bb", []):
		var caja := Rect2(e[9], e[10], 0, 0)
		for k in range(12, e.size() - 2, 3):
			caja = caja.expand(Vector2(e[k], e[k + 1]))
		for j in range(maxi(0, int(caja.position.y / 2.0) - 1), mini(99, int(caja.end.y / 2.0) + 1) + 1):
			for i in range(maxi(0, int(caja.position.x / 2.0) - 1), mini(99, int(caja.end.x / 2.0) + 1) + 1):
				libre[j * 100 + i] = 0
	for q in d.get("t", []):
		tapa.call(q[0], q[1], 5.0)
	for q in d.get("ob", []):
		tapa.call(q[1], q[2], 2.0)
	for q in d.get("l", []):
		tapa.call(q[0], q[1], 2.5)
	var sem := hash(h[0]) + verdes
	for k in 260 if int(d.get("fo2", 0)) == 0 else 0:      # con foto aérea los árboles ya están donde toca
		if r.size() >= 45:
			break
		var x := azar(sem + k * 2) * 196.0 + 2.0
		var z := azar(sem + k * 2 + 1) * 196.0 + 2.0
		if libre[int(z / 2.0) * 100 + int(x / 2.0)] != 1:
			continue
		tapa.call(x, z, 5.0)
		var f := 0.75 + 0.5 * azar(sem + k)
		r.append([Transform3D(Basis(Vector3.UP, azar(k + sem * 3) * TAU).scaled(Vector3.ONE * (0.8 + 0.6 * azar(k * 7 + sem))), Vector3(x, altura(h, x, z) - 0.05, z)), Color(luz(tex, x, z), f, f, f)])
	# campo abierto: matas bajas (la copa del mismo árbol, medio enterrada) repartidas sin llegar a llenarlo
	var matas := 0
	for k in 90 if campo >= 400 else 0:
		if matas >= 20:
			break
		var x := azar(sem * 5 + k * 2) * 196.0 + 2.0
		var z := azar(sem * 5 + k * 2 + 1) * 196.0 + 2.0
		if libre[int(z / 2.0) * 100 + int(x / 2.0)] != 2:
			continue
		tapa.call(x, z, 3.0)
		matas += 1
		var e := 0.26 + 0.30 * azar(k * 11 + sem)
		var f := 0.70 + 0.45 * azar(sem + k * 3)
		r.append([Transform3D(Basis(Vector3.UP, azar(k + sem * 7) * TAU).scaled(Vector3(e, e * 0.85, e)), Vector3(x, altura(h, x, z) - 2.75 * e * 0.85, z)), Color(luz(tex, x, z), f * 1.15, f, f * 0.9)])
	return r

# Copia un objeto dentro de la malla de la celda: así no cuesta ningún dibujo más.
static func _hornear(l: Lote, m: Array, t: Transform3D, chapa: Color) -> void:
	var base := l.v.size()
	var v: PackedVector3Array = m[0]
	var n: PackedVector3Array = m[1]
	var c: PackedColorArray = m[2]
	for k in v.size():
		var col := c[k]
		if chapa.a > 0.0 and col.r > 0.55 and col.b > 0.55:
			col = Color(chapa.r, chapa.g, chapa.b, col.a)
		var p := t * v[k]
		l.v.push_back(p)
		l.n.push_back((t.basis * n[k]).normalized())
		l.c.push_back(col)
		l.uv.push_back(Vector2.ZERO)
		l.uv2.push_back(Vector2(0, maxf(0.0, p.y - t.origin.y)))
	for k: int in m[3]:
		l.i.push_back(base + k)

static func preparar_enseres() -> void:
	if not plantillas.is_empty():
		return
	for e in ENSERES:
		var a: Array = Materiales.malla_de("res://assets/enseres/%s.glb" % e).surface_get_arrays(0)
		var c := PackedColorArray()
		for q: Color in a[Mesh.ARRAY_COLOR]:
			var luce := q.a < 0.02
			var g := 1.0 if luce else 1.4
			c.push_back(Color(minf(q.r * g, 1.0), minf(q.g * g, 1.0), minf(q.b * g, 1.0), 0.5 if luce else 0.1))
		plantillas.append([a[Mesh.ARRAY_VERTEX], a[Mesh.ARRAY_NORMAL], c, a[Mesh.ARRAY_INDEX]])

# Vaso llano con su agua y un borde claro alrededor.
static func _piscina(l: Lote, h: PackedFloat32Array, q: Array) -> void:
	var y: float = q[0]
	var pts: Array = q[1]
	var ini := l.v.size()
	for k in range(0, pts.size(), 2):
		l.punto(Vector3(pts[k], y - 0.06, pts[k + 1]), Vector3.UP, FIRME[5])
	l.tapa(q[2], ini)
	var n := pts.size() / 2
	var borde := Color(0.46, 0.43, 0.38, 0.1)
	for k in n:
		var a := Vector3(pts[k * 2], y, pts[k * 2 + 1])
		var j := (k + 1) % n
		var b := Vector3(pts[j * 2], y, pts[j * 2 + 1])
		var g := (b - a)
		if g.length() < 0.1:
			continue
		g = g.normalized()
		var f := Vector3(g.z, 0, -g.x) * 0.5
		l.cuadro(a, b, b + f + g * 0.2, a + f - g * 0.2, Vector3.UP, borde)
		var pie := Vector3(0, minf(altura(h, clampf(a.x, 0, L), clampf(a.z, 0, L)), altura(h, clampf(b.x, 0, L), clampf(b.z, 0, L))) - 0.2 - y, 0)
		l.cuadro(a + f - g * 0.2, b + f + g * 0.2, b + f + g * 0.2 + pie, a + f - g * 0.2 + pie, f.normalized(), borde * Color(0.8, 0.8, 0.8, 1))

# Muros, vallas, setos, raíles y murallas: tipo, alto y puntos (x, z) sobre el terreno.
static func _lineal(l: Lote, h: PackedFloat32Array, m: Array) -> void:
	var tipo := int(m[0])
	var alto: float = m[1]
	var y := Vector3(0, alto, 0)
	var semi: float = [0.10, 0.02, 0.32, 0.0, 0.7][tipo]
	var col: Color = [Color(0.44, 0.41, 0.36, 0.1), Color(0.17, 0.18, 0.18, 0.1), Color(0.055, 0.125, 0.035, 0.1), Color(0.30, 0.29, 0.28, 0.1), Color(0.44, 0.35, 0.25, 0.1)][tipo]
	for k in range(2, m.size() - 3, 2):
		var a := Vector3(m[k], altura(h, m[k], m[k + 1]), m[k + 1])
		var b := Vector3(m[k + 2], altura(h, m[k + 2], m[k + 3]), m[k + 3])
		var largo := Vector2(b.x - a.x, b.z - a.z).length()
		if largo < 0.2:
			continue
		# tramos cortos para seguir el terreno
		var n := maxi(1, ceili(largo / (4.0 if h.size() > 841 else 10.0 if tipo == 3 else 8.0)))
		var g := Vector3(b.x - a.x, 0, b.z - a.z) / largo
		var o := Vector3(-g.z, 0, g.x)
		for q in n:
			var p := a.lerp(b, float(q) / n)
			var r := a.lerp(b, float(q + 1) / n)
			p.y = altura(h, p.x, p.z)
			r.y = altura(h, r.x, r.z)
			if tipo == 3:
				var s := 0.0
				var paso := largo / n
				while s < paso:
					var c := p + (r - p) * (s / paso) + Vector3(0, 0.03, 0)
					l.cuadro(c - o * 1.25, c + o * 1.25, c + o * 1.25 + g * 0.26, c - o * 1.25 + g * 0.26, Vector3.UP, Color(0.15, 0.12, 0.10, 0.1))
					s += 1.0
				for lado: float in [-0.76, 0.76]:
					var u := o * lado
					var z := Vector3(0, 0.13, 0)
					l.cuadro(p + u - o * 0.05 + z, r + u - o * 0.05 + z, r + u + o * 0.05 + z, p + u + o * 0.05 + z, Vector3.UP, Color(0.42, 0.41, 0.40, 0.1))
					var f := o * signf(lado)
					l.cuadro(p + u + f * 0.05, r + u + f * 0.05, r + u + f * 0.05 + z, p + u + f * 0.05 + z, f, col * Color(0.6, 0.6, 0.6, 1))
				continue
			if tipo == 1:
				# valla: tres largueros y un poste
				for w: float in [0.12, 0.55, 0.98]:
					var e := Vector3(0, alto * w, 0)
					var z := Vector3(0, 0.05, 0)
					l.cuadro(p + e, r + e, r + e + z, p + e + z, o, col)
					l.cuadro(p + e, r + e, r + e + z, p + e + z, -o, col)
				var pa := ceili(largo / n / 2.6)
				for w in pa:
					var c := p.lerp(r, float(w) / pa)
					l.cuadro(c - g * 0.03, c + g * 0.03, c + g * 0.03 + y, c - g * 0.03 + y, o, col)
					l.cuadro(c - g * 0.03, c + g * 0.03, c + g * 0.03 + y, c - g * 0.03 + y, -o, col)
				continue
			var s := o * semi
			var bajo := Vector3(0, -0.3, 0)
			l.cuadro(p + s + bajo, r + s + bajo, r + s + y, p + s + y, o, col)
			l.cuadro(p - s + bajo, r - s + bajo, r - s + y, p - s + y, -o, col)
			l.cuadro(p - s + y, r - s + y, r + s + y, p + s + y, Vector3.UP, col * Color(1.1, 1.1, 1.1, 1))
			if q == 0:
				l.cuadro(p - s + bajo, p + s + bajo, p + s + y, p - s + y, -g, col)
			if q == n - 1:
				l.cuadro(r - s + bajo, r + s + bajo, r + s + y, r - s + y, g, col)

# Prisma de choque para farolas y troncos.
static func _tronco(p: PackedVector3Array, x: float, y0: float, z: float, r: float) -> void:
	var e := [Vector3(x - r, y0, z - r), Vector3(x + r, y0, z - r), Vector3(x + r, y0, z + r), Vector3(x - r, y0, z + r)]
	var y := Vector3(0, 2.4, 0)
	for k in 4:
		var a: Vector3 = e[k]
		var b: Vector3 = e[(k + 1) % 4]
		p.append_array([a, b, b + y, a, b + y, a + y])

static func _normal(nor: PackedVector3Array, x: float, z: float, h: PackedFloat32Array) -> Vector3:
	if h[441 + clampi(int(z / G), 0, 19) * 20 + clampi(int(x / G), 0, 19)] > 0.0:
		var x0 := maxf(x - 1.2, 0.0)
		var x1 := minf(x + 1.2, L)
		var z0 := maxf(z - 1.2, 0.0)
		var z1 := minf(z + 1.2, L)
		return Vector3((altura(h, x0, z) - altura(h, x1, z)) / (x1 - x0), 1.0, (altura(h, x, z0) - altura(h, x, z1)) / (z1 - z0)).normalized()
	return nor[clampi(int(z / G + 0.5), 0, 20) * 21 + clampi(int(x / G + 0.5), 0, 20)]

# Cinta de pintura pegada al terreno (o a su tablero). Devuelve la distancia acumulada.
static func _raya(via: Lote, h: PackedFloat32Array, nor: PackedVector3Array, m: Array, k: int, s: float, semi: float, col: Color) -> float:
	var c := PackedVector2Array([Vector2(m[k], m[k + 1]), Vector2(m[k + 3], m[k + 4])])
	var propia: bool = m[k + 2] > -9000.0
	if not propia:
		c = partir(c[0], c[1], h)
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
		via.cuadro(v[0], v[1], v[2], v[3], Vector3.UP if propia else _normal(nor, c[q].x, c[q].y, h), col, Vector2(-1, s), Vector2(1, s), Vector2(1, s + largo), Vector2(-1, s + largo))
		s += largo
	return s

# Perfil de un resalto: [distancia al centro, altura]. Meseta de 4 m a 10 cm con sus rampas, o lomo de asno de 4 m y 6 cm.
static func _perfil(q: Array) -> Array:
	if int(q[5]) == 2:
		return [[-2.0, -0.02], [-1.5, 0.026], [-0.8, 0.05], [0.0, 0.06], [0.8, 0.05], [1.5, 0.026], [2.0, -0.02]]
	var r: float = q[6]
	return [[-2.0 - r, -0.02], [-2.0, 0.10], [2.0, 0.10], [2.0 + r, -0.02]]

static func _en_resalto(h: PackedFloat32Array, q: Array, l: float, t: float, y: float) -> Vector3:
	var x: float = q[0] - q[3] * l + q[2] * t
	var z: float = q[1] + q[2] * l + q[3] * t
	return Vector3(x, altura(h, x, z) + y, z)

# Paso de peatones elevado, meseta o badén: [x, z, sentido, medio ancho, tipo, rampa, rojo]. Se pisa: va también en la colisión.
static func _resalto(via: Lote, h: PackedFloat32Array, q: Array) -> void:
	var perfil := _perfil(q)
	var semi: float = q[4]
	var n := maxi(2, ceili(semi * 2.0 / 2.5))
	var eje := Vector3(q[2], 0, q[3])
	var col := Color(0, 1.0 if int(q[7]) == 1 and int(q[5]) < 2 else 0.0, 0)
	for k in perfil.size() - 1:
		var t0: float = perfil[k][0]
		var t1: float = perfil[k + 1][0]
		var y0: float = perfil[k][1]
		var y1: float = perfil[k + 1][1]
		var nor := (Vector3.UP - eje * ((y1 - y0) / (t1 - t0))).normalized()
		for e in n:
			var l0 := lerpf(-semi, semi, float(e) / n)
			var l1 := lerpf(-semi, semi, float(e + 1) / n)
			via.cuadro(_en_resalto(h, q, l0, t0, y0), _en_resalto(h, q, l1, t0, y0), _en_resalto(h, q, l1, t1, y1), _en_resalto(h, q, l0, t1, y1), nor, col)
		for s: float in [-semi, semi]:
			via.cuadro(_en_resalto(h, q, s, t0, y0), _en_resalto(h, q, s, t1, y1), _en_resalto(h, q, s, t1, -0.05), _en_resalto(h, q, s, t0, -0.05), Vector3(-q[3], 0, q[2]) * signf(s), Color(0, 0, 0))

# Bandas de la cebra sobre la meseta y triángulos blancos en las rampas.
static func _cebra_alta(via: Lote, h: PackedFloat32Array, q: Array) -> void:
	var semi: float = q[4]
	var tipo := int(q[5])
	var blanco := Color(1, 0, 0)
	var g := Vector2(q[2], q[3])
	if tipo == 0:
		var l := -semi + 0.45
		while l < semi - 0.3:
			via.cuadro(_en_resalto(h, q, l, -1.9, 0.115), _en_resalto(h, q, l + 0.5, -1.9, 0.115), _en_resalto(h, q, l + 0.5, 1.9, 0.115), _en_resalto(h, q, l, 1.9, 0.115), Vector3.UP, blanco, Vector2(-1, 0), Vector2(1, 0), Vector2(1, 4), Vector2(-1, 4))
			l += 1.0
	var perfil := _perfil(q)
	var alto: float = perfil[1][1] if tipo < 2 else 0.055
	for s: float in [-1.0, 1.0]:
		var pie: float = perfil[-1][0] * 0.94
		var arriba: float = 2.0 if tipo < 2 else 0.6
		var l := -semi + 0.5
		while l < semi - 0.7:
			# la punta mira hacia arriba de la rampa
			var a := _en_resalto(h, q, l, s * pie, 0.008)
			var b := _en_resalto(h, q, l + 0.7, s * pie, 0.008)
			var c := _en_resalto(h, q, l + 0.35, s * arriba, alto + 0.012)
			via.cuadro(a, b, c, c, Vector3(g.x * s * 0.05, 1, g.y * s * 0.05).normalized(), blanco, Vector2(-1, 0), Vector2(1, 0), Vector2(0, 1), Vector2(0, 1))
			l += 1.4

# Flecha, triángulo de ceda el paso o STOP pintado: [ficha, x, z, rumbo]; en cuatro tramos para seguir el terreno.
static func _pintura(via: Lote, h: PackedFloat32Array, nor: PackedVector3Array, q: Array) -> void:
	var t := int(q[0])
	var largo := 2.6 if t == 6 else 3.4
	var semi := 1.05 if t == 6 else 0.75
	var f := Vector2(sin(q[3]), cos(q[3]))
	var r := Vector2(-f.y, f.x)
	var o := Vector2(q[1], q[2])
	var col := Color(1.0, 0.0, 0.0, 0.8)
	for k in 4:
		var s0 := (k / 4.0 - 0.5) * largo
		var s1 := ((k + 1) / 4.0 - 0.5) * largo
		var e := [o + f * s0 - r * semi, o + f * s0 + r * semi, o + f * s1 + r * semi, o + f * s1 - r * semi]
		var v := []
		for w: Vector2 in e:
			v.append(Vector3(w.x, altura(h, w.x, w.y) + 0.024, w.y))
		var v0 := 1.0 - k / 4.0
		var v1 := 1.0 - (k + 1) / 4.0
		via.cuadro(v[0], v[1], v[2], v[3], _normal(nor, o.x, o.y, h), col, Vector2(t / 8.0, v0), Vector2((t + 1) / 8.0, v0), Vector2((t + 1) / 8.0, v1), Vector2(t / 8.0, v1))

# Túnel: paredes, techo y una tira de luz. Donde el terreno aún no lo cubre es una trinchera abierta.
static func _tunel(suelo: Lote, pared: PackedVector3Array, piso: PackedVector3Array, a: Vector3, b: Vector3, a2: Vector3, b2: Vector3, ta: float, tb: float, h: PackedFloat32Array, cruza := false, sin_pared := 0) -> void:
	# `cruza`: con otra calle justo encima, nada puede asomar por su calzada.
	# el techo queda siempre por debajo del suelo de arriba: una calle o una autovía puede pasar por encima
	var techo := minf(ta - a.y, tb - a2.y) > (2.4 if cruza else 4.7)
	var c1 := minf(6.0, ta - a.y - 0.3)
	var c2 := minf(6.0, tb - a2.y - 0.3)
	var centro := (a + b) / 2.0
	for lado in [[a, a2, 1], [b, b2, 2]]:
		if sin_pared & int(lado[2]):
			continue
		var q: Vector3 = lado[0]
		var r: Vector3 = lado[1]
		var y1 := Vector3(0, c1 if techo else clampf(maxf(altura(h, q.x, q.z), ta) - q.y + 0.4, 0.8, 7.5), 0)
		var y2 := Vector3(0, c2 if techo else clampf(maxf(altura(h, r.x, r.z), tb) - r.y + 0.4, 0.8, 7.5), 0)
		if cruza and not techo:
			y1.y = maxf(0.05, altura(h, q.x, q.z) - q.y - 0.15)
			y2.y = maxf(0.05, altura(h, r.x, r.z) - r.y - 0.15)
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
		var y := Vector3(0, c1, 0)
		var w := Vector3(0, c2, 0)
		suelo.cuadro(a + y, b + y, b2 + w, a2 + w, Vector3.DOWN, HORMIGON * Color(0.6, 0.6, 0.6, 1))
		pared.append_array([a + y, b + y, b2 + w, a + y, b2 + w, a2 + w])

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
