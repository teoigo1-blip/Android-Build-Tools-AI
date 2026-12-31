shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;
// Chispa como trazo fino orientado a su velocidad, con gravedad. Mismos datos que el humo.
uniform float ahora;
varying float a;
void vertex() {
	float t = ahora - INSTANCE_CUSTOM.x;
	float u = t / INSTANCE_CUSTOM.y;
	vec3 w = MODEL_MATRIX[0].xyz;
	vec3 c = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz + w * t + vec3(0.0, -7.0 * t * t, 0.0);
	c.y = max(c.y, 0.02);
	vec3 vv = w + vec3(0.0, -14.0 * t, 0.0);
	vec3 p = (VIEW_MATRIX * vec4(c, 1.0)).xyz;
	vec2 d = (VIEW_MATRIX * vec4(vv, 0.0)).xy;
	float l = max(length(d), 0.001);
	d /= l;
	p.xy += d * VERTEX.y * clamp(l * 0.045, 0.05, 0.5) + vec2(-d.y, d.x) * VERTEX.x * 0.022;
	a = (u < 0.0 || u > 1.0) ? 0.0 : pow(1.0 - u, 0.8);
	POSITION = a > 0.0 ? PROJECTION_MATRIX * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
void fragment() {
	vec2 q = abs(UV - 0.5) * 2.0;
	float f = (1.0 - q.x) * (1.0 - q.y * q.y);
	ALBEDO = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.92, 0.7), a) * f * a * 4.0;
}
