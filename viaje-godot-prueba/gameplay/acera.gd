class_name Acera
extends RefCounted
# Subirse a la acera: solo despacio y solo para maniobrar. A velocidad normal el bordillo hace de pared;
# arriba el coche va a paso de persona, no puede alejarse de la calle y, si intenta circular por ella, vuelve a la calzada.
signal aviso(t: String)
signal devolver

const V_SUBIR := 5.0             # 18 km/h
const V_ARRIBA := 3.6            # 13 km/h
const ANCHO := 4.6               # metros más allá del bordillo
const A_LO_LARGO := 13.0         # metros por la acera antes de cortar
const T_MAX := 14.0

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

# `permitido`: falso en carrera, donde las calles van cerradas.
func paso(permitido: bool, dt: float) -> void:
	if not permitido or not coche.con_bordillo:
		if coche.suelta_bordillo:
			bajar()
		return
	var rapidez := coche.v.length()
	if not coche.suelta_bordillo:
		_lento = _lento + dt if rapidez < V_SUBIR else minf(_lento, 0.0)
		if _lento > 0.30:
			coche.suelta_bordillo = true
			arriba = false
		return
	var esp := coche.get_world_3d().direct_space_state
	var yo := mundo.a_absoluta(coche.global_position)
	_t_eje -= dt
	if _t_eje <= 0.0 or _eje.is_empty():
		_t_eje = 0.12
		_eje = grafo.cercana(yo, Vector3.ZERO, 60.0)
	_forma.transform = Transform3D(Basis(Vector3.UP, coche.rumbo) * Basis(Vector3.RIGHT, PI / 2), coche.global_position + Vector3(0, 1.27, 0))
	var toca := not esp.intersect_shape(_forma, 1).is_empty()
	var fuera := false
	if not _eje.is_empty():
		# si entre el coche y el eje de la calle hay un bordillo, está al otro lado
		var q: Vector3 = mundo.a_local(_eje["punto"])
		_rayo.from = coche.global_position + Vector3(0, 0.75, 0)
		_rayo.to = Vector3(q.x, q.y + 0.75, q.z)
		if _rayo.from.distance_to(_rayo.to) > 0.3:
			fuera = not esp.intersect_ray(_rayo).is_empty()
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
