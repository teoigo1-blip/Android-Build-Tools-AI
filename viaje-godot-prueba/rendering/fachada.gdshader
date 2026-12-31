shader_type spatial;
render_mode specular_disabled;
#include "res://rendering/comun.gdshaderinc"
// Fachada con trim sheet en capas. UV: x en huecos, y en plantas. UV2: x = semilla, y = 1 calle, +2 sin huecos.
// COLOR.rgb = tono del muro, COLOR.a = estilo / 8.
uniform sampler2DArray capas : source_color, filter_linear_mipmap_anisotropic, repeat_disable;
uniform sampler2D celda : filter_linear, repeat_disable;
uniform sampler2D ruido : filter_linear_mipmap, repeat_enable;
uniform sampler2D entorno : source_color, filter_linear_mipmap, repeat_enable;
varying vec3 loc;
varying flat vec2 dat;
void vertex() { loc = VERTEX; dat = UV2; }
void fragment() {
	float luz = texture(celda, (0.5 + loc.xz * 0.635) / 128.0).r;
	vec2 id = floor(UV + 0.0001), q = clamp(UV - id, 0.004, 0.996);
	float s = floor(dat.x + 0.5);
	float calle = mod(floor(dat.y + 0.5), 2.0);
	bool ciego = dat.y > 1.5;
	float az = azar(vec2(id.x + 3.0, s * 0.37 + 1.0)), az2 = azar(id + s * 0.173 + 0.5);
	float capa = floor(COLOR.a * 8.0 + 0.5);
	bool baja = UV.y < 1.0;
	if (ciego) capa = baja ? 11.0 : -1.0;
	else if (baja) {
		if (calle > 0.5) capa = az < 0.20 ? 6.0 : az < 0.42 ? 7.0 : az < 0.58 ? 8.0 : az < 0.72 ? 9.0 : az < 0.90 ? 10.0 : 11.0;
		else capa = az < 0.18 ? 9.0 : 11.0;
	} else if (capa < 1.5 && az < 0.16) capa = 4.0;
	vec3 muro = COLOR.rgb * (0.84 + 0.32 * texture(ruido, vec2(loc.x + loc.z, loc.y) * 0.045).r);
	muro *= mix(0.62, 1.0, smoothstep(0.0, 2.2, loc.y));
	vec4 t = vec4(0.52, 0.52, 0.52, 0.0);
	if (capa >= 0.0) t = textureGrad(capas, vec3(q.x, 1.0 - q.y, capa), dFdx(UV) * vec2(1.0, -1.0), dFdy(UV) * vec2(1.0, -1.0));
	vec3 c = t.rgb * 1.9 * muro;
	vec3 emite = vec3(0.0);
	if (t.a > 0.02) {
		bool tienda = baja && capa > 5.5 && capa < 8.5;
		float enc = tienda ? 1.0 : step(0.66, az2);
		vec3 tono = tienda ? vec3(1.0) : (azar(id.yx + s) < 0.74 ? vec3(1.0, 0.70, 0.38) : vec3(0.62, 0.80, 1.0));
		vec3 v = (INV_VIEW_MATRIX * vec4(-VIEW, 0.0)).xyz, n = (INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz;
		float f = 0.06 + 0.7 * pow(1.0 - abs(dot(v, n)), 4.0);
		vec3 refl = panorama(entorno, reflect(v, n), 1.5) * f;
		float rotulo = tienda ? step(0.78, q.y) : 0.0;
		vec3 dentro = t.rgb * tono * enc * (tienda ? mix(0.85, 1.9, rotulo) : 0.35 + 0.65 * azar(id * 1.7 + s));
		c = mix(c, vec3(0.012, 0.016, 0.026), t.a);
		emite = (dentro + refl) * t.a;
	}
	// charco de luz de los escaparates sobre su propio muro
	float bajos = calle * exp(-max(loc.y - 3.4, 0.0) * 0.6) * 0.05;
	ALBEDO = c;
	ROUGHNESS = 1.0;
	EMISSION = emite + c * (SODIO * luz * 2.6 * clamp(1.15 - loc.y / 10.0, 0.0, 1.0) + bajos);
}
