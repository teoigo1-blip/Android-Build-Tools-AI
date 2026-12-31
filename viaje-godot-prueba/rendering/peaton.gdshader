shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Paso andando animado en el shader. COLOR.a: 0.9 camisa (paleta según tono), 0.7 pantalón. INSTANCE_CUSTOM = fase, ritmo, tono, luz.
varying vec3 mun;
varying vec3 nor;
varying vec3 col;
varying flat float farola;
void vertex() {
	float f = TIME * INSTANCE_CUSTOM.y * 4.6 + INSTANCE_CUSTOM.x;
	float lado = sign(VERTEX.x);
	bool brazo = abs(VERTEX.x) > 0.22 && VERTEX.y < 1.45;
	if (VERTEX.y < 0.90 && !brazo) VERTEX.z += sin(f) * lado * (0.90 - VERTEX.y) * 0.42;
	else if (brazo) VERTEX.z -= sin(f) * lado * (1.42 - VERTEX.y) * 0.45;
	VERTEX.y += abs(cos(f)) * 0.03;
	vec3 tinte = 0.36 + 0.34 * cos(6.2832 * (INSTANCE_CUSTOM.z * 3.0 + vec3(0.0, 0.33, 0.62)));
	tinte = mix(vec3(dot(tinte, vec3(0.33))), tinte, 0.75) * (0.4 + 0.9 * fract(INSTANCE_CUSTOM.z * 7.0));
	mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
	farola = INSTANCE_CUSTOM.w;
	float k = COLOR.a;
	col = k > 0.8 && k < 0.95 ? tinte : (k > 0.6 && k < 0.8 ? mix(vec3(0.05, 0.06, 0.10), vec3(0.22, 0.20, 0.17), INSTANCE_CUSTOM.z) : COLOR.rgb);
}
void fragment() {
	ALBEDO = col * (ambiente(nor) * 2.0 + SODIO * farola * 2.2 * (0.6 + 0.4 * nor.y) + faros(mun, nor));
}
