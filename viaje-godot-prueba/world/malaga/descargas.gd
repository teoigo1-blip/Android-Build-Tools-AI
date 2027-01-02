class_name Descargas
extends Node
# Descarga de zonas en segundo plano, con comprobación de integridad antes de activarlas.
signal progreso(id: String, parte: float)
signal terminada(id: String, error: String)
const ORIGEN := "https://github.com/teoigo1-blip/Android-Build-Tools-AI/releases/download/malaga-datos-12/"

var almacen: Almacen
var activa := ""
var _http: HTTPRequest
var _total := 1
var _hilo := -1
var _ok := false

func pedir(id: String) -> void:
	if activa != "":
		return
	var z := almacen.ficha(id)
	if z.is_empty():
		return
	activa = id
	_total = int(z["bytes"])
	_http = HTTPRequest.new()
	_http.use_threads = true
	_http.download_chunk_size = 1 << 17
	_http.download_file = Almacen.ruta(id) + ".parte"
	_http.max_redirects = 8
	add_child(_http)
	_http.request_completed.connect(_al_acabar)
	var e := _http.request(ORIGEN + z["archivo"])
	if e != OK:
		_cerrar("No se ha podido iniciar la descarga")

func cancelar() -> void:
	if activa != "" and _http:
		_http.cancel_request()
		_cerrar("Descarga cancelada")

func _process(_dt: float) -> void:
	if activa == "":
		return
	if _hilo >= 0:
		if WorkerThreadPool.is_task_completed(_hilo):
			WorkerThreadPool.wait_for_task_completion(_hilo)
			_hilo = -1
			_cerrar("" if _ok else "La descarga llegó dañada; vuelve a intentarlo")
	elif _http:
		progreso.emit(activa, clampf(float(_http.get_downloaded_bytes()) / _total, 0, 1))

func _al_acabar(res: int, codigo: int, _c: PackedStringArray, _b: PackedByteArray) -> void:
	if res != HTTPRequest.RESULT_SUCCESS or codigo != 200:
		_cerrar("Sin conexión o servidor no disponible (%d)" % (codigo if codigo else res))
		return
	_hilo = WorkerThreadPool.add_task(_comprobar.bind(activa, almacen.ficha(activa)["sha256"]))

func _comprobar(id: String, sha: String) -> void:
	var p := Almacen.ruta(id) + ".parte"
	_ok = FileAccess.get_sha256(p) == sha
	if _ok:
		DirAccess.remove_absolute(Almacen.ruta(id))
		_ok = DirAccess.rename_absolute(p, Almacen.ruta(id)) == OK and almacen.instalar(id)
	else:
		DirAccess.remove_absolute(p)

func _cerrar(error: String) -> void:
	var id := activa
	activa = ""
	if _http:
		_http.queue_free()
		_http = null
	if error != "":
		DirAccess.remove_absolute(Almacen.ruta(id) + ".parte")
	terminada.emit(id, error)
