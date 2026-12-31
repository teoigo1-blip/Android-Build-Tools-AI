shader_type sky;
#include "res://rendering/comun.gdshaderinc"
// Degradado nocturno con resplandor urbano; en el horizonte queda el color de la niebla para que las celdas aparezcan sin corte.
uniform vec3 niebla : source_color = vec3(0.10, 0.075, 0.12);
void sky() {
	float h = max(EYEDIR.y, 0.0);
	vec3 c = mix(niebla, vec3(0.020, 0.026, 0.085), smoothstep(0.0, 0.22, h));
	c = mix(c, vec3(0.004, 0.007, 0.028), smoothstep(0.18, 0.75, h));
	c += vec3(0.20, 0.085, 0.030) * exp(-h * 11.0) * 0.55;
	COLOR = c;
}
