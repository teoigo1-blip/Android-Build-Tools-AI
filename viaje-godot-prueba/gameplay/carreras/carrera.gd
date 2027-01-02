class_name Carrera
extends Node3D
# Una carrera completa: cierra las calles, forma la parrilla, cuenta atrás, controla vueltas y posiciones y reparte el premio.
signal empezada
signal terminada(datos: Dictionary)
signal cuenta(n: int)            # 3, 2, 1, 0
signal control_pasado(k: int, total: int)
signal fuera
signal preparada                 # en red: ya está la calle montada, falta que lo estén todos

enum {NADA, ESPERA, CUENTA, CURSO, FIN}
const FACTOR := [1.0, 0.55, 0.35, 0.2, 0.12, 0.08, 0.05, 0.05]
const DIFICULTAD := ["Fácil", "Normal", "Difícil", "Leyenda"]
const MODOS := {"carrera": "Carrera", "crono": "Contrarreloj", "derrape": "Derrape"}

var estado := NADA
var definicion := {}
var recorrido: Recorrido
var rivales: Array[Rival] = []
var vueltas := 1
var modo := "carrera"
var dificultad := 1
var tiempo := 0.0
var s := 0.0                     # metros recorridos por el jugador
var control := 0                 # siguiente punto de paso, sumando vueltas
var puntos_derrape := 0.0
var racha := 0.0
var puesto := 1
var remotos := {}                # id de red -> {s, fin, nombre}
var coche: CocheArcade
var mundo: GestorCeldas
var grafo: Grafo
var catalogo: CatalogoCoches
var _t := 0.0
var _n := 4
var _fuera_t := 0.0
var _cuna_t := 0.0
var _escena := Node3D.new()
var _puertas: Array = []
var _malla_valla: Mesh
var _malla_pilona: Mesh
var _llegados := 0
var _suelta := 0.0
var en_red := false
var _avisada := false

func preparar(c: CocheArcade, m: GestorCeldas, g: Grafo, cat: CatalogoCoches) -> void:
	coche = c
	mundo = m
	grafo = g
	catalogo = cat
	add_child(_escena)
	_malla_valla = Materiales.malla_de("res://assets/3d/valla.glb")
	_malla_pilona = Materiales.malla_de("res://assets/3d/pilona.glb")
	Eventos.origen_movido.connect(func(d): _escena.position += d)

func activa() -> bool:
	return estado != NADA

func corriendo() -> bool:
	return estado == CURSO

# def: {id, nombre, puntos: [[x, y, z]...], circuito}; op: {modo, vueltas, rivales, dificultad}. Devuelve "" o el motivo.
func empezar(def: Dictionary, op: Dictionary) -> String:
	abandonar()
	var paradas := (def["puntos"] as Array).map(func(q): return Vector3(q[0], q[1], q[2]))
	recorrido = Recorrido.crear(grafo, paradas, def.get("circuito", false))
	if recorrido == null:
		return "No hay calle que una esos puntos"
	definicion = def
	modo = op.get("modo", "carrera")
	vueltas = clampi(op.get("vueltas", 1), 1, 9) if recorrido.circuito else 1
	dificultad = clampi(op.get("dificultad", 1), 0, 3)
	tiempo = 0.0
	s = 0.0
	control = 0
	puntos_derrape = 0.0
	racha = 0.0
	remotos = {}
	_llegados = 0
	_avisada = false
	_montar_calle()
	var n := clampi(op.get("rivales", 3), 0, 5) if modo == "carrera" else 0
	var fila := n + int(op.get("puesto", 0))
	for k in n:
		_poner_rival(k, 6.0 + (fila - k) * 5.0, op.get("jefe", {}) if k == 0 else {})
	coche.bloqueado = true
	_colocar_jugador(6.0, 1.0 if fila % 2 else -1.0)
	estado = ESPERA
	_t = 0.0
	empezada.emit()
	return ""

func _punto_parrilla(d: float, lado: float) -> Array:
	var h := recorrido.direccion(d)
	var util := clampf(recorrido.ancho_en(d) - 1.5, 0.0, 1.9)
	return [recorrido.punto(d) + Vector3(-h.z, 0, h.x) * util * lado, atan2(h.x, h.z)]

