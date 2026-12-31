shader_type spatial;
render_mode unshaded, blend_mul, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
// Marca de goma: bordes suaves y desvanecido por edad.
uniform float ahora;
varying float a;
void vertex() { a = clamp((26.0 - (ahora - INSTANCE_CUSTOM.x)) / 8.0, 0.0, 1.0) * INSTANCE_CUSTOM.y; }
void fragment() {
	float x = abs(UV.x - 0.5) * 2.0;
	float f = smoothstep(1.0, 0.55, x) * a * (0.8 + 0.2 * step(0.5, fract(UV.x * 4.0)));
	ALBEDO = vec3(1.0 - 0.72 * f);
}
