shader_type sky;
// Cielo nocturno con ciudad en el horizonte: también es lo que se refleja en la chapa y los charcos.
float azar(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void sky() {
	float h = EYEDIR.y;
	float a = atan(EYEDIR.x, EYEDIR.z) / 6.28318 + 0.5;
	vec3 c = mix(vec3(0.085, 0.06, 0.09), vec3(0.018, 0.035, 0.095), smoothstep(0.0, 0.25, h));
	c = mix(c, vec3(0.004, 0.008, 0.03), smoothstep(0.2, 0.8, h));
	c += vec3(0.16, 0.075, 0.025) * exp(-max(h, 0.0) * 14.0);
	if (AT_CUBEMAP_PASS) {
		// luces de ciudad solo en el entorno reflejado
		float t = floor(a * 30.0);
		if (h < 0.1 + 0.25 * azar(vec2(t, 3.0)) && h > 0.0) {
			vec2 w = vec2(a * 150.0, h * 36.0);
			c += vec3(1.3, 0.85, 0.45) * step(0.7, azar(floor(w))) * step(0.3, fract(w.x)) * step(0.35, fract(w.y));
		}
		float tr = floor(a * 16.0);
		float neon = 1.0 - smoothstep(0.006, 0.02, abs(h - 0.05 - 0.05 * azar(vec2(tr, 1.0))));
		c += neon * step(0.5, azar(vec2(tr, 5.0))) * (azar(vec2(tr, 2.0)) < 0.5 ? vec3(2.0, 0.3, 1.2) : vec3(0.2, 1.5, 2.0));
		c += vec3(0.5, 0.55, 0.7) * (1.0 - smoothstep(0.0, 0.03, abs(h - 0.6)));
		if (h < 0.0) c = vec3(0.02, 0.022, 0.028);
	}
	COLOR = c;
}
