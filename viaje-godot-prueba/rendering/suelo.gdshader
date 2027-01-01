shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Acera, bordillo, hormigón y terreno. COLOR.a = 1 usa la máscara de la celda (césped, arena, agua).
uniform sampler2D celda : filter_linear, repeat_disable;
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
uniform samplerCube cubo : source_color, filter_linear_mipmap;
varying vec3 loc;
varying vec3 mun;
varying vec3 nor;
varying vec2 en_teja;
varying float alto;      // metros sobre el terreno (UV2.y)
void vertex() { en_teja = UV; alto = UV2.y; loc = VERTEX; mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = NORMAL; }
void fragment() {
	vec4 m = texture(celda, (0.5 + loc.xz * 0.635) / 128.0);
	float g = texture(ruido, loc.xz * 0.06).r;
	vec3 c = COLOR.rgb * (0.72 + 0.56 * g);
	vec3 brillo = vec3(0.0);
	bool tira = COLOR.a > 0.3 && COLOR.a < 0.7;      // tira de luz de los túneles
	if (COLOR.a > 0.8) {
		// hierba con calvas secas, manchas grandes y briznas de cerca
		float gr = texture(ruido, loc.xz * 0.011).r;
		float br = texture(ruido, loc.xz * 0.83).r;
		vec3 verde = mix(vec3(0.175, 0.255, 0.115), vec3(0.330, 0.290, 0.160), smoothstep(0.42, 0.66, gr + (g - 0.5) * 0.25) * 0.85);
		c = mix(c, verde * (0.45 + 1.1 * g) * mix(1.0, 0.55 + 0.9 * br, smoothstep(42.0, 8.0, -VERTEX.z)), m.g);
		c = mix(c, vec3(0.42, 0.34, 0.23) * (0.75 + 0.4 * g), m.b);
		if (m.a > 0.4) {
			float o = texture(ruido, loc.xz * 0.05 + TIME * 0.012).r - 0.5;
			vec3 n = normalize(vec3(o * 0.5, 1.0, (g - 0.5) * 0.4));
			vec3 v = normalize(mun - CAMERA_POSITION_WORLD);
			c = mix(c, mix(vec3(0.004, 0.012, 0.02), vec3(0.03, 0.12, 0.20), dia), m.a);
			brillo = reflejo(textureLod(cubo, reflect(v, n), 2.0).rgb, reflect(v, n)) * (0.12 + 0.6 * pow(1.0 - abs(dot(v, n)), 4.0)) * m.a;
		}
	} else if (COLOR.a > 0.7) {
		// agua de piscina, encendida por dentro
		float o = texture(ruido, loc.xz * 0.21 + TIME * 0.02).r;
		float w = texture(ruido, loc.xz * 0.17 - TIME * 0.017).r;
		c = vec3(0.0);
		brillo = vec3(0.045, 0.36, 0.44) * (0.65 + 0.9 * smoothstep(0.10, 0.0, abs(o - w)));
	} else if (COLOR.a > 0.05 && COLOR.a < 0.2) {
		// firme liso: grano fino de cerca
		c *= 0.86 + 0.28 * texture(ruido, loc.xz * 0.55 + loc.y * 0.3).r * smoothstep(60.0, 20.0, -VERTEX.z);
		if (COLOR.a > 0.11) c *= 0.62 + 0.75 * texture(ruido, loc.xz * 0.19).r;      // tierra de los carriles: rodadas y piedras
	} else if (COLOR.a > 0.2 && COLOR.a < 0.3) {
		// teja árabe: canales pendiente abajo e hiladas, con manchas; de lejos queda solo el tono
		float cerca = smoothstep(70.0, 22.0, -VERTEX.z);
		float canal = sin(en_teja.x * 26.0) * 0.5 + 0.5;
		float hilada = fract(en_teja.y * 2.6);
		c *= mix(1.0, (0.62 + 0.55 * canal) * (0.78 + 0.30 * hilada), cerca);
		c *= 0.80 + 0.40 * texture(ruido, en_teja * 0.11).r;
		c *= mix(0.78, 1.0, smoothstep(0.0, 1.2, en_teja.y));      // el borde del alero, más sucio
	} else {
		// losetas, solo cerca
		float lejos = clamp(1.0 + VERTEX.z / 26.0, 0.0, 1.0);
		vec2 l = abs(fract(loc.xz * 1.25) - 0.5);
		c *= 1.0 - 0.22 * lejos * step(0.47, max(l.x, l.y));
	}
	ALBEDO = c * (ambiente(nor, mun) + SODIO * m.r * 3.4 * clamp(1.0 - alto / 11.0, 0.0, 1.0) + faros(mun, nor)) + brillo;
	if (COLOR.a > 0.7 && COLOR.a < 0.8) ALBEDO = mix(brillo, vec3(0.05, 0.42, 0.55) * luz_de_dia(vec3(0.0, 1.0, 0.0)), dia);
	if (tira) ALBEDO = COLOR.rgb * mix(1.1, 2.2, luces);
}