func _colocar_jugador(d: float, lado: float) -> void:
	var q := _punto_parrilla(d, lado)
	s = d
	coche.colocar(mundo.a_local(q[0]) + Vector3(0, 0.05, 0), q[1], "carrera")

# `jefe`: {id, apodo, aspecto?} fija el coche y el nombre del rival (historia y piques).
func _poner_rival(k: int, d: float, jefe := {}) -> void:
	var r := Rival.new()
	add_child(r)
	# rivales de un nivel parecido al del coche del jugador
	var l := catalogo.fichas.filter(func(f): return f["arquetipo"] != "importado")
	l.sort_custom(func(a, b): return absf(_nota(a) - _nota_jugador()) < absf(_nota(b) - _nota_jugador()))
	var f: Dictionary = l[(k * 3 + randi() % 3) % mini(14, l.size())]
	if not jefe.is_empty():
		f = catalogo.fichas[catalogo.indice(jefe["id"])]
	r.montar(mundo, f, jefe.get("aspecto", f["aspecto"]))
	r.recorrido = recorrido
	r.apodo = Rival.NOMBRES[(hash(definicion.get("id", "")) + k * 3) % Rival.NOMBRES.size()]
	if jefe.has("apodo"):
		r.apodo = jefe["apodo"]
	r.habilidad = [0.72, 0.84, 0.94, 1.02][dificultad] * randf_range(0.97, 1.03)
	r.mejora_motor = [0.0, 0.3, 0.7, 1.0][dificultad]
	r.mejora_agarre = r.mejora_motor
	r.linea_propia = [-0.9, 0.9, -0.3, 0.4, 0.0][k % 5]
	r.con_bordillo = coche.con_bordillo
	r.agarre_suelo = coche.agarre_suelo
	r.bloqueado = true
	r.s = d
	var q := _punto_parrilla(d, 1.0 if k % 2 else -1.0)
	r.colocar(mundo.a_local(q[0]) + Vector3(0, 0.05, 0), q[1])
	rivales.append(r)

static func _nota(f: Dictionary) -> float:
	return f["stats"]["vmax"] + f["stats"]["motor"] * 90.0

func _nota_jugador() -> float:
	return coche.f_vmax * 3.6 + coche.f_motor * 90.0 + coche.mejora_motor * 25.0

# ---------------------------------------------------------------- calle cerrada
func _montar_calle() -> void:
	_escena.position = -mundo.origen
	var donde := []
	var cuerpo := StaticBody3D.new()
	cuerpo.collision_layer = 2
	cuerpo.collision_mask = 0
	for c in recorrido.cortes:
		var p: Vector3 = c[0]
		var dir: Vector3 = c[1]
		var w := Vector3(-dir.z, 0, dir.x)
		var n := maxi(1, ceili(c[2] / 3.0))
		var e: float = c[2] / (n * 3.0)
		# la cara buena de la valla (-Z del modelo exportado = +Z) mira a la carrera
		var b := Basis(w * c[3], Vector3.UP, (w * c[3]).cross(Vector3.UP))
		for k in n:
			donde.append(Transform3D(b.scaled_local(Vector3(e, 1, 1)), p + w * (k + 0.5 - n / 2.0) * 3.0 * e))
		var f := CollisionShape3D.new()
		var x := BoxShape3D.new()
		x.size = Vector3(c[2], 3.4, 0.6)
		f.shape = x
		f.transform = Transform3D(b.orthonormalized(), p + Vector3(0, 1.0, 0))
		cuerpo.add_child(f)
	_escena.add_child(cuerpo)
	_repetir(_malla_valla, donde, Color.WHITE, 260.0)
	_puertas = []
	for k in recorrido.controles.size():
		var meta := k == recorrido.controles.size() - 1
		_puerta(minf(recorrido.controles[k], recorrido.largo - (0.0 if recorrido.circuito else 6.0)), "META" if meta else str(k + 1), Color(1.0, 0.72, 0.2) if meta else Color(0.2, 0.85, 1.0))

