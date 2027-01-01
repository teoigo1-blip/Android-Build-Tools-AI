class_name Logros
extends CanvasLayer
# Logros: se ganan jugando y quedan guardados. Cada uno mira una cuenta de Partida o un monumento concreto.
# [id, nombre, qué hay que hacer, cuenta, meta, premio]
const LISTA := [
	["km10", "Rodaje", "Conduce 10 km", "m", 10000, 300],
	["km100", "Carretera y manta", "Conduce 100 km", "m", 100000, 2500],
	["km500", "Viajante", "Conduce 500 km", "m", 500000, 10000],
	["v200", "Doscientos", "Llega a 200 km/h", "vmax", 200, 500],
	["v260", "A fondo", "Llega a 260 km/h", "vmax", 260, 2000],
	["derrape60", "De lado", "Derrapa 60 m seguidos", "derrape", 60, 500],
	["derrape200", "Humo y goma", "Derrapa 200 m seguidos", "derrape", 200, 2500],
	["nitro10", "Óxido nitroso", "Gasta 10 depósitos de nitro", "nitro", 10, 800],
	["carrera1", "Parrilla de salida", "Termina una carrera", "terminadas", 1, 500],
	["gana1", "Primero", "Gana una carrera", "victorias", 1, 800],
	["gana10", "Dueño de la noche", "Gana 10 carreras", "victorias", 10, 5000],
	["gana50", "Leyenda de Málaga", "Gana 50 carreras", "victorias", 50, 20000],
	["jefe1", "Llaves en la mano", "Gana a un jefe en la historia", "jefes", 1, 1500],
	["jefe4", "Rey de Málaga", "Gana a los cuatro jefes de la capital", "jefes", 4, 6000],
	["jefe9", "La noche es tuya", "Gana a La Reina y completa la historia", "jefes", 9, 50000],
	["pique5", "Con ganas de gresca", "Gana 5 piques", "piques", 5, 1500],
	["encargo1", "Recadero", "Completa un encargo", "encargos", 1, 400],
	["encargo20", "De confianza", "Completa 20 encargos", "encargos", 20, 6000],
	["retos10", "Cazaestrellas", "Consigue 10 estrellas en los retos", "estrellas", 10, 1200],
	["retos60", "Constelación", "Consigue 60 estrellas en los retos", "estrellas", 60, 9000],
	["foto", "Sonríe", "Guarda una foto", "fotos", 1, 300],
	["crea", "Trazado propio", "Crea una carrera en el mapa", "creadas", 1, 500],
	["wifi", "En compañía", "Corre con alguien por wifi", "wifi", 1, 1500],
	["patrulla10", "Buen ciudadano", "Pasa 10 veces junto a una patrulla sin que te siga", "respeto", 10, 1000],
	["huida1", "Esfumado", "Escapa de la policía", "huidas", 1, 800],
	["huida10", "Ni rastro", "Escapa 10 veces", "huidas", 10, 5000],
	["huida3", "Enemigo público", "Escapa con tres estrellas", "huidas3", 1, 3000],
	["rojo", "Con calma", "Espera en 5 semáforos en rojo", "rojos", 5, 400],
	["taller", "Manos a la obra", "Entra en un taller con el coche", "talleres", 1, 300],
	["tienda", "De escaparate", "Entra en un concesionario con el coche", "tiendas", 1, 300],
	["coche2", "Plaza de garaje", "Ten dos coches", "coches", 2, 1000],
	["coche5", "Coleccionista", "Ten cinco coches", "coches", 5, 6000],
	["piezas", "A tu gusto", "Compra mejoras o pintura 5 veces", "piezas", 5, 1200],
	["rico", "Bolsillo lleno", "Junta 50.000 €", "dinero", 50000, 2000],
	["tierra", "Tragapolvo", "Conduce 5 km por carriles de campo", "tierra", 5000, 1200],
	["larios", "Calle Larios", "Pasa con el coche por la calle Larios", "larios", 1, 500],
	["lluvia", "Bajo la lluvia", "Conduce 10 km lloviendo", "lluvia", 10000, 800],
	["zonas", "Toda la provincia", "Conduce en todas las zonas", "zonas", 5, 4000],
	["mon5", "Turista", "Descubre 5 monumentos", "monumentos", 5, 500],
	["mon25", "Guía local", "Descubre 25 monumentos", "monumentos", 25, 2500],
	["mon100", "Patrimonio", "Descubre 100 monumentos", "monumentos", 100, 10000],
	["mon300", "Cronista de la provincia", "Descubre 300 monumentos", "monumentos", 300, 40000],
	["pueblos10", "De pueblo en pueblo", "Descubre monumentos en 10 poblaciones", "pueblos", 10, 2500],
	["pueblos40", "Kilómetro cero", "Descubre monumentos en 40 poblaciones", "pueblos", 40, 12000],
	["manquita", "La Manquita", "Visita la Catedral de Málaga", "@catedral", 1, 500],
	["alcazaba", "Entre murallas", "Visita la Alcazaba de Málaga", "@alcazaba", 1, 500],
	["tajo", "El Tajo", "Cruza el Puente Nuevo de Ronda", "@puente nuevo", 1, 1500],
	["dolmen", "Hace cinco mil años", "Visita un dolmen de Antequera", "@dolmen", 1, 1500],
	["aguila", "El Águila", "Visita el acueducto del Águila, en Nerja", "@águila", 1, 1500],
]
signal conseguido(l: Array)
var coche: CocheArcade
var _cola: Array = []
var _t := 0.0
var _visto := 0.0
var _panel: PanelContainer
var _dentro: VBoxContainer
var _deriva := 0.0
var _nitro := 1.0

