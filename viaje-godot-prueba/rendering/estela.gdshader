shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, fog_disabled, shadows_disabled;
global uniform float luces;
// Reflejo alargado de cada farola en el suelo mojado: se orienta a la cámara en la GPU, sin coste de CPU.
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
varying float fuerza;
varying vec2 suelo;
void vertex() {
	vec3 c = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float y0 = MODEL_MATRIX[1].x;          // cota del suelo bajo la farola
	float alta = c.y - y0;
	vec2 g = CAMERA_POSITION_WORLD.xz - c.xz;
	float d = max(length(g), 0.1);
	g /= d;
	// punto de espejo: cámara y farola a sus alturas
	float m = d * alta / (alta + max(CAMERA_POSITION_WORLD.y - y0, 0.5));
	float largo = clamp(d * 0.30, 3.0, 15.0);
	vec2 p = c.xz + g * (m + VERTEX.y * largo) + vec2(-g.y, g.x) * VERTEX.x * 1.5;
	suelo = p;
	POSITION = PROJECTION_MATRIX * (VIEW_MATRIX * vec4(p.x, y0 + 0.035, p.y, 1.0));
	// solo desde una cámara a ras de ese mismo suelo: nunca se ve por debajo ni desde otra ladera
	float h = CAMERA_POSITION_WORLD.y - y0;
	fuerza = smoothstep(0.5, 1.1, h) * smoothstep(9.0, 4.0, h) * exp(-d * 0.008) * smoothstep(3.0, 16.0, d);
}
void fragment() {
	vec2 q = abs(UV - 0.5) * 2.0;
	float a = pow(max(1.0 - q.x, 0.0), 1.8) * pow(max(1.0 - q.y, 0.0), 1.2);
	a *= 0.35 + 0.9 * texture(ruido, suelo * 0.22).r;
	ALBEDO = vec3(1.0, 0.62, 0.30) * a * fuerza * 0.34 * luces;
}
