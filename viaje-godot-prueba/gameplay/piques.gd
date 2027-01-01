class_name Piques
extends Node3D
# Coches de la calle que buscan pelea: esperan en el arcén con las luces de neón puestas. Al parar a su lado se acepta el pique.
signal cerca(p: Dictionary)       # {} al alejarse
const APODOS := ["Chispa", "Búho", "La Tía Merche", "El Sordo", "Kilo", "Pili Turbo", "Manitas", "El Inglés", "Sota", "Lunares"]
const NEON := ["#19a8ff", "#ff1f8f", "#8b2bff", "#22ff77", "#ff5a14"]
var mundo: GestorCeldas
var grafo: Grafo
var coche: CocheArcade
var catalogo: CatalogoCoches
var activos := true
var actual := {}
var _r: Rival
var _dato := {}
var _letrero: Label3D
var _t := 20.0

func preparar(m: GestorCeldas, g: Grafo, c: CocheArcade, cat: CatalogoCoches) -> void:
	mundo = m
	grafo = g
	coche = c
	catalogo = cat

func retirar(espera := 50.0) -> void:
	if _r:
		_r.queue_free()
		_r = null
	_dato = {}
	_t = espera
	if not actual.is_empty():
		actual = {}
		cerca.emit({})

func donde() -> Vector3:
	return mundo.a_absoluta(_r.global_position) if _r else Vector3.INF

func _physics_process(dt: float) -> void:
	if mundo == null:
		return
	if not activos:
		if _r:
			retirar(8.0)
		return
	var yo := mundo.a_absoluta(coche.global_position)
	if _r == null:
		_t -= dt
		if _t <= 0.0:
			_t = 4.0
			_poner(yo)
		return
	var d := donde().distance_to(yo)
	if d > 420.0 or not mundo.lista(donde()):
		retirar(15.0)
		return
	_letrero.position.y = 2.6 + sin(Time.get_ticks_msec() * 0.003) * 0.12
	var ya := d < 13.0 and coche.v.length() < 7.0
	if ya and actual.is_empty():
		actual = _dato
		cerca.emit(actual)
	elif not ya and not actual.is_empty() and d > 15.0:
		actual = {}
		cerca.emit({})

func _poner(yo: Vector3) -> void:
	for intento in 10:
		var a := coche.rumbo + randf_range(-0.7, 0.7)
		var c := grafo.cercana(yo + Vector3(sin(a), 0, cos(a)) * randf_range(140.0, 260.0), Vector3.ZERO, 60.0, 5)
		if c.is_empty() or grafo.ancho[c["arista"]] < 5.6 or grafo.largo(c["arista"] * 2) < 24.0 or grafo.limite[c["arista"]] > 80:
			continue
		var via: int = c["arista"] * 2
		var g := grafo.direccion(via)
		if g.dot(coche.frente()) < 0.0 and grafo.unico[c["arista"]] == 0:
			via += 1
			g = -g
		var w := grafo.nodos[grafo.extremo(via, false)].lerp(grafo.nodos[grafo.extremo(via, true)], 0.5) + Vector3(-g.z, 0, g.x) * (grafo.ancho[c["arista"]] / 2.0 - 0.6)
		var y := mundo.altura(w)
		if w.distance_to(yo) < 110.0 or not mundo.lista(w) or is_nan(y) or absf(y - w.y) > 0.8:
			continue
		var l := catalogo.fichas.filter(func(f): return f["arquetipo"] != "importado")
		var yo_n := Carrera._nota({"stats": {"vmax": coche.f_vmax * 3.6, "motor": coche.f_motor}})
		l.sort_custom(func(p, q): return absf(Carrera._nota(p) - yo_n) < absf(Carrera._nota(q) - yo_n))
		var f: Dictionary = l[randi() % mini(10, l.size())]
		var asp: Dictionary = (f["aspecto"] as Dictionary).duplicate()
		asp["neon"] = NEON[randi() % NEON.size()]
		asp["vinilo"] = randi_range(4, 9)
		asp["pintura"] = Garaje.PINTURAS[randi() % Garaje.PINTURAS.size()]
		_r = Rival.new()
		add_child(_r)
		_r.montar(mundo, f, asp)
		_r.bloqueado = true
		_r.colocar(mundo.a_local(w) + Vector3(0, 0.05, 0), atan2(g.x, g.z))
		_letrero = Label3D.new()
		_letrero.text = "¿PIQUE?"
		_letrero.font_size = 96
		_letrero.outline_size = 24
		_letrero.pixel_size = 0.007
		_letrero.modulate = Color(asp["neon"]).lightened(0.5)
		_letrero.billboard = BaseMaterial3D.BILLBOARD_FIXED_Y
		_r.add_child(_letrero)
		_dato = {"id": f["id"], "aspecto": asp, "apodo": APODOS[randi() % APODOS.size()], "apuesta": 200 + 100 * randi_range(0, 2 + Partida.nivel()), "coche": f["nombre"]}
		return

# Recorrido de ida desde donde está el jugador. [definición, opciones] o vacío.
func carrera(yo: Vector3) -> Array:
	for k in 5:
		var a := coche.rumbo + randf_range(-0.5, 0.5) * (1 + k)
		var ini := Historia._nodo(grafo, yo)
		var fin := Historia._nodo(grafo, yo + Vector3(sin(a), 0, cos(a)) * randf_range(900.0, 1700.0))
		if ini < 0 or fin < 0 or ini == fin:
			continue
		var x := Recorrido.crear(grafo, [grafo.nodos[ini], grafo.nodos[fin]], false, false)
		if x and x.largo > 700.0 and x.largo < 3200.0:
			var p := [grafo.nodos[ini], grafo.nodos[fin]].map(func(q): return [q.x, q.y, q.z])
			return [{"id": "pique", "nombre": "Pique con " + _dato["apodo"], "circuito": false, "km": snappedf(x.largo / 1000.0, 0.1), "puntos": p}, {"modo": "carrera", "vueltas": 1, "rivales": 1, "dificultad": 1 + randi() % 2, "jefe": _dato.duplicate()}]
	return []
