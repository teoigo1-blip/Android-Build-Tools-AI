package es.javier.viaje;

import java.util.Random;

/** Humo de neumáticos y chispas: partículas que siempre miran a la cámara. Solo lo usa el hilo de dibujo. */
final class Efectos {
    private static final int MAX = 320, ESTELA = 16;
    private final float[][] p = new float[MAX][9];  // x y z vx vy vz vida duración tipo
    private final Random azar = new Random();
    private int sig, golpesVistos;
    private float cuentaHumo;
    static final int VERTICES = MAX * 6 + 2 * ESTELA * 6;
    final float[] datos = new float[VERTICES * Malla.PASO];
    private final float[][] cola = new float[2][ESTELA * 3];
    private int nCola, hora;
    private float cuentaCola, cuentaAire, fuerzaEstela;
    int vertices;

    private void nueva(float x, float y, float z, float vx, float vy, float vz, float dura, int tipo) {
        float[] q = p[sig++ % MAX];
        q[0] = x; q[1] = y; q[2] = z; q[3] = vx; q[4] = vy; q[5] = vz; q[6] = dura; q[7] = dura; q[8] = tipo;
    }

    private float al(float n) { return (azar.nextFloat() - .5f) * n; }

    void limpiar() { for (float[] q : p) q[6] = 0; nCola = 0; }

    void actualizar(Juego j, float dt, int h, boolean lluvia) {
        hora = h;
        if (dt <= 0) return;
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
        // polvo al sol, hojas al atardecer y pavesas de noche flotando alrededor
        cuentaAire += lluvia || j.enTunel ? 0 : dt * 14;
        for (; cuentaAire >= 1; cuentaAire--) {
            float d = 4 + azar.nextFloat() * 26;
            nueva(j.x + fx * d + al(22), j.suelo + .4f + azar.nextFloat() * 4, j.z + fz * d + al(22),
                    al(.8f) + .5f, al(.4f), al(.8f), 2.5f + azar.nextFloat() * 2, 2);
        }
        // estelas de los pilotos traseros
        float rapido = Math.max(0, Math.min(1, (Math.abs(j.vel) - 14) / 25));
        fuerzaEstela += ((j.usandoNitro ? 1 : rapido * .65f) - fuerzaEstela) * Math.min(1, dt * 5);
        cuentaCola += dt;
        if (nCola == 0 || cuentaCola > .016f) {
            cuentaCola = 0;
            for (int l = 0; l < 2; l++) {
                System.arraycopy(cola[l], 0, cola[l], 3, (ESTELA - 1) * 3);
                float lado = l == 0 ? -.68f : .68f;
                cola[l][0] = j.x - fx * 2.15f + fz * lado;
                cola[l][1] = j.suelo + .92f + j.acera;
                cola[l][2] = j.z - fz * 2.15f - fx * lado;
            }
            nCola = Math.min(ESTELA, nCola + 1);
        }
        for (float[] q : p) {
            if (q[6] <= 0) continue;
            q[6] -= dt;
            // las chispas rebotan en el suelo perdiendo energía
            if (q[8] == 1 && q[1] < j.suelo + .2f && q[4] < 0) { q[1] = j.suelo + .2f; q[4] *= -.45f; q[3] *= .7f; q[5] *= .7f; }
            if (q[8] == 2) { q[3] += al(2) * dt; q[4] += al(2) * dt; q[5] += al(2) * dt; }
            q[0] += q[3] * dt; q[1] += q[4] * dt; q[2] += q[5] * dt;
            if (q[8] == 1) q[4] -= 14 * dt;
            else if (q[8] == 0) { q[3] *= 1 - dt; q[5] *= 1 - dt; }
        }
    }

    private int v(int n, float x, float y, float z, float alfa, float r, float g, float b, float u, float w, int m) {
        datos[n++] = x; datos[n++] = y; datos[n++] = z; datos[n++] = alfa; datos[n++] = 0; datos[n++] = 0;
        datos[n++] = r; datos[n++] = g; datos[n++] = b; datos[n++] = u; datos[n++] = w; datos[n++] = m;
        return n;
    }

    /** Rellena los triángulos según los ejes de la cámara (derecha y arriba). */
    void construir(float rx, float ry, float rz, float ux, float uy, float uz) {
        int n = 0;
        for (float[] q : p) {
            if (q[6] <= 0) continue;
            float edad = 1 - q[6] / q[7];
            boolean chispa = q[8] == 1, aire = q[8] == 2;
            float t, alfa, r, g, b;
            if (chispa) { t = .06f; alfa = 1 - edad * edad; r = 1; g = .72f - edad * .4f; b = .28f; }
            else if (aire) {
                alfa = .5f * Math.min(1, Math.min(edad, 1 - edad) * 5);
                if (hora == 2) { t = .035f; r = 1; g = .55f; b = .25f; alfa *= 1.4f; }
                else if (hora == 1) { t = .06f; r = .86f; g = .5f; b = .24f; }
                else { t = .03f; r = .93f; g = .9f; b = .8f; }
            } else { t = .3f + edad * 1.5f; alfa = .55f * (1 - edad) * Math.min(1, edad * 8); r = .86f; g = .87f; b = .9f; }
            float[][] e = {{-1, -1}, {1, -1}, {1, 1}, {-1, -1}, {1, 1}, {-1, 1}};
            for (float[] c : e)
                n = v(n, q[0] + (rx * c[0] + ux * c[1]) * t, q[1] + (ry * c[0] + uy * c[1]) * t, q[2] + (rz * c[0] + uz * c[1]) * t,
                        alfa, r, g, b, c[0] * .5f + .5f, c[1] * .5f + .5f, chispa || (aire && hora == 2) ? Malla.CHISPA : Malla.HUMO);
        }
        if (fuerzaEstela > .03f)
            for (int l = 0; l < 2; l++)
                for (int i = 0; i + 1 < nCola; i++) {
                    float[] c = cola[l];
                    int a = i * 3, z = a + 3;
                    if (Math.hypot(c[a] - c[z], c[a + 2] - c[z + 2]) > 6) break;
                    float aa = .7f * fuerzaEstela * (1 - i / (float) ESTELA), ab = .7f * fuerzaEstela * (1 - (i + 1) / (float) ESTELA);
                    float h0 = .07f * (1 - i / (float) ESTELA) + .01f, h1 = .07f * (1 - (i + 1) / (float) ESTELA) + .01f;
                    n = v(n, c[a], c[a + 1] - h0, c[a + 2], aa, 1, .2f, .12f, 0, 0, Malla.CHISPA);
                    n = v(n, c[z], c[z + 1] - h1, c[z + 2], ab, 1, .2f, .12f, 0, 0, Malla.CHISPA);
                    n = v(n, c[z], c[z + 1] + h1, c[z + 2], ab, 1, .45f, .25f, 0, 0, Malla.CHISPA);
                    n = v(n, c[a], c[a + 1] - h0, c[a + 2], aa, 1, .2f, .12f, 0, 0, Malla.CHISPA);
                    n = v(n, c[z], c[z + 1] + h1, c[z + 2], ab, 1, .45f, .25f, 0, 0, Malla.CHISPA);
                    n = v(n, c[a], c[a + 1] + h0, c[a + 2], aa, 1, .45f, .25f, 0, 0, Malla.CHISPA);
                }
        vertices = n / Malla.PASO;
    }
}
