shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Coche de tráfico en un solo dibujo. COLOR.a indica el material (ver herramientas/modelos/fundir.py).
instance uniform vec3 pintura : source_color = vec3(0.4, 0.4, 0.42);
instance uniform float freno = 0.0;
instance uniform float luz_calle = 0.3;
uniform samplerCube cubo : source_color, filter_linear_mipmap;
varying vec3 mun;
varying vec3 nor;
void vertex() { mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz); }
void fragment() {
	float k = COLOR.a;
	vec3 v = normalize(mun - CAMERA_POSITION_WORLD);
	vec3 n = normalize(nor);
	float x = 1.0 - clamp(dot(-v, n), 0.0, 1.0);
	float f = 0.05 + 0.95 * x * x * x * x * x;
	vec3 c = COLOR.rgb;
	float refl = 0.0;
	vec3 emite = vec3(0.0);
	if (k > 0.8 && k < 0.95) { c = pintura * mix(0.5, 1.0, 1.0 - x); refl = 1.5; }
	else if (k > 0.6 && k < 0.8) { refl = 1.8; }
	else if (k > 0.45 && k < 0.6) { refl = 6.0; }
	else if (k > 0.38 && k < 0.45) { emite = COLOR.rgb * mix(1.5, 1.05, dia); }      // letreros luminosos
	else if (k > 0.2 && k < 0.4) { emite = vec3(1.0, 0.96, 0.88) * mix(3.0, 0.9, dia); }
	else if (k < 0.05) { c = mix(vec3(0.03, 0.035, 0.04), COLOR.rgb * 0.2, luces); refl = 1.2; emite = COLOR.rgb * luces * 0.95; }      // ventanas encendidas de trenes y autobuses
	else if (k < 0.2) { emite = vec3(1.0, 0.03, 0.02) * mix(mix(0.9, 0.25, dia), 3.4, freno); }
	vec3 e = refl > 0.0 ? reflejo(textureLod(cubo, reflect(v, n), 1.0).rgb, reflect(v, n)) * mix(1.0, 0.5, dia) : vec3(0.0);
	vec3 luz = ambiente_g(n, 1.3, mun) + SODIO * luz_calle * clamp(n.y * 0.7 + 0.35, 0.1, 1.0) * 2.0;
	vec3 fa = faros(mun, n);
	luz += fa / (1.0 + 1.6 * max(fa.r, max(fa.g, fa.b)));      // un coche claro no se quema con los faros de cerca
	ALBEDO = emite + e * f * refl + c * luz;
}
