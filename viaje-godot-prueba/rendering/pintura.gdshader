shader_type spatial;
#include "res://rendering/comun.gdshaderinc"
// Pintura de coche: base metálica con escamas, barniz con Fresnel y panorámica nocturna.
uniform vec3 color : source_color = vec3(0.6, 0.02, 0.02);
uniform float metal = 0.55;
uniform float rugoso = 0.32;
uniform float barniz = 1.0;
uniform float escamas = 1.0;
uniform float luz_calle = 0.4;
uniform sampler2D entorno : source_color, filter_linear_mipmap, repeat_enable;
varying vec3 loc;
void vertex() { loc = VERTEX; }
void fragment() {
	vec3 v = (INV_VIEW_MATRIX * vec4(-VIEW, 0.0)).xyz;
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	float cosv = clamp(dot(-v, n), 0.0, 1.0);
	float f = 0.05 + 0.95 * pow(1.0 - cosv, 5.0);
	vec3 r = reflect(v, n);
	vec3 nitido = panorama(entorno, r, 0.5);
	vec3 difuso = panorama(entorno, r, 4.5);
	float brilla = azar(floor(loc.xy * 420.0) + floor(loc.z * 420.0)) * smoothstep(7.0, 2.0, -VERTEX.z) * escamas;
	ALBEDO = color * (0.85 + 0.3 * brilla);
	METALLIC = metal;
	ROUGHNESS = rugoso;
	SPECULAR = 0.6;
	CLEARCOAT = barniz;
	CLEARCOAT_ROUGHNESS = 0.05;
	float cenital = clamp(n.y * 0.7 + 0.3, 0.0, 1.0);
	EMISSION = nitido * f * barniz * 1.35 + difuso * color * metal * 1.6 + color * SODIO * luz_calle * cenital * 0.55;
}
