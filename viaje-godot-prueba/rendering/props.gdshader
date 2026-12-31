shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Un solo material para farolas, árboles, toldos, balcones y paneles.
// COLOR = color del vértice x tinte de la instancia; su alfa 0 indica que emite. INSTANCE_CUSTOM.x = luz de farola.
varying float farola;
varying float alto;
varying vec3 mun;
varying vec3 nor;
void vertex() {
	farola = INSTANCE_CUSTOM.x;
	alto = VERTEX.y;
	mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	// lo pegado a la cámara se desvanece con una trama fina y una rampa larga
	float cerca = -VERTEX.z;
	if (cerca < 6.0 && trama(FRAGCOORD.xy) > smoothstep(1.0, 6.0, cerca)) discard;
	vec3 n = FRONT_FACING ? nor : -nor;
	float emite = step(COLOR.a, 0.02);
	vec3 c = COLOR.rgb;
	vec3 l = ambiente(n) * 2.3 + SODIO * farola * 2.6 * (0.6 + 0.4 * n.y) * clamp(1.2 - alto / 12.0, 0.2, 1.0) + faros(mun, n);
	ALBEDO = c * mix(l, vec3(2.4), emite);
}
