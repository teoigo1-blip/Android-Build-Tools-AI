class_name Edificios
# Levanta un edificio: paredes (sin las medianeras tapadas), tejado de teja, ático, azotea con pretil y casetones, cúpula o chapitel.
# Los tejados a varias aguas, los áticos y los casetones siguen el método de city-3d, de Dani Marín (MIT, ver docs/LICENCIAS.md).
# Formato: [base, alto, cota del portal, semilla, marcas, tejado, subida del tejado, color, color de teja, (x, z, vecino)...]
const PISO := 3.2
const TEJA := [Color(0.46, 0.21, 0.12, 0.25), Color(0.52, 0.27, 0.15, 0.25), Color(0.40, 0.20, 0.13, 0.25), Color(0.48, 0.30, 0.19, 0.25)]
const AZOTEA := [Color(0.34, 0.18, 0.13, 0.0), Color(0.33, 0.32, 0.31, 0.0), Color(0.42, 0.40, 0.36, 0.0), Color(0.25, 0.25, 0.27, 0.0), Color(0.38, 0.25, 0.18, 0.0)]
const CERO := Vector2.ZERO
# las mismas lonas, en el mismo orden, que herramientas/geo/calle_datos.py y fachada.gdshader
const TELAS: Array[Color] = [Color8(58, 96, 66), Color8(36, 62, 120), Color8(150, 40, 38), Color8(206, 110, 48), Color8(222, 180, 84), Color8(226, 214, 186), Color8(120, 76, 52), Color8(118, 140, 84), Color8(92, 92, 96), Color8(70, 130, 140), Color8(176, 82, 60), Color8(196, 160, 120)]
# tonos habituales de cada época: nave, antes de 1940 (albero, almagra, calamocha, cal), 1940-59, 1960-79 y 1980-99 (con ladrillo visto), de 2000 en adelante
const TONO_EPOCA := [[0xb9bcbd, 0xa8adb0, 0xc9c4b8, 0xd8d5cc], [0xd9a95c, 0xf0eadb, 0xd2a184, 0xe3c58a, 0xe8d9bd, 0xd6a08a, 0xb7c0b0, 0xefe2c4], [0xe9e0cb, 0xe2cfa6, 0xd9d3c6, 0xefeae0, 0xd8b98c],
	[0xe6e0d2, 0xb07a60, 0xdccfb4, 0xf0ece3, 0xb27f66, 0xd3c6ae], [0xb07a60, 0xe9dfc8, 0xa8705a, 0xefe9dd, 0xb5806a, 0xe0c9a0], [0xf2f0ea, 0xdedbd3, 0xc9c5bc, 0xf5f4f0, 0xb8b4ac, 0xe6dcc8]]

static func azar(n: int) -> float:
	return float(hash(n) % 10007) / 10007.0

static func _hex(c: int, a: float) -> Color:
	var k := Color(((c >> 16) & 255) / 255.0, ((c >> 8) & 255) / 255.0, (c & 255) / 255.0).srgb_to_linear()
	return Color(k.r, k.g, k.b, a)

