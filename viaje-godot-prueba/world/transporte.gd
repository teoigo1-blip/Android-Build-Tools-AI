class_name Transporte
extends Node3D
# Trenes y autobuses de verdad: cada uno hace su viaje del horario real. Solo existen los que pasan cerca del jugador.
const VE_TREN := 1500.0
const VE_BUS := 430.0
const TRENES := 3
const BUSES := 5
const PASO_COCHE := 24.6

class Tren extends Node3D:
	var rec: Lineas.Trayecto
	var clave := ""
	var perfil := 0
	var n := 0                    # coches en uso
	var coches: Array[AnimatableBody3D] = []
	var mallas: Array[MeshInstance3D] = []
	var faros: MeshInstance3D

class Bus extends AnimatableBody3D:
	var rec: Lineas.Trayecto
	var clave := ""
	var perfil := 0
	var s := 0.0
	var rapidez := 0.0
	var quieto := 0.0          # segundos parado con el jugador justo detrás
	var adelanta := false      # deja de esperar a su hora para no tapar la calle
	var cotas := Vector2.ZERO     # rueda delantera y trasera
	var aturdido := 0.0
	var luz := 0.3
	var malla: MeshInstance3D
	var copias: Array[MeshInstance3D] = []
	var letreros: Array[Label3D] = []
	func golpear(_impulso: Vector3) -> void:
		aturdido = 1.5
		rapidez *= 0.5

var coche: CocheArcade
var mundo: GestorCeldas
var trafico: Trafico
var semaforos: Semaforos
var lineas := Lineas.new()
var trenes: Array[Tren] = []
var buses: Array[Bus] = []
var activo := true
var _tarea := -1
var _turno := 0
var m_trenes: Array[Mesh] = []     # larga distancia; cercanías: cabeza, intermedio y cola
var _k := 0
var _rayo := PhysicsRayQueryParameters3D.new()

func preparar(c: CocheArcade, m: GestorCeldas, t: Trafico, s: Semaforos) -> void:
	coche = c
	mundo = m
	trafico = t
	semaforos = s
	position = -m.origen
	_rayo.collision_mask = 1
	Eventos.origen_movido.connect(func(d):
		position += d
		for x in trenes:
			for q in x.coches:
				q.reset_physics_interpolation()
		for x in buses:
			x.reset_physics_interpolation())
	_tarea = WorkerThreadPool.add_task(func(): lineas = Lineas.cargar("res://datos/zonas/horarios.bin"), false, "horarios")
	var mat := Materiales.crear("coche_trafico", {"cubo": Materiales.cubo()})
	var luz := Materiales.mancha(Color(1.0, 0.95, 0.85, 0.16), Materiales.radial(0.9, 0.35), true)
	for q in ["tren", "tren_cabeza", "tren_medio", "tren_cola"]:
		m_trenes.append(Materiales.malla_de("res://assets/3d/vida_%s.glb" % q))
	for k in TRENES:
		var x := Tren.new()
		for q in 6:
			var b := _cuerpo(Vector3(2.9, 3.4, 24.2), 2.1)
			var mi := _malla(m_trenes[0], mat, 1700.0)
			b.add_child(mi)
			x.mallas.append(mi)
			x.coches.append(b)
			x.add_child(b)
		x.faros = _plano(Vector2(6, 26), luz, Vector3(0, 0.1, 25.0), 400.0)
		x.coches[0].add_child(x.faros)
		trenes.append(x)
		add_child(x)
		_retirar_tren(x)
	var m_bus := Materiales.malla_de("res://assets/3d/vida_bus.glb")
	var sombra := Materiales.mancha(Color(0, 0, 0, 0.9), Materiales.radial(1.0, 0.8), false)
	for k in BUSES:
		var x := Bus.new()
		x.sync_to_physics = false
		x.collision_layer = 8
		x.collision_mask = 0
		var f := CollisionShape3D.new()
		var b := BoxShape3D.new()
		b.size = Vector3(2.4, 2.4, 10.9)
		f.shape = b
		f.position.y = 1.6
		x.add_child(f)
		x.malla = _malla(m_bus, mat, 500.0)
		x.add_child(x.malla)
		x.copias = Sombras.de_coche(x.malla)
		x.add_child(_plano(Vector2(3.6, 12.6), sombra, Vector3(0, 0.035, 0), 160.0))
		x.add_child(_plano(Vector2(5.9, 12.0), luz, Vector3(0, 0.05, 11.4), 160.0))
		# número y destino delante, número detrás y en el costado de las puertas
		for q in [[Vector3(0, 2.74, 5.315), 0.0, 1.80], [Vector3(0, 2.48, -5.50), PI, 0.7], [Vector3(-1.29, 2.64, 2.95), -PI / 2, 1.5]]:
			var fondo := MeshInstance3D.new()
			var qm := QuadMesh.new()
			qm.size = Vector2(q[2], 0.27)
			fondo.mesh = qm
			fondo.material_override = _negro()
			fondo.position = q[0]
			fondo.rotation = Vector3(-0.16 if q[1] == 0.0 else 0.0, q[1], 0)
			fondo.visibility_range_end = 110.0
			x.add_child(fondo)
			var l := Label3D.new()
			l.font_size = 48
			l.outline_size = 0
			l.pixel_size = 0.0040
			l.modulate = Color(1.0, 0.66, 0.16)
			l.double_sided = false
			l.position = (q[0] as Vector3) + Vector3(sin(q[1]), 0, cos(q[1])) * 0.012
			l.rotation = fondo.rotation
			l.visibility_range_end = 110.0
			l.set_meta("ancho", q[2])
			x.add_child(l)
			x.letreros.append(l)
		buses.append(x)
		add_child(x)
		_retirar_bus(x)

