class_name Tema
# Piezas comunes de la interfaz.
const AMBAR := Color(1.0, 0.72, 0.25)
const CIAN := Color(0.35, 0.85, 1.0)
const FONDO := Color(0.02, 0.025, 0.05, 0.90)

static func caja(f: Color, borde := Color(1, 1, 1, 0.14), r := 12, margen := 14) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = f
	s.border_color = borde
	s.set_border_width_all(1)
	s.set_corner_radius_all(r)
	s.set_content_margin_all(margen)
	return s

static func panel(padre: Node, f := FONDO) -> PanelContainer:
	var p := PanelContainer.new()
	p.add_theme_stylebox_override("panel", caja(f))
	padre.add_child(p)
	return p

static func boton(padre: Node, t: String, f: Callable, ancho := 150.0, alto := 48.0, resalta := false) -> Button:
	var b := Button.new()
	b.text = t
	b.custom_minimum_size = Vector2(ancho, alto)
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 18)
	var c := AMBAR if resalta else Color(1, 1, 1)
	for e in [["normal", Color(c.r, c.g, c.b, 0.20 if resalta else 0.07)], ["hover", Color(c.r, c.g, c.b, 0.26 if resalta else 0.11)], ["pressed", Color(c.r, c.g, c.b, 0.42)], ["disabled", Color(1, 1, 1, 0.025)]]:
		b.add_theme_stylebox_override(e[0], caja(e[1], Color(c.r, c.g, c.b, 0.55 if resalta else 0.16), 10, 8))
	b.add_theme_stylebox_override("focus", caja(Color(0, 0, 0, 0), CIAN, 10, 8))
	b.add_theme_color_override("font_color", AMBAR.lightened(0.25) if resalta else Color(1, 1, 1, 0.92))
	b.pressed.connect(f)
	padre.add_child(b)
	return b

static func texto(padre: Node, t: String, tam := 17, col := Color(1, 1, 1, 0.92), ajusta := false) -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_size_override("font_size", tam)
	l.add_theme_color_override("font_color", col)
	if ajusta:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	padre.add_child(l)
	return l

static func fila(padre: Node, sep := 8) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", sep)
	padre.add_child(h)
	return h

static func columna(padre: Node, sep := 8, crece := false) -> VBoxContainer:
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", sep)
	if crece:
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	padre.add_child(v)
	return v

static func desliza(padre: Node) -> VBoxContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	padre.add_child(s)
	return columna(s, 6, true)

static func hueco(padre: Node) -> void:
	var c := Control.new()
	c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	padre.add_child(c)
