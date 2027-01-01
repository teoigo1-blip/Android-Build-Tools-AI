class_name Minimapa
extends Control
# Minimapa circular orientado con el coche: solo calles y ruta.
const R := 84.0
const ALCANCE := 260.0

var coche: CocheArcade
var grafo: Grafo
var mundo: GestorCeldas
var centro := Vector2.ZERO
var ruta := PackedVector3Array()
var otros: Array = []            # posiciones absolutas de tráfico
var iconos: Array = []           # [posición absoluta, color]
var _t := 0.0
var _finas := PackedVector2Array()
var _anchas := PackedVector2Array()
var _guia := PackedVector2Array()

func preparar(c: CocheArcade, g: Grafo, m: GestorCeldas) -> void:
	coche = c
	grafo = g
	mundo = m
	size = Vector2(R, R) * 2 + Vector2(8, 8)
	mouse_filter = Control.MOUSE_FILTER_IGNORE

func _process(dt: float) -> void:
	_t -= dt
	if _t > 0 or coche == null:
		return
	_t = 0.08
	var p := mundo.a_absoluta(coche.global_position)
	var g := Transform2D(coche.rumbo + PI, Vector2.ZERO)
	var e := R / ALCANCE
	_finas.clear()
	_anchas.clear()
	_guia.clear()
	for k in grafo.cerca(p, ALCANCE):
		_tramo(_anchas if grafo.clase[k] < 4 else _finas, grafo.nodos[grafo.a[k]], grafo.nodos[grafo.b[k]], p, g, e)
	for k in ruta.size() - 1:
		if absf(ruta[k].x - p.x) < ALCANCE * 1.5 and absf(ruta[k].z - p.z) < ALCANCE * 1.5:
			_tramo(_guia, ruta[k], ruta[k + 1], p, g, e)
	queue_redraw()

func _tramo(l: PackedVector2Array, a: Vector3, b: Vector3, p: Vector3, g: Transform2D, e: float) -> void:
	var u := g * (Vector2(a.x - p.x, a.z - p.z) * e)
	var v := g * (Vector2(b.x - p.x, b.z - p.z) * e)
	# recorte contra el círculo
	var d := v - u
	var q := d.length_squared()
	if q < 0.01:
		return
	var h := u.dot(d)
	var disc := h * h - q * (u.length_squared() - (R - 3) * (R - 3))
	if disc <= 0:
		return
	var s := sqrt(disc)
	var t0 := maxf(0.0, (-h - s) / q)
	var t1 := minf(1.0, (-h + s) / q)
	if t0 < t1:
		l.push_back(u + d * t0)
		l.push_back(u + d * t1)

func _draw() -> void:
	var c := Vector2(88, 88)
	draw_circle(c, R, Color(0.01, 0.02, 0.05, 0.62))
	draw_set_transform(c)
	if _finas.size() > 1:
		draw_multiline(_finas, Color(0.55, 0.62, 0.75, 0.55), 2.0)
	if _anchas.size() > 1:
		draw_multiline(_anchas, Color(0.88, 0.92, 1.0, 0.85), 3.5)
	if _guia.size() > 1:
		draw_multiline(_guia, Color(1.0, 0.62, 0.10), 5.0)
	var p := mundo.a_absoluta(coche.global_position)
	var g := Transform2D(coche.rumbo + PI, Vector2.ZERO)
	for o in otros:
		var q := g * (Vector2(o.x - p.x, o.z - p.z) * R / ALCANCE)
		if q.length() < R - 5:
			draw_circle(q, 2.5, Color(1, 0.35, 0.3, 0.9))
	for o in iconos:
		var q := g * (Vector2(o[0].x - p.x, o[0].z - p.z) * R / ALCANCE)
		var r: float = o[2] if o.size() > 2 else 4.2
		draw_circle(q.limit_length(R - 6), r + 1.3, Color(0, 0, 0, 0.7))
		draw_circle(q.limit_length(R - 6), r, o[1])
	draw_colored_polygon([Vector2(0, -9), Vector2(6, 7), Vector2(0, 3), Vector2(-6, 7)], Color(0.35, 0.9, 1.0))
	draw_set_transform(Vector2.ZERO)
	draw_arc(c, R, 0, TAU, 64, Color(1, 1, 1, 0.45), 2.0, true)
