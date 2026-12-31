shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Campo de fútbol: todo sale de las coordenadas del campo (UV en metros desde el centro, UV2 = media longitud y media anchura).
// COLOR.r = superficie (0 césped, 1 artificial, 2 tierra, 3 pista), COLOR.g = 1 si tiene focos.
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
varying vec3 mun;
varying vec3 nor;
varying flat vec2 semi;
varying flat vec2 tipo;
void vertex() { mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = NORMAL; semi = UV2; tipo = vec2(COLOR.r * 4.0, COLOR.g); }
// cubierta de una raya de 12 cm a distancia d de su eje, sin dientes ni parpadeo de lejos
float raya(float d, float f) { return clamp((0.065 - abs(d)) / f + 0.5, 0.0, 1.0) * min(1.0, 0.13 / f); }
float caja(vec2 p, float x0, float x1, float y1, vec2 f) {
	float a = max(raya(p.x - x0, f.x) * step(p.y, y1 + 0.06), raya(p.y - y1, f.y) * step(x0 - 0.06, p.x) * step(p.x, x1));
	return a;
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
	c = mix(c, vec3(0.80, 0.82, 0.80), r * dentro * (tipo.x > 1.5 && tipo.x < 2.5 ? 0.45 : 0.88));
	// focos: luz blanca pareja, algo más viva hacia las bandas, donde están los mástiles
	vec3 foco = vec3(1.02, 1.08, 1.12) * tipo.y * (1.55 + 0.55 * smoothstep(0.2, 1.0, p.y / semi.y) - 0.35 * smoothstep(0.6, 1.0, p.x / semi.x));
	ALBEDO = c * (ambiente(nor) * 1.3 + foco + faros(mun, nor));
}