static func poner(e: Array, h: PackedFloat32Array, muro: Lote, suelo: Lote, detalle: Lote, pared: PackedVector3Array, toldos: Array, balcones: Array, tex: PackedByteArray, comercios := []) -> void:
	var base: float = e[0]
	var alto: float = e[1]
	var y0: float = e[2] + base
	var sem := int(e[3])
	var marcas := int(e[4])
	var tipo := int(e[5])
	var sube: float = e[6]
	var calle := marcas & 1 == 1 and base < 1.0
	var ciego := marcas & 2 > 0
	var foco := marcas & 4 > 0
	var parte := marcas & 8 > 0
	var pts := PackedVector2Array()
	var lado := PackedFloat32Array()
	var y_min := INF
	for k in range(9, e.size() - 2, 3):
		pts.push_back(Vector2(e[k], e[k + 1]))
		lado.push_back(e[k + 2])
		y_min = minf(y_min, ConstructorCelda.altura(h, clampf(e[k], 0, 200), clampf(e[k + 1], 0, 200)))
	var n := pts.size()
	if n < 3:
		return
	var pegado := false
	for x in lado:
		pegado = pegado or x > 2.0
	var plantas := maxi(1, roundi((alto - (0.0 if parte else 0.4)) / PISO))
	if not parte:
		alto = 0.4 + PISO * plantas
	# comercios en los bajos de los edificios de pisos y en alguna casa entre medianeras; los chalés, no
	var tienda := comercios.is_empty() and calle and (plantas >= 3 or (pegado and azar(sem * 13 + 5) < 0.35))
	var atico := tipo == 3 and plantas > 3
	var cima := alto - (PISO if atico else 0.0)      # donde acaba la pared principal
	var pl := plantas - (1 if atico else 0)
	var col: Color = ConstructorCelda.TONOS[sem % ConstructorCelda.TONOS.size()] * (0.85 + 0.3 * azar(sem * 31 + n))
	if int(e[7]) >= 0:
		col = _hex(int(e[7]), 1.0) * 0.86
		# muchas fotos están hechas con la fachada a la sombra: las muy oscuras se aclaran sin cambiar de tono
		col *= clampf(0.25 / maxf(col.get_luminance(), 0.01), 1.0, 1.7)
	var estilo: int = [0, 1, 1, 3, 0, 2][(sem / 7) % 6] if plantas < 9 else [2, 5, 0][sem % 3]
	if plantas <= 3 and estilo == 2:
		estilo = 1
	# la época y el uso salen del Catastro: cada casa lleva la fachada que se hacía entonces
	var epoca := (marcas >> 5) & 7
	var uso := (marcas >> 8) & 3
	if epoca > 0 or uso > 0:
		var q := azar(sem * 17 + 3)
		if uso == 2:
			estilo = 4
		elif uso == 1 and plantas > 2:
			estilo = 5 if q < 0.6 else 2
		elif epoca == 1:
			estilo = 3 if q < 0.18 else 1
		elif epoca == 2:
			estilo = 1 if q < 0.3 else 0
		elif epoca == 3:
			estilo = 0 if q < 0.45 or plantas < 4 else 6
		elif epoca == 4:
			estilo = (0 if q < 0.6 else 2) if plantas < 4 else 6 if q < 0.6 else 0
		else:
			estilo = 2 if q < 0.4 or plantas < 3 else 7
		if int(e[7]) < 0:
			var l: Array = TONO_EPOCA[0 if uso == 2 else epoca if epoca > 0 else 3]
			col = _hex(l[int(azar(sem * 29 + 11) * l.size()) % l.size()], 1.0) * (0.80 + 0.14 * azar(sem * 31 + n))
	# y si el edificio sale en fotos de calle, manda lo que se ve
	var visto := (marcas >> 10) & 15
	if visto > 0:
		estilo = visto - 1
	var lona := (marcas >> 14) & 15           # 0 no se sabe, 1 a 12 color del toldo, 15 no hay toldos
	col.a = estilo / 8.0
	var teja: Color = _hex(int(e[8]), 0.25) if int(e[8]) >= 0 else TEJA[sem % TEJA.size()]
	var liso := Color(col.r, col.g, col.b, 0.0)
	var luces := 4.0 if foco else 0.0
	for k in n:
		var a := pts[k]
		var b := pts[(k + 1) % n]
		var largo := a.distance_to(b)
		if largo < 0.1:
			continue
		var vecino := lado[k]
		if vecino >= cima - 0.3:
			continue                                    # medianera tapada: ni se dibuja ni choca
		var g := (b - a) / largo
		var fuera := Vector3(g.y, 0, -g.x)
		var a0 := Vector3(a.x, y0, a.y)
		var b0 := Vector3(b.x, y0, b.y)
		var tope := Vector3(0, cima + 0.05, 0)
		var medianera := vecino > 0.8
		if medianera:
			# asoma por encima del vecino: pared ciega
			var y := Vector3(0, vecino - 0.3, 0)
			muro.cuadro(a0 + y, b0 + y, b0 + tope, a0 + tope, fuera, col, Vector2(0, 1.2), Vector2(largo / 3.0, 1.2), Vector2(largo / 3.0, 1.2 + (cima - vecino) / PISO), Vector2(0, 1.2 + (cima - vecino) / PISO), Vector2(sem + k * 61, 2.0))
			continue
		# en cuesta, cada fachada arranca en la cota de su propia acera: ni escaparates en alto ni plantas enterradas
		var ye := y0
		var ple := pl
		if base < 1.0 and not ciego:
			ye = minf(ConstructorCelda.altura(h, clampf((a.x + b.x) / 2.0, 0, 200), clampf((a.y + b.y) / 2.0, 0, 200)) - 0.05, y0 + cima - 2.9)
			if absf(ye - y0) < 0.25:
				ye = y0
			ple = maxi(1, roundi((y0 + cima - ye - 0.4) / PISO))
			a0.y = ye
			b0.y = ye
			tope.y = y0 + cima + 0.05 - ye
		var alza := (y0 + cima - ye - 0.4) / ple      # altura de planta de esta fachada
		var huecos := 0 if ciego else roundi(largo / 3.0)
		var t2 := Vector2(sem + k * 61, (1.0 if tienda and huecos > 0 else 0.0) + (2.0 if huecos == 0 else 0.0) + luces + 8.0 * (2000 + lona if lona > 0 else 0))
		var ux := float(maxi(huecos, 1)) if not ciego else largo / 3.0
		var uy := float(ple) if not ciego else cima / PISO
		muro.cuadro(a0, b0, b0 + tope, a0 + tope, fuera, col, Vector2(0, 0), Vector2(ux, 0), Vector2(ux, uy), Vector2(0, uy), t2)
		if base > 1.0:
			continue
		var y := Vector3(0, minf(y0 + cima - ye, 7.0), 0)
		var z := Vector3(0, minf(y_min - ye - 0.4, 0.0), 0)
		if z.y < -0.6:
			muro.cuadro(a0 + z, b0 + z, b0, a0, fuera, col, Vector2(0, 0.02), Vector2(ux, 0.02), Vector2(ux, 0.10), Vector2(0, 0.10), Vector2(sem, 2.0 + luces))
		pared.append_array([a0 + z, b0 + z, b0 + y, a0 + z, b0 + y, a0 + y])
		if ciego:
			if foco and cima > 5.0 and largo > 4.0:
				_ventanales(detalle, a0, g, fuera, largo, cima, marcas & 16 > 0)
			continue
		if not calle or largo < 1.0:
			continue
		if tipo != 1 and tipo != 2:
			ConstructorCelda._franja(detalle, a0, b0, fuera, y0 + cima - 0.35, y0 + cima + 0.12, 0.30, cima, liso * 1.15)
		if ple > 1:
			ConstructorCelda._franja(detalle, a0, b0, fuera, ye + alza + 0.22, ye + alza + 0.42, 0.14, 3.5, liso * 1.1)
		if huecos == 0:
			continue
		var ancho := largo / huecos
		var locales := {}
		for q in comercios:
			if q[0] == k and q[1] < huecos:
				if q[2] < 96:
					locales[Vector2i(k, q[1])] = true
				# local con el ramo que dice el mapa: escaparate y rótulo propios delante de la pared
				var u := Vector3(g.x, 0, g.y) * ancho
				var o: Vector3 = a0 + u * q[1] + fuera * 0.04
				var up := Vector3(0, alza, 0)
				muro.cuadro(o, o + u, o + u + up, o + up, fuera, col, Vector2(q[1], 0), Vector2(q[1] + 0.999, 0), Vector2(q[1] + 0.999, 0.999), Vector2(q[1], 0.999), Vector2(sem + k * 61, 1.0 + 8.0 * (q[2] + 1)))
		var giro := Basis(Vector3.UP, atan2(fuera.x, fuera.z))
		for w in huecos:
			var c := a + g * (w + 0.5) * ancho
			var brillo := ConstructorCelda.luz(tex, clampf(c.x, 0, 200), clampf(c.y, 0, 200))
			var r := azar(sem * 977 + k * 53 + w)
			if (tienda and r < 0.42 and lona != 15 or locales.has(Vector2i(k, w)) and (lona > 0 and lona < 15 or lona == 0 and r < 0.3)) and ple > 1 and toldos.size() < 90 and brillo > 0.04:
				var tela: Color = TELAS[lona - 1].srgb_to_linear() if lona > 0 and lona < 13 else ConstructorCelda.LONAS[(sem + w / 3) % ConstructorCelda.LONAS.size()]
				toldos.append([Transform3D(giro.scaled_local(Vector3(minf(1.0, ancho / 3.6), 1, 1)), Vector3(c.x, ye + alza - PISO, c.y)), Color(brillo, tela.r * 1.6, tela.g * 1.6, tela.b * 1.6)])
			if (estilo == 1 or estilo == 3) and (w + sem) % 2 == 0 and balcones.size() < 160:
				for f in range(1, mini(ple, 4)):
					balcones.append([Transform3D(giro, Vector3(c.x, ye + 0.4 + alza * f + 0.02, c.y)), Color(brillo * 0.5, 1, 1, 1)])
	# ---------------------------------------------------------------- cubierta
	var techo := y0 + cima
	var suelo_col: Color = AZOTEA[sem % AZOTEA.size()] if int(e[7]) < 0 or n > 4 else Color(0.36, 0.34, 0.31, 0.0)
	if int(e[8]) >= 0 and tipo in [0, 3, 4]:
		suelo_col = _hex(int(e[8]), 0.0) * Color(0.85, 0.85, 0.85, 1.0)      # el tono que se ve en la foto aérea
	match tipo:
		1:
			if _aguas(suelo, muro, pts, lado, techo, sube if parte and sube > 0.0 else 0.0, teja, col, sem, cima, false):
				return
			if _faldones(suelo, muro, pts, lado, techo, 0.0, teja, suelo_col, col, sem, cima):
				return
		2, 8:
			if tipo == 8 and _aguas(suelo, muro, pts, lado, techo, sube, teja, col, sem, cima, true):
				return
			if _faldones(suelo, muro, pts, lado, techo, sube, teja, suelo_col, col, sem, cima):
				return
		7:
			if _aguas(suelo, muro, pts, lado, techo, sube, teja, col, sem, cima, false) or _faldones(suelo, muro, pts, lado, techo, sube, teja, suelo_col, col, sem, cima):
				return
		5, 6:
			_cupula(suelo, pts, techo, sube, teja if tipo == 6 else Color(0.42, 0.40, 0.36, 0.0) if int(e[8]) < 0 else _hex(int(e[8]), 0.0), tipo == 5, cima)
			return
		3:
			if atico:
				var d := PackedFloat32Array()
				for v in lado:
					d.push_back(0.0 if v > 1.0 else 2.8)
				var dentro := _meter(pts, d)
				_tapa(suelo, pts, techo, suelo_col, cima)
				if dentro.size() == n:
					_muros_sueltos(muro, dentro, lado, techo, PISO, col, sem, 1.0, cima)
					_tapa(suelo, dentro, techo + PISO, suelo_col, cima + PISO)
				return
		4:
			_tapa(suelo, pts, techo, suelo_col, cima)
			# pretil y casetones, solo en azoteas que se ven
			for k in n:
				if lado[k] < cima - 0.3 and pts[k].distance_to(pts[(k + 1) % n]) > 1.0:
					var a := Vector3(pts[k].x, techo, pts[k].y)
					var b := Vector3(pts[(k + 1) % n].x, techo, pts[(k + 1) % n].y)
					var g := (b - a).normalized()
					var f := Vector3(g.z, 0, -g.x)
					var y := Vector3(0, 0.95, 0)
					suelo.cuadro(a, b, b + y, a + y, f, liso, CERO, CERO, CERO, CERO, Vector2(0, cima))
					suelo.cuadro(a, b, b + y, a + y, -f, liso * Color(0.75, 0.75, 0.75, 1), CERO, CERO, CERO, CERO, Vector2(0, cima))
			_casetones(suelo, pts, techo, sem, liso, suelo_col, cima)
			return
	_tapa(suelo, pts, techo, suelo_col, cima)

