shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Un solo material para farolas, árboles, toldos, balcones y paneles.
// COLOR = color del vértice x tinte de la instancia; su alfa 0 indica que emite. INSTANCE_CUSTOM.x = luz de farola.
varying float farola;
varying float alto;
varying vec3 mun;
varying vec3 nor;
varying vec3 loc;
varying float hoja;
void vertex() {
	farola = INSTANCE_CUSTOM.x;
	loc = VERTEX;
	// copas de los árboles: verdes claramente dominantes
	hoja = step(COLOR.r * 1.45, COLOR.g) * step(COLOR.b * 1.6, COLOR.g) * step(1.2, VERTEX.y) * step(0.02, COLOR.a);
	if (hoja > 0.5) VERTEX.xz += vec2(sin(TIME * 1.3 + MODEL_MATRIX[3].x), cos(TIME * 1.1 + MODEL_MATRIX[3].z)) * 0.022 * (VERTEX.y - 1.0);
	alto = VERTEX.y;
	mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	nor = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}
void fragment() {
	// lo pegado a la cámara se desvanece con una trama fina y una rampa larga
	float cerca = -VERTEX.z;
	if (cerca < 3.0 && trama(FRAGCOORD.xy) > smoothstep(0.9, 3.0, cerca)) discard;
	vec3 n = FRONT_FACING ? nor : -nor;
	float emite = step(COLOR.a, 0.02);
	vec3 c = COLOR.rgb;
	if (hoja > 0.5) {
		// ramilletes de hojas: claros y huecos en el volumen, y el contorno se deshace
		vec3 q = loc * 5.5;
		float a = azar(floor(q.xy) + floor(q.z) * 17.0);
		float b = azar(floor(q.zy * 2.1) + floor(q.x * 2.1) * 31.0);
		float perfil = abs(dot(normalize(NORMAL), normalize(VIEW)));
		if (cerca < 70.0 && b > 0.35 + perfil * 2.3) discard;
		c *= (0.50 + 0.62 * a + 0.38 * b) * mix(0.62, 1.15, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
		c = mix(c, c * vec3(1.25, 1.08, 0.72), step(0.72, b) * 0.6);
	}
	vec3 l = (mix(luz_de_noche(n) * 2.3, luz_de_dia_s(n, mix(1.0, sombra(mun, n), 0.75)) * 1.9, dia)) + SODIO * farola * 2.6 * (0.6 + 0.4 * n.y) * clamp(1.2 - alto / 12.0, 0.2, 1.0) + faros(mun, n);
	ALBEDO = c * mix(l, vec3(mix(0.7, 2.4, max(luces, 0.0))), emite);
}
