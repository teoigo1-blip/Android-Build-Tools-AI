shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Poste mate y tres focos; INSTANCE_CUSTOM = (fase, desfase del cruce). Mismo reloj que semaforos.gd.
uniform float reloj = 0.0;
varying vec3 mun;
varying vec3 nor;
varying flat float t;
void vertex() {
	mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	t = mod(reloj + INSTANCE_CUSTOM.y - INSTANCE_CUSTOM.x * 13.0 + 26.0, 26.0);
}
void fragment() {
	vec3 c = COLOR.rgb;
	if (COLOR.a > 0.02) {
		ALBEDO = c * (ambiente_g(nor, 2.2, mun) + SODIO * 0.35 + faros(mun, nor));
	} else {
		float on = c.g > 0.8 ? step(t, 9.5) : (c.g > 0.3 ? step(9.5, t) * step(t, 11.5) : step(11.5, t));
		ALBEDO = c * mix(0.10, 3.6, on);
	}
}
