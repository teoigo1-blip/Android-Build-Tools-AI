shader_type spatial;
render_mode specular_disabled;
#include "res://rendering/comun.gdshaderinc"
// Acera, bordillo, hormigón y terreno. COLOR.a = 1 usa la máscara de la celda (césped, arena, agua).
uniform sampler2D celda : filter_linear, repeat_disable;
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
uniform sampler2D entorno : source_color, filter_linear_mipmap, repeat_enable;
varying vec3 loc;
void vertex() { loc = VERTEX; }
void fragment() {
	vec4 m = texture(celda, (0.5 + loc.xz * 0.635) / 128.0);
	float g = texture(ruido, loc.xz * 0.06).r;
	vec3 c = COLOR.rgb * (0.72 + 0.56 * g);
	vec3 brillo = vec3(0.0);
	if (COLOR.a > 0.5) {
		c = mix(c, vec3(0.10, 0.20, 0.07) * (0.5 + g), m.g);
		c = mix(c, vec3(0.42, 0.34, 0.23) * (0.75 + 0.4 * g), m.b);
		if (m.a > 0.4) {
			vec2 o = vec2(texture(ruido, loc.xz * 0.05 + TIME * 0.012).r, texture(ruido, loc.zx * 0.045 - TIME * 0.01).r) - 0.5;
			vec3 n = normalize(vec3(o.x * 0.5, 1.0, o.y * 0.5));
			vec3 v = (INV_VIEW_MATRIX * vec4(-VIEW, 0.0)).xyz;
			c = mix(c, vec3(0.004, 0.012, 0.02), m.a);
			brillo = panorama(entorno, reflect(v, n), 2.0) * (0.12 + 0.6 * pow(1.0 - abs(dot(v, n)), 4.0)) * m.a;
		}
	} else if (NORMAL.y > -2.0) {
		// losetas
		vec2 l = abs(fract(loc.xz * 1.25) - 0.5);
		float lejos = clamp(1.0 + VERTEX.z / 28.0, 0.0, 1.0);
		c *= 1.0 - 0.22 * lejos * step(0.47, max(l.x, l.y));
	}
	ALBEDO = c;
	ROUGHNESS = 1.0;
	EMISSION = c * SODIO * m.r * 3.4 * clamp(1.0 - loc.y / 11.0, 0.0, 1.0) + brillo;
}
