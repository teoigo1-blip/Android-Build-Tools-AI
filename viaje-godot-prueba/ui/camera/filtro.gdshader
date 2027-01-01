shader_type canvas_item;
// Filtros del modo foto: 1 cálido, 2 frío, 3 blanco y negro, 4 vivo, 5 película.
uniform sampler2D pantalla : hint_screen_texture, filter_linear;
uniform int modo = 0;
void fragment() {
	vec3 c = texture(pantalla, SCREEN_UV).rgb;
	float g = dot(c, vec3(0.30, 0.59, 0.11));
	if (modo == 1) c = mix(c, c * vec3(1.14, 1.0, 0.80) + vec3(0.025, 0.008, 0.0), 0.9);
	else if (modo == 2) c = mix(c, c * vec3(0.84, 0.98, 1.18) + vec3(0.0, 0.008, 0.03), 0.9);
	else if (modo == 3) c = vec3(smoothstep(0.02, 0.92, g));
	else if (modo == 4) c = clamp(mix(vec3(g), c, 1.45) * 1.04, 0.0, 1.0);
	else if (modo == 5) c = mix(vec3(g), c, 0.72) * vec3(1.05, 1.0, 0.92) * 0.94 + 0.035;
	if (modo > 0) c *= 1.0 - 0.30 * pow(length(SCREEN_UV - 0.5) * 1.25, 3.0);
	COLOR = vec4(c, 1.0);
}