static func _tapa(l: Lote, pts: PackedVector2Array, y: float, col: Color, rel: float) -> void:
	var ind := Geometry2D.triangulate_polygon(pts)
	var b := l.v.size()
	for q in pts:
		l.punto(Vector3(q.x, y, q.y), Vector3.UP, col, Vector2(0, rel))
	l.tapa(ind, b)

# Ventanales altos y encendidos de iglesias y monumentos; en las torres, el hueco de las campanas.
static func _ventanales(l: Lote, a: Vector3, g: Vector2, fuera: Vector3, largo: float, alto: float, torre: bool) -> void:
	var n := 1 if torre else clampi(int(largo / 7.0), 1, 8)
	var alt := minf(alto * 0.17, 3.6) if torre else minf(alto * 0.38, 5.0)
	var an := minf(largo * 0.22, 1.5) if torre else minf(alt * 0.30, 1.1)
	var y := alto * 0.78 if torre else alto * 0.42
	var u := Vector3(g.x, 0, g.y)
	for k in n:
		var c := a + u * largo * (k + 0.5) / n + fuera * 0.06 + Vector3(0, y, 0)
		var p := u * an
		var c2 := Color(0.95, 0.60, 0.28, 0.5)
		l.cuadro(c - p, c + p, c + p + Vector3(0, alt, 0), c - p + Vector3(0, alt, 0), fuera, c2)
		var r := c + Vector3(0, alt, 0)
		l.cuadro(r - p, r + p, r + p * 0.45 + Vector3(0, an * 0.85, 0), r - p * 0.45 + Vector3(0, an * 0.85, 0), fuera, c2)