func _init() -> void:
	layer = 7
	process_mode = Node.PROCESS_MODE_ALWAYS

func _ready() -> void:
	_panel = Tema.panel(self, Color(0.05, 0.04, 0.02, 0.93))
	_panel.add_theme_stylebox_override("panel", Tema.caja(Color(0.05, 0.04, 0.02, 0.93), Tema.AMBAR, 14, 12))
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_panel.visible = false

static func valor(l: Array) -> float:
	var k: String = l[3]
	match k:
		"victorias": return Partida.victorias
		"jefes": return Historia.completos()
		"estrellas":
			var n := 0
			for q in Partida.retos:
				n += int(Partida.retos[q][1])
			return n
		"dinero": return Partida.dinero
		"monumentos": return Partida.vistos.size()
		"pueblos":
			var s := {}
			for v in Partida.vistos:
				s[Partida.vistos[v]] = true
			return s.size()
	if k.begins_with("@"):
		for v: String in Partida.vistos:
			if v.to_lower().contains(k.substr(1)):
				return 1.0
		return 0.0
	return Partida.cuenta(k)

static func hechos() -> int:
	return LISTA.filter(func(l): return Partida.logros.has(l[0])).size()

# Lo que se mide conduciendo; lo llama main en cada paso de física cuando conduce el jugador.
func medir(dt: float, clase: int, calle: String, zona: String, lluvia: float) -> void:
	var v := coche.v.length()
	var d := v * dt
	if v > 1.0:
		Partida.sumar("m", d)
		if clase == Grafo.CARRIL:
			Partida.sumar("tierra", d)
		if lluvia > 0.4:
			Partida.sumar("lluvia", d)
		if calle.contains("Larios"):
			Partida.tope("larios", 1)
	if coche.en_suelo:
		Partida.tope("vmax", coche.vel * 3.6)
	_deriva = _deriva + d if coche.derrapando and v > 6.0 else 0.0
	Partida.tope("derrape", _deriva)
	if coche.nitro < _nitro:
		Partida.sumar("nitro", _nitro - coche.nitro)
	_nitro = coche.nitro
	if zona != "":
		Partida.marcar("zonas", zona)

func _process(dt: float) -> void:
	_t -= dt
	if _t <= 0.0:
		_t = 0.6
		for l in LISTA:
			if not Partida.logros.has(l[0]) and valor(l) >= l[4]:
				Partida.logros[l[0]] = true
				Partida.ganar(l[5], "Logro", 15)
				_cola.append(l)
				conseguido.emit(l)
	if _panel.visible:
		_visto += dt
		var w := get_viewport().get_visible_rect().size.x
		var e := smoothstep(0.0, 0.35, _visto) * (1.0 - smoothstep(3.6, 4.0, _visto))
		_panel.position = Vector2((w - _panel.size.x) / 2.0, lerpf(-90.0, 150.0, e))
		_panel.modulate.a = e
		if _visto > 4.0:
			_panel.visible = false
	elif not _cola.is_empty():
		_ensenar(_cola.pop_front())

func _ensenar(l: Array) -> void:
	for x in _panel.get_children():
		x.free()
	var h := Tema.fila(_panel, 14)
	h.add_child(Trofeo.new())
	var v := Tema.columna(h, 0)
	Tema.texto(v, "LOGRO  ·  +" + Partida.euros(l[5]), 14, Tema.AMBAR)
	Tema.texto(v, l[1], 23)
	Tema.texto(v, l[2], 14, Color(1, 1, 1, 0.7))
	_panel.reset_size()
	_visto = 0.0
	_panel.position.y = -200.0
	_panel.visible = true

class Trofeo extends Control:
	var hecho := true
	func _init(h := true) -> void:
		hecho = h
		custom_minimum_size = Vector2(44, 46)
		mouse_filter = Control.MOUSE_FILTER_IGNORE
	func _draw() -> void:
		var c := Tema.AMBAR if hecho else Color(1, 1, 1, 0.16)
		var o := Vector2(22, 2)
		draw_arc(o + Vector2(-13, 10), 7, PI * 0.5, PI * 1.5, 12, c, 3.0, true)
		draw_arc(o + Vector2(13, 10), 7, -PI * 0.5, PI * 0.5, 12, c, 3.0, true)
		draw_colored_polygon([o + Vector2(-14, 1), o + Vector2(14, 1), o + Vector2(12, 15), o + Vector2(6, 24), o + Vector2(-6, 24), o + Vector2(-12, 15)], c)
		draw_rect(Rect2(o + Vector2(-2.5, 24), Vector2(5, 9)), c)
		draw_rect(Rect2(o + Vector2(-11, 33), Vector2(22, 6)), c)
