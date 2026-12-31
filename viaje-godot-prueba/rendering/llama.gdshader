shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
// Llama de nitro: núcleo blanco azulado con cola suave.
void fragment() {
	float l = 1.0 - UV.y;
	float t = 0.85 + 0.15 * sin(TIME * 71.0 + UV.y * 9.0);
	float w = abs(UV.x - 0.5) * 2.0 / max(0.06, (0.55 - 0.45 * l) * t);
	float a = pow(max(1.0 - w, 0.0), 1.4) * pow(max(1.0 - l / t, 0.0), 1.1) * smoothstep(0.0, 0.05, l);
	ALBEDO = mix(vec3(0.10, 0.28, 1.0), vec3(0.9, 0.95, 1.0), pow(a, 2.0)) * a * 3.2;
}