static func _muros_sueltos(l: Lote, pts: PackedVector2Array, lado: PackedFloat32Array, y: float, alto: float, col: Color, sem: int, pisos: float, rel: float) -> void:
	for k in pts.size():
		var a := pts[k]
		var b := pts[(k + 1) % pts.size()]
		var d := a.distance_to(b)
		if d < 0.4 or lado[k] > rel + alto:
			continue
		var g := (b - a) / d
		var o := Vector3(a.x, y, a.y)
		var p := Vector3(b.x, y, b.y)
		var s := Vector3(0, alto, 0)
		var h := maxf(1.0, roundf(d / 3.0))
		l.cuadro(o, p, p + s, o + s, Vector3(g.y, 0, -g.x), col, Vector2(0, 2), Vector2(h, 2), Vector2(h, 2 + pisos), Vector2(0, 2 + pisos), Vector2(sem + k * 17, 0.0 if d > 1.6 else 2.0))

# Mete cada lado hacia dentro lo que diga `d`. Vacío si la forma se rompe.
static func _meter(pts: PackedVector2Array, d: PackedFloat32Array) -> PackedVector2Array:
	var n := pts.size()
	var r := PackedVector2Array()
	for k in n:
		var a := pts[posmod(k - 1, n)]
		var p := pts[k]
		var b := pts[(k + 1) % n]
		var u := (p - a).normalized()
		var w := (b - p).normalized()
		var nu := Vector2(-u.y, u.x)
		var nw := Vector2(-w.y, w.x)
		var du := d[posmod(k - 1, n)]
		var dw := d[k]
		var cruz := u.cross(w)
		if absf(cruz) < 0.08:
			if absf(du - dw) > 0.05:
				# lados casi alineados con distinta profundidad: escalón imposible de resolver aquí
				return PackedVector2Array()
			r.push_back(p + nw * dw)
			continue
		var pu := p + nu * du
		var pw := p + nw * dw
		r.push_back(pu + u * (pw - pu).cross(w) / cruz)
	var ar := 0.0
	for k in n:
		var a := r[k]
		var b := r[(k + 1) % n]
		ar += a.cross(b)
		if (b - a).dot(pts[(k + 1) % n] - pts[k]) < 0.0 or a.distance_to(pts[k]) > 14.0:
			return PackedVector2Array()
	return r if ar > 8.0 else PackedVector2Array()

