shader_type spatial;
render_mode shadows_disabled;
#include "res://rendering/comun.gdshaderinc"
// Pintura de coche: base metálica con escamas, barniz con Fresnel marcado y cubemap nocturno.
// vinilo: 0 ninguno, 1 doble franja, 2 franja lateral, 3 dos tonos, 4 cuña; 5-9 franjas del atlas vinilos.png (R color2, G color3, B rótulos).
// carbono > 0: tejido de carbono.
uniform vec3 color : source_color = vec3(0.6, 0.02, 0.02);
uniform vec3 color2 : source_color = vec3(0.9, 0.9, 0.9);
uniform vec3 color3 : source_color = vec3(0.5, 0.5, 0.5);
uniform bool con_librea = false;
uniform sampler2D librea : source_color, filter_linear_mipmap, repeat_disable;      // coches patrulla: ver herramientas/texturas/patrullas.py
uniform int vinilo = 0;
uniform float carbono = 0.0;
uniform sampler2D vinilos : filter_linear_mipmap, repeat_disable;
uniform float metal = 0.55;
uniform float rugoso = 0.32;
uniform float barniz = 1.0;
uniform float escamas = 1.0;
uniform float luz_calle = 0.4;
uniform samplerCube cubo : source_color, filter_linear_mipmap;
uniform vec4 golpes[8];          // abolladuras: posición en el coche y hondura
uniform int n_golpes = 0;
varying float roto;
varying vec3 loc;
varying vec3 nl;
void vertex() {
	loc = VERTEX;
	nl = NORMAL;
	roto = 0.0;
	for (int i = 0; i < n_golpes; i++) {
		vec3 d = loc - golpes[i].xyz;
		float k = smoothstep(0.85, 0.0, length(d));
		// la chapa se hunde hacia el centro, con arrugas
		VERTEX += normalize(vec3(-golpes[i].x, -0.1, -golpes[i].z * 0.45)) * golpes[i].w * k * (0.8 + 0.5 * sin(loc.y * 31.0 + loc.z * 23.0));
		roto = max(roto, k * min(1.0, golpes[i].w * 7.0));
	}
}
void fragment() {
	vec3 v = (INV_VIEW_MATRIX * vec4(-VIEW, 0.0)).xyz;
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vec3 base = color;
	if (con_librea) {
		vec3 a = abs(nl);
		vec2 u;
		float alto = clamp(1.0 - loc.y / 1.6, 0.004, 0.996) * 320.0;
		if (a.y > 0.62) u = vec2((2.4 - loc.z) / 4.8 * 1024.0, 640.0 + clamp((loc.x + 1.05) / 2.1, 0.004, 0.996) * 448.0);
		else if (a.z > 0.80) u = nl.z < 0.0 ? vec2(clamp((1.05 - loc.x) / 2.1, 0.0, 1.0) * 448.0, 1088.0 + alto) : vec2(700.0, 1100.0);
		else u = vec2((2.4 - loc.z * sign(nl.x)) / 4.8 * 1024.0, (nl.x > 0.0 ? 0.0 : 320.0) + alto);
		base = texture(librea, u / vec2(1024.0, 1408.0)).rgb;
	} else if (vinilo > 4) {
		// el dibujo se refleja en cada costado (siempre con el morro delante); los rótulos no, para que se lean en los dos
		float u = (2.4 - loc.z) / 4.8;
		float fila = float(vinilo - 5);
		float w = (fila + clamp(1.0 - loc.y / 1.2, 0.01, 0.99)) / 5.0;
		float lado = smoothstep(0.30, 0.50, abs(nl.x));
		vec3 t = texture(vinilos, vec2(u, w)).rgb;
		float b = texture(vinilos, vec2(nl.x > 0.0 ? u : 0.7667 - u, w)).b;
		float zona = step(abs(u - 0.38333), 0.075);
		base = mix(base, color2, t.r * lado);
		base = mix(base, color3, t.g * lado);
		vec3 tinta = dot(base, vec3(0.3, 0.6, 0.1)) > 0.18 ? vec3(0.01) : vec3(0.85);
		base = mix(base, tinta, b * zona * lado);
	} else if (vinilo > 0) {
		float a = 0.0;
		if (vinilo == 1) a = step(abs(abs(loc.x) - 0.21), 0.12) * step(0.25, nl.y + abs(nl.z) * 0.8);
		else if (vinilo == 2) a = step(0.5, abs(nl.x)) * (step(abs(loc.y - 0.40 - loc.z * 0.03), 0.045) + step(abs(loc.y - 0.53 - loc.z * 0.03), 0.015));
		else if (vinilo == 3) a = step(loc.y + 0.05 * loc.z, 0.60);
		else a = step(0.5, abs(nl.x)) * step(loc.z * 0.55 + 0.35, loc.y) * step(0.35, loc.y);
		base = mix(color, color2, clamp(a, 0.0, 1.0));
	}
	if (carbono > 0.0) {
		vec2 g = floor(vec2(loc.x, loc.z + loc.y) * 90.0);
		float cerca = smoothstep(7.0, 2.5, -VERTEX.z);
		base *= 1.0 + carbono * cerca * (step(2.0, mod(g.x + g.y, 4.0)) * 2.0 - 1.0);
	}
	if (roto > 0.02) {
		// arañazos: rayas finas, casi horizontales, que se abren hacia el centro del golpe
		float y = loc.y * 90.0 + sin(loc.z * 5.0 + loc.x * 4.0) * 2.2;
		float r = azar(vec2(floor(y), floor(loc.z * 2.3 + loc.x * 1.7 + azar(vec2(floor(y), 3.0)) * 5.0)));
		float raya = step(1.0 - roto * 0.42, r) * smoothstep(0.5, 0.15, abs(fract(y) - 0.5));
		base = mix(base * (1.0 - 0.35 * roto), vec3(0.30, 0.29, 0.28), raya * 0.8);
	}
	float cosv = clamp(dot(-v, n), 0.0, 1.0);
	float x = 1.0 - cosv;
	float f = 0.055 + 0.945 * x * x * x * x * x;
	vec3 r = reflect(v, n);
	vec3 nitido = reflejo(textureLod(cubo, r, 0.0).rgb, r);
	vec3 difuso = reflejo(textureLod(cubo, r, 4.5).rgb, r) * mix(1.0, 0.45, dia);
	float brilla = azar(floor(loc.xy * 700.0) + floor(loc.z * 700.0)) * smoothstep(7.0, 2.0, -VERTEX.z) * escamas;
	// el borde se oscurece hacia el tono complementario: da volumen al color plano (amarillos, blancos)
	vec3 tono = base * mix(0.42, 1.0, pow(cosv, 0.7)) * (0.94 + 0.12 * brilla);
	ALBEDO = tono;
	METALLIC = metal;
	ROUGHNESS = rugoso;
	SPECULAR = 0.6;
	CLEARCOAT = barniz;
	CLEARCOAT_ROUGHNESS = 0.05;
	float cenital = clamp(n.y * 0.7 + 0.3, 0.0, 1.0);
	// filo de cielo en los cantos y rebote del neón en los bajos
	vec3 filo = vec3(0.16, 0.20, 0.34) * x * x * x * barniz;
	vec3 bajo = neon_color * clamp(-n.y * 0.8 + 0.1, 0.0, 1.0) * smoothstep(0.75, 0.12, loc.y) * 0.8;
	EMISSION = nitido * f * barniz * 1.8 + difuso * tono * metal * 1.6 + tono * SODIO * luz_calle * cenital * 0.60 + filo + bajo * (tono + 0.08);
}
