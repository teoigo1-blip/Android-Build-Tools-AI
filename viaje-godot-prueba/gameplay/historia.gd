class_name Historia
extends RefCounted
# Modo historia: nueve bandas repartidas por la provincia. Cada una pide tres pruebas y un duelo con su jefe, que se juega el coche.
# Prueba: [nombre, modo, km, circuito, vueltas, rivales, dificultad, objetivo]. Objetivo: puesto en carrera, factor sobre el tiempo de paso en crono, puntos en derrape.
const CAPS := [
	{"id": "centro", "nombre": "Los del Centro", "zona": "capital", "sitio": Vector2(-150, 60), "color": Color(1.0, 0.72, 0.25), "jefe": "Curro «Farola»", "coche": "granate", "nivel": 1, "dinero": 3000,
		"texto": "Acabas de llegar y nadie te conoce. En la Alameda manda Curro: lleva años sin perder entre el río y el Parque. Gánate que te mire.", "reto": "«¿Tú? Venga, del Parque a la meta. Y si pierdo, te llevas las llaves.»",
		"pruebas": [["Vuelta de reconocimiento", "crono", 1.6, false, 1, 0, 1, 1.42], ["Semáforo en verde", "carrera", 2.0, false, 1, 3, 0, 3], ["La vuelta del mercado", "carrera", 1.8, true, 2, 3, 1, 2]]},
	{"id": "litoral", "nombre": "La Malagueta", "zona": "capital", "sitio": Vector2(2400, -330), "color": Color(0.3, 0.8, 1.0), "jefe": "Marina «Espeto»", "coche": "indigo", "nivel": 1, "dinero": 4500,
		"texto": "Junto al mar no se corre: se baila. Marina cruza el Paseo Marítimo de lado y no perdona a quien frena de más.", "reto": "«Sígueme el ritmo por el paseo. Si llegas antes, el Índigo es tuyo.»",
		"pruebas": [["Brisa de levante", "derrape", 2.2, false, 1, 0, 1, 900], ["Paseo nocturno", "carrera", 2.6, false, 1, 4, 1, 2], ["Contra la marea", "crono", 2.4, true, 1, 0, 1, 1.34]]},
	{"id": "oeste", "nombre": "Carretera de Cádiz", "zona": "capital", "sitio": Vector2(-3000, 2850), "color": Color(1.0, 0.35, 0.3), "jefe": "El Nono", "coche": "forja", "nivel": 2, "dinero": 6500,
		"texto": "Avenidas largas, motores gordos. El Nono monta V8 en un taller de Huelin y sale a probarlos cuando se vacían las calles.", "reto": "«Aquí no hay curvas donde esconderse. Recta, pie a fondo y el que levante pierde.»",
		"pruebas": [["Recta tras recta", "carrera", 3.0, false, 1, 4, 1, 2], ["Polígono", "derrape", 2.0, true, 2, 0, 1, 2200], ["Ronda de medianoche", "carrera", 3.2, true, 2, 4, 2, 2]]},
	{"id": "montes", "nombre": "Los Montes", "zona": "capital", "sitio": Vector2(200, -3100), "color": Color(0.45, 1.0, 0.5), "jefe": "Vero «Cuesta»", "coche": "cobalto", "nivel": 2, "dinero": 9000,
		"texto": "Por encima de la ciudad la carretera se retuerce. Vero se sabe cada curva de memoria y conduce con las luces justas.", "reto": "«Arriba manda el que no tiene vértigo. ¿Subes?»",
		"pruebas": [["Primera cuesta", "crono", 3.0, false, 1, 0, 2, 1.28], ["Curvas de noche", "carrera", 3.6, false, 1, 4, 2, 2], ["Sin quitamiedos", "derrape", 3.0, false, 1, 0, 2, 2400]]},
	{"id": "costa", "nombre": "Milla de Oro", "zona": "costa", "pueblo": "Marbella", "color": Color(1.0, 0.85, 0.45), "jefe": "Berto Berrocal", "coche": "berrocal_gt", "nivel": 2, "dinero": 14000,
		"texto": "En Marbella se corre con coches que valen una casa. Berto colecciona superdeportivos y rivales humillados.", "reto": "«Me gusta tu coche. Me gustará más en mi garaje. ¿Apostamos?»",
		"pruebas": [["Puerto de noche", "carrera", 3.0, false, 1, 4, 2, 2], ["Contra el reloj de oro", "crono", 3.2, true, 1, 0, 2, 1.26], ["Gran premio de la Milla", "carrera", 3.4, true, 2, 5, 2, 2]]},
	{"id": "guadalhorce", "nombre": "Los del Valle", "zona": "guadalhorce", "pueblo": "Coín", "color": Color(1.0, 0.6, 0.3), "jefe": "Paqui «Naranja»", "coche": "tora_4", "nivel": 2, "dinero": 11000,
		"texto": "Entre naranjos y carreteras estrechas, Paqui y sus primos corren desde antes de tener carné. El asfalto es suyo; la tierra, también.", "reto": "«En el valle no gana el más rápido, gana el que no se sale.»",
		"pruebas": [["Entre naranjos", "crono", 2.8, false, 1, 0, 2, 1.28], ["Día de mercado", "carrera", 2.4, true, 2, 4, 2, 2], ["De lado por Coín", "derrape", 2.0, false, 1, 0, 2, 2000]]},
	{"id": "axarquia", "nombre": "Levante", "zona": "axarquia", "pueblo": "Nerja", "color": Color(0.5, 0.75, 1.0), "jefe": "Toñi «Balcón»", "coche": "alster_c", "nivel": 2, "dinero": 13000,
		"texto": "La costa se vuelve acantilado. Toñi corre con el mar a un lado y nada al otro. Nunca ha puesto el freno de mano en serio.", "reto": "«Mira el mar si quieres. Yo miro la meta.»",
		"pruebas": [["Acantilado", "carrera", 2.8, false, 1, 4, 2, 2], ["Calas", "crono", 3.0, false, 1, 0, 2, 1.25], ["Fiesta en Nerja", "derrape", 2.0, true, 2, 0, 2, 3200]]},
	{"id": "norte", "nombre": "Los del Dolmen", "zona": "norte", "pueblo": "Antequera", "color": Color(0.8, 0.65, 1.0), "jefe": "Rayo «Cinco Mil»", "coche": "raiko_z", "nivel": 3, "dinero": 15000,
		"texto": "Antequera es el cruce de todos los caminos. Por aquí han pasado los mejores, y Rayo los ha mandado a casa uno a uno.", "reto": "«Estas piedras llevan aquí cinco mil años. Tú no vas a durar ni cinco minutos.»",
		"pruebas": [["Bajo la Peña", "carrera", 3.0, true, 1, 5, 2, 2], ["La Vega", "crono", 3.6, false, 1, 0, 2, 1.22], ["Cruce de caminos", "carrera", 3.6, false, 1, 5, 3, 2]]},
	{"id": "ronda", "nombre": "La Reina del Tajo", "zona": "ronda", "pueblo": "Ronda", "color": Color(1.0, 0.3, 0.65), "jefe": "La Reina", "coche": "saeta_corsa", "nivel": 3, "dinero": 40000,
		"texto": "Nadie sabe su nombre. Cruza el Puente Nuevo a las tres de la mañana y desaparece. Si le ganas, la provincia es tuya.", "reto": "«He visto caer a muchos desde este puente. Arranca.»",
		"pruebas": [["El puente", "carrera", 3.0, false, 1, 5, 3, 2], ["Serranía", "derrape", 2.8, false, 1, 0, 3, 3800], ["Última noche", "carrera", 3.6, true, 2, 5, 3, 1]]},
]
var grafo: Grafo
var almacen: Almacen
var actual: Array = []          # [capítulo, prueba]; prueba 3 = jefe
var _t_paso := 0.0

