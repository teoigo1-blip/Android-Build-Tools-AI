// Iluminación nocturna propia. El mundo no usa las luces del motor: farolas horneadas en la textura de celda,
// cielo + luna en forma cerrada y los faros del jugador como un cono. Es lo que más tiempo de GPU ahorra en móvil.
global uniform vec3 faro_pos;
global uniform vec3 faro_dir;
global uniform vec3 neon_color;
const vec3 SODIO = vec3(1.0, 0.64, 0.33);
float azar(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// Trama de ruido entrelazado: transición de opacidad sin grano visible.
float trama(vec2 p) { return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }
vec3 ambiente(vec3 n) {
	return mix(vec3(0.225, 0.180, 0.215), vec3(0.255, 0.295, 0.475), n.y * 0.5 + 0.5) + vec3(0.11, 0.13, 0.20) * max(dot(n, vec3(-0.37, 0.81, -0.45)), 0.0);
}
vec3 faros(vec3 p, vec3 n) {
	vec3 d = p - faro_pos;
	float l2 = dot(d, d);
	if (l2 > 2300.0) return vec3(0.0);
	float l = sqrt(l2);
	d /= l;
	float k = smoothstep(0.80, 0.97, dot(d, faro_dir)) * (0.45 + 0.55 * max(-dot(d, n), 0.0));
	return vec3(1.0, 0.97, 0.90) * k * 4.6 / (1.0 + l2 * 0.006) * smoothstep(48.0, 30.0, l);
}