static func _normal(a: Vector3, b: Vector3, c: Vector3) -> Vector3:
	var q := (b - a).cross(c - a).normalized()
	return q if q.y > 0.0 else -q

static func _teja(l: Lote, a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color, rel: float) -> void:
	# UV en metros: x a lo largo del alero, y pendiente arriba
	var q := _normal(a, b, c if c.distance_to(b) > 0.05 else d)
	var la := a.distance_to(b)
	var lb := (a + b).distance_to(c + d) / 2.0
	l.cuadro(a, b, c, d, q, col, Vector2(0, 0), Vector2(la, 0), Vector2(la, lb), Vector2(0, lb), Vector2(0, rel))

# Dos aguas (o cuatro) sobre un rectángulo, o dos cuerpos en L.
static func _aguas(l: Lote, muro: Lote, pts: PackedVector2Array, lado: PackedFloat32Array, y: float, sube: float, teja: Color, col: Color, sem: int, rel: float, cuatro: bool) -> bool:
	var alas := []
	var n := pts.size()
	if n == 4:
		for k in 4:
			var u := (pts[k] - pts[k - 1]).normalized()
			var w := (pts[(k + 1) % 4] - pts[k]).normalized()
			if u.cross(w) < 0.75:
				return false
		alas = [[pts[0], pts[1], pts[2], pts[3]]]
	elif n == 6:
		var dentro := -1
		for k in 6:
			var c := (pts[k] - pts[k - 1]).normalized().cross((pts[(k + 1) % 6] - pts[k]).normalized())
			if absf(c) < 0.92:
				return false
			if c < 0.0:
				if dentro >= 0:
					return false
				dentro = k
		if dentro < 0:
			return false
		var p := []
		for k in 6:
			p.append(pts[(dentro + k) % 6])
		var x: Vector2 = p[3].lerp(p[4], p[1].distance_to(p[2]) / p[3].distance_to(p[4]))
		var z: Vector2 = p[2].lerp(p[3], p[0].distance_to(p[1]) / p[2].distance_to(p[3]))
		alas = [[p[1], p[2], p[3], x], [p[3], p[4], p[5], z]]
	else:
		return false
	for a in alas:
		var s: float = a[0].distance_to(a[1])
		var t: float = a[1].distance_to(a[2])
		if minf(s, t) < 2.5 or maxf(s, t) > (60.0 if sube > 0.0 else 32.0) or minf(s, t) > (26.0 if sube > 0.0 else 14.0):
			return false
	for a in alas:
		var q: Array = a if a[0].distance_to(a[1]) > a[1].distance_to(a[2]) else [a[1], a[2], a[3], a[0]]
		var an: float = q[1].distance_to(q[2])
		var r := sube if sube > 0.0 else minf(minf(an * 0.30, rel * 0.42), 4.5)
		var vuelo := 0.35
		var u: Vector2 = (q[1] - q[0]).normalized()
		var v: Vector2 = (q[2] - q[1]).normalized()
		var baja := r * vuelo / (an / 2.0)
		var alto := func(p: Vector2, h: float) -> Vector3: return Vector3(p.x, y + h, p.y)
		var pm: Vector2 = q[1].lerp(q[2], 0.5)
		var qm: Vector2 = q[3].lerp(q[0], 0.5)
		var hip := cuatro or (n == 4 and azar(sem * 13 + 5) < 0.35)
		if hip:
			for w in lado:
				if w > 1.0:
					hip = cuatro
		var mete := minf(0.46, an / 2.0 / pm.distance_to(qm)) if hip else 0.0
		var e: Vector3 = alto.call(pm.lerp(qm, mete), r)
		var f: Vector3 = alto.call(qm.lerp(pm, mete), r)
		_teja(l, alto.call(q[0] - v * vuelo, -baja), alto.call(q[1] - v * vuelo, -baja), e, f, teja, rel)
		_teja(l, alto.call(q[2] + v * vuelo, -baja), alto.call(q[3] + v * vuelo, -baja), f, e, teja * Color(0.93, 0.93, 0.93, 1), rel)
		if hip:
			_teja(l, alto.call(q[1] + u * vuelo, -baja), alto.call(q[2] + u * vuelo, -baja), e, e, teja, rel)
			_teja(l, alto.call(q[3] - u * vuelo, -baja), alto.call(q[0] - u * vuelo, -baja), f, f, teja, rel)
		else:
			# hastiales
			var c1 := Vector2(0, 1.2)
			for s in [[q[1], q[2], e, u], [q[3], q[0], f, -u]]:
				var o: Vector3 = alto.call(s[0], 0.0)
				var p: Vector3 = alto.call(s[1], 0.0)
				muro.cuadro(o, p, s[2], s[2], Vector3(s[3].x, 0, s[3].y), col, c1, c1 + Vector2(an / 3.0, 0), c1 + Vector2(an / 6.0, r / PISO), c1 + Vector2(an / 6.0, r / PISO), Vector2(sem, 2.0))
	return true

