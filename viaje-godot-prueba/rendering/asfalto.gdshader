shader_type spatial;
#include "res://rendering/comun.gdshaderinc"
// Asfalto mojado con máscara de charcos. COLOR: r = marca vial, g = discontinua, b = doble. UV: x = -1..1, y = metros.
uniform sampler2D celda : filter_linear, repeat_disable;
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
uniform sampler2D entorno : source_color, filter_linear_mipmap, repeat_enable;
uniform float mojado = 1.0;
varying vec3 loc;
void vertex() { loc = VERTEX; }
void fragment() {
	float luz = texture(celda, (0.5 + loc.xz * 0.635) / 128.0).r;
	float grano = texture(ruido, loc.xz * 0.345).r;
	float grande = texture(ruido, loc.xz * 0.02).r;
	float charco = smoothstep(0.50, 0.60, grande + (grano - 0.5) * 0.10) * mojado;
	vec3 c = vec3(0.068, 0.070, 0.080) * (0.55 + 0.9 * grano) * (0.8 + 0.4 * grande);
	c *= mix(1.0, 0.45, charco);
	if (COLOR.r > 0.5) {
		float a = 1.0;
		if (COLOR.g > 0.5) a = step(fract(UV.y / 9.0), 0.42);
		if (COLOR.b > 0.5) a = step(0.32, abs(UV.x));
		a *= smoothstep(0.12, 0.42, grano + 0.12);
		if (a < 0.35) discard;
		c = mix(vec3(0.62, 0.61, 0.56), c, charco * 0.55);
	}
	vec3 v = (INV_VIEW_MATRIX * vec4(-VIEW, 0.0)).xyz;
	vec3 n = normalize(vec3((grano - 0.5) * mix(0.16, 0.012, charco), 1.0, (texture(ruido, loc.zx * 0.31).r - 0.5) * mix(0.16, 0.012, charco)));
	vec3 r = reflect(v, n);
	r.y = abs(r.y);
	float f = 0.03 + 0.97 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0);
	vec3 espejo = panorama(entorno, r, mix(5.0, 1.0, charco));
	ALBEDO = c;
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	ROUGHNESS = mix(0.55, 0.12, charco);
	SPECULAR = mix(0.35, 0.7, charco);
	EMISSION = (c + 0.006) * SODIO * luz * 5.2 + espejo * f * mix(0.55, 1.35, charco) * mojado;
}
