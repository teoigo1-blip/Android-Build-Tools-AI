shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, fog_disabled, shadows_disabled;
global uniform float luces;
// Halo suave de farola: cartel hacia la cámara que se atenúa con la niebla.
uniform vec3 tono = vec3(1.0, 0.66, 0.34);
uniform float tam = 1.0;
varying float fuerza;
void vertex() {
	vec3 c = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float d = distance(c, CAMERA_POSITION_WORLD);
	float t = (2.6 + d * 0.012) * tam;
	vec3 p = (VIEW_MATRIX * vec4(c, 1.0)).xyz + vec3(VERTEX.xy * t, 0.25);
	POSITION = PROJECTION_MATRIX * vec4(p, 1.0);
	fuerza = exp(-d * 0.0035) * smoothstep(1.5, 8.0, d);
}
void fragment() {
	float r = length(UV - 0.5) * 2.0;
	float a = pow(max(1.0 - r, 0.0), 2.6);
	ALBEDO = tono * (a * 0.55 + pow(max(1.0 - r * 3.0, 0.0), 2.0) * 0.8) * fuerza * luces;
}
