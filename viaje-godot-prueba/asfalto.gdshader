shader_type spatial;
render_mode cull_disabled;
// UV: x = metros desde el eje, y = metros recorridos. UV2: x = semiancho, y = carriles (negativo si es de doble sentido).
uniform sampler2D ruido : repeat_enable, filter_linear_mipmap;
uniform sampler2D mapa_luz : filter_linear, repeat_disable;
varying vec3 mundo;
float farola(){ return texture(mapa_luz, (mundo.xz - vec2(-640.0, -320.0)) / vec2(1280.0, 640.0)).r; }
void vertex() { mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	float grano = texture(ruido, mundo.xz * 0.35).r;
	float charco = smoothstep(0.5, 0.68, texture(ruido, mundo.xz * 0.018 + 0.3).r);
	vec3 base = vec3(0.028, 0.03, 0.036) * (0.7 + 0.7 * grano);
	float semi = UV2.x, n = abs(UV2.y);
	float linea = step(semi - 0.35, abs(UV.x)) * step(abs(UV.x), semi - 0.2);
	float carril = 2.0 * semi / n;
	float x = (UV.x + semi) / carril;
	float junta = step(abs(x - floor(x + 0.5)) * carril, 0.08) * step(0.5, floor(x + 0.5)) * step(floor(x + 0.5), n - 0.5);
	bool central = UV2.y < 0.0 && abs(x - n * 0.5) < 0.3;
	linea = max(linea, junta * (central ? 1.0 : step(fract(UV.y / 7.0), 0.45)));
	ALBEDO = mix(base, vec3(0.62, 0.62, 0.58), linea);
	ROUGHNESS = mix(mix(0.32, 0.03, charco), 0.5, linea);
	SPECULAR = 0.6;
	METALLIC = 0.25 * charco;
	EMISSION = (ALBEDO + 0.012) * vec3(1.0, 0.66, 0.36) * farola() * 2.6;
}
