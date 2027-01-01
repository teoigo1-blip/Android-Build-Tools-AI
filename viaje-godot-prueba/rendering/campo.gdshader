shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Campo de fútbol: todo sale de las coordenadas del campo (UV en metros desde el centro, UV2 = media longitud y media anchura).
// COLOR.r = superficie (0 césped, 1 artificial, 2 tierra, 3 pista), COLOR.g = 1 si tiene focos,
// COLOR.b * 8 = deporte (0 fútbol, 1 baloncesto, 2 tenis, 3 pádel, 4 sin líneas). Las medidas de los tres últimos siguen a city-3d (pitches.ts, MIT).
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
varying vec3 mun;
varying vec3 nor;
varying flat vec2 semi;
varying flat vec3 tipo;
void vertex() { mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = NORMAL; semi = UV2; tipo = vec3(COLOR.r * 4.0, COLOR.g, floor(COLOR.b * 8.0 + 0.5)); }
// cubierta de una raya de 12 cm a distancia d de su eje, sin dientes ni parpadeo de lejos
float raya(float d, float f) { return clamp((0.065 - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 0.13 / f); }
float caja(vec2 p, float x0, float x1, float y1, vec2 f) {
	float a = max(raya(p.x - x0, f.x) * step(p.y, y1 + 0.06), raya(p.y - y1, f.y) * step(x0 - 0.06, p.x) * step(p.x, x1));
	return a;
}
float marco(vec2 p, vec2 m, vec2 f) { return max(raya(p.x - m.x, f.x) * step(p.y, m.y + 0.06), raya(p.y - m.y, f.y) * step(p.x, m.x + 0.06)); }
float otras(vec2 uv, vec2 s, float dep, vec2 f) {
	float r = 0.0;
	if (dep < 1.5) {
		vec2 m = min(s - 0.4, vec2(14.0, 7.5));
		vec2 p = abs(uv);
		r = max(marco(p, m, f), raya(uv.x, f.x) * step(p.y, m.y));
		float fr = max(fwidth(length(uv)), 0.004);
		r = max(r, raya(length(uv) - 1.8, fr));
		r = max(r, caja(p, m.x - 5.8, m.x, 2.45, f));
		r = max(r, raya(length(p - vec2(m.x - 1.6, 0.0)) - min(6.7, m.y - 0.5), fr) * step(p.x, m.x));
	} else if (dep < 3.5) {
		// varias pistas en paralelo comparten el mismo suelo
		float ancho = dep < 2.5 ? 15.0 : 10.0;
		float n = max(1.0, floor(s.y * 2.0 / ancho));
		float w = s.y * 2.0 / n;
		float v = mod(uv.y + s.y, w) - w * 0.5;
		vec2 p = vec2(abs(uv.x), abs(v));
		vec2 m = dep < 2.5 ? min(vec2(s.x - 0.5, w * 0.5 - 0.5), vec2(11.9, 5.5)) : min(vec2(s.x - 0.3, w * 0.5 - 0.3), vec2(10.0, 5.0));
		float saque = m.x * (dep < 2.5 ? 0.54 : 0.70);
		r = max(marco(p, m, f), raya(p.x - saque, f.x) * step(p.y, dep < 2.5 ? m.y * 0.75 : m.y));
		r = max(r, raya(v, f.y) * step(p.x, saque));
		if (dep < 2.5) r = max(r, raya(p.y - m.y * 0.75, f.y) * step(p.x, m.x));
	}
	return r;
}
void fragment() {
	vec2 f = max(fwidth(UV), vec2(0.004));
	float g = texture(ruido, UV * 0.045).r;
	float h = texture(ruido, UV * 0.31).r;
	vec2 lin = semi - (semi.x > 52.4 && semi.x < 52.6 && semi.y < 34.1 ? 0.0 : semi.x > 24.0 ? 1.2 : 0.5);      // línea de banda y de fondo
	vec2 p = abs(UV);
	vec3 c;
	if (tipo.x < 1.5) {
		// franjas de siega: más marcadas en el césped natural
		float banda = semi.x / 9.0;
		float t = fract(UV.x / (banda * 2.0) + 0.25);
		float w = f.x / (banda * 2.0);
		float s = smoothstep(0.0, w + 0.004, t) - smoothstep(0.5, 0.5 + w + 0.004, t);
		c = tipo.x < 0.5 ? mix(vec3(0.055, 0.125, 0.030), vec3(0.092, 0.185, 0.045), s) : mix(vec3(0.045, 0.118, 0.045), vec3(0.056, 0.138, 0.052), s);
		c *= 0.80 + 0.28 * g + 0.14 * h;
		// desgaste delante de las porterías y en el centro
		float uso = max(smoothstep(7.0, 1.0, length((p - vec2(lin.x - 3.0, 0.0)) * vec2(1.0, 0.7))), 0.5 * smoothstep(5.0, 0.5, length(p)));
		if (tipo.x < 0.5) c = mix(c, vec3(0.17, 0.15, 0.07), uso * 0.45 * smoothstep(0.35, 0.75, h));
	} else if (tipo.x < 2.5) {
		c = vec3(0.30, 0.185, 0.095) * (0.70 + 0.45 * g + 0.20 * h);
	} else {
		c = (p.x < lin.x && p.y < lin.y ? vec3(0.075, 0.130, 0.190) : vec3(0.060, 0.115, 0.075)) * (0.82 + 0.26 * g);
	}
	float r = 0.0;
	float dentro = step(p.x, lin.x + 0.06) * step(p.y, lin.y + 0.06);
	r = max(raya(p.x - lin.x, f.x), raya(p.y - lin.y, f.y));
	r = max(r, raya(UV.x, f.x));
	float e = lin.x / 52.5;
	float fr = max(fwidth(length(UV)), 0.004);
	if (semi.x > 24.0) {
		vec2 k = vec2(e, lin.y / 34.0);
		r = max(r, raya(length(UV) - 9.15 * min(k.x, k.y), fr));
		r = max(r, caja(p, lin.x - 16.5 * k.x, lin.x, 20.16 * k.y, f));
		r = max(r, caja(p, lin.x - 5.5 * k.x, lin.x, 9.16 * k.y, f));
		vec2 q = p - vec2(lin.x - 11.0 * k.x, 0.0);
		r = max(r, raya(length(q) - 9.15 * k.x, fr) * step(p.x, lin.x - 16.5 * k.x));
		r = max(r, smoothstep(0.16 + fr, 0.16, length(q)));
		r = max(r, raya(length(p - lin) - 1.0, fr) * dentro);
	} else {
		r = max(r, raya(length(UV) - 3.0 * min(1.0, lin.y / 10.0), fr));
		r = max(r, raya(length(p - vec2(lin.x, 0.0)) - 6.0 * min(1.0, lin.y / 10.0), fr));
	}
	r = max(r, smoothstep(0.18 + fr, 0.18, length(UV)));
	if (tipo.z > 0.5) {
		r = otras(UV, semi, tipo.z, f);
		dentro = 1.0;
		if (tipo.x > 2.5) c = (tipo.z < 1.5 ? vec3(0.21, 0.085, 0.05) : tipo.z < 3.5 ? vec3(0.055, 0.115, 0.205) : vec3(0.10, 0.125, 0.11)) * (0.82 + 0.26 * g);
	}
	c = mix(c, vec3(0.80, 0.82, 0.80), r * dentro * (tipo.x > 1.5 && tipo.x < 2.5 ? 0.45 : 0.88));
	// focos: luz blanca pareja, algo más viva hacia las bandas, donde están los mástiles
	vec3 foco = vec3(1.02, 1.08, 1.12) * tipo.y * luces * (1.55 + 0.55 * smoothstep(0.2, 1.0, p.y / semi.y) - 0.35 * smoothstep(0.6, 1.0, p.x / semi.x));
	ALBEDO = c * (ambiente_g(nor, 1.3, mun) + foco + faros(mun, nor));
}