# Faldones desde los lados libres hasta un remate plano: vale para cualquier planta.
static func _faldones(l: Lote, muro: Lote, pts: PackedVector2Array, lado: PackedFloat32Array, y: float, sube: float, teja: Color, plano: Color, col: Color, sem: int, rel: float) -> bool:
	var n := pts.size()
	if n > 28:
		return false
	var ar := 0.0
	var per := 0.0
	for k in n:
		ar += pts[k].cross(pts[(k + 1) % n]) / 2.0
		per += pts[k].distance_to(pts[(k + 1) % n])
	var ancho := 2.0 * absf(ar) / per
	for parte in [0.45, 0.3, 0.18]:
		var hondo := minf(6.0, ancho * parte)
		if hondo < 0.8:
			return false
		var d := PackedFloat32Array()
		for v in lado:
			d.push_back(0.0 if v > 1.0 else hondo)
		var dentro := _meter(pts, d)
		if dentro.is_empty():
			continue
		var r := sube if sube > 0.0 else minf(hondo * 0.6, rel * 0.4)
		for k in n:
			var a := Vector3(pts[k].x, y, pts[k].y)
			var b := Vector3(pts[(k + 1) % n].x, y, pts[(k + 1) % n].y)
			var c := Vector3(dentro[(k + 1) % n].x, y + r, dentro[(k + 1) % n].y)
			var e := Vector3(dentro[k].x, y + r, dentro[k].y)
			if a.distance_to(b) < 0.1:
				continue
			if d[k] == 0.0:
				if lado[k] < rel + r:
					var g := (b - a).normalized()
					muro.cuadro(a, b, c, e, Vector3(g.z, 0, -g.x), col, Vector2(0, 1.2), Vector2(2, 1.2), Vector2(2, 1.8), Vector2(0, 1.8), Vector2(sem, 2.0))
				continue
			var g := (b - a).normalized()
			var o := Vector3(g.z, 0, -g.x) * 0.35 - Vector3(0, 0.35 * r / hondo, 0)
			_teja(l, a + o, b + o, c, e, teja, rel)
		_tapa(l, dentro, y + r, teja * Color(0.85, 0.85, 0.85, 1.0) if ar < 320.0 else plano, rel + r)
		return true
	return false

