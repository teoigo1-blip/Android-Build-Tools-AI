class_name Trafico
extends Node3D
# Tráfico por carriles con reserva fija. Nunca aparece a menos de RADIO_SEGURO del jugador ni a la vista de cerca.
const N := 14
const RADIO_SEGURO := 25.0
const APARECE_MIN := 95.0         # fuera de la vista
const APARECE_VISTA := 210.0      # si queda delante del jugador
const APARECE_MAX := 330.0
const LEJOS := 380.0
const BUSES := [4, 8]
const TAXIS := [3, 6, 11]          # blancos con la franja azul; nunca más de tres a la vez
const TONOS := [Color(0.62, 0.63, 0.66), Color(0.03, 0.03, 0.035), Color(0.75, 0.75, 0.73), Color(0.10, 0.16, 0.36), Color(0.42, 0.04, 0.04), Color(0.22, 0.24, 0.26), Color(0.12, 0.26, 0.20)]

class Movil extends AnimatableBody3D:
	var via := -1                 # arista dirigida
	var carril := 0
	var s := 0.0
	var rapidez := 0.0
	var empujon := Vector3.ZERO
	var aturdido := 0.0
	var malla: MeshInstance3D
	var copias: Array[MeshInstance3D] = []
	var rumbo := 0.0
	var cabeceo := 0.0
	var luz := 0.3
	var cota := 0.0
	var medio := 2.1              # media longitud
	func golpear(impulso: Vector3) -> void:
		empujon += impulso.limit_length(9.0) * 0.45
		aturdido = 1.2
		rapidez *= 0.4

var coche: CocheArcade
var mundo: GestorCeldas
var grafo: Grafo
var moviles: Array[Movil] = []
var activo := true
var maximo := N
var semaforos: Semaforos
var transporte: Transporte
var _rng := RandomNumberGenerator.new()
var _turno := 0
var _rayo := PhysicsRayQueryParameters3D.new()
var _forma := PhysicsShapeQueryParameters3D.new()

func preparar(c: CocheArcade, m: GestorCeldas, g: Grafo) -> void:
	coche = c
	mundo = m
	grafo = g
	_rayo.collision_mask = 1
	_rayo.hit_back_faces = true
	var mat := Materiales.crear("coche_trafico", {"cubo": Materiales.cubo()})
	var mallas := [Materiales.malla_de("res://assets/3d/trafico_compacto.glb"), Materiales.malla_de("res://assets/3d/trafico_berlina.glb")]
	var taxis := [Materiales.malla_de("res://assets/3d/trafico_taxi_cinco.glb"), Materiales.malla_de("res://assets/3d/trafico_taxi_mono.glb")]
	var bus := Materiales.malla_de("res://assets/3d/vida_bus.glb")
	var sombra := Materiales.mancha(Color(0, 0, 0, 0.9), Materiales.radial(1.0, 0.8), false)
	var faros := Materiales.mancha(Color(1.0, 0.95, 0.85, 0.13), Materiales.radial(0.9, 0.35), true)
	for k in N:
		var x := Movil.new()
		x.sync_to_physics = false
		x.collision_layer = 8
		x.collision_mask = 0
		var f := CollisionShape3D.new()
		var b := BoxShape3D.new()
		b.size = Vector3(1.7, 1.2, 4.5 if k % 2 == 1 or k in TAXIS else 3.9)
		if k in BUSES:
			b.size = Vector3(2.4, 2.4, 10.9)
			x.medio = 5.5
		f.shape = b
		f.position.y = 1.6 if k in BUSES else 0.95
		x.add_child(f)
		x.malla = MeshInstance3D.new()
		x.malla.mesh = bus if k in BUSES else taxis[k % 2] if k in TAXIS else mallas[k % 2]
		x.malla.material_override = mat
		x.malla.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		x.malla.set_instance_shader_parameter("pintura", Color(0.02, 0.26, 0.15) if k in BUSES else Color(0.74, 0.75, 0.75) if k in TAXIS else TONOS[k % TONOS.size()])
		x.add_child(x.malla)
		x.copias = Sombras.de_coche(x.malla)
		for q in [[Vector2(2.7, 5.4), sombra, Vector3(0, 0.035, 0)], [Vector2(5.0, 12.0), faros, Vector3(0, 0.05, 8.0)]]:
			var p := PlaneMesh.new()
			p.size = q[0]
			if k in BUSES:
				p.size += Vector2(0.9, 7.2 if q[1] == sombra else 0.0)
			var mi := MeshInstance3D.new()
			mi.mesh = p
			mi.material_override = q[1]
			mi.position = q[2] + Vector3(0, 0, 3.4 if k in BUSES and q[1] == faros else 0.0)
			mi.visibility_range_end = 160.0
			x.add_child(mi)
		x.position = Vector3(0, -200, 0)
		add_child(x)
		moviles.append(x)
	Eventos.origen_movido.connect(func(d):
		for x in moviles:
			x.position += d
			x.reset_physics_interpolation())

