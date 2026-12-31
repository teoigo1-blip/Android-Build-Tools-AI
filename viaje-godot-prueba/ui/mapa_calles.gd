class_name MapaCalles
extends Control
# Plano de calles con el que se elige el recorrido: un dedo mueve, dos dedos amplían, un toque pone un punto.
signal tocado(p: Vector3)
var grafo: Grafo
var centro := Vector2.ZERO        # metros
var zoom := 0.10                  # píxeles por metro
var yo := Vector3.ZERO
var rumbo := 0.0
var paradas: Array = []
var circuito := false
var ruta := PackedVector3Array()
var iconos: Array = []            # [Vector2, Color, letra]
var _dedos := {}
var _movido := 0.0
var _lineas := {}                 # grosor -> PackedVector2Array en metros
var _hecho := Rect2()
var _hecho_zoom := 0.0
var _grandes := PackedInt32Array()

func preparar(g: Grafo) -> void:
	grafo = g
	clip_contents = true
	_grandes = PackedInt32Array()
	for k in g.a.size():
		if g.clase[k] <= 3:
			_grandes.push_back(k)
	_hecho = Rect2()

func a_pantalla(p: Vector2) -> Vector2:
	return (p - centro) * zoom + size / 2.0

func a_metros(p: Vector2) -> Vector2:
	return (p - size / 2.0) / zoom + centro

func encuadrar(l: PackedVector3Array) -> void:
	if l.is_empty() or size.x < 10.0:
		return
	var r := Rect2(l[0].x, l[0].z, 0, 0)
	for p in l:
		r = r.expand(Vector2(p.x, p.z))
	centro = r.get_center()
	zoom = clampf(minf(size.x / maxf(r.size.x, 300.0), size.y / maxf(r.size.y, 300.0)) * 0.8, 0.006, 0.8)
	queue_redraw()

func _gui_input(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			_dedos[e.index] = e.position
			if _dedos.size() == 1:
				_movido = 0.0
		elif _dedos.has(e.index):
			if _dedos.size() == 1 and _movido < 14.0:
				var m := a_metros(e.position)
				tocado.emit(Vector3(m.x, 0, m.y))
			_dedos.erase(e.index)
		accept_event()
	elif e is InputEventScreenDrag and _dedos.has(e.index):
		var antes: Vector2 = _dedos[e.index]
		if _dedos.size() == 1:
			centro -= (e.position - antes) / zoom
		else:
			var otro := Vector2.ZERO
			for k in _dedos:
				if k != e.index:
					otro = _dedos[k]
			var foco := a_metros((antes + otro) / 2.0)
			zoom = clampf(zoom * (e.position.distance_to(otro) + 1.0) / (antes.distance_to(otro) + 1.0), 0.006, 1.2)
			centro += foco - a_metros((e.position + otro) / 2.0)
			_movido += 20.0
		_movido += (e.position - antes).length()
		_dedos[e.index] = e.position
		queue_redraw()
		accept_event()
	elif e is InputEventMouseButton and e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
		acercar(1.2 if e.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0 / 1.2)

func acercar(f: float) -> void:
	zoom = clampf(zoom * f, 0.006, 1.2)
	queue_redraw()

func _rehacer() -> void:
	var v := Rect2(a_metros(Vector2.ZERO), size / zoom)
	_hecho = v.grow(maxf(v.size.x, v.size.y) * 0.35)
	_hecho_zoom = zoom
	_lineas = {2: PackedVector2Array(), 4: PackedVector2Array(), 6: PackedVector2Array()}
	var lista: Variant = _grandes
	if zoom > 0.045:
		var s := {}
		for x in range(floori(_hecho.position.x / Grafo.CUADRO), floori(_hecho.end.x / Grafo.CUADRO) + 1):
			for z in range(floori(_hecho.position.y / Grafo.CUADRO), floori(_hecho.end.y / Grafo.CUADRO) + 1):
				for k in grafo._cuadros.get(Vector2i(x, z), PackedInt32Array()):
					s[k] = true
		lista = s
	for k in lista:
		var u := grafo.nodos[grafo.a[k]]
		var w := grafo.nodos[grafo.b[k]]
		var g: PackedVector2Array = _lineas[6 if grafo.clase[k] <= 1 else 4 if grafo.clase[k] <= 3 else 2]
		g.push_back(Vector2(u.x, u.z))
		g.push_back(Vector2(w.x, w.z))
		_lineas[6 if grafo.clase[k] <= 1 else 4 if grafo.clase[k] <= 3 else 2] = g

func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), Color(0.015, 0.02, 0.04))
	if grafo == null:
		return
	var v := Rect2(a_metros(Vector2.ZERO), size / zoom)
	if not _hecho.encloses(v) or zoom > _hecho_zoom * 1.8 or zoom < _hecho_zoom / 1.8:
		_rehacer()
	draw_set_transform(size / 2.0 - centro * zoom, 0.0, Vector2(zoom, zoom))
	for q in [[2, Color(0.30, 0.36, 0.48), 2.0], [4, Color(0.62, 0.70, 0.86), 3.0], [6, Color(0.95, 0.62, 0.22), 4.0]]:
		if _lineas[q[0]].size() > 1:
			draw_multiline(_lineas[q[0]], q[1], q[2] * clampf(zoom * 8.0, 0.45, 2.2) / zoom)
	draw_set_transform(Vector2.ZERO)
	if ruta.size() > 1:
		var l := PackedVector2Array()
		for p in ruta:
			l.push_back(a_pantalla(Vector2(p.x, p.z)))
		draw_polyline(l, Color(0, 0, 0, 0.6), 11.0)
		draw_polyline(l, Tema.AMBAR, 6.0)
	var f := ThemeDB.fallback_font
	for i in iconos:
		var p := a_pantalla(i[0])
		if Rect2(Vector2.ZERO, size).has_point(p) and zoom > 0.03:
			draw_circle(p, 8.0, Color(0, 0, 0, 0.6))
			draw_circle(p, 6.5, i[1])
	for k in paradas.size():
		var p := a_pantalla(Vector2(paradas[k].x, paradas[k].z))
		var fin := k == paradas.size() - 1 and k > 0 and not circuito
		var c := Color(0.2, 0.9, 0.4) if k == 0 else Tema.AMBAR if fin else Tema.CIAN
		draw_circle(p, 17.0, Color(0, 0, 0, 0.7))
		draw_circle(p, 15.0, c)
		var t := "S" if k == 0 else "M" if fin else str(k)
		draw_string(f, p + Vector2(-f.get_string_size(t, 0, -1, 17).x / 2.0, 6), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color(0.02, 0.02, 0.04))
	var q := a_pantalla(Vector2(yo.x, yo.z))
	draw_set_transform(q, PI - rumbo)
	draw_colored_polygon([Vector2(0, -13), Vector2(9, 10), Vector2(0, 5), Vector2(-9, 10)], Color(1, 1, 1))
	draw_set_transform(Vector2.ZERO)
	# escala
	var m := 100.0
	for x in [100.0, 250.0, 500.0, 1000.0, 2000.0, 5000.0, 10000.0]:
		if x * zoom < 170.0:
			m = x
	draw_line(Vector2(16, size.y - 14), Vector2(16 + m * zoom, size.y - 14), Color(1, 1, 1, 0.7), 2.0)
	draw_string(f, Vector2(16, size.y - 20), "%d m" % m if m < 1000 else "%d km" % (m / 1000), HORIZONTAL_ALIGNMENT_LEFT, -1, 13, Color(1, 1, 1, 0.7))
