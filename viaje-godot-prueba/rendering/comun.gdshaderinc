// Reflejo barato: una panorámica nocturna fija en vez de reflejos en tiempo real.
const float TAU2 = 6.28318530718;
vec3 panorama(sampler2D t, vec3 d, float nitidez) {
	vec2 uv = vec2(atan(d.x, d.z) / TAU2 + 0.5, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265);
	return textureLod(t, uv, nitidez).rgb;
}
float azar(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
const vec3 SODIO = vec3(1.0, 0.64, 0.33);
