class_name Red
extends Node
# Partida en red local, sin internet: uno crea y los demás lo encuentran en la misma wifi. Cada móvil simula su propio coche.
signal cambio                    # lista de jugadores o búsqueda
signal aviso(t: String)
signal carrera_pedida(def: Dictionary, op: Dictionary)
signal abandono_pedido

const PUERTO := 29777
const PUERTO_BUSCA := 29778
const VERSION := "MLG1"
const MAX := 6

class Remoto extends CocheArcade:
	var visual := CocheVisual.new()
	var apodo := ""
	var meta_p := Vector3.INF    # última posición absoluta recibida
	var meta_v := Vector3.ZERO
	var meta_r := 0.0
	var edad := 0.0
	var etiqueta := Label3D.new()

var coche: CocheArcade
var mundo: GestorCeldas
var catalogo: CatalogoCoches
var carrera: Carrera
var mi_ficha: Callable           # devuelve [id del coche, aspecto]
var buscando := false
var halladas := {}
var estado := ""
var jugadores := {}              # id -> Remoto
var _udp := PacketPeerUDP.new()
var _t := 0.0
var _t_busca := 0.0
var _listos := {}
var _espera_listos := 0.0

func preparar(c: CocheArcade, m: GestorCeldas, cat: CatalogoCoches, ca: Carrera) -> void:
	coche = c
	mundo = m
	catalogo = cat
	carrera = ca
	process_mode = Node.PROCESS_MODE_ALWAYS
	multiplayer.peer_connected.connect(func(_id): _hola.rpc(Partida.nombre, mi_ficha.call()[0], mi_ficha.call()[1]))
	multiplayer.peer_disconnected.connect(_se_va)
	multiplayer.connected_to_server.connect(func(): estado = ""; cambio.emit(); aviso.emit("Conectado"))
	multiplayer.connection_failed.connect(func(): salir(); estado = "No se ha podido conectar"; cambio.emit())
	multiplayer.server_disconnected.connect(func(): salir(); estado = "La partida se ha cerrado"; aviso.emit(estado); cambio.emit())
	Eventos.origen_movido.connect(func(d):
		for id in jugadores:
			jugadores[id].position += d
			jugadores[id].reset_physics_interpolation())

func activa() -> bool:
	return multiplayer.multiplayer_peer is ENetMultiplayerPeer

func soy_anfitrion() -> bool:
	return activa() and multiplayer.is_server()

func nombres() -> Array:
	return [Partida.nombre + " (tú)"] + jugadores.values().map(func(r): return r.apodo)

static func locales() -> Array:
	var r := []
	for ip in IP.get_local_addresses():
		var q: PackedStringArray = ip.split(".")
		if q.size() == 4 and (ip.begins_with("192.168.") or ip.begins_with("10.") or (q[0] == "172" and int(q[1]) >= 16 and int(q[1]) < 32)):
			r.append(ip)
	return r

func mi_ip() -> String:
	var l := locales()
	l.sort_custom(func(a, b): return a.begins_with("192.168.") and not b.begins_with("192.168."))
	return l[0] if not l.is_empty() else "sin wifi"

func crear() -> bool:
	salir()
	var p := ENetMultiplayerPeer.new()
	if p.create_server(PUERTO, MAX - 1) != OK:
		estado = "No se ha podido crear la partida"
		return false
	multiplayer.multiplayer_peer = p
	_udp.close()
	_udp.bind(PUERTO_BUSCA)
	estado = ""
	return true

func unirse(ip: String) -> void:
	salir()
	var p := ENetMultiplayerPeer.new()
	if p.create_client(ip, PUERTO) != OK:
		estado = "Esa dirección no vale"
		return
	multiplayer.multiplayer_peer = p
	estado = "Conectando con %s…" % ip

func salir() -> void:
	for id in jugadores.keys():
		_se_va(id)
	if activa():
		multiplayer.multiplayer_peer.close()
	multiplayer.multiplayer_peer = null
	_udp.close()
	buscando = false
	_listos = {}

