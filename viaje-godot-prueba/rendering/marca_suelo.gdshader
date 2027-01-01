shader_type spatial;
render_mode unshaded, blend_add, fog_disabled, cull_disabled, depth_draw_never, shadows_disabled;
uniform vec3 color : source_color;
void fragment() {
	vec2 q = abs(UV * 2.0 - 1.0);
	float borde = max(smoothstep(0.86, 0.94, q.x), smoothstep(0.90, 0.96, q.y));
	float barras = step(0.55, fract((UV.y - TIME * 0.12) * 5.0 + abs(UV.x - 0.5) * 1.6)) * 0.22;
	ALBEDO = color * (borde * 0.9 + barras) * (0.75 + 0.25 * sin(TIME * 3.0));
}