static var _osc: StandardMaterial3D
func _negro() -> StandardMaterial3D:
	if _osc == null:
		_osc = StandardMaterial3D.new()
		_osc.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_osc.albedo_color = Color(0.01, 0.01, 0.012)
	return _osc

func _cuerpo(t: Vector3, y: float) -> AnimatableBody3D:
	var b := AnimatableBody3D.new()
	b.sync_to_physics = false
	b.collision_layer = 8
	b.collision_mask = 0
	var f := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = t
	f.shape = s
	f.position.y = y
	b.add_child(f)
	return b

func _malla(m: Mesh, mat: Material, lejos: float) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = lejos
	mi.set_instance_shader_parameter("luz_calle", 0.45)
	return mi

func _plano(t: Vector2, mat: Material, p: Vector3, lejos: float) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var pl := PlaneMesh.new()
	pl.size = t
	mi.mesh = pl
	mi.material_override = mat
	mi.position = p
	mi.visibility_range_end = lejos
	return mi

func _retirar_tren(t: Tren) -> void:
	t.rec = null
	t.clave = ""
	t.visible = false
	for b in t.coches:
		b.position = Vector3(0, -400, 0)
		b.reset_physics_interpolation()

func _retirar_bus(x: Bus) -> void:
	x.rec = null
	x.clave = ""
	x.visible = false
	x.position = Vector3(0, -400, 0)
	x.reset_physics_interpolation()

func retirar_buses() -> void:
	for x in buses:
		_retirar_bus(x)

func listo() -> bool:
	if _tarea >= 0 and WorkerThreadPool.is_task_completed(_tarea):
		WorkerThreadPool.wait_for_task_completion(_tarea)
		_tarea = -1
	return _tarea < 0

func _physics_process(dt: float) -> void:
	if mundo == null or not listo() or lineas.todos.is_empty():
		return
	var yo := mundo.a_absoluta(coche.global_position)
	Lineas.avanzar(dt)
	var t := Lineas.ahora()
	_turno += 1
	# se repasan unos pocos recorridos por paso: la lista entera, cada par de segundos
	for q in 3:
		_k = (_k + 1) % lineas.todos.size()
		_buscar(lineas.todos[_k], yo, t)
	for x in trenes:
		if x.rec:
			_mover_tren(x, yo, t)
	for x in buses:
		if x.rec:
			_mover_bus(x, yo, t, dt)

