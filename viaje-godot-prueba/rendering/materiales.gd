class_name Materiales
# Fábrica de materiales y texturas compartidas.
static var _cache := {}

static func tex(n: String) -> Texture2D:
	return load("res://rendering/texturas/%s.png" % n)

static func capas_fachada() -> Texture2DArray:
	if not _cache.has("capas"):
		var im := tex("fachadas").get_image()
		if im.is_compressed():
			im.decompress()
		im.clear_mipmaps()
		im.convert(Image.FORMAT_RGBA8)
		var l: Array[Image] = []
		for i in im.get_height() / 256:
			var r := im.get_region(Rect2i(0, i * 256, 256, 256))
			r.generate_mipmaps()
			l.append(r)
		var t := Texture2DArray.new()
		t.create_from_images(l)
		_cache["capas"] = t
	return _cache["capas"]

static func cubo() -> Cubemap:
	if not _cache.has("cubo"):
		var im := tex("cubo").get_image()
		if im.is_compressed():
			im.decompress()
		im.clear_mipmaps()
		im.convert(Image.FORMAT_RGBA8)
		var l: Array[Image] = []
		for i in 6:
			var r := im.get_region(Rect2i(0, i * 256, 256, 256))
			r.generate_mipmaps()
			l.append(r)
		var c := Cubemap.new()
		c.create_from_images(l)
		_cache["cubo"] = c
	return _cache["cubo"]

static func crear(shader: String, datos := {}) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = load("res://rendering/%s.gdshader" % shader)
	for k in datos:
		m.set_shader_parameter(k, datos[k])
	return m

static func de_celda(celda: Texture2D) -> Array:
	var d := {"celda": celda, "ruido": tex("ruido"), "cubo": cubo()}
	var f := d.duplicate()
	f["capas"] = capas_fachada()
	f["rotulos"] = tex("rotulos")
	var a := d.duplicate()
	a["pinturas"] = tex("marcas")
	return [crear("suelo", d), crear("asfalto", a), crear("fachada", f)]

static func props() -> ShaderMaterial:
	return crear("props")

static func halo() -> ShaderMaterial:
	return crear("halo")

static func estela() -> ShaderMaterial:
	return crear("estela", {"ruido": tex("ruido")})

static func malla_de(ruta: String) -> Mesh:
	var r: Node = load(ruta).instantiate()
	var m: Mesh = (r.find_children("*", "MeshInstance3D", true, false)[0] as MeshInstance3D).mesh
	r.free()
	return m

# Mancha radial suave para sombras, neón y charcos de luz.
static func radial(centro: float, medio: float) -> GradientTexture2D:
	var g := Gradient.new()
	g.colors = [Color(1, 1, 1, centro), Color(1, 1, 1, medio), Color(1, 1, 1, 0)]
	g.offsets = [0.0, 0.5, 1.0]
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(1.0, 0.5)
	t.width = 128
	t.height = 128
	return t

static func mancha(color: Color, textura: Texture2D, sumar: bool) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD if sumar else BaseMaterial3D.BLEND_MODE_MIX
	m.albedo_color = color
	m.albedo_texture = textura
	m.disable_fog = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m
