shader_type spatial;
render_mode unshaded, shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Fachada con trim sheet en capas. UV: x en huecos, y en plantas. UV2: x = semilla, y = 1 calle, +2 sin huecos.
// COLOR.rgb = tono del muro, COLOR.a = estilo / 8.
uniform sampler2DArray capas : source_color, filter_linear_mipmap, repeat_disable;
uniform sampler2D celda : filter_linear, repeat_disable;
uniform sampler2D rotulos : source_color, filter_linear_mipmap, repeat_disable;
uniform samplerCube cubo : source_color, filter_linear_mipmap;
// lonas de los toldos vistos en las fotos (lineal); mismo orden que Edificios.TELAS
const vec3 TELA[12] = vec3[12](vec3(0.042, 0.117, 0.054), vec3(0.018, 0.048, 0.188), vec3(0.305, 0.021, 0.019), vec3(0.617, 0.156, 0.030), vec3(0.730, 0.456, 0.089), vec3(0.761, 0.672, 0.491), vec3(0.188, 0.072, 0.034), vec3(0.181, 0.263, 0.089), vec3(0.107, 0.107, 0.117), vec3(0.061, 0.223, 0.263), vec3(0.434, 0.084, 0.045), vec3(0.552, 0.352, 0.188));
varying vec3 loc;
varying vec3 mun;
varying vec3 nor;
varying flat vec2 dat;
void vertex() { loc = VERTEX; mun = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; nor = NORMAL; dat = UV2; }
void fragment() {
	float luz = texture(celda, (0.5 + loc.xz * 0.635) / 128.0).r;
	vec2 id = floor(UV + 0.0001), q = clamp(UV - id, 0.004, 0.996);
	float s = floor(dat.x + 0.5);
	int marca = int(dat.y + 0.5);      // 1 calle, 2 sin huecos, 4 monumento iluminado
	float calle = float(marca & 1);
	bool ciego = (marca & 2) > 0;
	bool foco = (marca & 4) > 0;
	int fijo = marca >> 3;      // comercio del mapa: rótulo + 1; de 97 en adelante, otro hueco; desde 2000, lona del toldo
	int lona = 0;
	if (fijo >= 2000) { lona = fijo - 2000; fijo = 0; }
	float az = azar(vec2(id.x + 3.0, s * 0.37 + 1.0)), az2 = azar(id + s * 0.173 + 0.5);
	float capa = floor(COLOR.a * 8.0 + 0.5);
	if (capa > 5.5) capa += 6.0;      // 6 y 7: terrazas, capas 12 y 13
	bool baja = UV.y < 1.0;
	if (ciego) capa = baja && !foco ? 11.0 : -1.0;
	else if (baja) {
		if (fijo > 96) capa = fijo < 99 ? 10.0 : fijo == 99 ? 9.0 : fijo == 100 ? 0.0 : 11.0;
		else if (fijo > 0) capa = 6.0 + float(fijo % 3);
		else if (calle > 0.5) capa = az < 0.18 ? 6.0 : az < 0.36 ? 7.0 : az < 0.52 ? 8.0 : az < 0.68 ? 9.0 : az < 0.88 ? 10.0 : 11.0;
		else capa = az < 0.20 ? 9.0 : az < 0.72 ? min(capa, 3.0) : 11.0;      // casa: puerta, ventanas o muro
	} else if (capa < 1.5 && az < 0.16) capa = 4.0;
	float alto = UV.y * 3.2;
	vec3 muro = COLOR.rgb * (0.90 + 0.16 * azar(id + s)) * mix(0.62, 1.0, smoothstep(0.0, 2.2, alto));
	vec2 dx = dFdx(UV) * vec2(1.0, -1.0), dy = dFdy(UV) * vec2(1.0, -1.0);
	vec4 t = vec4(0.52, 0.52, 0.52, 0.0);
	if (capa >= 0.0) t = textureGrad(capas, vec3(q.x, 1.0 - q.y, capa), dx, dy);
	if (capa > 11.5 && capa < 12.5 && q.y > 0.745 && q.y < 0.925 && q.x > 0.05 && q.x < 0.95) {
		// no todos los vecinos tienen el toldo puesto, y cada finca lo lleva de un color
		float fi = azar(vec2(s, 4.0));
		if (lona > 0) t.rgb = lona == 15 || az2 < 0.35 ? vec3(0.07) : TELA[lona - 1] * (fract(q.x * 9.0) < 0.5 ? 1.0 : 1.35) / max(muro, vec3(0.12)) * 0.42;
		else t.rgb = az2 < 0.5 ? vec3(0.07) : fi < 0.45 ? t.rgb : fi < 0.75 ? t.grb * vec3(1.5, 1.1, 0.7) : t.ggr * 1.3;
	}
	if (lona > 0 && lona < 13 && !baja && capa < 3.5 && az2 > 0.45 && q.y > 0.60 && q.y < 0.84 && abs(q.x - 0.5) < 0.37) {
		// toldo recogido a medias sobre la ventana
		t = vec4(TELA[lona - 1] * (0.75 + 0.5 * smoothstep(0.60, 0.84, q.y)) / max(muro, vec3(0.12)) * 0.45, 0.0);
	}
	vec3 c = t.rgb * 1.9 * muro;
	if (COLOR.g < COLOR.r * 0.50 && COLOR.r > 0.10 && !baja) {
		// ladrillo visto: hiladas de cerca, tono desigual de lejos
		vec2 b = vec2(UV.x * 3.0 / 0.25 + 0.5 * mod(floor(alto / 0.066), 2.0), alto / 0.066);
		float cerca = smoothstep(26.0, 7.0, -VERTEX.z);
		c *= 0.92 + 0.14 * azar(floor(b / vec2(1.0, 1.0))) * cerca + 0.08 * azar(floor(b / vec2(9.0, 14.0)));
		c = mix(c, c * 1.5 + 0.03, cerca * step(0.86, max(fract(b.y), fract(b.x) * 0.93)) * 0.6);
	}
	// chorretones bajo los alféizares y manchas grandes: la pared deja de ser lisa
	float sucio = azar(vec2(floor(UV.x * 7.0), s));
	c *= 1.0 - 0.13 * step(0.72, sucio) * smoothstep(1.0, 0.0, q.y) * float(!baja);
	if (foco) {
		// sillares
		vec2 b = vec2(UV.x * 3.0 / 0.95 + 0.5 * mod(floor(alto / 0.48), 2.0), alto / 0.48);
		vec2 l = abs(fract(b) - 0.5);
		float cerca = smoothstep(60.0, 15.0, -VERTEX.z);
		c *= (0.88 + 0.20 * azar(floor(b))) * (1.0 - 0.28 * cerca * step(0.46, max(l.x * 0.97, l.y)));
	}
	vec3 emite = vec3(0.0);
	if (t.a > 0.02) {
		vec3 v = normalize(mun - CAMERA_POSITION_WORLD);
		if (!baja && -VERTEX.z < 55.0) {
			// jamba: el cristal queda 15 cm por dentro del muro
			vec3 ej = normalize(cross(vec3(0.0, 1.0, 0.0), nor));
			vec2 hondo = vec2(dot(v, ej), v.y) / max(abs(dot(v, nor)), 0.3) * vec2(-0.05, -0.047);
			vec2 z = clamp(q + hondo, vec2(0.004), vec2(0.996));
			if (textureGrad(capas, vec3(z.x, 1.0 - z.y, capa), dx, dy).a < 0.4) t.a = 0.0;
			if (t.a == 0.0) c = muro * (abs(hondo.x) > abs(hondo.y) ? 0.42 : 0.30);
		}
		float cosv = 1.0 - abs(dot(v, nor));
		float f = 0.09 + 0.75 * cosv * cosv * cosv * cosv;
		vec3 refl = reflejo(textureLod(cubo, reflect(v, nor), 1.0).rgb, reflect(v, nor)) * f;
		bool tienda = baja && capa > 5.5 && capa < 8.5;
		vec3 dentro;
		if (tienda) {
			if (q.y > 0.78) {
				// cartel luminoso con la palabra del comercio
				float w = fijo > 0 ? float(fijo - 1) : floor(az2 * 63.99);
				vec2 r = vec2((0.94 - q.x) / 0.88, 1.0 - (q.y - 0.79) / 0.185);
				bool en = all(greaterThan(r, vec2(0.0))) && all(lessThan(r, vec2(1.0)));
				vec3 le = textureGrad(rotulos, (vec2(mod(w, 4.0), floor(w / 4.0)) + clamp(r, 0.02, 0.98)) * vec2(0.25, 1.0 / 24.0), dx * vec2(-0.284, 0.225), dy * vec2(-0.284, 0.225)).rgb;
				dentro = en ? le * 1.15 + 0.02 : vec3(0.02);
			}
			else {
				// el interior se lee desplazado según la mirada: queda por detrás del marco, no pegado al cristal
				vec3 tan_x = normalize(cross(vec3(0.0, 1.0, 0.0), nor));
				vec2 par = vec2(dot(v, tan_x), v.y) / max(abs(dot(v, nor)), 0.35) * vec2(0.17, 0.17);
				vec2 z = clamp(vec2(q.x + par.x, q.y + par.y), vec2(0.07, 0.10), vec2(0.93, 0.72));
				vec4 h = textureGrad(capas, vec3(z.x, 1.0 - z.y, capa), dx, dy);
				float borde = smoothstep(0.0, 0.10, q.y - 0.09) * smoothstep(0.0, 0.05, 0.745 - q.y);
				dentro = mix(vec3(0.10, 0.08, 0.06), h.rgb, h.a) * (0.55 + 0.35 * borde);
				// banda de reflejo inclinada sobre la luna
				refl += vec3(0.05, 0.06, 0.08) * smoothstep(0.10, 0.0, abs(fract(q.x * 0.7 + q.y * 0.5 + s * 0.13) - 0.5));
			}
		} else {
			vec3 tono = azar(id.yx + s) < 0.74 ? vec3(1.0, 0.70, 0.38) : vec3(0.62, 0.80, 1.0);
			dentro = t.rgb * tono * step(0.66, az2) * (0.35 + 0.65 * azar(id * 1.7 + s));
		}
		c = mix(c, vec3(0.012, 0.016, 0.026), t.a);
		// de día los interiores quedan oscuros detrás del cristal; los escaparates siguen viéndose
		dentro *= mix(1.0, tienda ? 0.75 : 0.06, dia);
		if (!tienda) dentro *= mix(0.25, 1.0, max(luces, dia));
		emite = (dentro + refl) * t.a;
	}
	vec3 monumental = foco ? luces * vec3(1.0, 0.78, 0.50) * (0.28 + 1.25 * exp(-alto / 13.0)) * (0.65 + 0.35 * abs(dot(nor, vec3(0.8, 0.0, 0.6)))) : vec3(0.0);
	float bajos = calle * exp(-max(alto - 3.4, 0.0) * 0.6) * 0.06;
	ALBEDO = emite + c * (ambiente_g(nor, 0.95, mun) + SODIO * luz * 2.5 * clamp(1.15 - alto / 10.0, 0.0, 1.0) + bajos + monumental + faros(mun, nor));
}