func retirar_todos() -> void:
	for x in moviles:
		_quitar(x)

func _quitar(x: Movil) -> void:
	x.via = -1
	x.position = Vector3(0, -200, 0)
	x.reset_physics_interpolation()

func _aparecer(x: Movil) -> void:
	var yo := mundo.a_absoluta(coche.global_position)
	var ang := _rng.randf() * TAU
	if coche.vel > 8.0:
		ang = coche.rumbo + _rng.randf_range(-1.0, 1.0)
	var p := yo + Vector3(sin(ang), 0, cos(ang)) * _rng.randf_range(APARECE_MIN, APARECE_MAX)
	var c := grafo.cercana(p, Vector3.ZERO, 70.0, 5)
	# en la capital los autobuses son los de la EMT, con su línea y su horario (transporte.gd)
	if x.medio > 3.0 and Almacen.zona_de(p) == "capital":
		return
	if c.is_empty() or grafo.clase[c["arista"]] > (4 if x.medio > 3.0 else 5) or grafo.largo(c["arista"] * 2) < 4.0:
		return
	var sentido := 0 if grafo.unico[c["arista"]] else _rng.randi() % 2
	var via: int = c["arista"] * 2 + sentido
	var carril := _rng.randi() % grafo.carriles_sentido(c["arista"])
	var s := grafo.largo(via) * _rng.randf()
	var q := grafo.punto_carril(via, carril, s)
	var d := q.distance_to(yo)
	if d < APARECE_MIN or not mundo.lista(q):
		return
	# delante del jugador solo a distancia de niebla, para que no se vea aparecer
	if (q - yo).normalized().dot(coche.frente()) > 0.3 and d < APARECE_VISTA:
		return
	for o in moviles:
		if o.via >= 0 and mundo.a_absoluta(o.position).distance_to(q) < 10.0 + x.medio + o.medio:
			return
	x.via = via
	x.carril = carril
	x.s = s
	x.rapidez = 6.0
	x.aturdido = 0.0
	x.empujon = Vector3.ZERO
	var g := grafo.direccion(via)
	x.rumbo = atan2(g.x, g.z)
	x.position = mundo.a_local(q)
	x.cota = q.y
	x.rotation = Vector3(0, x.rumbo, 0)
	x.reset_physics_interpolation()

func _physics_process(dt: float) -> void:
	if coche == null or not activo:
		return
	_turno += 1
	var yo := mundo.a_absoluta(coche.global_position)
	if _turno % 6 == 0:
		for k in mini(maximo, N):
			if moviles[k].via < 0:
				_aparecer(moviles[k])
				break
	for k in N:
		var x := moviles[k]
		if x.via < 0:
			continue
		var p := mundo.a_absoluta(x.position)
		var lejos := p.distance_to(yo)
		if lejos > LEJOS:
			_quitar(x)
			continue
		if (k + _turno) % 3 == 0:
			_decidir(x, p, yo, lejos, dt * 3.0)
		_avanzar(x, dt)

func _decidir(x: Movil, p: Vector3, yo: Vector3, lejos: float, dt: float) -> void:
	var k := x.via >> 1
	var tope := minf(grafo.limite[k] / 3.6, 25.0) * 0.92
	var f := Vector3(sin(x.rumbo), 0, cos(x.rumbo))
	# hueco con quien va delante
	_rayo.from = x.position + Vector3(0, 2.2, 0)
	_rayo.to = x.position - Vector3(0, 6.0, 0)
	var toca := get_world_3d().direct_space_state.intersect_ray(_rayo)
	if not toca.is_empty():
		x.cota = toca["position"].y
		Sombras.apoyar(x.copias, toca["position"], toca["normal"])
	var libre := 60.0
	for o in moviles:
		if o != x and o.via >= 0:
			libre = minf(libre, _delante(p, f, mundo.a_absoluta(o.position)) - o.medio - x.medio + 4.2)
	libre = minf(libre, _delante(p, f, yo) + 2.1 - x.medio)
	if transporte:
		for o in transporte.buses:
			if o.rec:
				libre = minf(libre, _delante(p, f, o.position) - 3.4)
	if semaforos:
		libre = minf(libre, semaforos.rojo_delante(p, f) + 6.6 - x.medio)
	var quiero := minf(tope, maxf(0.0, (libre - 7.5) * 0.85))
	# burbuja de cortesía: cerca del jugador no acelera ni cambia de carril
	if lejos < RADIO_SEGURO:
		quiero = minf(quiero, maxf(x.rapidez, 5.0))
	# frena antes de un giro cerrado
	if grafo.largo(x.via) - x.s < 16.0:
		quiero = minf(quiero, 8.0) if x.get_meta("giro", 1.0) < 0.8 else quiero
	if x.aturdido > 0:
		x.aturdido -= dt
		quiero = 0.0
	var antes := x.rapidez
	x.rapidez = move_toward(x.rapidez, quiero, (4.0 if quiero > x.rapidez else 11.0) * dt)
	x.malla.set_instance_shader_parameter("freno", 1.0 if x.rapidez < antes - 0.02 or x.rapidez < 0.3 else 0.0)
	var c := mundo.celda_de(p)
	if mundo.vivas.has(c):
		x.luz = lerpf(x.luz, mundo.luz(p), 0.4)
		x.malla.set_instance_shader_parameter("luz_calle", x.luz)