func _puerta(d: float, texto: String, col: Color) -> void:
	var p := recorrido.punto(d)
	var h := recorrido.direccion(d)
	var w := Vector3(-h.z, 0, h.x)
	var a := recorrido.ancho_en(d) + 0.6
	var n := Node3D.new()
	n.transform = Transform3D(Basis(w, Vector3.UP, w.cross(Vector3.UP)), p)
	_escena.add_child(n)
	var mm := []
	for l in [-1, 1]:
		mm.append(Transform3D(Basis(), Vector3(l * a, 0, 0)))
	_repetir(_malla_pilona, mm, col, 900.0, n)
	var q := QuadMesh.new()
	q.size = Vector2(a * 2.0, 5.0)
	var mi := MeshInstance3D.new()
	mi.mesh = q
	mi.position.y = 2.6
	mi.material_override = Materiales.crear("cortina", {"color": col, "meta": texto == "META"})
	n.add_child(mi)
	var t := Label3D.new()
	t.text = texto
	t.font_size = 220
	t.pixel_size = 0.009
	t.modulate = col.lightened(0.4)
	t.outline_size = 40
	t.billboard = BaseMaterial3D.BILLBOARD_FIXED_Y
	t.position.y = 6.4
	t.no_depth_test = false
	n.add_child(t)
	_puertas.append(n)

func _repetir(malla: Mesh, donde: Array, col: Color, alcance: float, padre: Node3D = null) -> void:
	if donde.is_empty():
		return
	# en grupos por cercanía: así cada uno se descarta por distancia
	var grupos := {}
	for t in donde:
		var c := Vector2i(floori(t.origin.x / 200.0), floori(t.origin.z / 200.0))
		if not grupos.has(c):
			grupos[c] = []
		grupos[c].append(t)
	for c in grupos:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.use_custom_data = true
		mm.mesh = malla
		mm.instance_count = grupos[c].size()
		var o: Vector3 = grupos[c][0].origin
		for k in grupos[c].size():
			var t: Transform3D = grupos[c][k]
			t.origin -= o
			mm.set_instance_transform(k, t)
			mm.set_instance_color(k, col)
			mm.set_instance_custom_data(k, Color(0.45, 0, 0, 0))
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.position = o
		mi.material_override = mundo._mat_props
		mi.visibility_range_end = alcance + 140.0
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		(padre if padre else _escena).add_child(mi)

func abandonar() -> void:
	for r in rivales:
		r.queue_free()
	rivales.clear()
	for n in _escena.get_children():
		n.queue_free()
	_puertas = []
	if coche:
		coche.bloqueado = false
	estado = NADA

# ---------------------------------------------------------------- marcha
func meta_total() -> float:
	return recorrido.largo * vueltas

func vuelta() -> int:
	return clampi(int(s / recorrido.largo) + 1, 1, vueltas)

func corredores() -> int:
	return rivales.size() + remotos.size() + 1

func _physics_process(dt: float) -> void:
	if estado == NADA:
		return
	var yo := mundo.a_absoluta(coche.global_position)
	match estado:
		ESPERA:
			_t += dt
			if (_t > 0.8 and mundo.lista(yo) and not mundo.ocupado()) or _t > 7.0:
				if not en_red:
					arrancar()
				elif not _avisada:
					_avisada = true
					preparada.emit()
		CUENTA:
			_t += dt
			var n := 3 - int(_t)
			if n != _n:
				_n = n
				cuenta.emit(maxi(n, 0))
				if n <= 0:
					estado = CURSO
					coche.bloqueado = false
					for r in rivales:
						r.bloqueado = false
		CURSO:
			tiempo += dt
			_seguir_jugador(yo, dt)
	var pos := [yo]
	for r in rivales:
		if r.fisico:
			pos.append(r.abs_pos())
	for r in rivales:
		if estado == CURSO and r.fin < 0.0:
			# nadie se queda descolgado ni se escapa del todo
			r.goma = clampf(1.0 + (s - r.s) / 900.0, 0.86, 1.10 if dificultad > 0 else 1.0)
		r.decidir(dt, pos, yo)
		if r.fin < 0.0 and r.s >= meta_total() - 6.0 and estado != CUENTA:
			r.fin = tiempo
			# ya en meta: no estorba a los que llegan
			r.collision_layer = 0
			r.collision_mask = 2 | CocheArcade.BORDILLO
			_llegados += 1
	if estado == CURSO:
		puesto = 1
		for r in rivales:
			if r.fin >= 0.0 or r.s > s:
				puesto += 1
		for k in remotos:
			if remotos[k]["fin"] >= 0.0 or remotos[k]["s"] > s:
				puesto += 1

