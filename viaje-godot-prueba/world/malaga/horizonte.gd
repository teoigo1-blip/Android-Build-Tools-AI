class_name Horizonte
extends MeshInstance3D
# Relieve lejano de toda la provincia (un punto cada 200 m, ~1 MB): sierras y mar en el horizonte con una sola malla.
const PASO := 400.0
const N := 72                    # puntos por lado: 28 km
const REHACER := 2000.0

var _i0 := 0
var _j0 := 0
var _an := 0
var _al := 0
var _h := PackedByteArray()
var _centro := Vector3.INF
var _hilo := -1
var _arr := []
var _nuevo := Vector3.ZERO
var _origen := Vector3.ZERO      # posición absoluta de la malla

func preparar() -> void:
	var b := FileAccess.get_file_as_bytes("res://datos/zonas/horizonte.bin")
	_i0 = b.decode_s32(0)
	_j0 = b.decode_s32(4)
	_an = b.decode_s32(8)
	_al = b.decode_s32(12)
	_h = b.slice(16).decompress(_an * _al * 2, FileAccess.COMPRESSION_DEFLATE)
	material_override = Materiales.crear("horizonte")
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF

func _cota(x: float, z: float) -> float:
	var i := roundi(x / 200.0) - _i0
	var j := roundi(z / 200.0) - _j0
	if i < 0 or j < 0 or i >= _an or j >= _al:
		return 0.0
	return _h.decode_s16((j * _an + i) * 2)

func seguir(p: Vector3, origen: Vector3) -> void:
	position = _origen - origen
	if _hilo >= 0:
		if WorkerThreadPool.is_task_completed(_hilo):
			WorkerThreadPool.wait_for_task_completion(_hilo)
			_hilo = -1
			var m := ArrayMesh.new()
			m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, _arr)
			mesh = m
			_origen = _nuevo
			position = _origen - origen
	elif _centro == Vector3.INF or Vector2(p.x - _centro.x, p.z - _centro.z).length() > REHACER:
		_centro = Vector3(roundf(p.x / PASO) * PASO, 0, roundf(p.z / PASO) * PASO)
		_nuevo = _centro
		_hilo = WorkerThreadPool.add_task(_hacer.bind(_centro))

func _hacer(c: Vector3) -> void:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var ix := PackedInt32Array()
	for j in N:
		for i in N:
			var x := (i - N / 2) * PASO
			var z := (j - N / 2) * PASO
			var y := _cota(c.x + x, c.z + z)
			# hundido cerca para no asomar por encima del terreno detallado
			v.push_back(Vector3(x, y - 6.0 - 26.0 * clampf(1.0 - Vector2(x, z).length() / 3600.0, 0, 1), z))
			n.push_back(Vector3(_cota(c.x + x - 200, c.z + z) - _cota(c.x + x + 200, c.z + z), 400.0, _cota(c.x + x, c.z + z - 200) - _cota(c.x + x, c.z + z + 200)).normalized())
			if i < N - 1 and j < N - 1:
				var k := j * N + i
				ix.append_array([k, k + 1, k + N + 1, k, k + N + 1, k + N])
	_arr = []
	_arr.resize(Mesh.ARRAY_MAX)
	_arr[Mesh.ARRAY_VERTEX] = v
	_arr[Mesh.ARRAY_NORMAL] = n
	_arr[Mesh.ARRAY_INDEX] = ix

func _exit_tree() -> void:
	if _hilo >= 0:
		WorkerThreadPool.wait_for_task_completion(_hilo)
