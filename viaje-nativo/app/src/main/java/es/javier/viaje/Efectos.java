package es.javier.viaje;

import java.util.Random;

/** Humo de neumáticos y chispas: partículas que siempre miran a la cámara. Solo lo usa el hilo de dibujo. */
final class Efectos {
    private static final int MAX = 220;
    private final float[][] p = new float[MAX][9];  // x y z vx vy vz vida duración tipo
    private final Random azar = new Random();
    private int sig, golpesVistos;
    private float cuentaHumo;
    final float[] datos = new float[MAX * 6 * Malla.PASO];
    int vertices;

    private void nueva(float x, float y, float z, float vx, float vy, float vz, float dura, int tipo) {
        float[] q = p[sig++ % MAX];
        q[0] = x; q[1] = y; q[2] = z; q[3] = vx; q[4] = vy; q[5] = vz; q[6] = dura; q[7] = dura; q[8] = tipo;
    }

    private float al(float n) { return (azar.nextFloat() - .5f) * n; }

    void limpiar() { for (float[] q : p) q[6] = 0; }

    void actualizar(Juego j, float dt) {
        float fx = (float) Math.sin(j.ang), fz = (float) Math.cos(j.ang);
        boolean humo = (j.derrapando && Math.abs(j.vl) > 2) || (j.gas && Math.abs(j.vel) < 6 && j.usandoNitro);
        cuentaHumo += humo ? dt * 45 : 0;
        for (; cuentaHumo >= 1; cuentaHumo--)
            for (int l = -1; l <= 1; l += 2)
                nueva(j.x - fx * 1.5f + fz * l * .8f, j.suelo + .35f, j.z - fz * 1.5f - fx * l * .8f,
                        fx * j.vel * .15f + al(1.4f), .7f + al(.5f), fz * j.vel * .15f + al(1.4f), .9f + azar.nextFloat() * .5f, 0);
        if (j.golpes != golpesVistos) {
            golpesVistos = j.golpes;
            for (int i = 0; i < 40; i++)
                nueva(j.x + fx * 2 * Math.signum(j.vel + .01f), j.suelo + .5f, j.z + fz * 2 * Math.signum(j.vel + .01f),
                        al(11), 1 + azar.nextFloat() * 5, al(11), .35f + azar.nextFloat() * .35f, 1);
        }
        for (float[] q : p) {
            if (q[6] <= 0) continue;
            q[6] -= dt;
            q[0] += q[3] * dt; q[1] += q[4] * dt; q[2] += q[5] * dt;
            if (q[8] == 1) q[4] -= 14 * dt;
            else { q[3] *= 1 - dt; q[5] *= 1 - dt; }
        }
    }

    /** Rellena los triángulos según los ejes de la cámara (derecha y arriba). */
    void construir(float rx, float ry, float rz, float ux, float uy, float uz) {
        int n = 0;
        for (float[] q : p) {
            if (q[6] <= 0) continue;
            float edad = 1 - q[6] / q[7];
            boolean chispa = q[8] == 1;
            float t = chispa ? .06f : .3f + edad * 1.5f, alfa = chispa ? 1 - edad * edad : .55f * (1 - edad) * Math.min(1, edad * 8);
            float r = chispa ? 1 : .86f, g = chispa ? .7f - edad * .4f : .87f, b = chispa ? .25f : .9f;
            float[][] e = {{-1, -1}, {1, -1}, {1, 1}, {-1, -1}, {1, 1}, {-1, 1}};
            for (float[] c : e) {
                datos[n++] = q[0] + (rx * c[0] + ux * c[1]) * t;
                datos[n++] = q[1] + (ry * c[0] + uy * c[1]) * t;
                datos[n++] = q[2] + (rz * c[0] + uz * c[1]) * t;
                datos[n++] = alfa; datos[n++] = 0; datos[n++] = 0;
                datos[n++] = r; datos[n++] = g; datos[n++] = b;
                datos[n++] = c[0] * .5f + .5f; datos[n++] = c[1] * .5f + .5f;
                datos[n++] = chispa ? Malla.CHISPA : Malla.HUMO;
            }
        }
        vertices = n / Malla.PASO;
    }
}
