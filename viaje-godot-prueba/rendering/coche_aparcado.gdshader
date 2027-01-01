shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Coche aparcado: el mismo del tráfico, repetido y con las luces apagadas. INSTANCE_CUSTOM = pintura y luz de la calle. COLOR.a indica el material (ver herramientas/modelos/fundir.py).
varying flat vec4 propio;
uniform samplerCube cubo : source_color, filter_linear_mipmap;
varying vec3 mun;
varying vec3 nor;
void vertex() { propio = INSTANCE_CUSTOM; mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz); }
void fragment() {
	float k = COLOR.a;
	vec3 v = normalize(mun - CAMERA_POSITION_WORLD);
	vec3 n = normalize(nor);
	float x = 1.0 - clamp(dot(-v, n), 0.0, 1.0);
	float f = 0.05 + 0.95 * x * x * x * x * x;
	vec3 c = COLOR.rgb;
	float refl = 0.0;
	vec3 emite = vec3(0.0);
	if (k > 0.8 && k < 0.95) { c = propio.rgb * mix(0.5, 1.0, 1.0 - x); refl = 1.5; }
	else if (k > 0.6 && k < 0.8) { refl = 1.8; }
	else if (k > 0.45 && k < 0.6) { c *= 0.45; refl = 1.6; }
	else if (k > 0.38 && k < 0.45) { emite = COLOR.rgb * mix(1.5, 1.05, dia); }      // letreros luminosos
	else if (k > 0.2 && k < 0.4) { c = vec3(0.35, 0.37, 0.40); refl = 2.0; }
	else if (k < 0.05) { c = mix(vec3(0.03, 0.035, 0.04), COLOR.rgb * 0.2, luces); refl = 1.2; emite = COLOR.rgb * luces * 0.95; }      // ventanas encendidas de trenes y autobuses
	else if (k < 0.2) { c = vec3(0.22, 0.012, 0.01); refl = 1.2; }
	vec3 e = refl > 0.0 ? reflejo(textureLod(cubo, reflect(v, n), 1.0).rgb, reflect(v, n)) * mix(1.0, 0.5, dia) : vec3(0.0);
	ALBEDO = emite + e * f * refl + c * (ambiente_g(n, 1.3, mun) + SODIO * propio.a * clamp(n.y * 0.7 + 0.35, 0.1, 1.0) * 2.0 + faros(mun, n));
}
