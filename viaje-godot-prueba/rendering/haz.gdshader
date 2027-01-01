shader_type spatial;
render_mode unshaded, blend_add, fog_disabled, cull_disabled, depth_draw_never, shadows_disabled;
global uniform float dia;
uniform vec3 color : source_color;
void fragment() { ALBEDO = color * pow(UV.y * 2.0 < 1.0 ? UV.y * 2.0 : 1.0, 1.6) * (0.16 + 0.18 * dia) * smoothstep(4.0, 16.0, -VERTEX.z); }
