class_name PruebaFps
extends CanvasLayer
# Recorrido fijo de 60 s que mide el tiempo real de cada fotograma en el teléfono.
const DURA := 60.0
var _t := 0.0
var _ms := PackedFloat32Array()
var _dib := 0
var _tri := 0
var _n := 0
var activa := false
var resultado := {}
signal acabada

func empezar() -> void:
	layer = 6
	_t = 0.0
	_ms.clear()
	_dib = 0
	_tri = 0
	_n = 0
	activa = true
	for h in get_children():
		h.queue_free()

func _process(dt: float) -> void:
	if not activa:
		return
	_t += dt
	if _t > 2.0:                 # descarta el arranque
		_ms.push_back(dt * 1000.0)
		_dib = maxi(_dib, RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME))
		_tri = maxi(_tri, RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME))
	if _t > DURA:
		activa = false
		resultado = calcular(_ms, _dib, _tri)
		_mostrar()
		acabada.emit()

static func calcular(ms: PackedFloat32Array, dib: int, tri: int) -> Dictionary:
	var o := ms.duplicate()
	o.sort()
	var suma := 0.0
	var lentos := 0
	for q in o:
		suma += q
		if q > 1000.0 / 50.0:
			lentos += 1
	var cola := maxi(1, o.size() / 100)
	var peor := 0.0
	for q in cola:
		peor += o[o.size() - 1 - q]
	return {"fps_media": 1000.0 * o.size() / suma, "fps_1_por_ciento": 1000.0 * cola / peor, "peor_ms": o[o.size() - 1],
		"bajo_50_por_ciento": 100.0 * lentos / o.size(), "dibujos_max": dib, "triangulos_max": tri}

func _mostrar() -> void:
	var p := PanelContainer.new()
	p.set_anchors_and_offsets_preset(Control.PRESET_CENTER)
	p.grow_horizontal = Control.GROW_DIRECTION_BOTH
	p.grow_vertical = Control.GROW_DIRECTION_BOTH
	var l := Label.new()
	var r := resultado
	var ok: bool = r["fps_media"] >= 50.0 and r["fps_1_por_ciento"] >= 30.0
	l.text = "PRUEBA DE FPS · %s\n\nMedia: %.1f fps\n1 %% peor: %.1f fps\nFotograma más lento: %.0f ms\nPor debajo de 50 fps: %.1f %%\nDibujos: %d   Triángulos: %d mil\n%s\n\n%s\nToca para cerrar" % [
		ProjectSettings.get_setting("application/config/version", ""), r["fps_media"], r["fps_1_por_ciento"], r["peor_ms"], r["bajo_50_por_ciento"], r["dibujos_max"], r["triangulos_max"] / 1000,
		"%s · resolución 3D %dp" % [RenderingServer.get_video_adapter_name(), int(get_window().size.y * get_viewport().scaling_3d_scale)], "CUMPLE el objetivo de 50-60" if ok else "NO CUMPLE el objetivo de 50-60"]
	l.add_theme_font_size_override("font_size", 20)
	p.add_child(l)
	add_child(p)

func _input(e: InputEvent) -> void:
	if not activa and get_child_count() > 0 and e is InputEventScreenTouch and e.pressed:
		for h in get_children():
			h.queue_free()
