shader_type canvas_item;
render_mode blend_add;
// Líneas de velocidad ligeras: solo en los bordes de la pantalla.
uniform float fuerza = 0.0;
float azar(float n) { return fract(sin(n * 91.17) * 4373.5); }
void fragment() {
	vec2 p = UV - vec2(0.5, 0.46);
	float r = length(p * vec2(1.0, 0.72)) * 2.0;
	float a = atan(p.y, p.x) * 26.0;
	float k = floor(a);
	float s = azar(k + floor(TIME * 14.0 + azar(k)) * 7.0);
	float l = smoothstep(0.90, 1.0, s) * (1.0 - abs(fract(a) - 0.5) * 2.0);
	COLOR = vec4(vec3(0.75, 0.88, 1.0) * l * smoothstep(0.62, 1.15, r) * fuerza * 0.38, 1.0);
}
