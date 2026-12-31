shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Iluminación monumental: focos cálidos desde el suelo que se apagan con la altura.
varying float alto;
varying vec3 mun;
varying vec3 nor;
varying vec3 loc;
void vertex() { alto = VERTEX.y; loc = VERTEX; mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz); }
void fragment() {
	float foco = (0.30 + 1.15 * exp(-max(alto, 0.0) / 26.0)) * clamp(0.75 - nor.y * 0.6, 0.12, 1.0);
	float sillar = 0.90 + 0.10 * azar(floor(vec2((loc.x + loc.z) * 0.6, loc.y * 1.1)));
	foco *= 0.62 + 0.38 * abs(dot(nor, vec3(0.80, 0.0, 0.60))) + 0.18 * dot(nor, vec3(-0.6, 0.0, 0.8));      // cada cara con su foco: da relieve
	vec3 l = ambiente(nor) * 1.2 + vec3(1.0, 0.80, 0.55) * foco * 1.55 + faros(mun, nor);
	ALBEDO = COLOR.a < 0.02 ? COLOR.rgb * 1.7 : COLOR.rgb * vec3(0.92, 1.0, 1.18) * l * sillar;
}
