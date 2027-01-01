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
	vec3 l = ambiente_g(nor, 1.2, mun) + vec3(1.0, 0.80, 0.55) * foco * 1.55 * luces + faros(mun, nor);
	if (COLOR.a > 0.3 && COLOR.a < 0.4) {
		// vidrio de color: de día recoge el sol y el cielo, de noche brilla por dentro
		vec3 v = normalize(mun - CAMERA_POSITION_WORLD);
		float f = pow(1.0 - clamp(dot(-v, nor), 0.0, 1.0), 4.0);
		ALBEDO = mix(COLOR.rgb * (ambiente(nor, mun) * 1.15 + 0.12) + vec3(0.55, 0.68, 0.85) * f * 0.5, COLOR.rgb * 1.7, luces);
	} else if (COLOR.a > 0.4 && COLOR.a < 0.6) {
		// gradas y foso bajo los focos: luz blanca pareja; las filas altas y las que miran al campo, más vivas
		ALBEDO = COLOR.rgb * (ambiente(nor, mun) + luces * vec3(0.98, 1.03, 1.10) * (0.62 + 0.55 * max(nor.y, 0.0) + 0.25 * abs(nor.x)));
	} else if (COLOR.a > 0.7 && COLOR.a < 0.8) {
		// hormigón visto del estadio, bañado desde abajo con luz fría
		float lava = (0.35 + 0.95 * exp(-max(alto, 0.0) / 14.0)) * (0.75 + 0.25 * abs(dot(nor, vec3(0.80, 0.0, 0.60))));
		ALBEDO = COLOR.rgb * (ambiente_g(nor, 1.4, mun) + luces * vec3(0.72, 0.86, 1.10) * lava + faros(mun, nor)) * (0.94 + 0.06 * azar(floor(vec2((loc.x + loc.z) * 0.33, loc.y * 0.5))));
	} else ALBEDO = COLOR.a < 0.02 ? mix(COLOR.rgb * 0.10 + vec3(0.03, 0.04, 0.06), COLOR.rgb * 1.7, luces) : COLOR.rgb * vec3(0.92, 1.0, 1.18) * l * sillar;
}
