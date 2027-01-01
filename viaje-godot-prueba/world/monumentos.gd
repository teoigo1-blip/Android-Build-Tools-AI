class_name Monumentos
extends RefCounted
# Monumentos con nombre de toda la provincia (OpenStreetMap): se descubren al pasar cerca con el coche.
signal descubierto(m: Array)      # [nombre, tipo, x, z, población]
const CUADRO := 400.0
# a cuánto se da por visto: lo que está en el campo se ve desde lejos
const RADIO := {"castillo": 170.0, "dolmen": 190.0, "ruinas": 150.0, "acueducto": 170.0, "torre": 120.0, "puente": 70.0, "ermita": 90.0, "molino": 110.0}
const NOMBRES := {"dolmen": "Dolmen", "castillo": "Castillo", "puerta": "Puerta", "acueducto": "Acueducto", "cruz": "Cruz", "molino": "Molino", "noria": "Molino de agua", "torre": "Torre", "puente": "Puente", "ermita": "Ermita",
	"iglesia": "Iglesia", "toros": "Plaza de toros", "museo": "Museo", "ayuntamiento": "Ayuntamiento", "teatro": "Teatro", "ruinas": "Yacimiento", "monumento": "Monumento"}
var lista: Array = []
var _cuadros := {}
var _t := 0.0

static func clave(m: Array) -> String:
	return "%s|%d" % [m[0], int(m[2]) / 100]

func preparar(l: Array) -> void:
	lista = l
	for k in l.size():
		var c := Vector2i(floori(l[k][2] / CUADRO), floori(l[k][3] / CUADRO))
		if not _cuadros.has(c):
			_cuadros[c] = []
		_cuadros[c].append(k)

func cerca(p: Vector3, radio: float) -> Array:
	var r := []
	for x in range(floori((p.x - radio) / CUADRO), floori((p.x + radio) / CUADRO) + 1):
		for z in range(floori((p.z - radio) / CUADRO), floori((p.z + radio) / CUADRO) + 1):
			for k in _cuadros.get(Vector2i(x, z), []):
				if Vector2(lista[k][2] - p.x, lista[k][3] - p.z).length() < radio:
					r.append(lista[k])
	return r

func paso(p: Vector3, dt: float) -> void:
	_t -= dt
	if _t > 0.0:
		return
	_t = 0.5
	for m in cerca(p, 200.0):
		if not Partida.vistos.has(clave(m)) and Vector2(m[2] - p.x, m[3] - p.z).length() < RADIO.get(m[1], 55.0):
			Partida.vistos[clave(m)] = m[4]
			descubierto.emit(m)
			return

# Por poblaciones: [[población, vistos, total, [monumentos]]...], las más ricas primero.
func por_pueblos() -> Array:
	var d := {}
	for m in lista:
		if not d.has(m[4]):
			d[m[4]] = [m[4], 0, 0, []]
		d[m[4]][2] += 1
		d[m[4]][1] += int(Partida.vistos.has(clave(m)))
		d[m[4]][3].append(m)
	var r := d.values()
	r.sort_custom(func(a, b): return a[2] > b[2] or a[2] == b[2] and a[0] < b[0])
	return r
