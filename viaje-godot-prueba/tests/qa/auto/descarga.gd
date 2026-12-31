extends Node
# Prueba manual de la descarga real de una zona. Uso: godot --headless --path . res://tests/qa/auto/descarga.tscn -- ronda [host puerto]
func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	var al := Almacen.new()
	al.preparar()
	if al.instaladas.has(a[0]):
		al.quitar(a[0])
	var d := Descargas.new()
	d.almacen = al
	add_child(d)
	var fin := [false]
	var pct := [0]
	d.progreso.connect(func(_i, p): pct[0] = maxi(pct[0], int(p * 100)))
	d.terminada.connect(func(id, e):
		print("terminada ", id, " error='", e, "' instalada=", al.instaladas.has(id), " progreso visto=", pct[0], "% archivo parcial=", FileAccess.file_exists(Almacen.ruta(id) + ".parte"))
		fin[0] = true)
	d.pedir(a[0])
	if a.size() > 2 and d._http:
		d._http.cancel_request()
		d._http.set_https_proxy(a[1], int(a[2]))
		d._http.request(Descargas.ORIGEN + al.ficha(a[0])["archivo"])
	while not fin[0]:
		await get_tree().process_frame
	get_tree().quit()
