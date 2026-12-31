import { monument } from "../landmark";
import { rect } from "../model";

export default monument({
  lat: -34.60374, lon: -58.38157, size: 400,
  mask: [[[-9, -9], [9, -9], [9, 9], [-9, 9]]],
  build(m) {
    m.color("#cfc9bd").box(0, 0, 0, 13, 0.5, 13).box(0, 0.5, 0, 10.5, 0.5, 10.5);
    m.color("#f0ece2").loft([{ ring: rect(6.8, 6.8), y: 1 }, { ring: rect(3.5, 3.5), y: 63 }]);
    m.color("#e6e0d3").pyramid(0, 63, 0, 3.5, 3.5, 4.5);
    m.around(4, () => { m.color("#47433c").box(1.62, 63.6, 0, 0.5, 1.1, 0.8); });
    m.color("#47433c").box(3.4, 1, 0, 0.3, 2.4, 1.2);
    m.color("#d5cfc2");
    for (const y of [12, 24, 36, 48]) { const w = 6.8 - (3.3 * (y - 1)) / 62; m.box(0, y, 0, w + 0.1, 0.28, w + 0.1); }
  },
});