static func _cupula(l: Lote, pts: PackedVector2Array, y: float, sube: float, col: Color, redonda: bool, rel: float) -> void:
	var c := Vector2.ZERO
	for p in pts:
		c += p / pts.size()
	var perfil := [[1.0, 0.0], [0.92, 0.38], [0.71, 0.71], [0.38, 0.92], [0.0, 1.0]] if redonda else [[1.06, -0.03], [0.0, 1.0]]
	for q in perfil.size() - 1:
		for k in pts.size():
			var a := c + (pts[k] - c) * float(perfil[q][0])
			var b := c + (pts[(k + 1) % pts.size()] - c) * float(perfil[q][0])
			var d := c + (pts[(k + 1) % pts.size()] - c) * float(perfil[q + 1][0])
			var e := c + (pts[k] - c) * float(perfil[q + 1][0])
			var h0 := y + sube * float(perfil[q][1])
			var h1 := y + sube * float(perfil[q + 1][1])
			_teja(l, Vector3(a.x, h0, a.y), Vector3(b.x, h0, b.y), Vector3(d.x, h1, d.y), Vector3(e.x, h1, e.y), col, rel)

# Casetón de escalera, cuartos de ascensor y máquinas, alineados con la pared más larga.
static func _casetones(l: Lote, pts: PackedVector2Array, y: float, sem: int, muro: Color, tapa: Color, rel: float) -> void:
	var u := Vector2.RIGHT
	var largo := 0.0
	var ar := 0.0
	for k in pts.size():
		var d := pts[(k + 1) % pts.size()] - pts[k]
		ar += pts[k].cross(pts[(k + 1) % pts.size()]) / 2.0
		if d.length() > largo:
			largo = d.length()
			u = d / largo
	var v := Vector2(-u.y, u.x)
	var caja := Rect2(Vector2(pts[0].dot(u), pts[0].dot(v)), Vector2.ZERO)
	for p in pts:
		caja = caja.expand(Vector2(p.dot(u), p.dot(v)))
	var quiero := mini(3, 1 + int(ar / 420.0))
	var hechos: Array[Vector2] = []
	for t in 9:
		if hechos.size() >= quiero:
			return
		var s := sem * 101 + t * 7
		var c := caja.position + caja.size * Vector2(azar(s), azar(s + 1))
		var m := Vector2(4.5 + 2.5 * azar(s + 2), 3.0 + 1.4 * azar(s + 3)) if hechos.is_empty() else Vector2(2.0 + 2.2 * azar(s + 2), 1.6 + 1.4 * azar(s + 3))
		var h := 2.7 if hechos.is_empty() else 1.1 + 0.7 * azar(s + 4)
		var esq := []
		var cabe := true
		for q in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, 1)]:
			var w: Vector2 = c + q * (m / 2.0 + Vector2(1.0, 1.0))
			if not Geometry2D.is_point_in_polygon(u * w.x + v * w.y, pts):
				cabe = false
			w = c + q * m / 2.0
			esq.append(u * w.x + v * w.y)
		for o in hechos:
			if o.distance_to(c) < 7.0:
				cabe = false
		if not cabe:
			continue
		hechos.append(c)
		for k in 4:
			var a: Vector2 = esq[k]
			var b: Vector2 = esq[(k + 1) % 4]
			var g := (b - a).normalized()
			var o := Vector3(a.x, y, a.y)
			var p := Vector3(b.x, y, b.y)
			var z := Vector3(0, h, 0)
			l.cuadro(o, p, p + z, o + z, Vector3(g.y, 0, -g.x), muro * Color(0.9, 0.9, 0.9, 1), CERO, CERO, CERO, CERO, Vector2(0, rel))
		_tapa(l, PackedVector2Array(esq), y + h, tapa, rel + h)
