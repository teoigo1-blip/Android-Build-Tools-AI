shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, fog_disabled;
// Profundidad desde el sol en dos canales: el mapa es de 16 bits por canal.
varying float h;
void vertex() { h = -(MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).z / 260.0; }
void fragment() { float e = floor(h * 64.0); ALBEDO = vec3(e / 64.0, h * 64.0 - e, 0.0); }
