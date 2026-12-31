shader_type spatial;
render_mode cull_disabled;
// Material sencillo con la luz de las farolas ya calculada.
uniform vec3 tono;
uniform float rugoso;
uniform sampler2D ruido : repeat_enable, filter_linear_mipmap;
uniform sampler2D mapa_luz : filter_linear, repeat_disable;
varying vec3 mundo;
float farola(){ return texture(mapa_luz, (mundo.xz - vec2(-640.0, -320.0)) / vec2(1280.0, 640.0)).r; }
void vertex() { mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	vec3 c = tono * (0.75 + 0.5 * texture(ruido, mundo.xz * 0.12 + mundo.y * 0.1).r);
	ALBEDO = c;
	ROUGHNESS = rugoso;
	EMISSION = c * vec3(1.0, 0.66, 0.36) * farola() * 2.2 * clamp(1.0 - mundo.y / 9.0, 0.0, 1.0);
}