static func clave(c: int, k: int) -> String:
	return "%s:%d" % [CAPS[c]["id"], k]

static func hecho(c: int, k: int) -> bool:
	return Partida.historia.has(clave(c, k))

static func completo(c: int) -> bool:
	return hecho(c, 3)

static func completos() -> int:
	return range(CAPS.size()).filter(func(c): return completo(c)).size()

# "" si se puede jugar; si no, lo que falta.
func falta(c: int) -> String:
	if c > 0 and c < 4 and not completo(c - 1):
		return "Gana antes a %s" % CAPS[c - 1]["jefe"]
	if c >= 4 and not completo(3):
		return "Gana antes a los cuatro jefes de Málaga"
	if c == 8 and completos() < 6:
		return "La Reina solo corre con quien haya ganado a seis jefes"
	if not almacen.instaladas.has(CAPS[c]["zona"]):
		return "Descarga la zona «%s» en MAPA" % almacen.ficha(CAPS[c]["zona"]).get("nombre", "")
	return ""

func centro(c: int) -> Vector3:
	var d: Dictionary = CAPS[c]
	if d.has("sitio"):
		return Vector3(d["sitio"].x, 8.0, d["sitio"].y)
	for l in almacen.info["lugares"]:
		if l[0] == d["pueblo"]:
			return Vector3(l[2], 0.0, l[3])
	return Vector3.ZERO

