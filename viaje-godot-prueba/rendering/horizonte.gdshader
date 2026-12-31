shader_type spatial;
render_mode unshaded, shadows_disabled, fog_disabled, cull_disabled;
#include "res://rendering/comun.gdshaderinc"
// Siluetas de las sierras y el mar. Cerca toma el color de la niebla y lejos se separa apenas del cielo.
uniform vec3 niebla : source_color = vec3(0.16, 0.11, 0.17);
varying vec3 nor;
varying float cota;
void vertex() { nor = NORMAL; cota = VERTEX.y; }
void fragment() {
	float d = -VERTEX.z;
	if (d < 420.0) discard;
	float luz = 0.7 + 0.5 * clamp(dot(nor, normalize(vec3(-0.5, 0.6, -0.4))), 0.0, 1.0);
	vec3 sierra = mix(vec3(0.030, 0.026, 0.055), vec3(0.052, 0.036, 0.068), smoothstep(3000.0, 13000.0, d)) * luz;
	vec3 mar = vec3(0.022, 0.026, 0.060);
	ALBEDO = mix(niebla * 0.55, cota < -5.5 && nor.y > 0.9999 ? mar : sierra, smoothstep(500.0, 3200.0, d));
}
