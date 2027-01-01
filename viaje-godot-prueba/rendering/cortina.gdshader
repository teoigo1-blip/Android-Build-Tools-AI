shader_type spatial;
render_mode unshaded, blend_add, fog_disabled, cull_disabled, depth_draw_never, shadows_disabled;
// Cortina de luz de los puntos de control; la meta lleva damero.
uniform vec3 color : source_color = vec3(0.2, 0.85, 1.0);
uniform bool meta = false;
void fragment() {
	float baja = pow(UV.y, 2.2);
	float lineas = 0.6 + 0.4 * step(0.5, fract(UV.y * 14.0 + TIME * 1.4));
	float a = (0.10 + 0.55 * baja) * lineas;
	if (meta) a = mix(a * 0.5, 0.75 * step(0.5, fract((floor(UV.x * 20.0) + floor(UV.y * 10.0)) * 0.5)), step(UV.y, 0.2));
	ALBEDO = color * a * smoothstep(1.2, 5.0, -VERTEX.z);
}
