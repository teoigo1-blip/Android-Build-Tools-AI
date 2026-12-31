class_name Guia
extends RefCounted
# Voz del GPS: usa la voz en español del propio teléfono (sin conexión ni coste).
var grafo: Grafo
var ruta := PackedVector3Array()
var texto := ""                  # próxima maniobra, para la interfaz
var metros := 0.0
var lado := 0
var _dicho := {}
var _voz := ""
var _busca := true

func hablar(t: String) -> void:
	if not Partida.ajustes["voz"] or not DisplayServer.has_feature(DisplayServer.FEATURE_TEXT_TO_SPEECH):
		return
	if _busca:
		_busca = false
		var l := DisplayServer.tts_get_voices_for_language("es")
		if not l.is_empty():
			_voz = l[0]
	DisplayServer.tts_stop()
	DisplayServer.tts_speak(t, _voz, 80)

func nueva() -> void:
	_dicho = {}

func paso(p: Vector3) -> void:
	texto = ""
	lado = 0
	if ruta.size() < 3:
		return
	var i := 0
	var d := INF
	for k in mini(ruta.size() - 1, 40):
		var e := Geometry3D.get_closest_point_to_segment(p, ruta[k], ruta[k + 1]).distance_to(p)
		if e < d:
			d = e
			i = k
	var l := p.distance_to(ruta[i + 1])
	for k in range(i + 1, ruta.size() - 1):
		if l > 900.0:
			break
		# giro medido 15 m antes y después, para no contar curvas suaves partidas en tramos
		var a := _hacia(k, -1, 15.0)
		var b := _hacia(k, 1, 15.0)
		var g := rad_to_deg(Vector2(a.x, a.z).angle_to(Vector2(b.x, b.z)))
		if absf(g) > 38.0 and _cruce(ruta[k]):
			lado = 1 if g > 0 else -1
			metros = l
			var c := grafo.cercana(ruta[k] + b * 14.0, b, 40.0)
			var calle: String = grafo.nombres[grafo.nombre[c["arista"]]] if not c.is_empty() else ""
			texto = ("Derecha" if lado > 0 else "Izquierda") + (" · " + calle if calle != "" else "")
			var id := Vector2i(int(ruta[k].x), int(ruta[k].z))
			var frase := "gira a la %s%s" % ["derecha" if lado > 0 else "izquierda", (" por " + calle) if calle != "" else ""]
			if l < 55.0 and _dicho.get(id, 0) < 2:
				_dicho[id] = 2
				hablar(frase.capitalize() if calle == "" else frase[0].to_upper() + frase.substr(1))
			elif l > 90.0 and l < 260.0 and _dicho.get(id, 0) < 1:
				_dicho[id] = 1
				hablar("A %d metros, %s" % [int(l / 50.0) * 50, frase])
			return
		l += ruta[k].distance_to(ruta[k + 1])

func _hacia(k: int, sentido: int, d: float) -> Vector3:
	var j := k
	var l := 0.0
	while l < d and j + sentido >= 0 and j + sentido < ruta.size():
		l += ruta[j].distance_to(ruta[j + sentido])
		j += sentido
	var v := (ruta[j] - ruta[k]) * sentido
	v.y = 0.0
	return v.normalized() if v.length() > 0.1 else Vector3.BACK

func _cruce(p: Vector3) -> bool:
	var n := grafo.nodo_cercano(p)
	return n >= 0 and grafo.incidentes(n).size() > 2
