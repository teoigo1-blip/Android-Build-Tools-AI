shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never, blend_mix;
// Silueta del coche aplastada sobre el suelo en la dirección del sol. La plantilla evita que las capas se sumen.
stencil_mode read, write, compare_not_equal, 7;
global uniform float dia;
global uniform vec3 sol_dir;
instance uniform vec4 plano = vec4(0.0, 1.0, 0.0, 0.0);
void vertex() {
	vec3 p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float a = max(dot(p, plano.xyz) - plano.w, 0.0);
	p -= sol_dir * a / max(dot(plano.xyz, sol_dir), 0.16);
	p += plano.xyz * 0.035;
	POSITION = PROJECTION_MATRIX * (VIEW_MATRIX * vec4(p, 1.0));
}
void fragment() { ALBEDO = vec3(0.012, 0.016, 0.03); ALPHA = 0.52 * smoothstep(0.15, 0.6, dia); }
