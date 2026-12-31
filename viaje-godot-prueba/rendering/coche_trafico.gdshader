shader_type spatial;
#include "res://rendering/comun.gdshaderinc"
// Coche de tráfico en un solo dibujo. COLOR.a indica el material (ver herramientas/modelos/fundir.py).
instance uniform vec3 pintura : source_color = vec3(0.4, 0.4, 0.42);
instance uniform float freno = 0.0;
instance uniform float luz_calle = 0.3;
uniform sampler2D entorno : source_color, filter_linear_mipmap, repeat_enable;
void fragment() {
	float k = COLOR.a;
	vec3 v = (INV_VIEW_MATRIX * vec4(-VIEW, 0.0)).xyz;
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	float f = 0.05 + 0.95 * pow(1.0 - clamp(dot(-v, n), 0.0, 1.0), 5.0);
	vec3 e = panorama(entorno, reflect(v, n), 1.2);
	vec3 c = COLOR.rgb;
	float refl = 0.0;
	vec3 emite = vec3(0.0);
	ROUGHNESS = 0.8;
	if (k > 0.95) { }
	else if (k > 0.8) { c = pintura; refl = 1.2; ROUGHNESS = 0.32; METALLIC = 0.35; CLEARCOAT = 1.0; }
	else if (k > 0.6) { refl = 1.4; ROUGHNESS = 0.06; }
	else if (k > 0.4) { emite = e * 0.6 * c; ROUGHNESS = 0.25; METALLIC = 0.9; }
	else if (k > 0.2) { emite = vec3(1.0, 0.96, 0.88) * 5.0; }
	else { emite = vec3(1.0, 0.03, 0.02) * mix(0.9, 4.0, freno); }
	ALBEDO = c;
	EMISSION = emite + e * f * refl + c * SODIO * luz_calle * clamp(n.y * 0.7 + 0.3, 0.0, 1.0) * 0.55;
}
