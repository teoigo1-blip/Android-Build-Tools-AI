shader_type spatial;
render_mode unshaded, blend_mix, cull_disabled, depth_draw_never, shadows_disabled;
// Humo animado en la GPU. INSTANCE_CUSTOM: x = nacimiento, y = vida, z = tamaño, w = giro. La base de la instancia lleva la velocidad (columna 0) y el alfa (columna 1, x).
uniform float ahora;
uniform sampler2D humo : filter_linear_mipmap, repeat_disable;
uniform vec3 tono = vec3(0.50, 0.49, 0.54);
varying float a;
void vertex() {
	float t = ahora - INSTANCE_CUSTOM.x;
	float u = t / INSTANCE_CUSTOM.y;
	vec3 c = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz + MODEL_MATRIX[0].xyz * (1.0 - exp(-t * 2.0)) * 0.5 + vec3(0.0, t * 0.55, 0.0);
	float s = INSTANCE_CUSTOM.z * (0.55 + 1.9 * sqrt(max(u, 0.0)));
	float g = INSTANCE_CUSTOM.w + t * 0.5;
	vec2 q = mat2(vec2(cos(g), sin(g)), vec2(-sin(g), cos(g))) * VERTEX.xy * s;
	a = (u < 0.0 || u > 1.0) ? 0.0 : smoothstep(0.0, 0.10, u) * pow(1.0 - u, 1.5) * MODEL_MATRIX[1].x;
	vec3 p = (VIEW_MATRIX * vec4(c, 1.0)).xyz + vec3(q, 0.0);
	a *= smoothstep(1.2, 3.0, -p.z);
	POSITION = a > 0.0 ? PROJECTION_MATRIX * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
}
void fragment() { ALBEDO = tono; ALPHA = texture(humo, UV).a * a; }
