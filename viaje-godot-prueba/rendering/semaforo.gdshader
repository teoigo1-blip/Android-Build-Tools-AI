shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Poste mate y tres focos; INSTANCE_CUSTOM = (segundos de verde, segundo en que se abre). Mismo reloj que semaforos.gd.
uniform float reloj = 0.0;
varying vec3 mun;
varying vec3 nor;
varying flat float t;
void vertex() {
	mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	t = mod(reloj - INSTANCE_CUSTOM.y + 40.0, 40.0) - INSTANCE_CUSTOM.x;      // segundos desde que acabó el verde
}
void fragment() {
	vec3 c = COLOR.rgb;
	if (COLOR.a > 0.02) {
		ALBEDO = c * (ambiente_g(nor, 2.2, mun) + SODIO * 0.35 + faros(mun, nor));
	} else {
		float on = c.g > 0.8 ? step(t, 0.0) : (c.g > 0.3 ? step(0.0, t) * step(t, 2.0) : step(2.0, t));
		ALBEDO = c * mix(0.10, 3.6, on);
	}
}
