shader_type sky;
#include "res://rendering/comun.gdshaderinc"
// Degradado nocturno: azul marino arriba, morado en medio y resplandor cálido en el horizonte. Con trama para evitar bandas.
uniform vec3 niebla : source_color = vec3(0.16, 0.11, 0.17);
void sky() {
	float h = max(EYEDIR.y, 0.0);
	vec3 c = mix(vec3(0.060, 0.034, 0.075), vec3(0.020, 0.027, 0.085), smoothstep(0.02, 0.30, h));
	c = mix(c, vec3(0.009, 0.016, 0.055), smoothstep(0.25, 0.85, h));
	c += vec3(0.20, 0.085, 0.045) * exp(-h * 9.0) * 0.55;
	c = mix(niebla, c, smoothstep(0.0, 0.055, h));
	float e = 0.5 + 0.5 * sin(atan(EYEDIR.x, EYEDIR.z) * 3.0 + EYEDIR.y * 7.0);
	c += vec3(0.020, 0.013, 0.024) * e * smoothstep(0.03, 0.14, h) * smoothstep(0.45, 0.16, h);
	c *= 1.0 + 0.75 * smoothstep(0.0, 0.12, h);
	COLOR = c + (trama(FRAGCOORD.xy) - 0.5) * 0.004;
}
