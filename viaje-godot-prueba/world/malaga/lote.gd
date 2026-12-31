class_name Lote
# Acumula triángulos en arrays compactos. Se usa desde hilos de carga: no toca el servidor de render.
var v := PackedVector3Array()
var n := PackedVector3Array()
var uv := PackedVector2Array()
var uv2 := PackedVector2Array()
var c := PackedColorArray()
var i := PackedInt32Array()

func cuadro(a: Vector3, b: Vector3, d: Vector3, e: Vector3, nor: Vector3, col: Color, ta := Vector2.ZERO, tb := Vector2.ZERO, td := Vector2.ZERO, te := Vector2.ZERO, t2 := Vector2.ZERO) -> void:
	var k := v.size()
	v.push_back(a); v.push_back(b); v.push_back(d); v.push_back(e)
	uv.push_back(ta); uv.push_back(tb); uv.push_back(td); uv.push_back(te)
	for q in 4:
		n.push_back(nor); c.push_back(col); uv2.push_back(t2)
	# en Godot la cara visible es la horaria vista desde la normal
	if (b - a).cross(d - a).dot(nor) > 0.0:
		i.push_back(k); i.push_back(k + 2); i.push_back(k + 1)
		i.push_back(k); i.push_back(k + 3); i.push_back(k + 2)
	else:
		i.push_back(k); i.push_back(k + 1); i.push_back(k + 2)
		i.push_back(k); i.push_back(k + 2); i.push_back(k + 3)

# Añade triángulos horizontales a partir de índices, siempre mirando hacia arriba.
func tapa(ind: Variant, base: int) -> void:
	for q in range(0, ind.size() - 2, 3):
		var a := base + int(ind[q])
		var b := base + int(ind[q + 1])
		var d := base + int(ind[q + 2])
		i.push_back(a)
		if (v[b] - v[a]).cross(v[d] - v[a]).y > 0.0:
			i.push_back(d); i.push_back(b)
		else:
			i.push_back(b); i.push_back(d)

func punto(p: Vector3, nor: Vector3, col: Color, t2 := Vector2.ZERO) -> void:
	v.push_back(p); n.push_back(nor); c.push_back(col); uv.push_back(Vector2.ZERO); uv2.push_back(t2)

func arrays() -> Array:
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = v
	a[Mesh.ARRAY_NORMAL] = n
	a[Mesh.ARRAY_TEX_UV] = uv
	a[Mesh.ARRAY_TEX_UV2] = uv2
	a[Mesh.ARRAY_COLOR] = c
	a[Mesh.ARRAY_INDEX] = i
	return a

func caras(hacia: PackedVector3Array) -> void:
	for q in i:
		hacia.push_back(v[q])
