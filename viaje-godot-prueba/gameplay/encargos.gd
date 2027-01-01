class_name Encargos
extends Node
# Trabajos por la ciudad: reparto contrarreloj, coche delicado y huida. Siempre hay tres en la lista; al acabar uno sale otro.
signal acabado(bien: bool, texto: String, pago: int)
signal empezado(e: Dictionary)
const TIPOS := {"reparto": ["Reparto urgente", "Llega antes de que se acabe el tiempo"], "delicado": ["Coche de exposición", "Entrégalo sin darle más de dos golpes"], "huida": ["Cebo", "Llévate a la policía y dales esquinazo"]}
const QUIEN := ["Lola, de la pescadería", "El taller de Nono", "Una clienta con prisa", "Merche", "Un señor de Cádiz", "La tienda de Paqui", "Curro", "Un coleccionista", "El hotel del puerto", "Vero"]
const COSA := ["una caja de espetos", "flores para una boda", "la tarta de un cumpleaños", "un cuadro", "una guitarra", "las llaves de una villa", "repuestos", "un traje de feria", "vino de la Axarquía", "un paquete sin remite"]
var grafo: Grafo
var mundo: GestorCeldas
var coche: CocheArcade
var policia: Policia
var lista: Array = []
var actual := {}
var falta := 0.0
var golpes := 0
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	_rng.randomize()

func activo() -> bool:
	return not actual.is_empty()

# Rellena la lista con destinos a los que de verdad se llega desde donde está el coche.
func ofrecer(yo: Vector3) -> Array:
	lista = lista.filter(func(e): return e["tipo"] == "huida" or Vector2(e["p"].x - yo.x, e["p"].z - yo.z).length() < 6000.0)
	var turno := 0
	while lista.size() < 3 and turno < 24:
		turno += 1
		var tipo: String = ["reparto", "delicado", "huida"][lista.size() if turno < 12 else _rng.randi() % 3]
		if lista.any(func(e): return e["tipo"] == tipo) and turno < 12:
			continue
		var quien: String = QUIEN[_rng.randi() % QUIEN.size()]
		if tipo == "huida":
			lista.append({"tipo": tipo, "quien": quien, "pago": 1400 + _rng.randi_range(0, 8) * 100, "texto": "%s necesita distraer a las patrullas un rato." % quien, "p": yo, "m": 0.0})
			continue
		var a := _rng.randf() * TAU
		var q := yo + Vector3(sin(a), 0, cos(a)) * _rng.randf_range(900.0, 2800.0)
		var n := Historia._nodo(grafo, q)
		if n < 0:
			continue
		var r := grafo.ruta(yo, coche.frente(), n)
		var m := 0.0
		for k in r.size() - 1:
			m += r[k].distance_to(r[k + 1])
		if r.size() < 4 or m < 700.0 or m > 7000.0:
			continue
		var calle := ""
		for d in grafo.incidentes(n):
			if grafo.nombres[grafo.nombre[d]] != "":
				calle = grafo.nombres[grafo.nombre[d]]
		var cosa: String = COSA[_rng.randi() % COSA.size()]
		lista.append({"tipo": tipo, "quien": quien, "m": m, "p": grafo.nodos[n], "calle": calle if calle != "" else "el destino",
			"t": (m / 12.5 + 14.0) if tipo == "reparto" else (m / 8.5 + 30.0), "pago": int((350.0 + m * (0.36 if tipo == "reparto" else 0.44)) / 50.0) * 50,
			"texto": ("%s: llevar %s a %s." % [quien, cosa, calle if calle != "" else "su destino"]) if tipo == "reparto" else "%s quiere su coche intacto en %s." % [quien, calle if calle != "" else "su garaje"]})
	return lista

func aceptar(e: Dictionary) -> void:
	lista.erase(e)
	actual = e
	falta = e.get("t", 0.0)
	golpes = 0
	if e["tipo"] == "huida":
		policia.llamar(2)
	empezado.emit(e)

func cancelar() -> void:
	actual = {}

func golpe() -> void:
	if activo() and actual["tipo"] == "delicado":
		golpes += 1
		if golpes > 2:
			_fin(false, "El coche ha llegado hecho un acordeón")

func huida(bien: bool) -> void:
	if activo() and actual["tipo"] == "huida":
		_fin(bien, "Ni rastro de ti" if bien else "Te han cogido")

func texto() -> String:
	if not activo():
		return ""
	match actual["tipo"]:
		"reparto": return "%s   %s" % [TIPOS["reparto"][0], Carrera.hora(maxf(falta, 0.0)).left(-3)]
		"delicado": return "%s   %s   golpes %d/2" % [TIPOS["delicado"][0], Carrera.hora(maxf(falta, 0.0)).left(-3), golpes]
	return TIPOS["huida"][0] + "   despista a la policía"

func _physics_process(dt: float) -> void:
	if not activo() or actual["tipo"] == "huida":
		return
	falta -= dt
	var yo := mundo.a_absoluta(coche.global_position)
	if Vector2(actual["p"].x - yo.x, actual["p"].z - yo.z).length() < 16.0:
		_fin(true, "Entregado a tiempo")
	elif falta <= 0.0:
		_fin(false, "Se acabó el tiempo")

func _fin(bien: bool, t: String) -> void:
	var pago: int = actual["pago"] if bien else 0
	actual = {}
	if bien:
		Partida.ganar(pago, "Encargo", 25)
		Partida.sumar("encargos")
	acabado.emit(bien, t, pago)
