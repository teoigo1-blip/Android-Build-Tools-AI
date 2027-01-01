class_name Vida
extends Node3D
# Trenes por las vías reales, aviones que aterrizan y despegan en el aeropuerto y barcos en la costa. Todo en coordenadas absolutas.
const COCHES := 4
const PASO_COCHE := 24.6
const VE_TREN := 1500.0
const TRENES := 2

class Tren extends Node3D:
	var linea := -1
	var s := 0.0
	var v := 0.0
	var sentido := 1.0
	var espera := 0.0
	var coches: Array[AnimatableBody3D] = []
	var mallas: Array[MeshInstance3D] = []
	var faros: MeshInstance3D

var coche: CocheArcade
var mundo: GestorCeldas
var activo := true
var lineas: Array[PackedVector3Array] = []
var largos: Array[float] = []
var trenes: Array[Tren] = []
var aviones: Array[Node3D] = []
var barcos: Array = []
var _mat: ShaderMaterial
var _t := 0.0
var _mira := 0.0
var _rng := RandomNumberGenerator.new()

# aeropuerto de Málaga: centro de la pista 13/31 y su rumbo; 3.200 m
const PISTA := Vector3(-6925, 14.0, 4764)
const EJE := Vector3(0.755, 0, 0.656)
# vuelta de cada avión: aproximación desde el mar y despegue hacia el mar, alternos
const CICLO := 150.0

# [modelo, lon, lat, rumbo, recorrido en metros, velocidad m/s]
const BARCOS := [
	["ferri", -4.4030, 36.6960, 2.5, 5200.0, 7.0],
	["pesquero", -4.3930, 36.7110, 1.4, 900.0, 2.6], ["pesquero", -4.3700, 36.7125, 1.6, 1200.0, 3.0], ["pesquero", -4.4330, 36.6950, 2.6, 900.0, 2.4],
	["pesquero", -4.4760, 36.6180, 2.9, 1000.0, 2.6], ["pesquero", -4.5050, 36.5780, 2.2, 1100.0, 2.8], ["pesquero", -4.6020, 36.5330, 2.9, 1000.0, 2.5],
	["pesquero", -4.8830, 36.4990, 1.5, 1200.0, 2.7], ["ferri", -4.9300, 36.4550, 1.5, 4200.0, 6.0], ["pesquero", -5.1400, 36.4120, 1.2, 1100.0, 2.6],
	["pesquero", -4.2700, 36.7040, 1.5, 1200.0, 2.6], ["pesquero", -4.0850, 36.7260, 1.5, 1000.0, 2.4], ["pesquero", -3.8700, 36.7360, 1.6, 900.0, 2.6]]

func preparar(c: CocheArcade, m: GestorCeldas, vias: Array) -> void:
	coche = c
	mundo = m
	position = -m.origen
	Eventos.origen_movido.connect(func(d):
		position += d
		for t in trenes:
			for x in t.coches:
				x.reset_physics_interpolation())
	_mat = Materiales.crear("coche_trafico", {"cubo": Materiales.cubo()})
	for l: Array in vias:
		var p := PackedVector3Array()
		for q in l:
			p.append(Vector3(q[0], q[1], q[2]))
		if p.size() > COCHES * 2:
			lineas.append(p)
			largos.append((p.size() - 1) * 40.0)
	var malla := Materiales.malla_de("res://assets/3d/vida_tren.glb")
	var luz := Materiales.mancha(Color(1.0, 0.95, 0.85, 0.16), Materiales.radial(0.9, 0.35), true)
	for k in TRENES:
		var t := Tren.new()
		for q in COCHES:
			var b := AnimatableBody3D.new()
			b.sync_to_physics = false
			b.collision_layer = 8
			b.collision_mask = 0
			var f := CollisionShape3D.new()
			var s := BoxShape3D.new()
			s.size = Vector3(2.9, 3.4, 24.2)
			f.shape = s
			f.position.y = 2.1
			b.add_child(f)
			var mi := _malla(malla, 1700.0)
			b.add_child(mi)
			t.mallas.append(mi)
			t.coches.append(b)
			t.add_child(b)
		t.faros = MeshInstance3D.new()
		var pl := PlaneMesh.new()
		pl.size = Vector2(6, 26)
		t.faros.mesh = pl
		t.faros.material_override = luz
		t.faros.visibility_range_end = 400.0
		t.coches[0].add_child(t.faros)
		t.visible = false
		trenes.append(t)
		add_child(t)
		_guardar(t)
	var avion := Materiales.malla_de("res://assets/3d/vida_avion.glb")
	for k in 2:
		var a := Node3D.new()
		a.add_child(_malla(avion, 9000.0))
		# luz de aterrizaje, balizas roja y verde y destello blanco: se ven aunque el avión esté en la niebla
		for q in [[Vector3(0, -1.2, 12.0), Color(1, 0.96, 0.85), 9.0], [Vector3(17, -0.6, -5), Color(1, 0.06, 0.04), 3.2], [Vector3(-17, -0.6, -5), Color(0.05, 1, 0.25), 3.2], [Vector3(0, 2.4, 2), Color(1, 1, 1), 6.0]]:
			a.add_child(_destello(q[0], q[1], q[2]))
		a.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		add_child(a)
		aviones.append(a)
	var barco := {"ferri": Materiales.malla_de("res://assets/3d/vida_ferri.glb"), "pesquero": Materiales.malla_de("res://assets/3d/vida_pesquero.glb")}
	for b in BARCOS:
		var n := Node3D.new()
		n.add_child(_malla(barco[b[0]], 5000.0 if b[0] == "ferri" else 1800.0))
		n.add_child(_destello(Vector3(0, 26.5, 28) if b[0] == "ferri" else Vector3(0, 5.2, -1.6), Color(1, 0.93, 0.75), 6.0 if b[0] == "ferri" else 2.2))
		n.physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
		add_child(n)
		barcos.append([n, Vector3((b[1] + 4.4215) * 89230.0, 0, (36.7180 - b[2]) * 110540.0), b[3], b[4], b[5]])

