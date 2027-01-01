shader_type sky;
#include "res://rendering/comun.gdshaderinc"
// Noche sobre la costa: degradado, estrellas, luna con halo y nubes altas que recogen el resplandor de la ciudad. Con trama para evitar bandas.
// Sin TIME a propósito: con él el motor rehace el cubo de reflejos en cada fotograma.
uniform vec3 niebla : source_color = vec3(0.16, 0.11, 0.17);
uniform sampler2D ruido : filter_linear, repeat_enable;
global uniform float lluvia;
void sky() {
	float h = max(EYEDIR.y, 0.0);
	vec3 c = mix(vec3(0.060, 0.034, 0.075), vec3(0.020, 0.027, 0.085), smoothstep(0.02, 0.30, h));
	c = mix(c, vec3(0.009, 0.016, 0.055), smoothstep(0.25, 0.85, h));
	c += vec3(0.20, 0.085, 0.045) * exp(-h * 9.0) * 0.55;
	c = mix(niebla, c, smoothstep(0.0, 0.055, h));
	float e = 0.5 + 0.5 * sin(atan(EYEDIR.x, EYEDIR.z) * 3.0 + EYEDIR.y * 7.0);
	c += vec3(0.020, 0.013, 0.024) * e * smoothstep(0.03, 0.14, h) * smoothstep(0.45, 0.16, h);
	c *= 1.0 + 0.75 * smoothstep(0.0, 0.12, h);
	if (!AT_CUBEMAP_PASS && !AT_HALF_RES_PASS && h > 0.02) {
		// nubes: dos capas del mismo ruido sobre un plano alto
		vec2 p = EYEDIR.xz / (h + 0.16);
		float n = texture(ruido, p * 0.055).r * 0.62 + texture(ruido, p * 0.16 + 0.37).r * 0.38;
		float nube = smoothstep(0.44 - 0.18 * lluvia, 0.68 - 0.12 * lluvia, n) * smoothstep(0.03, 0.20, h);
		// luna, hacia donde la luz ambiente la supone
		vec3 dl = normalize(vec3(-0.37, 0.46, -0.45));
		float d = dot(EYEDIR, dl);
		float disco = smoothstep(0.99955, 0.99968, d);
		float mares = texture(ruido, (EYEDIR.xy - dl.xy) * 9.0 + 0.3).r;
		vec3 luna = vec3(0.95, 0.94, 0.88) * disco * (0.55 + 0.75 * mares) + vec3(0.20, 0.23, 0.32) * pow(max(d, 0.0), 900.0) * 0.75 + vec3(0.06, 0.075, 0.12) * pow(max(d, 0.0), 40.0);
		// estrellas: una por celda de una rejilla, apagadas cerca del horizonte
		vec2 q = EYEDIR.xz / (1.0 + h) * 62.0;
		vec2 id = floor(q);
		float a = azar(id);
		vec2 o = fract(q) - 0.5 - (vec2(azar(id + 7.3), azar(id + 3.7)) - 0.5) * 0.7;
		float brillo = smoothstep(0.10, 0.0, length(o)) * step(0.80, a) * (0.25 + 2.4 * pow(fract(a * 91.7), 5.0));
		c += mix(vec3(0.75, 0.84, 1.0), vec3(1.0, 0.86, 0.70), fract(a * 37.0)) * brillo * smoothstep(0.10, 0.42, h) * (1.0 - disco) * (1.0 - nube) * 0.8;
		c += luna * (1.0 - 0.82 * nube);
		vec3 cn = mix(vec3(0.105, 0.070, 0.085), vec3(0.030, 0.036, 0.070), smoothstep(0.05, 0.55, h)) + vec3(0.10, 0.115, 0.15) * pow(max(d, 0.0), 14.0);
		c = mix(c, cn * (0.65 + 0.9 * n), nube * 0.72);
	}
	if (dia > 0.001) {
		vec3 k = cielo_de_dia(EYEDIR);
		float d = max(dot(EYEDIR, sol_dir), 0.0);
		k += sol_color * (smoothstep(0.99935, 0.99965, d) * 9.0 + pow(d, 260.0) * 0.9 + pow(d, 12.0) * 0.16);
		if (!AT_CUBEMAP_PASS && !AT_HALF_RES_PASS && h > 0.02) {
			vec2 p = EYEDIR.xz / (h + 0.16);
			float n = texture(ruido, p * 0.055).r * 0.62 + texture(ruido, p * 0.16 + 0.37).r * 0.38;
			float nube = smoothstep(0.46 - 0.26 * lluvia, 0.70 - 0.18 * lluvia, n) * smoothstep(0.02, 0.16, h);
			vec3 cn = mix(vec3(0.92, 0.94, 0.98), sol_color * 1.15 + 0.12, smoothstep(0.40, 0.05, sol_dir.y) * 0.8) * mix(1.05, 0.62, smoothstep(0.45, 0.85, n)) * mix(1.0, 0.55, lluvia);
			k = mix(k, cn, nube * 0.85);
		}
		k = mix(k, vec3(0.50, 0.54, 0.58), lluvia * 0.55);
		c = mix(c, mix(niebla, k, smoothstep(0.0, 0.05, h)), dia);
	}
	COLOR = c + (trama(FRAGCOORD.xy) - 0.5) * 0.004;
}
