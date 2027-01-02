class_name Semaforos
extends Node3D
# Semáforos reales (OpenStreetMap). El estado sale del reloj y de cuándo se abre cada uno: los de una misma calle van
# coordinados (herramientas/geo/ondas.py), con 22 s de verde en la calle principal y 12 s en la que la corta. El tráfico los respeta.
const CICLO := 40.0
const VERDE := [22.0, 12.0]
const ALCANCE := 240.0
var mundo: GestorCeldas
var reloj := 0.0
var activos := true
var _todos: Array = []
var _cuadros := {}
var _cerca: Array = []
var _t := 0.0
var _mm := MultiMeshInstance3D.new()
var _mat: ShaderMaterial

func preparar(m: GestorCeldas, lista: Array) -> void:
	mundo = m
	_todos = lista
	for k in lista.size():
		var c := Vector2i(floori(lista[k][0] / 200.0), floori(lista[k][1] / 200.0))
		if not _cuadros.has(c):
			_cuadros[c] = []
		_cuadros[c].append(k)
	_mat = Materiales.crear("semaforo")
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	mm.mesh = Materiales.malla_de("res://assets/3d/semaforo.glb")
	mm.instance_count = 160
	mm.visible_instance_count = 0
	_mm.multimesh = mm
	_mm.material_override = _mat
	_mm.custom_aabb = AABB(Vector3(-600, -300, -600), Vector3(1200, 900, 1200))
	_mm.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(_mm)
	Eventos.origen_movido.connect(func(_d): _t = 0.0)

# 0 verde, 1 ámbar, 2 rojo
func estado(q: Array) -> int:
	var t := fposmod(reloj - abre(q), CICLO) - VERDE[int(q[5])]
	return 0 if t < 0.0 else 1 if t < 2.0 else 2

static func abre(q: Array) -> float:
	return q[9] if q.size() > 9 else fposmod(q[5] * 25.5 - q[6] * 3.7, CICLO)

func _process(dt: float) -> void:
	reloj += dt
	_mat.set_shader_parameter("reloj", reloj)
	_t -= dt
	if _t > 0.0 or mundo == null:
		return
	_t = 0.8
	visible = activos
	_cerca = []
	var c := get_viewport().get_camera_3d()
	if c == null or not activos:
		return
	var p := mundo.a_absoluta(c.global_position)
	_mm.position = c.global_position
	var n := 0
	for x in range(floori((p.x - ALCANCE) / 200.0), floori((p.x + ALCANCE) / 200.0) + 1):
		for z in range(floori((p.z - ALCANCE) / 200.0), floori((p.z + ALCANCE) / 200.0) + 1):
			for k in _cuadros.get(Vector2i(x, z), []):
				var q: Array = _todos[k]
				_cerca.append(q)
				var dir := Vector3(q[2], 0, q[3])
				var der := Vector3(-dir.z, 0, dir.x)
				for lado in ([1.0, -1.0] if q[4] > 5.5 else [1.0]):
					var w: Vector3 = Vector3(q[0], 0, q[1]) + der * lado * (q[4] + 0.75)
					var y := mundo.altura(w)
					if is_nan(y) or n >= 160:
						continue
					if q.size() > 8 and absf(q[8] - y) > 1.2:
						y = q[8]
					w.y = y + 0.05
					# la cara de las luces (+Z del modelo) mira hacia quien llega
					_mm.multimesh.set_instance_transform(n, Transform3D(Basis(Vector3.UP, atan2(-dir.x, -dir.z)), mundo.a_local(w) - _mm.position))
					_mm.multimesh.set_instance_custom_data(n, Color(VERDE[int(q[5])], abre(q), 0, 0))
					_mm.multimesh.set_instance_color(n, Color.WHITE)
					n += 1
	_mm.multimesh.visible_instance_count = n
	_mm.reset_physics_interpolation()

# Hay algún semáforo a menos de `r` metros de un punto.
func hay_cerca(p: Vector3, r: float) -> bool:
	return activos and _cerca.any(func(q): return Vector2(q[0] - p.x, q[1] - p.z).length() < r)

# Metros hasta la línea de parada de un semáforo en rojo o ámbar; 60 si no hay.
func rojo_delante(p: Vector3, f: Vector3) -> float:
	var mejor := 60.0
	if not activos:
		return mejor
	for q in _cerca:
		var d := Vector2(q[0] - p.x, q[1] - p.z)
		# el de la calle de arriba no manda en la que pasa por debajo
		if d.length_squared() > 2500.0 or q.size() > 8 and absf(q[8] - p.y) > 4.0 or q[2] * f.x + q[3] * f.z < 0.8:
			continue
		var l := d.x * f.x + d.y * f.z
		if l > 1.5 and l < mejor and absf(d.x * f.z - d.y * f.x) < q[4] + 1.5 and estado(q) > 0:
			mejor = l
	return mejor
