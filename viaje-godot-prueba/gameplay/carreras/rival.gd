class_name Rival
extends CocheArcade
# Coche con la misma física que el del jugador, conducido por la máquina. Lejos del jugador, donde no hay calle montada,
# avanza "de memoria" por el trazado y vuelve a la física al acercarse.
const VISTA := 330.0
const NOMBRES := ["Lola", "Curro", "Rayo", "Vero", "Chispa", "Nono", "Paqui", "Toñi", "Búho", "Merche"]
var visual := CocheVisual.new()
var mundo: GestorCeldas
var recorrido: Recorrido
var apodo := ""
var s := 0.0                 # metros recorridos en total
var lateral := 0.0
var habilidad := 1.0
var goma := 1.0              # ajuste según la ventaja respecto al jugador
var linea_propia := 0.0      # -1..1: por qué lado prefiere ir
var fin := -1.0
var fisico := true
var _capa := 0
var _parado_t := 0.0
var _evita := 0.0
var _t := 0.0

func montar(m: GestorCeldas, ficha: Dictionary, aspecto: Dictionary) -> void:
	propio = false
	mundo = m
	collision_layer = 8
	collision_mask = 2 | 4 | 8 | 16 | BORDILLO
	_capa = collision_mask
	visual.propio = false
	add_child(visual)
	visual.preparar(self, m)
	visual.poner(ficha)
	visual.aplicar(aspecto)
	poner_ficha(ficha["stats"])
	visual.motor = Sonido.motor_lejano(self, ficha["arquetipo"])
	Eventos.origen_movido.connect(_al_mover)

func _al_mover(d: Vector3) -> void:
	position += d
	reset_physics_interpolation()

func abs_pos() -> Vector3:
	return mundo.a_absoluta(global_position)

func decidir(dt: float, otros: Array, jugador: Vector3) -> void:
	var p := abs_pos()
	var cerca := p.distance_to(jugador) < VISTA and mundo.lista(p)
	if cerca != fisico:
		fisico = cerca
		visible = cerca
		set_physics_process(cerca)
		collision_layer = 8 if cerca and fin < 0.0 else 0
		if cerca:
			var d := recorrido.direccion(s)
			colocar(mundo.a_local(recorrido.punto(s)) + Vector3(0, 0.1, 0), atan2(d.x, d.z))
			v = d * recorrido.velocidad(s) * 0.6
	if not fisico:
		if fin < 0.0 and not bloqueado:
			s += minf(recorrido.velocidad(s) * habilidad * goma, f_vmax) * 0.82 * dt
			if not recorrido.circuito:
				s = minf(s, recorrido.largo + 1.0)
		global_position = mundo.a_local(recorrido.punto(s))
		return
	var q := recorrido.proyectar(p, s)
	s = q[0]
	lateral = q[1]
	in_gas = 0.0
	in_freno = 0.0
	in_nitro = false
	if fin >= 0.0:
		in_freno = 0.6 if vel > 6.0 else 0.0
		in_gas = 0.3 if vel < 5.0 else 0.0
	var util := maxf(0.0, recorrido.ancho_en(s) - 1.5)
	# si hay alguien delante, se abre hacia el lado con más hueco
	_t -= dt
	if _t <= 0.0:
		_t = 0.2
		_evita = move_toward(_evita, 0.0, 0.25)
		var f := frente()
		var r := derecha()
		for o in otros:
			var d: Vector3 = o - p
			var l := d.dot(f)
			var a := d.dot(r)
			if l > 1.0 and l < 10.0 + vel * 0.6 and absf(a) < 2.3 and absf(d.y) < 3.0:
				_evita = -1.0 if a >= 0.0 else 1.0
				if lateral + _evita * 2.6 > util or lateral + _evita * 2.6 < -util:
					_evita = -_evita
	var mira := 7.0 + vel * 0.42
	var quiero := clampf(linea_propia * util * 0.7 + _evita * 2.6, -util, util)
	var h := recorrido.direccion(s + mira)
	var meta := recorrido.punto(s + mira) + Vector3(-h.z, 0, h.x) * quiero
	var d := meta - p
	var falta := wrapf(atan2(d.x, d.z) - rumbo, -PI, PI)
	in_giro = clampf(-falta * 2.9, -1, 1)
	if fin >= 0.0:
		return
	var tope := minf(recorrido.velocidad(s + vel * 0.12), recorrido.velocidad(s + 4.0)) * habilidad * goma * lerpf(1.0, agarre_suelo, 0.5)
	if vel < tope:
		in_gas = 1.0
		in_nitro = vel > 20.0 and nitro > 0.35 and tope > vel + 12.0 and absf(falta) < 0.08
	elif vel > tope + 2.0:
		in_freno = clampf((vel - tope) / 8.0, 0.25, 1.0)
		in_giro = clampf(in_giro, -0.34, 0.34)      # frena recto: sin derrapes involuntarios
	# atascado o fuera del trazado: vuelve al eje
	_parado_t = _parado_t + dt if (vel < 2.0 or absf(lateral) > recorrido.ancho_en(s) + 9.0) and not bloqueado else 0.0
	if _parado_t > 2.2:
		_parado_t = 0.0
		h = recorrido.direccion(s)
		colocar(mundo.a_local(recorrido.punto(s)) + Vector3(0, 0.1, 0), atan2(h.x, h.z))
