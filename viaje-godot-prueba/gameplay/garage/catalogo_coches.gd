class_name CatalogoCoches
extends RefCounted
# Catálogo por JSON: res://assets/cars/catalogo.json más los coches importados en user://coches/catalogo.json.
const BASE := "res://assets/cars/catalogo.json"
const PROPIOS := "user://coches/catalogo.json"
const DEFECTO := {"stats": {"motor": 1.0, "vmax": 220, "agarre": 1.0, "derrape": 1.0, "peso": 1.0},
	"aspecto": {"pintura": "#c9ccd2", "acabado": "metalizado", "llantas": "#9095a0", "aleron": "", "vinilo": 0, "vinilo_color": "#101014", "neon": "#19a8ff",
		"vinilo_color2": "", "faros": "", "pinzas": "", "lunas": "", "altura": 0, "escape": 0, "matricula": ""}}

var fichas: Array = []
var importados: Array = []

func cargar() -> void:
	fichas = _leer(BASE)
	importados = _leer(PROPIOS)
	fichas.append_array(importados)

static func _leer(ruta: String) -> Array:
	if not FileAccess.file_exists(ruta):
		return []
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(ruta))
	var sal := []
	if d is Dictionary and d.get("coches") is Array:
		for f in d["coches"]:
			var v := validar(f)
			if not v.is_empty():
				sal.append(v)
	return sal

# Completa lo que falte y acota los valores: una ficha mal escrita no puede romper el juego.
static func validar(f: Variant) -> Dictionary:
	if not (f is Dictionary and f.get("id") is String and f.get("modelo") is String):
		return {}
	var r: Dictionary = (f as Dictionary).duplicate(true)
	r["nombre"] = str(r.get("nombre", r["id"])).left(28)
	r["arquetipo"] = str(r.get("arquetipo", "otros"))
	for g in DEFECTO:
		var v: Dictionary = DEFECTO[g].duplicate()
		if r.get(g) is Dictionary:
			for k in v:
				var x: Variant = r[g].get(k)
				if x != null and (typeof(x) == typeof(v[k]) or (x is float and v[k] is int) or (x is int and v[k] is float)):
					v[k] = x
		r[g] = v
	var s: Dictionary = r["stats"]
	for k in ["motor", "agarre", "derrape", "peso"]:
		s[k] = clampf(s[k], 0.5, 1.8)
	s["vmax"] = clampf(s["vmax"], 120, 300)
	var a: Dictionary = r["aspecto"]
	for k in ["pintura", "llantas", "vinilo_color"]:
		if not Color.html_is_valid(a[k]):
			a[k] = DEFECTO["aspecto"][k]
	for k in ["neon", "vinilo_color2", "faros", "pinzas"]:
		if a[k] != "" and not Color.html_is_valid(a[k]):
			a[k] = ""
	a["vinilo"] = clampi(int(a["vinilo"]), 0, 9)
	a["altura"] = clampi(int(a["altura"]), 0, 3)
	a["escape"] = clampi(int(a["escape"]), 0, 3)
	a["matricula"] = matricula_limpia(a["matricula"])
	if r.has("escala"):
		var e: Variant = r["escala"]
		if not (e is Array and e.size() == 3 and e.all(func(q): return (q is float or q is int) and q > 0.2 and q < 5.0)):
			r.erase("escala")
	return r

# Mayúsculas, números y espacios; ocho como mucho.
static func matricula_limpia(t: String) -> String:
	var r := ""
	for c in t.to_upper():
		if "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789 -".contains(c):
			r += c
	return r.strip_edges().left(8)

func indice(id: String) -> int:
	for k in fichas.size():
		if fichas[k]["id"] == id:
			return k
	return 0

# Copia un .glb del usuario y lo da de alta. Devuelve "" o el motivo del fallo.
func importar(ruta: String, nombre: String) -> String:
	var b := FileAccess.get_file_as_bytes(ruta)
	if b.size() < 20 or b.slice(0, 4).get_string_from_ascii() != "glTF":
		return "Ese archivo no es un .glb válido"
	if b.size() > 60 * 1024 * 1024:
		return "El modelo pasa de 60 MB"
	DirAccess.make_dir_recursive_absolute("user://coches")
	var id := "mio_%d" % (int(Time.get_unix_time_from_system()) % 100000000)
	var destino := "user://coches/%s.glb" % id
	var f := FileAccess.open(destino, FileAccess.WRITE)
	if f == null:
		return "No se ha podido guardar"
	f.store_buffer(b)
	f.close()
	var ficha := validar({"id": id, "nombre": nombre, "arquetipo": "importado", "modelo": destino})
	var p := FabricaCoches.montar(ficha)
	if p.is_empty():
		DirAccess.remove_absolute(destino)
		return "No se ha podido leer el modelo"
	p["raiz"].free()
	importados.append(ficha)
	fichas.append(ficha)
	guardar()
	return ""

func borrar(id: String) -> void:
	for l in [importados, fichas]:
		for k in range(l.size() - 1, -1, -1):
			if l[k]["id"] == id and l[k]["arquetipo"] == "importado":
				l.remove_at(k)
	DirAccess.remove_absolute("user://coches/%s.glb" % id)
	guardar()

func guardar() -> void:
	var f := FileAccess.open(PROPIOS, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({"version": 1, "coches": importados}, " "))
