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
	return mix(vec3(0.165, 0.130, 0.155), vec3(0.185, 0.215, 0.355), n.y * 0.5 + 0.5) + vec3(0.11, 0.13, 0.20) * max(dot(n, vec3(-0.37, 0.81, -0.45)), 0.0);
}
vec3 faros(vec3 p, vec3 n) {
	vec3 d = p - faro_pos;
	float l2 = dot(d, d);
	if (l2 > 1600.0) return vec3(0.0);
	float l = sqrt(l2);
	d /= l;
	float k = smoothstep(0.80, 0.97, dot(d, faro_dir)) * (0.35 + 0.65 * max(-dot(d, n), 0.0));
	return vec3(1.0, 0.97, 0.90) * k * 2.6 / (1.0 + l2 * 0.010) * smoothstep(40.0, 26.0, l);
}
