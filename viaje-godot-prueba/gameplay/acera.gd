class_name Acera
extends RefCounted
# Subirse a la acera: solo despacio y solo para maniobrar. A velocidad normal el bordillo hace de pared;
# arriba el coche va a paso de persona, no puede alejarse de la calle y, si intenta circular por ella, vuelve a la calzada.
# En los cruces es al revés: si el jugador está girando y no va lanzado, el bordillo no hace de pared y se puede comer la esquina.
signal aviso(t: String)
signal devolver

const V_SUBIR := 5.0             # 18 km/h
const V_ARRIBA := 3.6            # 13 km/h
const ANCHO := 4.6               # metros más allá del bordillo
const A_LO_LARGO := 13.0         # metros por la acera antes de cortar
const T_MAX := 14.0
const V_CRUCE := 16.5            # 60 km/h: por debajo, en un cruce y girando, la esquina no para el coche
const V_ESQUINA := 8.5           # lo que se puede llevar con una rueda encima de la acera en un cruce

var coche: CocheArcade
var mundo: GestorCeldas
var grafo: Grafo
var arriba := false
var _lento := 0.0
var _t := 0.0
var _recorre := 0.0
var _antes := Vector3.INF
var _avisado := false
var _eje := {}
var _t_eje := 0.0
var _gracia := 0.0               # segundos que aún dura el permiso del cruce
var en_cruce := false
var _sale := false
var _sube := 0.0                 # segundos seguidos con el coche al otro lado del bordillo
var _rayo := PhysicsRayQueryParameters3D.new()
var _forma := PhysicsShapeQueryParameters3D.new()

func preparar(c: CocheArcade, m: GestorCeldas, g: Grafo) -> void:
	coche = c
	mundo = m
	grafo = g
	c.choque.connect(func(contra, _p, _n, bordillo):      # tras un golpe fuerte contra el bordillo, no se sube sin más
		if bordillo and contra > 5.0 and not coche.suelta_bordillo:
			_lento = -0.6)
	_rayo.collision_mask = CocheArcade.BORDILLO
	_rayo.hit_back_faces = true
	_rayo.hit_from_inside = false
	var s := CapsuleShape3D.new()
	s.radius = 0.98
	s.height = 4.5
	_forma.shape = s
	_forma.collision_mask = CocheArcade.BORDILLO

func bajar() -> void:
	arriba = false
	_lento = 0.0
	_t = 0.0
	_recorre = 0.0
	_antes = Vector3.INF
	_avisado = false
	coche.suelta_bordillo = false
	coche.tope_acera = INF

# En carrera la acera es pista: se sube y se corre por ella sin freno.
func libre() -> void:
	if coche.tope_acera < INF or arriba or _sale:
		bajar()
		_sale = false
	coche.suelta_bordillo = true

