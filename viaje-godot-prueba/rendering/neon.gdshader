shader_type spatial;
render_mode unshaded, blend_add, fog_disabled, cull_disabled, depth_draw_never, shadows_disabled;
// Neón radial: sale del borde del chasis hacia fuera y queda recortado bajo la carrocería.
global uniform float dia;
uniform vec3 color : source_color = vec3(0.1, 0.6, 1.0);
uniform float fuerza = 1.0;
uniform vec2 tam = vec2(3.3, 5.9);
void fragment() {
	vec2 p = (UV - 0.5) * tam;
	vec2 q = abs(p) - (tam * 0.5 - vec2(1.03, 1.0));
	float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
	float a = exp(-max(d, 0.0) * 3.4) * smoothstep(1.0, 0.35, d);
	a *= mix(0.55, 1.0, smoothstep(-0.5, 0.05, d));
	ALBEDO = (color * 1.5 + vec3(0.25) * smoothstep(0.18, 0.0, abs(d))) * a * fuerza * (1.0 - 0.55 * dia);
}
