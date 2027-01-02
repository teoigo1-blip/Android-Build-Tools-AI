shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Señales de tráfico: INSTANCE_CUSTOM.x = luz de farola, .y = ficha / 64 de senales.png. La lámina devuelve la luz de los faros.
uniform sampler2D fichas : source_color, filter_linear_mipmap, repeat_disable;
varying flat vec2 dat;
varying vec3 mun;
varying vec3 nor;
void vertex() {
	dat = INSTANCE_CUSTOM.xy;
	mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	vec3 n = FRONT_FACING ? nor : -nor;
	vec3 luz = ambiente_g(n, 1.5, mun) + SODIO * dat.x * 1.1;
	if (UV.x < -0.5) ALBEDO = vec3(0.17, 0.17, 0.18) * (luz + faros(mun, n));
	else {
		float f = floor(dat.y * 64.0 + 0.5);
		vec2 o = vec2(mod(f, 8.0), floor(f / 8.0));
		vec4 t = texture(fichas, (o + clamp(UV, 0.01, 0.99)) * vec2(0.125, 0.125));
		if (t.a < 0.5) discard;
		vec3 c = FRONT_FACING ? t.rgb : vec3(0.20, 0.20, 0.21);
		ALBEDO = c * (luz + (FRONT_FACING ? 0.16 + faros(mun, n) * 1.15 : faros(mun, n) * 0.5));
	}
}