func _malla(m: Mesh, lejos: float) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = _mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = lejos
	mi.set_instance_shader_parameter("luz_calle", 0.45)
	return mi

func _destello(p: Vector3, c: Color, ancho: float) -> MeshInstance3D:
	var q := QuadMesh.new()
	q.size = Vector2(ancho, ancho)
	var m := Materiales.mancha(c, Materiales.radial(1.0, 0.18), true)
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	var mi := MeshInstance3D.new()
	mi.mesh = q
	mi.material_override = m
	mi.position = p
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi

func _process(dt: float) -> void:
	if mundo == null or not activo:
		return
	_t += dt
	_volar(0, _t)
	_volar(1, _t + CICLO * 0.5)
	for b in barcos:
		# ida y vuelta: al final de cada tramo vira despacio
		var f := fposmod(_t * b[4] / b[3], 2.0)
		var ida := f < 1.0
		var d: float = (f if ida else 2.0 - f) * b[3] - b[3] * 0.5
		var vira := smoothstep(0.94, 1.0, fposmod(f, 1.0))
		var dir := Vector3(sin(b[2]), 0, cos(b[2]))
		var n: Node3D = b[0]
		n.position = b[1] + dir * d + Vector3(0, 0.12 * sin(_t * 0.7 + b[2]), 0)
		n.rotation = Vector3(0, b[2] + (0.0 if ida else PI) + vira * PI, 0.012 * sin(_t * 0.9 + b[2]))

# Aterriza (fase 0) viniendo del mar, rueda y desaparece; despega (fase 1) hacia el mar.
func _volar(k: int, t: float) -> void:
	var a := aviones[k]
	var f := fposmod(t, CICLO)
	var llega := int(floorf(t / CICLO)) % 2 == 0
	var p: Vector3
	var cabeceo := 0.0
	var toma := PISTA + EJE * 1250.0
	if llega:
		var d := 72.0 * (95.0 - f)          # metros que faltan para la toma
		if d >= 0.0:
			p = toma + EJE * d + Vector3(0, d * 0.0524, 0)
			cabeceo = -0.035 * smoothstep(0.0, 300.0, d)
		else:
			var u := f - 95.0
			var fin := 34.0
			p = toma - EJE * (72.0 * u - 36.0 * u * u / fin if u < fin else 36.0 * fin)
			a.visible = u < fin
		if d >= 0.0:
			a.visible = true
		a.rotation = Vector3(cabeceo, atan2(-EJE.x, -EJE.z), 0)
	else:
		var u := f - 10.0
		a.visible = u > 0.0 and u < 120.0
		u = maxf(u, 0.0)
		var d := minf(u, 36.0)
		var s := 1.1 * d * d + maxf(u - 36.0, 0.0) * 79.2
		var h := maxf(u - 36.0, 0.0)
		p = PISTA - EJE * 1450.0 + EJE * s + Vector3(0, minf(h * h * 0.9, h * 9.0) if h > 0.0 else 0.0, 0)
		a.rotation = Vector3(-0.16 * smoothstep(0.0, 4.0, h), atan2(EJE.x, EJE.z), 0)
	a.position = p + Vector3(0, 3.1, 0)
	a.get_child(4).visible = fposmod(t, 1.1) < 0.09