func paso(permitido: bool, dt: float) -> void:
	if not permitido or not coche.con_bordillo:
		if coche.suelta_bordillo:
			bajar()
		return
	var rapidez := coche.v.length()
	_t_eje -= dt
	if _t_eje <= 0.0 or _eje.is_empty():
		_t_eje = 0.12
		var aqui := mundo.a_absoluta(coche.global_position)
		_eje = grafo.cercana(aqui, Vector3.ZERO, 60.0)
		en_cruce = not _eje.is_empty() and _hay_cruce(aqui)
	_gracia = maxf(0.0, _gracia - dt)
	if en_cruce and rapidez < V_CRUCE and (absf(coche.in_giro) > 0.22 or _gracia > 0.0 or rapidez < 6.0):
		_gracia = 0.5
	var otro := (_gracia > 0.0 or _sube > 0.0) and _al_otro_lado()
	_sube = minf(_sube + dt, 3.0) if otro else maxf(0.0, _sube - dt * 0.4)
	if _gracia > 0.0 and _sube < 1.3:      # comerse la esquina sí; seguir por la acera, no
		coche.suelta_bordillo = true
		coche.tope_acera = V_ESQUINA if otro or (rapidez > V_ESQUINA and _pisa()) else INF
		arriba = false
		_recorre = 0.0
		_t = 0.0
		_antes = Vector3.INF
		_sale = true
		return
	if _sale:
		_sale = false
		coche.tope_acera = INF
		if not _pisa() and not _al_otro_lado():
			bajar()
		elif _al_otro_lado():
			arriba = true
	if not coche.suelta_bordillo:
		_lento = _lento + dt if rapidez < V_SUBIR else minf(_lento, 0.0)
		if _lento > 0.30:
			coche.suelta_bordillo = true
			arriba = false
		return
	var yo := mundo.a_absoluta(coche.global_position)
	var toca := _pisa()
	var fuera := _al_otro_lado()
	if not toca and not fuera:
		# de vuelta en la calzada: en cuanto acelera, el bordillo vuelve a cerrar
		if arriba:
			bajar()
			coche.suelta_bordillo = true
		if rapidez > V_SUBIR:
			bajar()
		return
	arriba = true
	_t += dt
	coche.tope_acera = V_ARRIBA
	if _antes != Vector3.INF and not _eje.is_empty():
		var g := grafo.nodos[grafo.b[_eje["arista"]]] - grafo.nodos[grafo.a[_eje["arista"]]]
		g.y = 0.0
		_recorre += absf((yo - _antes).dot(g.normalized()))
	_antes = yo
	if not _eje.is_empty():
		var q: Vector3 = _eje["punto"]
		var d := Vector3(yo.x - q.x, 0, yo.z - q.z)
		var borde: float = grafo.ancho[_eje["arista"]] / 2.0 + ANCHO
		if d.length() > borde:
			# tope invisible: hasta aquí llega la maniobra
			var n := d.normalized()
			coche.v -= n * maxf(coche.v.dot(n), 0.0)
			coche.global_position -= n * minf(d.length() - borde, 2.0 * dt)
	if not _avisado and (_recorre > A_LO_LARGO * 0.6 or _t > T_MAX * 0.6):
		_avisado = true
		aviso.emit("La acera es solo para dar la vuelta")
	if _recorre > A_LO_LARGO or _t > T_MAX:
		bajar()
		devolver.emit()

func _pisa() -> bool:
	_forma.transform = Transform3D(Basis(Vector3.UP, coche.rumbo) * Basis(Vector3.RIGHT, PI / 2), coche.global_position + Vector3(0, 1.27, 0))
	return not coche.get_world_3d().direct_space_state.intersect_shape(_forma, 1).is_empty()

# Si entre el coche y el eje de la calle hay un bordillo, está al otro lado.
func _al_otro_lado() -> bool:
	if _eje.is_empty():
		return false
	var q: Vector3 = mundo.a_local(_eje["punto"])
	_rayo.from = coche.global_position + Vector3(0, 0.75, 0)
	_rayo.to = Vector3(q.x, q.y + 0.75, q.z)
	return _rayo.from.distance_to(_rayo.to) > 0.3 and not coche.get_world_3d().direct_space_state.intersect_ray(_rayo).is_empty()

# Cruce de verdad (tres bocas o más) a unos metros.
func _hay_cruce(p: Vector3) -> bool:
	for k in grafo.cerca(p, 1.0):
		for n: int in [grafo.a[k], grafo.b[k]]:
			var w := grafo.nodos[n]
			var d := Vector2(w.x - p.x, w.z - p.z).length()
			if d < 16.5 and absf(w.y - p.y) < 3.0 and grafo.incidentes(n).size() > 2 and d < 7.5 + _ancho(n):
				return true
	return false

func _ancho(n: int) -> float:
	var m := 0.0
	for k in grafo.incidentes(n):
		m = maxf(m, grafo.ancho[k] / 2.0)
	return minf(m, 9.0)