func _buscar(r: Lineas.Trayecto, yo: Vector3, t: float) -> void:
	if not r.tren and not activo:
		return
	var tr := Lineas.cerca(r, yo, VE_TREN if r.tren else VE_BUS)
	if tr.is_empty():
		return
	for v: Array in Lineas.en_marcha(r, tr, t):
		var clave: String = "%d/%s" % [_k, v[0]]
		if r.tren:
			if trenes.any(func(x): return x.clave == clave):
				continue
			var libre := trenes.filter(func(x): return x.rec == null)
			if libre.is_empty():
				return
			var x: Tren = libre[0]
			x.rec = r
			x.clave = clave
			x.perfil = v[1]
			var cercania := r.nombre.begins_with("C")
			x.n = 4 if cercania else 6
			for q in x.mallas.size():
				x.mallas[q].mesh = m_trenes[0] if not cercania else m_trenes[1] if q == 0 else m_trenes[3] if q == x.n - 1 else m_trenes[2]
				x.mallas[q].rotation.y = PI if cercania and q == x.n - 1 else 0.0
			x.set_meta("sale", t - v[2])
			x.visible = true
			_mover_tren(x, yo, t)
			for b in x.coches:
				b.reset_physics_interpolation()
		else:
			if buses.any(func(x): return x.clave == clave):
				continue
			var s: float = r.donde(v[1], v[2])
			var p := r.en(s)
			var d := p.distance_to(yo)
			# no aparece a la vista: lejos, o fuera del campo de visión
			if d > VE_BUS or not mundo.lista(p) or d < 90.0 or d < 230.0 and (p - yo).normalized().dot(coche.frente()) > 0.2:
				continue
			if buses.any(func(x): return x.rec and x.position.distance_to(p) < 16.0) or trafico.moviles.any(func(x): return x.via >= 0 and mundo.a_absoluta(x.position).distance_to(p) < 12.0):
				continue
			var libre := buses.filter(func(x): return x.rec == null)
			if libre.is_empty():
				return
			var x: Bus = libre[0]
			x.rec = r
			x.clave = clave
			x.perfil = v[1]
			x.set_meta("sale", t - v[2])
			x.s = s
			x.rapidez = 4.0
			x.quieto = 0.0
			x.adelanta = false
			x.aturdido = 0.0
			x.cotas = Vector2(p.y, p.y)
			x.visible = true
			x.malla.set_instance_shader_parameter("pintura", Color(0.16, 0.62, 0.86).srgb_to_linear())
			for k in 3:
				var l := x.letreros[k]
				l.text = r.nombre if k == 1 or r.destino == "" else "%s  %s" % [r.nombre, r.destino.to_upper()]
				l.pixel_size = minf(0.0040, float(l.get_meta("ancho")) * 0.94 / maxf(1.0, ThemeDB.fallback_font.get_string_size(l.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 48).x))
			_poner_bus(x)
			x.reset_physics_interpolation()

func _tiempo(x: Node, t: float) -> float:
	var d := t - float(x.get_meta("sale"))
	return d + 86400.0 if d < -43200.0 else d

func _mover_tren(x: Tren, yo: Vector3, t: float) -> void:
	var r := x.rec
	var d := _tiempo(x, t)
	var largo := PASO_COCHE * x.n
	# en la parada el centro del tren queda en el centro del andén; no asoma por las puntas de la vía
	var cabeza := clampf(r.donde(x.perfil, d) + largo / 2.0, minf(largo, r.largo), r.largo)
	if d > r.dura(x.perfil) + 45.0 or d < -60.0:
		_retirar_tren(x)
		return
	var cerca := INF
	for k in x.coches.size():
		var b := x.coches[k]
		var c := cabeza - PASO_COCHE * k - 12.3
		if k >= x.n or r.oculto(c):
			b.visible = false
			b.position = Vector3(0, -400, 0)
			continue
		var de := r.en(c + 8.0)
		var tras := r.en(c - 8.0)
		if de.distance_squared_to(tras) < 1.0:
			continue
		var antes := b.visible
		b.visible = true
		b.transform = Transform3D(Basis.looking_at(tras - de, Vector3.UP), (de + tras) * 0.5 + Vector3(0, 0.25, 0))
		if not antes:
			b.reset_physics_interpolation()
		x.mallas[k].set_instance_shader_parameter("freno", 0.25 if k == x.n - 1 else 0.0)
		cerca = minf(cerca, Vector2(b.position.x - yo.x, b.position.z - yo.z).length())
	if cerca > VE_TREN + 200.0 and not r.oculto(cabeza) or cerca == INF and Lineas.cerca(r, yo, VE_TREN).is_empty():
		_retirar_tren(x)

