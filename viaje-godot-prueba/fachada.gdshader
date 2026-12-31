shader_type spatial;
render_mode cull_disabled;
// UV: metros a lo largo del muro y en altura. COLOR: tono del edificio; COLOR.a: semilla.
uniform sampler2D mapa_luz : filter_linear, repeat_disable;
varying vec3 mundo;
float farola(){ return texture(mapa_luz, (mundo.xz - vec2(-640.0, -320.0)) / vec2(1280.0, 640.0)).r; }
void vertex() { mundo = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
float azar(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void fragment() {
	float semilla = floor(COLOR.a * 64.0 + 0.5);
	vec2 celda = vec2(UV.x / 2.6, UV.y / 3.2);
	vec2 id = floor(celda), f = fract(celda);
	bool bajo = UV.y < 3.4;
	float hueco = step(0.24, f.x) * step(f.x, 0.76) * step(0.2, f.y) * step(f.y, 0.82);
	float marco = step(0.19, f.x) * step(f.x, 0.81) * step(0.15, f.y) * step(f.y, 0.87) - hueco;
	vec3 muro = COLOR.rgb * (0.92 + 0.08 * azar(floor(UV * 6.0)));
	muro *= mix(0.6, 1.0, smoothstep(0.0, 1.6, UV.y));
	float cornisa = step(0.93, f.y);
	vec3 c = mix(muro, muro * 1.6, max(marco, cornisa * 0.6));
	vec3 emite = muro * 0.09 * exp(-UV.y * 0.28) * vec3(2.2, 1.5, 0.8);
	ROUGHNESS = 0.9;
	if (bajo) {
		// escaparates y portales iluminados
		vec2 local = vec2(floor(UV.x / 4.2), semilla);
		float fx = fract(UV.x / 4.2);
		float vidrio = step(0.08, fx) * step(fx, 0.92) * step(0.25, UV.y) * step(UV.y, 2.7);
		float abierto = step(0.45, azar(local));
		vec3 tono = azar(local + 7.0) < 0.6 ? vec3(1.0, 0.72, 0.4) : vec3(0.55, 0.8, 1.0);
		c = mix(muro * 0.55, vec3(0.03), vidrio);
		emite = mix(emite, tono * abierto * (0.35 + 0.65 * smoothstep(0.3, 2.6, UV.y)) * (0.7 + 0.3 * step(0.5, fract(UV.x * 1.3))), vidrio);
		float toldo = step(2.75, UV.y) * step(UV.y, 3.15) * abierto;
		emite += tono * toldo * 0.5;
		ROUGHNESS = mix(0.9, 0.15, vidrio);
	} else if (hueco > 0.5) {
		float luz = step(0.68, azar(id + semilla * 1.37));
		vec3 tono = azar(id * 1.7 + semilla) < 0.75 ? vec3(1.0, 0.68, 0.34) : vec3(0.6, 0.78, 1.0);
		c = vec3(0.02, 0.028, 0.045);
		emite = tono * luz * (0.45 + 0.75 * azar(id)) * (0.75 + 0.25 * step(0.5, f.y)) * (1.0 - 0.7 * step(abs(f.x - 0.5), 0.02));
		ROUGHNESS = 0.08;
	}
	ALBEDO = c;
	EMISSION = emite + c * vec3(1.0, 0.66, 0.36) * farola() * 1.6 * clamp(1.0 - UV.y / 11.0, 0.0, 1.0);
}