func _guardar(t: Tren) -> void:
	t.linea = -1
	t.visible = false
	for b in t.coches:
		b.position = Vector3(0, -400, 0)
		b.reset_physics_interpolation()

func _en(l: PackedVector3Array, s: float) -> Vector3:
	# más allá de las puntas sigue recto: la cola puede asomar fuera de la línea
	var k := clampi(floori(s / 40.0), 0, l.size() - 2)
	return l[k].lerp(l[k + 1], s / 40.0 - k)

func _physics_process(dt: float) -> void:
	if mundo == null or lineas.is_empty():
		return
	var yo := mundo.a_absoluta(coche.global_position)
	_mira -= dt
	if _mira <= 0.0 and activo:
		_mira = 2.0
		for t in trenes:
			if t.linea < 0:
				_salir(t, yo)
				break
	for t in trenes:
		if t.linea >= 0:
			_mover(t, yo, dt)

func _salir(t: Tren, yo: Vector3) -> void:
	for k in lineas.size():
		if trenes.any(func(o): return o.linea == k):
			continue
		var l := lineas[k]
		var mejor := INF
		var s := 0.0
		for q in range(0, l.size(), 3):
			var d := Vector2(l[q].x - yo.x, l[q].z - yo.z).length()
			if d < mejor:
				mejor = d
				s = q * 40.0
		if mejor > 700.0:
			continue
		# sale de lejos y viene hacia el jugador; si la línea acaba cerca, del extremo contrario
		t.sentido = 1.0 if _rng.randf() < 0.5 else -1.0
		var de := s - t.sentido * 1250.0
		if de < 0.0 or de > largos[k]:
			t.sentido = -t.sentido
			de = s - t.sentido * 1250.0
		if de < 0.0 or de > largos[k]:
			continue
		t.linea = k
		t.s = de
		t.v = 24.0
		t.espera = 0.0
		t.visible = true
		_colocar(t)
		for b in t.coches:
			b.reset_physics_interpolation()
		return

func _mover(t: Tren, yo: Vector3, dt: float) -> void:
	var fin := (largos[t.linea] - t.s) if t.sentido > 0.0 else t.s
	if t.espera > 0.0:
		t.espera -= dt
		if t.espera <= 0.0:
			# cambia de cabina: la cola pasa a ser la cabeza
			t.sentido = -t.sentido
			t.s += t.sentido * PASO_COCHE * (COCHES - 1)
			_colocar(t)
			for b in t.coches:
				b.reset_physics_interpolation()
		return
	t.v = move_toward(t.v, minf(24.0, sqrt(maxf(2.0 * 0.9 * (fin - 14.0), 0.0))), 1.4 * dt)
	t.s += t.v * t.sentido * dt
	if fin < 14.5 or t.v < 0.05:
		t.v = 0.0
		t.espera = 14.0
	_colocar(t)
	if Vector2(t.coches[0].position.x - yo.x, t.coches[0].position.z - yo.z).length() > VE_TREN:
		_guardar(t)

func _colocar(t: Tren) -> void:
	var l := lineas[t.linea]
	for k in COCHES:
		var c := t.s - t.sentido * (PASO_COCHE * k + 12.3)
		var a := _en(l, c + t.sentido * 8.0)
		var b := _en(l, c - t.sentido * 8.0)
		t.coches[k].transform = Transform3D(Basis.looking_at(b - a, Vector3.UP), (a + b) * 0.5 + Vector3(0, 0.25, 0))
		# pilotos solo en la cola, faros solo en cabeza
		t.mallas[k].set_instance_shader_parameter("freno", 0.25 if k == COCHES - 1 else 0.0)
	t.faros.position = Vector3(0, 0.1, 25.0)

# La línea más cercana, para las pruebas: [punto, distancia recorrida, línea].
func cercana(p: Vector3) -> Array:
	var r := [Vector3.ZERO, 0.0, -1]
	var mejor := INF
	for k in lineas.size():
		for q in lineas[k].size():
			var d := lineas[k][q].distance_squared_to(p)
			if d < mejor:
				mejor = d
				r = [lineas[k][q], q * 40.0, k]
	return r
