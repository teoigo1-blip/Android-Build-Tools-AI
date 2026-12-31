shader_type spatial;
render_mode cull_disabled, specular_disabled;
#include "res://rendering/comun.gdshaderinc"
// Un solo material para farolas, árboles, toldos, balcones y paneles.
// COLOR.a = 0 emite. INSTANCE_CUSTOM: x = luz de farola en ese punto, yzw = tinte.
varying vec4 dato;
varying float alto;
void vertex() { dato = INSTANCE_CUSTOM; alto = (MODEL_MATRIX * vec4(VERTEX, 1.0)).y; }
void fragment() {
	// se desvanece en trama lo que queda pegado a la cámara
	float cerca = -VERTEX.z;
	if (cerca < 4.5 && azar(floor(FRAGCOORD.xy * 0.5)) > (cerca - 1.2) / 3.3) discard;
	vec3 c = COLOR.rgb * dato.yzw * (COLOR.g > COLOR.r * 1.4 ? 2.1 : 1.35);
	float luz = COLOR.a < 0.02 ? 1.0 : 0.0;
	vec3 n = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz;
	ALBEDO = c;
	ROUGHNESS = 1.0;
	EMISSION = c * luz * 2.4 + (1.0 - luz) * c * SODIO * (dato.x * 2.2 + 0.30) * (0.65 + 0.35 * n.y) * clamp(1.2 - alto / 12.0, 0.15, 1.0);
}
