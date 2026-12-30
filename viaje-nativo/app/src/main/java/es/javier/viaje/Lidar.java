package es.javier.viaje;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

/** Rejilla de alturas medidas con láser (PNOA-LiDAR del IGN), leída del GeoTIFF que da su servicio. */
final class Lidar {
    final int ancho, alto;
    private final double lon0, lat0, pasoLon, pasoLat;
    private final float[] v;

    private Lidar(int ancho, int alto, double lon0, double lat0, double pasoLon, double pasoLat, float[] v) {
        this.ancho = ancho; this.alto = alto; this.lon0 = lon0; this.lat0 = lat0;
        this.pasoLon = pasoLon; this.pasoLat = pasoLat; this.v = v;
    }

    /** Metros en ese punto; NaN si cae fuera. */
    float en(double lat, double lon) {
        int i = (int) Math.floor((lon - lon0) / pasoLon), j = (int) Math.floor((lat0 - lat) / pasoLat);
        return i < 0 || j < 0 || i >= ancho || j >= alto ? Float.NaN : v[j * ancho + i];
    }

    /** Solo lo que manda el servicio: TIFF sin comprimir, en franjas, de 16 bits o coma flotante. Null si es otra cosa. */
    static Lidar leer(byte[] d) {
        try {
            if (d == null || d.length < 16 || d[0] != d[1] || (d[0] != 'I' && d[0] != 'M')) return null;
            ByteBuffer b = ByteBuffer.wrap(d).order(d[0] == 'I' ? ByteOrder.LITTLE_ENDIAN : ByteOrder.BIG_ENDIAN);
            int dir = b.getInt(4), n = b.getShort(dir) & 0xffff;
            int ancho = 0, alto = 0, bits = 0, compresion = 1, formato = 1, porFranja = 0;
            int[] franjas = null;
            double[] escala = null, ancla = null;
            for (int k = 0; k < n; k++) {
                int e = dir + 2 + k * 12, etiqueta = b.getShort(e) & 0xffff, tipo = b.getShort(e + 2), cuantos = b.getInt(e + 4);
                int tam = tipo == 3 ? 2 : tipo == 12 ? 8 : 4;
                int donde = cuantos * tam <= 4 ? e + 8 : b.getInt(e + 8);
                int primero = tipo == 3 ? b.getShort(donde) & 0xffff : tipo == 12 ? 0 : b.getInt(donde);
                if (etiqueta == 256) ancho = primero;
                else if (etiqueta == 257) alto = primero;
                else if (etiqueta == 258) bits = primero;
                else if (etiqueta == 259) compresion = primero;
                else if (etiqueta == 278) porFranja = primero;
                else if (etiqueta == 339) formato = primero;
                else if (etiqueta == 273) {
                    franjas = new int[cuantos];
                    for (int q = 0; q < cuantos; q++) franjas[q] = tipo == 3 ? b.getShort(donde + q * 2) & 0xffff : b.getInt(donde + q * 4);
                } else if (etiqueta == 33550 || etiqueta == 33922) {
                    double[] x = new double[cuantos];
                    for (int q = 0; q < cuantos; q++) x[q] = b.getDouble(donde + q * 8);
                    if (etiqueta == 33550) escala = x; else ancla = x;
                }
            }
            if (compresion != 1 || franjas == null || escala == null || ancla == null || (bits != 16 && bits != 32)
                    || ancho <= 0 || alto <= 0 || (long) ancho * alto > 4_000_000L) return null;
            float[] v = new float[ancho * alto];
            int filas = porFranja > 0 ? Math.min(porFranja, alto) : alto, i = 0;
            for (int f = 0; f < franjas.length && i < v.length; f++)
                for (int q = 0; q < filas * ancho && i < v.length; q++) {
                    int p = franjas[f] + q * bits / 8;
                    float x = bits == 32 ? b.getFloat(p) : formato == 2 ? b.getShort(p) : b.getShort(p) & 0xffff;
                    v[i++] = x > -500 && x < 4000 ? x : 0;
                }
            return new Lidar(ancho, alto, ancla[3], ancla[4], escala[0], escala[1], v);
        } catch (RuntimeException e) {
            return null;
        }
    }
}
