shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled, skip_vertex_transform;
// Cada instancia es una gota: su sitio sale de su número y del reloj, en una caja que se repite alrededor de la cámara.
uniform float fuerza = 1.0;
varying float a;
float az(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
void vertex() {
	float n = float(INSTANCE_ID);
	vec3 caja = vec3(22.0, 13.0, 22.0);
	vec3 base = vec3(az(n), az(n + 37.1), az(n + 71.7)) * caja;
	base.y -= TIME * (17.0 + 5.0 * az(n + 5.0));
	base.x += TIME * 1.6;
	vec3 cam = CAMERA_POSITION_WORLD;
	vec3 p = mod(base - cam, caja) - caja * 0.5 + cam;
	vec3 lado = normalize(cross(vec3(0.0, 1.0, 0.0), p - cam) + vec3(0.0001));
	vec3 m = p + lado * VERTEX.x + vec3(0.07, 1.0, 0.0) * VERTEX.y;
	a = step(az(n + 13.0), fuerza) * smoothstep(1.2, 3.0, length(p - cam));
	VERTEX = (VIEW_MATRIX * vec4(m, 1.0)).xyz;
}
void fragment() { ALBEDO = vec3(0.30, 0.34, 0.44) * a * (1.0 - abs(UV.y * 2.0 - 1.0)) * 0.55; }