func arrancar() -> void:
	if estado == ESPERA:
		estado = CUENTA
		_t = 0.0
		_n = 4

func _seguir_jugador(yo: Vector3, dt: float) -> void:
	var q := recorrido.proyectar(yo, s)
	s = q[0]
	# red de seguridad: las vallas y los bordillos ya cierran la calle, pero si algo falla se vuelve al trazado
	_fuera_t = _fuera_t + dt if absf(q[1]) > recorrido.ancho_en(s) + 14.0 else 0.0
	if _fuera_t > 0.9:
		_fuera_t = 0.0
		fuera.emit()
		volver()
	# metido de morro entre dos calzadas separadas (cruces anchos): no se deja al jugador allí; en la acera sí puede estar
	_cuna_t = _cuna_t + dt if absf(q[1]) > recorrido.ancho_en(s) + 7.0 and coche.v.length() < 2.5 else 0.0
	if _cuna_t > 2.0:
		_cuna_t = 0.0
		volver()
	var n := recorrido.controles.size()
	var sig: float = recorrido.controles[control % n] + recorrido.largo * (control / n)
	if s >= sig - (6.0 if not recorrido.circuito and control == n - 1 else 0.0):
		control += 1
		if control >= n * vueltas:
			_acabar()
			return
		control_pasado.emit(control, n * vueltas)
	if modo == "derrape":
		if coche.derrapando and absf(coche.desliza) > 1.5:
			racha += absf(coche.desliza) * coche.vel * dt * 0.55
			_suelta = 0.0
		elif racha > 0.0:
			_suelta += dt
			if _suelta > 0.9:
				puntos_derrape += racha
				racha = 0.0

func golpe() -> void:
	racha = 0.0          # en derrape, un choque pierde la racha

# Devuelve al jugador al trazado, un poco antes de donde estaba.
func volver() -> void:
	var d := maxf(s - 6.0, 2.0)
	var h := recorrido.direccion(d)
	s = d
	coche.colocar(mundo.a_local(recorrido.punto(d)) + Vector3(0, 0.05, 0), atan2(h.x, h.z), "carrera")

func _acabar() -> void:
	estado = FIN
	puntos_derrape += racha
	racha = 0.0
	var id := "%s:%s:%d" % [definicion.get("id", "?"), modo, vueltas]
	var km := meta_total() / 1000.0
	var base := 250.0 + 420.0 * km
	var k: float = [0.7, 1.0, 1.45, 2.0][dificultad]
	var premio := 0
	var record := false
	match modo:
		"carrera":
			premio = int(base * k * FACTOR[mini(puesto - 1, 7)]) if corredores() > 1 else int(base * 0.15)
			record = Partida.apuntar_marca(id, tiempo)
		"crono":
			var antes: float = Partida.marcas.get(id, INF)
			record = Partida.apuntar_marca(id, tiempo)
			premio = int(base * (0.7 if record and antes < INF else 0.35))
		"derrape":
			record = Partida.apuntar_marca(id, -puntos_derrape)
			premio = int(minf(puntos_derrape * 0.55, base * 2.5))
	premio = premio / 10 * 10
	if puesto == 1 and corredores() > 1 and modo == "carrera":
		Partida.victorias += 1
	Partida.ganar(premio, "Premio", int(premio / 25.0) + 5)
	terminada.emit({"puesto": puesto, "de": corredores(), "tiempo": tiempo, "premio": premio, "record": record, "modo": modo, "puntos": int(puntos_derrape), "nombre": definicion.get("nombre", "Carrera"), "id": definicion.get("id", "")})

static func hora(t: float) -> String:
	return "%d:%05.2f" % [int(t / 60.0), fmod(t, 60.0)]
