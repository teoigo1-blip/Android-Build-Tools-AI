shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Talleres y concesionarios: por dentro los alumbran sus propios tubos; por fuera, la noche y el rótulo.
// COLOR.a: 0 emite, 0.5 interior, 1 exterior.
uniform vec3 rotulo : source_color = vec3(1.0, 0.6, 0.15);
uniform float abierto = 0.0;
varying vec3 loc;
varying vec3 mun;
varying vec3 nor;
void vertex() { loc = VERTEX; mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz); }
void fragment() {
	vec3 n = FRONT_FACING ? nor : -nor;
	vec3 l;
	if (COLOR.a < 0.1) l = vec3(1.9);
	else if (COLOR.a < 0.75) {
		float d = length(loc - vec3(0.0, 4.1, clamp(loc.z, 1.5, 8.0)));
		l = vec3(1.0, 0.97, 0.90) * (0.55 + 0.45 * n.y) * 7.5 / (1.0 + d * d * 0.42) + 0.22;
		l *= 1.0 - 0.45 * smoothstep(0.55, 0.0, min(4.25 - abs(loc.x), loc.y + 0.5));
	} else {
		l = ambiente_g(n, 1.9, mun) + SODIO * 0.30 * clamp(1.0 - loc.y / 7.0, 0.1, 1.0);
		l += rotulo * mix(0.85, 0.12, dia) * smoothstep(1.3, 0.0, abs(loc.y - 3.95)) * step(loc.z, 0.2);
	}
	ALBEDO = COLOR.rgb * (l + faros(mun, n));
}
