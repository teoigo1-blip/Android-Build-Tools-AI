package es.javier.viaje;

import java.util.Random;

/** Texturas generadas al arrancar y guardadas en memoria: ruido Perlin repetible en tres canales. */
final class Texturas {
    static final int LADO = 256;

    /** RGBA: R = ruido de base (32 celdas), G = otra semilla, B = grano fino, A = 255. */
    private static byte[] hecha;

    static synchronized byte[] ruido() {
        if (hecha != null) return hecha;
        byte[] d = new byte[LADO * LADO * 4];
        float[][] a = perlin(32, 1), b = perlin(32, 2), c = perlin(128, 3);
        for (int y = 0; y < LADO; y++)
            for (int x = 0; x < LADO; x++) {
                int i = (y * LADO + x) * 4;
                d[i] = octeto(a[y][x]); d[i + 1] = octeto(b[y][x]); d[i + 2] = octeto(c[y][x]); d[i + 3] = (byte) 255;
            }
        hecha = d;
        return d;
    }

    private static byte octeto(float v) { return (byte) Math.max(0, Math.min(255, Math.round(128 + v * 180))); }

    private static float[][] perlin(int celdas, int semilla) {
        Random r = new Random(semilla);
        float[] gx = new float[celdas * celdas], gy = new float[celdas * celdas];
        for (int i = 0; i < gx.length; i++) {
            double a = r.nextDouble() * Math.PI * 2;
            gx[i] = (float) Math.cos(a);
            gy[i] = (float) Math.sin(a);
        }
        float[][] s = new float[LADO][LADO];
        float paso = celdas / (float) LADO;
        for (int y = 0; y < LADO; y++)
            for (int x = 0; x < LADO; x++) {
                float u = (x + .5f) * paso, v = (y + .5f) * paso;
                int i = (int) u, j = (int) v;
                float fx = u - i, fy = v - j;
                float n00 = punto(gx, gy, celdas, i, j, fx, fy), n10 = punto(gx, gy, celdas, i + 1, j, fx - 1, fy);
                float n01 = punto(gx, gy, celdas, i, j + 1, fx, fy - 1), n11 = punto(gx, gy, celdas, i + 1, j + 1, fx - 1, fy - 1);
                float sx = curva(fx), sy = curva(fy);
                float abajo = n00 + (n10 - n00) * sx, arriba = n01 + (n11 - n01) * sx;
                s[y][x] = abajo + (arriba - abajo) * sy;
            }
        return s;
    }

    private static float punto(float[] gx, float[] gy, int c, int i, int j, float x, float y) {
        int k = (j % c) * c + (i % c);
        return gx[k] * x + gy[k] * y;
    }

    private static float curva(float t) { return t * t * t * (t * (t * 6 - 15) + 10); }
}