func buscar() -> void:
	halladas = {}
	estado = ""
	_udp.close()
	_udp.bind(0)
	_udp.set_broadcast_enabled(true)
	buscando = true
	_t_busca = 3.0
	var b := (VERSION + "?").to_utf8_buffer()
	# difusión y, por si el router la bloquea, una pregunta directa a cada dirección de la red
	_udp.set_dest_address("255.255.255.255", PUERTO_BUSCA)
	_udp.put_packet(b)
	for ip in locales() + ["127.0.0.1"]:
		var base: String = ip.get_slice(".", 0) + "." + ip.get_slice(".", 1) + "." + ip.get_slice(".", 2) + "."
		for k in (range(1, 255) if ip != "127.0.0.1" else [1]):
			_udp.set_dest_address(base + str(k), PUERTO_BUSCA)
			_udp.put_packet(b)

func _process(dt: float) -> void:
	while _udp.is_bound() and _udp.get_available_packet_count() > 0:
		var t := _udp.get_packet().get_string_from_utf8()
		var ip := _udp.get_packet_ip()
		if t == VERSION + "?" and soy_anfitrion():
			_udp.set_dest_address(ip, _udp.get_packet_port())
			_udp.put_packet((VERSION + "!" + Partida.nombre).to_utf8_buffer())
		elif t.begins_with(VERSION + "!") and buscando and not halladas.has(ip) and not (ip == "127.0.0.1" and not locales().is_empty() and halladas.size() > 0):
			halladas[ip] = t.substr(VERSION.length() + 1).left(16)
			cambio.emit()
	if buscando:
		_t_busca -= dt
		if _t_busca <= 0.0:
			buscando = false
			if halladas.is_empty():
				estado = "No se ha encontrado ninguna partida en esta wifi"
			cambio.emit()

func _physics_process(dt: float) -> void:
	if not activa() or multiplayer.multiplayer_peer.get_connection_status() != MultiplayerPeer.CONNECTION_CONNECTED:
		return
	_t -= dt
	if _t <= 0.0:
		_t = 0.05
		_estado.rpc(mundo.a_absoluta(coche.global_position), coche.v, coche.rumbo, coche.giro_suave, (1 if coche.con_nitro else 0) | (2 if coche.in_freno > 0.1 else 0) | (4 if coche.derrapando else 0), carrera.s if carrera.corriendo() else -1.0)
	for id in jugadores:
		var r: Remoto = jugadores[id]
		if r.meta_p == Vector3.INF:
			continue
		r.edad += dt
		var q := r.meta_p + r.meta_v * minf(r.edad, 0.4)
		var p := mundo.a_absoluta(r.global_position)
		r.visible = true
		if p.distance_to(q) > 12.0:
			r.global_position = mundo.a_local(q)
			r.rumbo = r.meta_r
			r.reset_physics_interpolation()
		else:
			r.global_position = mundo.a_local(p.lerp(q, 1.0 - exp(-12.0 * dt)))
			r.rumbo = lerp_angle(r.rumbo, r.meta_r, 1.0 - exp(-12.0 * dt))
		r.rotation = Vector3(0, r.rumbo, 0)
		r.v = r.meta_v
		r.vel = r.meta_v.dot(r.frente())
	if soy_anfitrion() and _espera_listos > 0.0:
		_espera_listos -= dt
		if _listos.size() >= jugadores.size() + 1 or _espera_listos <= 0.0:
			_espera_listos = 0.0
			_ya.rpc()

func anunciar() -> void:         # al cambiar de coche o de aspecto
	if activa() and not jugadores.is_empty():
		_hola.rpc(Partida.nombre, mi_ficha.call()[0], mi_ficha.call()[1])

func _se_va(id: int) -> void:
	if jugadores.has(id):
		aviso.emit(jugadores[id].apodo + " se ha ido")
		jugadores[id].queue_free()
		jugadores.erase(id)
	carrera.remotos.erase(id)
	_listos.erase(id)
	cambio.emit()