func _mover_bus(x: Bus, yo: Vector3, t: float, dt: float) -> void:
	var d := _tiempo(x, t)
	var lejos := x.position.distance_to(yo)
	if lejos > VE_BUS + 90.0 or not activo or d > x.rec.dura(x.perfil) + 45.0 and lejos > 60.0:
		_retirar_bus(x)
		return
	# persigue su sitio en el horario; si se ha quedado atrás recupera sin correr de más
	# (en la última parada el sitio es el final: si no, creería que aún avanza y nadie lo rebasaría)
	var falta := minf(x.rec.donde(x.perfil, d), x.rec.largo - 5.0) - x.s
	if d < -60.0 or absf(falta) > 600.0 and not x.adelanta:      # cambió la hora del teléfono, o lleva mucho rato atascado
		_retirar_bus(x)
		return
	var quiero := clampf(falta * 0.55, 0.0, 15.5)
	var f := Vector3(sin(x.rotation.y), 0, cos(x.rotation.y))
	# en una calle de un carril no se queda parado indefinidamente delante del jugador
	x.quieto = x.quieto + dt if x.rapidez < 0.4 and lejos < 24.0 and (x.position - yo).dot(f) > 0.0 else 0.0
	x.adelanta = x.adelanta or x.quieto > 14.0
	if x.adelanta:
		quiero = 9.0
		if lejos > 130.0 or x.quieto > 30.0 or x.s > x.rec.largo - 6.0:
			_retirar_bus(x)
			return
	if (_turno + buses.find(x)) % 3 == 0:
		var libre := _delante(x.position, f, yo)
		# en una curva el jugador puede ir a su lado y dentro de lo que va a barrer
		if lejos < 22.0 and absf(yo.y - x.position.y) < 3.0 and not x.adelanta and (yo - x.position).dot(f) > 1.0:
			var a := trafico.coche.frente() * 1.2
			for w in [0.0, 3.0, 6.0]:
				var q: Vector3 = x.rec.en(x.s + 5.0 + w)
				if minf(Vector2(q.x - yo.x - a.x, q.z - yo.z - a.z).length(), Vector2(q.x - yo.x + a.x, q.z - yo.z + a.z).length()) < 2.5:
					libre = minf(libre, 2.5 + w * 0.7)
					break
		for o in trafico.moviles:
			if o.via >= 0:
				libre = minf(libre, _delante(x.position, f, mundo.a_absoluta(o.position)) + 2.1 - o.medio)
		for o in buses:
			if o != x and o.rec:
				libre = minf(libre, _delante(x.position, f, o.position) - 3.4)
		if semaforos:
			libre = minf(libre, semaforos.rojo_delante(x.position, f) + 1.1)
		x.set_meta("libre", libre)
		var espacio := get_world_3d().direct_space_state
		for q in 2:
			var w := x.to_global(Vector3(0, 2.6, 3.0 - q * 6.0))
			_rayo.from = w
			_rayo.to = w - Vector3(0, 7.0, 0)
			var toca := espacio.intersect_ray(_rayo)
			if not toca.is_empty():
				x.cotas[q] = toca["position"].y - position.y
				if q == 0:
					Sombras.apoyar(x.copias, toca["position"], toca["normal"])
		if mundo.vivas.has(mundo.celda_de(x.position)):
			x.luz = lerpf(x.luz, mundo.luz(x.position), 0.4)
			x.malla.set_instance_shader_parameter("luz_calle", x.luz)
	quiero = minf(quiero, maxf(0.0, (float(x.get_meta("libre", 60.0)) - 2.5) * 0.8))
	if x.aturdido > 0.0:
		x.aturdido -= dt
		quiero = 0.0
	var antes := x.rapidez
	x.rapidez = move_toward(x.rapidez, quiero, (1.6 if quiero > x.rapidez else 6.0) * dt)
	x.malla.set_instance_shader_parameter("freno", 1.0 if x.rapidez < antes - 0.01 or x.rapidez < 0.2 else 0.0)
	x.s = minf(x.s + x.rapidez * dt, x.rec.largo - 5.0)
	_poner_bus(x)

# Distancia libre desde el morro hasta algo que esté en su carril. Lo que va a su costado no lo para: si no, se quedarían trabados.
func _delante(p: Vector3, f: Vector3, q: Vector3) -> float:
	var d := q - p
	var l := d.dot(f)
	if absf(d.y) > 3.0 or l < 4.5 or l > 60.0 or absf(d.x * f.z - d.z * f.x) > 2.2:
		return 60.0
	return l - 5.5 - 2.1

func _poner_bus(x: Bus) -> void:
	var de := x.rec.en(x.s + 3.0)
	var tras := x.rec.en(x.s - 3.0)
	var h := Vector2(de.x - tras.x, de.z - tras.z)
	if h.length() < 0.5:
		return
	var p := (de + tras) * 0.5
	x.position = Vector3(p.x, lerpf(x.position.y, (x.cotas.x + x.cotas.y) * 0.5, 0.25) if absf(x.position.y - p.y) < 6.0 else p.y, p.z)
	x.rotation = Vector3(lerpf(x.rotation.x, -atan2(x.cotas.x - x.cotas.y, 6.0), 0.1), atan2(h.x, h.y), 0)

# Próximo paso por aquí, para avisar en el HUD: [nombre, destino, segundos] o [].
func proximo(yo: Vector3) -> Array:
	var r := []
	for x in buses:
		if x.rec and x.position.distance_to(yo) < 60.0:
			r = [x.rec.nombre, x.rec.destino, 0]
	return r
