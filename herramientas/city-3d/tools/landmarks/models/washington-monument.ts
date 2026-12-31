import { monument } from "../landmark";
import { circle, rect } from "../model";

export default monument({
  lat: 38.88947, lon: -77.03524, size: 400,
  mask: [[[-12, -12], [12, -12], [12, 12], [-12, 12]]],
  build(m) {
    m.color("#d9d3c6").prism(circle(34, 48), 0, 0.5);
    const wide = (y: number) => 16.8 - ((16.8 - 10.5) * y) / 152.4;
    // The marble changes tone a third of the way up: work stopped there for 23 years.
    const tier = (y0: number, y1: number, c: string) => m.color(c).loft([{ ring: rect(wide(y0), wide(y0)), y: y0 }, { ring: rect(wide(y1), wide(y1)), y: y1 }]);
    tier(0.5, 46, "#efeadd");
    tier(46, 152.4, "#e3dac8");
    m.color("#efeadd").pyramid(0, 152.4, 0, 10.5, 10.5, 16.8);
    m.around(4, () => { m.color("#5a564e"); for (const z of [-1.9, 1.9]) m.box(4.55, 154, z, 0.5, 0.8, 1); m.box(8.35, 0.5, 0, 0.3, 4.6, 2.6); });
    m.around(50, () => { m.color("#c9ccd0").cylinder(30, 0.5, 0, 0.16, 7.6, 4).color("#b2524c").box(30, 6.7, 0.95, 0.12, 1.1, 1.8); });
  },
});
