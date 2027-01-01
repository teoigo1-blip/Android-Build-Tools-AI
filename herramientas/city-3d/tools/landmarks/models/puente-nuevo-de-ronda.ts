/**
 * Puente Nuevo de Ronda (Málaga). Añadido para el juego Málaga Nocturna; no forma parte de city-3d original.
 * Medidas conocidas de la obra: 98 m de alto sobre el Guadalevín y 66 m de largo. El tablero lo pone la calle del juego:
 * el modelo cuelga por debajo de y = 0, con la calle a lo largo de z.
 */
import { monument } from "../landmark";

export const LAMP = "#ffcf8a", STONE = "#c9a877", DARK = "#5a4630", PALE = "#d8bd90";
export default monument({
  lat: 36.74072, lon: -5.16588, size: 250,
  mask: [[[-7, -34], [7, -34], [7, 34], [-7, 34]]],
  build(m) {
    m.at(0, 0, 0, () => {
      // cuerpo alto: tres ojos, el central muy hondo con la cámara encima
      m.at(0, -38, 0, () => m.color(STONE).arcade(66, 36.4, 13, [
        { x: 0, w: 14, h: 24 }, { x: -22.5, w: 10, h: 28 }, { x: 22.5, w: 10, h: 28 }]));
      // cuerpo bajo: el gran machón doble con su arco
      m.at(0, -98, 0, () => m.color(STONE).arcade(40, 60, 14.6, [{ x: 0, w: 15, h: 44 }]));
      // ventana de la cámara sobre el ojo central y su balcón
      for (const s of [-1, 1]) {
        m.color(DARK).box(0, -10.6, s * 6.52, 2.6, 4.2, 0.1); m.color(LAMP).box(0, -10.4, s * 6.6, 1.9, 3.4, 0.06); m.color(PALE).box(0, -11.4, s * 7.1, 5, 0.6, 1.6);
        // impostas y contrafuertes
        m.color(PALE).box(0, -38.4, s * 6.9, 66, 0.9, 0.9).box(0, -2.2, s * 6.7, 66, 0.8, 0.7);
        for (const x of [-13.5, 13.5, -31, 31]) m.color(PALE).box(x, -38, s * 6.7, 2.4, 35.6, 0.8);
        for (const x of [-14, 14]) m.color(PALE).box(x, -98, s * 7.5, 3.4, 59.6, 1.2);
        // focos al pie de cada pilar
        for (const x of [-13.5, 13.5]) m.color(LAMP).box(x, -37.3, s * 7.4, 1.2, 0.4, 0.5);
      }
    }, Math.PI / 2);
  },
});