# El anfitrión lanza la carrera para todos.
func lanzar(def: Dictionary, op: Dictionary) -> void:
	_listos = {}
	_espera_listos = 14.0
	var ids := [1] + jugadores.keys()
	for k in ids.size():
		var o := op.duplicate()
		o["rivales"] = 0
		o["puesto"] = k
		if ids[k] == 1:
			_correr(def, o)
		else:
			_correr.rpc_id(ids[k], def, o)

func listo() -> void:
	if soy_anfitrion():
		_listos[1] = true
	elif activa():
		_listo.rpc_id(1)

func he_acabado(t: float) -> void:
	if activa():
		_fin.rpc(t)

@rpc("any_peer", "call_remote", "reliable")
func _hola(nombre: String, id_coche: String, aspecto: Dictionary) -> void:
	var id := multiplayer.get_remote_sender_id()
	var f: Dictionary = catalogo.fichas[catalogo.indice(id_coche)].duplicate(true)
	# lo que llega por la red se valida igual que un archivo
	f["aspecto"] = CatalogoCoches.validar({"id": "x", "modelo": "x", "aspecto": aspecto})["aspecto"]
	if not Garaje.ALERONES.has(f["aspecto"]["aleron"]):
		f["aspecto"]["aleron"] = ""
	var r: Remoto = jugadores.get(id)
	if r == null:
		if jugadores.size() >= MAX - 1:
			return
		r = Remoto.new()
		r.propio = false
		add_child(r)
		r.set_physics_process(false)
		r.collision_layer = 8
		r.collision_mask = 0
		r.visual.propio = false
		r.add_child(r.visual)
		r.visual.preparar(r, mundo)
		r.visual.motor = Sonido.motor_lejano(r, f["arquetipo"])
		r.etiqueta.font_size = 90
		r.etiqueta.pixel_size = 0.006
		r.etiqueta.outline_size = 24
		r.etiqueta.billboard = BaseMaterial3D.BILLBOARD_ENABLED
		r.etiqueta.position.y = 2.3
		r.add_child(r.etiqueta)
		r.visible = false
		jugadores[id] = r
		aviso.emit(nombre.left(16) + " se ha unido")
	r.apodo = nombre.left(16)
	r.etiqueta.text = r.apodo
	r.visual.poner(f)
	r.visual.aplicar(f["aspecto"])
	cambio.emit()

@rpc("any_peer", "call_remote", "unreliable_ordered", 1)
func _estado(p: Vector3, v: Vector3, rumbo: float, giro: float, marcas: int, s: float) -> void:
	var id := multiplayer.get_remote_sender_id()
	var r: Remoto = jugadores.get(id)
	if r == null or not p.is_finite() or not v.is_finite() or not is_finite(rumbo) or not is_finite(giro) or not is_finite(s):
		return
	r.meta_p = p
	r.meta_v = v.limit_length(120.0)
	r.meta_r = rumbo
	r.giro_suave = clampf(giro, -1, 1)
	r.con_nitro = marcas & 1
	r.in_freno = 1.0 if marcas & 2 else 0.0
	r.derrapando = marcas & 4
	r.edad = 0.0
	if carrera.activa() and s >= 0.0:
		var a: Dictionary = carrera.remotos.get(id, {"s": 0.0, "fin": -1.0, "nombre": r.apodo})
		a["s"] = s
		carrera.remotos[id] = a

@rpc("authority", "call_remote", "reliable")
func _correr(def: Dictionary, op: Dictionary) -> void:
	if not (def.get("puntos") is Array) or def["puntos"].size() < 2 or def["puntos"].size() > 20:
		return
	carrera_pedida.emit(def, op)

@rpc("any_peer", "call_remote", "reliable")
func _listo() -> void:
	_listos[multiplayer.get_remote_sender_id()] = true

@rpc("authority", "call_local", "reliable")
func _ya() -> void:
	carrera.arrancar()

@rpc("any_peer", "call_remote", "reliable")
func _fin(t: float) -> void:
	var id := multiplayer.get_remote_sender_id()
	if carrera.remotos.has(id) and is_finite(t):
		carrera.remotos[id]["fin"] = t