func _delante(p: Vector3, f: Vector3, q: Vector3) -> float:
	var d := q - p
	if absf(d.y) > 3.0:
		return 60.0
	var l := d.dot(f)
	if l < 0.5 or absf(d.x * f.z - d.z * f.x) > 1.9:
		return 60.0
	return l - 2.0

func _avanzar(x: Movil, dt: float) -> void:
	x.s += x.rapidez * dt
	var largo := grafo.largo(x.via)
	var vueltas := 0
	while x.s > largo and vueltas < 4:
		x.s -= largo
		_siguiente(x)
		if x.via < 0:
			return
		largo = grafo.largo(x.via)
		vueltas += 1
	# apunta unos metros por delante para trazar los cruces en curva
	var mira := grafo.punto_carril(x.via, x.carril, x.s)
	var p := mundo.a_absoluta(x.position)
	mira += grafo.direccion(x.via) * 3.5
	var d := Vector3(mira.x - p.x, 0, mira.z - p.z)
	if d.length() > 30.0:
		_quitar(x)
		return
	if d.length() > 0.5 and x.rapidez > 0.05:
		x.rumbo = lerp_angle(x.rumbo, atan2(d.x, d.z), 1.0 - exp(-minf(6.0, 1.5 + x.rapidez * 0.5) * dt))
	var g := mira - grafo.direccion(x.via) * 3.5
	var paso := Vector3(sin(x.rumbo), 0, cos(x.rumbo)) * x.rapidez * dt
	# corrección suave hacia el carril
	paso += Vector3(g.x - p.x, 0, g.z - p.z) * minf(1.0, 1.6 * dt) * clampf(x.rapidez / 4.0, 0, 1)
	paso += x.empujon * dt
	x.empujon = x.empujon.lerp(Vector3.ZERO, 1.0 - exp(-3.0 * dt))
	x.position += paso
	x.position.y = lerpf(x.position.y, x.cota, 1.0 - exp(-10.0 * dt))
	var g2 := grafo.nodos[grafo.extremo(x.via, true)] - grafo.nodos[grafo.extremo(x.via, false)]
	x.cabeceo = lerpf(x.cabeceo, -atan2(g2.y, maxf(Vector2(g2.x, g2.z).length(), 1.0)), 1.0 - exp(-4.0 * dt))
	x.rotation = Vector3(x.cabeceo, x.rumbo, 0)

func _siguiente(x: Movil) -> void:
	var dir := grafo.direccion(x.via)
	var n := grafo.extremo(x.via, true)
	var op := []
	for v in grafo.salidas[n]:
		if v >> 1 != x.via >> 1 and grafo.clase[v >> 1] < 7 and grafo.direccion(v).dot(dir) > -0.6:
			op.append(v)
	if op.is_empty():
		for v in grafo.salidas[n]:
			if grafo.clase[v >> 1] < 7:
				op.append(v)
	if op.is_empty():
		_quitar(x)
		return
	var e: int = op[0]
	var nota := -9.0
	for v in op:
		var q: float = grafo.direccion(v).dot(dir) + _rng.randf() * 0.9 - (0.5 if grafo.clase[v >> 1] > 5 else 0.0)
		if q > nota:
			nota = q
			e = v
	x.set_meta("giro", grafo.direccion(e).dot(dir))
	x.via = e
	x.carril = mini(x.carril, grafo.carriles_sentido(e >> 1) - 1)
