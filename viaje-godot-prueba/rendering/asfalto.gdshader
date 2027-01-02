shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Asfalto mojado: máscara de charcos + cubemap precalculado (sin planar ni SSR). COLOR: r = marca vial, g = discontinua, b = doble (con g, trazos cortos); solo g = firme rojo de los pasos elevados; a < 0.9 = dibujo de marcas.png.
global uniform float lluvia;
uniform sampler2D celda : filter_linear, repeat_disable;
uniform sampler2D pinturas : filter_linear_mipmap, repeat_disable;
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
uniform samplerCube cubo : source_color, filter_linear_mipmap;
varying vec3 loc;
varying vec3 mun;
varying vec3 nor;
void vertex() { loc = VERTEX; mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = NORMAL; }
void fragment() {
	float luz = texture(celda, (0.5 + loc.xz * 0.635) / 128.0).r;
	float grano = texture(ruido, loc.xz * 0.345).r;
	float grande = texture(ruido, loc.xz * 0.02).r;
	float charco = smoothstep(0.50 - 0.13 * lluvia, 0.62 - 0.13 * lluvia, grande + (grano - 0.5) * 0.10) * mix(1.0, 0.25 + 0.75 * lluvia, dia);      // de día, si no llueve, la calle está casi seca
	vec3 c = vec3(0.115, 0.118, 0.132) * mix((0.55 + 0.9 * grano) * (0.75 + 0.5 * grande), 1.15 + 0.35 * (grano - 0.5) + 0.45 * (grande - 0.5), dia) * mix(1.0, 0.40, charco);
	if (COLOR.r < 0.5 && COLOR.g > 0.5) c = vec3(0.30, 0.075, 0.055) * (0.62 + 0.75 * grano) * mix(1.0, 0.55, charco);
	if (COLOR.r > 0.5) {
		float a = 1.0;
		if (COLOR.a < 0.9) a = smoothstep(0.35, 0.65, texture(pinturas, UV).r);
		else if (COLOR.g > 0.5) a = COLOR.b > 0.5 ? step(fract(UV.y / 1.2), 0.62) : step(fract(UV.y / 9.0), 0.42);
		else if (COLOR.b > 0.5) a = step(0.32, abs(UV.x));
		a *= smoothstep(0.10, 0.34, grano + 0.12);
		if (a < 0.35) discard;
		c = mix(vec3(0.44, 0.43, 0.40), c, charco * 0.5);
	}
	vec3 v = normalize(mun - CAMERA_POSITION_WORLD);
	// el grano rompe el reflejo en el asfalto húmedo; el charco queda casi como un espejo
	float ondas = mix(0.20, 0.014, charco);
	vec3 n = normalize(nor + vec3((grano - 0.5) * ondas, 0.0, (grande - 0.5) * ondas));
	if (lluvia > 0.05) {
		// anillos de las gotas en los charcos, solo cerca
		vec2 q = loc.xz * 2.2;
		vec2 c0 = floor(q);
		float z = azar(c0);
		float t = fract(TIME * 1.3 + z);
		vec2 d = fract(q) - 0.5 - (vec2(azar(c0 + 3.1), azar(c0 + 7.7)) - 0.5) * 0.4;
		float l = length(d);
		float o = sin((l - t * 0.45) * 48.0) * smoothstep(0.10, 0.0, abs(l - t * 0.45)) * (1.0 - t) * step(z, lluvia);
		n = normalize(n + vec3(d.x, 0.0, d.y) / max(l, 0.05) * o * 0.10 * smoothstep(28.0, 10.0, -VERTEX.z));
	}
	vec3 r = reflect(v, n);
	r.y = abs(r.y);
	float cosv = 1.0 - clamp(dot(-v, n), 0.0, 1.0);
	float f = 0.045 + 0.955 * cosv * cosv * cosv * cosv * cosv;
	vec3 espejo = reflejo(textureLod(cubo, r, mix(4.5, 0.6, charco)).rgb, r) * mix(1.0, 0.16 + 0.7 * lluvia, dia);
	ALBEDO = c * (ambiente(nor, mun) + faros(mun, nor)) + (c + 0.006) * SODIO * luz * 4.4 + espejo * f * mix(0.80, 1.9, charco);
}
