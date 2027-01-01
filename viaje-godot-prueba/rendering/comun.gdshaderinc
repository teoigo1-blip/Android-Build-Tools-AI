// Iluminación nocturna propia. El mundo no usa las luces del motor: farolas horneadas en la textura de celda,
// cielo + luna en forma cerrada y los faros del jugador como un cono. Es lo que más tiempo de GPU ahorra en móvil.
global uniform vec3 faro_pos;
global uniform vec3 faro_dir;
global uniform vec3 neon_color;
// Hora del día (rendering/noche.gd): dia 0 = noche cerrada, 1 = pleno día; luces = alumbrado encendido.
global uniform float dia;
global uniform float luces;
global uniform vec3 sol_dir;
global uniform vec3 sol_color;
// Sombras de día (rendering/sombras.gd)
global uniform sampler2D sombra_mapa : filter_nearest, repeat_disable;
global uniform mat4 sombra_mat;
global uniform float sombra_si;
float _prof(vec2 uv) { vec2 t = textureLod(sombra_mapa, uv, 0.0).rg; return t.r + t.g / 64.0; }
float sombra(vec3 p, vec3 n) {
	if (sombra_si < 0.5) return 1.0;
	vec3 q = (sombra_mat * vec4(p + n * 0.22, 1.0)).xyz;
	vec2 b = abs(q.xy - 0.5);
	float borde = max(b.x, b.y);
	if (borde > 0.495) return 1.0;
	float h = q.z - 0.0016;
	vec2 u = q.xy * 1024.0 - 0.5;
	vec2 f = fract(u);
	u = (floor(u) + 0.5) / 1024.0;
	const float e = 1.0 / 1024.0;
	vec4 s = step(vec4(h), vec4(_prof(u), _prof(u + vec2(e, 0.0)), _prof(u + vec2(0.0, e)), _prof(u + vec2(e))));
	return mix(mix(mix(s.x, s.y, f.x), mix(s.z, s.w, f.x), f.y), 1.0, smoothstep(0.42, 0.495, borde));
}
#define SODIO (vec3(1.0, 0.64, 0.33) * luces)
float azar(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Trama de ruido entrelazado: transición de opacidad sin grano visible.
float trama(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }
vec3 cielo_de_dia(vec3 r) {
	float h = max(r.y, 0.0);
	vec3 c = mix(vec3(0.74, 0.80, 0.88), vec3(0.16, 0.36, 0.78), smoothstep(0.0, 0.65, h));
	// al amanecer y al atardecer el horizonte se tiñe del color del sol, más hacia su lado
	float bajo = smoothstep(0.42, 0.04, sol_dir.y);
	c = mix(c, c * vec3(0.62, 0.55, 0.72), bajo * 0.75);
	c += sol_color * bajo * exp(-h * 5.0) * (0.28 + 0.55 * pow(max(dot(normalize(vec3(r.x, 0.02, r.z)), normalize(vec3(sol_dir.x, 0.02, sol_dir.z))), 0.0), 3.0));
	return c;
}
vec3 luz_de_dia_s(vec3 n, float s) {
	return mix(vec3(0.40, 0.36, 0.31), vec3(0.50, 0.60, 0.84), n.y * 0.5 + 0.5) * (0.42 + 0.48 * smoothstep(0.0, 0.35, sol_dir.y)) + sol_color * max(dot(n, sol_dir), 0.0) * 1.95 * s;
}
vec3 luz_de_dia(vec3 n) { return luz_de_dia_s(n, 1.0); }
vec3 luz_de_noche(vec3 n) {
	return mix(vec3(0.225, 0.180, 0.215), vec3(0.255, 0.295, 0.475), n.y * 0.5 + 0.5) + vec3(0.11, 0.13, 0.20) * max(dot(n, vec3(-0.37, 0.81, -0.45)), 0.0);
}
vec3 ambiente(vec3 n, vec3 p) { return mix(luz_de_noche(n), luz_de_dia_s(n, sombra(p, n)), dia); }
// `g` refuerza solo la noche: de día todo recibe la misma luz
vec3 ambiente_g(vec3 n, float g, vec3 p) { return mix(luz_de_noche(n) * g, luz_de_dia_s(n, sombra(p, n)), dia); }
// el cubemap es de noche: de día el reflejo es el cielo
vec3 reflejo(vec3 c, vec3 r) { return mix(c, cielo_de_dia(r) * 0.85, dia); }
vec3 faros(vec3 p, vec3 n) {
	vec3 d = p - faro_pos;
	float l2 = dot(d, d);
	if (l2 > 2300.0) return vec3(0.0);
	float l = sqrt(l2);
	d /= l;
	float k = smoothstep(0.80, 0.97, dot(d, faro_dir)) * (0.45 + 0.55 * max(-dot(d, n), 0.0));
	return vec3(1.0, 0.97, 0.90) * (1.0 - 0.93 * dia) * k * 4.6 / (1.0 + l2 * 0.006) * smoothstep(48.0, 30.0, l);
}
