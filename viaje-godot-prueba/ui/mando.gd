class_name Mando
extends Node
# Mando por Bluetooth o cable: atajos al conducir y manejo de los menús con la cruceta. Gas, freno y dirección los lee el HUD.
# Start menú · Y cámara · X entrar o aceptar pique · Select volver a la calle · B atrás en los menús
var principal: Node
var pantallas: Array = []         # por orden: la primera visible manda

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS

func _arriba() -> Node:
	for p in pantallas:
		if p.visible:
			return p
	return null

func _input(e: InputEvent) -> void:
	var eje: bool = e is InputEventJoypadMotion and absf(e.axis_value) > 0.6 and e.axis <= JOY_AXIS_LEFT_Y
	if not (e is InputEventJoypadButton and e.pressed) and not eje:
		return
	var p := _arriba()
	if p:
		_enfocar(p)
	if eje:
		return
	match (e as InputEventJoypadButton).button_index:
		JOY_BUTTON_START:
			if p == null:
				principal._al_pulsar("menú")
			elif p == pantallas[0]:
				p.cerrar()
		JOY_BUTTON_B:
			if p:
				_atras(p)
		JOY_BUTTON_A:
			if p == null:
				return
			var con := get_viewport().gui_get_focus_owner()
			if con is BaseButton and not (con as BaseButton).disabled and p.is_ancestor_of(con):
				if (con as BaseButton).toggle_mode:
					(con as BaseButton).button_pressed = not (con as BaseButton).button_pressed
				(con as BaseButton).pressed.emit()
		JOY_BUTTON_Y:
			if p == null:
				principal._al_pulsar("vista")
		JOY_BUTTON_X:
			if p == null and principal.hud.lugar != "":
				principal._al_pulsar("entrar")
		JOY_BUTTON_BACK:
			if p == null:
				principal._al_pulsar("volver")
		_:
			return
	get_viewport().set_input_as_handled()

# Con el dedo los botones no llevan foco (quedarían marcados); con mando sí.
func _enfocar(p: Node) -> void:
	var l := p.find_children("*", "Control", true, false).filter(func(b): return (b is BaseButton or b is Slider) and b.is_visible_in_tree())
	for b in l:
		b.focus_mode = Control.FOCUS_ALL
	var con := get_viewport().gui_get_focus_owner()
	if (con == null or not con.is_visible_in_tree() or not p.is_ancestor_of(con)) and not l.is_empty():
		var libres := l.filter(func(b): return not (b is BaseButton and b.disabled) and not b.has_meta("atras"))
		(libres[0] if not libres.is_empty() else l[0]).grab_focus()

func _atras(p: Node) -> void:
	if p == pantallas[0]:
		for b in p.find_children("*", "Button", true, false):
			if b.is_visible_in_tree() and b.text == "◀":
				b.pressed.emit()
				return
	p.cerrar()
