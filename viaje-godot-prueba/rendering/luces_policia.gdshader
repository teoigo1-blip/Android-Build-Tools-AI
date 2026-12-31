shader_type spatial;
render_mode unshaded, shadows_disabled;
uniform bool encendida = false;
varying float lado;
void vertex() { lado = VERTEX.x; }
void fragment() {
	float p = step(0.5, fract(TIME * 2.6)) * step(0.35, fract(TIME * 10.4));
	float q = step(fract(TIME * 2.6), 0.5) * step(0.35, fract(TIME * 10.4));
	ALBEDO = COLOR.a < 0.02 ? COLOR.rgb * (encendida ? mix(0.25, 7.0, lado > 0.0 ? p : q) : 0.35) : COLOR.rgb * 0.3;
}