# Busca un recorrido de unos `km` por calles reales cerca de un punto. Mismo punto y semilla, mismo recorrido.
static func trazar(g: Grafo, c: Vector3, km: float, circuito: bool, semilla: int) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = semilla
	var mejor := {}
	var nota := INF
	for intento in 36:
		var a := rng.randf() * TAU
		var r := km * 1000.0 * (0.20 if circuito else 0.36) * rng.randf_range(0.7, 1.15)
		var l := []
		var n := 3
		for k in n:
			var b := a + k * TAU / 3.0 if circuito else a + rng.randf_range(-0.35, 0.35)
			var q := c + Vector3(sin(b), 0, cos(b)) * (r if circuito else r * (k - 1.0))
			var e := _nodo(g, q)
			if e < 0:
				break
			if l.is_empty() or l[-1] != g.nodos[e]:
				l.append(g.nodos[e])
		if l.size() < 3:
			continue
		var x := Recorrido.crear(g, l, circuito, false)
		if x == null:
			continue
		var falla := absf(x.largo / 1000.0 - km) / km
		if falla < nota:
			nota = falla
			mejor = {"puntos": l.map(func(p): return [p.x, p.y, p.z]), "circuito": circuito, "km": snappedf(x.largo / 1000.0, 0.1)}
		if falla < 0.16:
			break
	return mejor

# Cruce de una calle normal más cercano, sin conocer la altura del sitio.
static func _nodo(g: Grafo, q: Vector3) -> int:
	var m := -1
	var d := INF
	for k in g.cerca(q, 260.0):
		if g.clase[k] < 1 or g.clase[k] > 5:
			continue
		for n in [g.a[k], g.b[k]]:
			var e := Vector2(g.nodos[n].x - q.x, g.nodos[n].z - q.z).length()
			if e < d and g.salidas[n].size() > 1:
				d = e
				m = n
	return m

# Definición y opciones para Carrera. Vacío si no hay calles.
func preparar(c: int, k: int) -> Array:
	var d: Dictionary = CAPS[c]
	var p: Array = d["pruebas"][k] if k < 3 else ["Duelo con " + d["jefe"], "carrera", 2.6 + 0.35 * d["nivel"], false, 1, 1, d["nivel"], 1]
	var def := trazar(grafo, centro(c), p[2], p[3], hash(clave(c, k)) + 11)
	if def.is_empty():
		return []
	def["id"] = "h_" + clave(c, k)
	def["nombre"] = p[0]
	var op := {"modo": p[1], "vueltas": p[4], "rivales": p[5], "dificultad": p[6]}
	if k == 3:
		op["jefe"] = {"id": d["coche"], "apodo": d["jefe"], "color": d["color"]}
	actual = [c, k]
	_t_paso = tiempo_de_paso(Recorrido.crear(grafo, (def["puntos"] as Array).map(func(q): return Vector3(q[0], q[1], q[2])), def["circuito"])) * p[4]
	return [def, op]

static func tiempo_de_paso(r: Recorrido) -> float:
	var t := 4.0
	var s := 0.0
	while r and s < r.largo:
		t += 10.0 / maxf(minf(r.velocidad(s), 58.0), 4.0)
		s += 10.0
	return t

func objetivo(c: int, k: int) -> String:
	if k == 3:
		return "Gana el duelo. Te juegas el honor; %s, su coche" % CAPS[c]["jefe"]
	var p: Array = CAPS[c]["pruebas"][k]
	match p[1]:
		"carrera": return "Gana" if p[7] == 1 else "Queda entre los %d primeros" % p[7]
		"derrape": return "Suma %d puntos de derrape" % p[7]
	return "Baja de " + Carrera.hora(_t_paso * p[7]) if _t_paso > 0.0 and actual == [c, k] else "Gana al reloj"

func acabar(d: Dictionary) -> Dictionary:
	if actual.is_empty():
		return {}
	var c: int = actual[0]
	var k: int = actual[1]
	var bien := false
	if k == 3:
		bien = d["puesto"] == 1
	else:
		var p: Array = CAPS[c]["pruebas"][k]
		bien = d["puesto"] <= p[7] if p[1] == "carrera" else d["puntos"] >= p[7] if p[1] == "derrape" else d["tiempo"] <= _t_paso * p[7]
	if not bien:
		return {"bien": false, "texto": "No basta. " + objetivo(c, k) + "."}
	var nueva := not hecho(c, k)
	Partida.historia[clave(c, k)] = true
	if k < 3:
		if nueva:
			Partida.ganar(500 * (c + 1), "Historia", 20)
		return {"bien": true, "texto": "¡Prueba superada!" + ("  +" + Partida.euros(500 * (c + 1)) if nueva else "")}
	if nueva:
		Partida.comprados[CAPS[c]["coche"]] = true
		Partida.ganar(CAPS[c]["dinero"], "Jefe derrotado", 120)
	return {"bien": true, "jefe": true, "texto": "%s te entrega las llaves de su coche.  +%s" % [CAPS[c]["jefe"], Partida.euros(CAPS[c]["dinero"])] if nueva else "Otra vez has podido con %s" % CAPS[c]["jefe"]}
