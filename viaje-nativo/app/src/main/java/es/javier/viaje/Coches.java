package es.javier.viaje;

/** Carrocerías genéricas propias: secciones redondeadas unidas con normales suaves. */
final class Coches {
    static final String[] NOMBRES = {"Deportivo", "Compacto", "Berlina", "Todoterreno", "Furgoneta", "Taxi"};
    private static final int[] COLOR = {0xf4581c, 0x2f7fd1, 0xb8bcc4, 0x3c6b3f, 0xf2f2ee, 0xf4f4f4};
    // por sección: z, semiancho, bajo, alto
    private static final float[][] CUERPO = {
            {-2.15f, .86f, .48f, .92f, -1.9f, .99f, .34f, 1.04f, -1.2f, 1.02f, .3f, 1.08f, -.3f, .93f, .3f, .95f, .8f, .96f, .3f, .92f, 1.6f, .98f, .32f, .80f, 2.15f, .82f, .36f, .62f, 2.3f, .6f, .42f, .52f},
            {-1.85f, .82f, .48f, 1.02f, -1.65f, .92f, .36f, 1.14f, 0, .92f, .34f, 1.05f, 1.2f, .92f, .34f, .98f, 1.8f, .84f, .38f, .80f, 1.95f, .65f, .45f, .65f},
            {-2.3f, .8f, .5f, .95f, -2.05f, .93f, .36f, 1.08f, -.5f, .94f, .34f, 1.05f, 1f, .94f, .34f, 1f, 2f, .86f, .38f, .80f, 2.3f, .66f, .45f, .66f},
            {-2.1f, .9f, .62f, 1.3f, -1.9f, 1f, .5f, 1.42f, 0, 1f, .48f, 1.34f, 1.3f, 1f, .48f, 1.24f, 1.95f, .92f, .52f, 1.06f, 2.1f, .75f, .62f, .9f},
            {-2.4f, .92f, .5f, 1.26f, -2.2f, .99f, .4f, 1.34f, .9f, .99f, .4f, 1.3f, 1.9f, .93f, .42f, 1.08f, 2.3f, .75f, .5f, .82f},
            {-2.3f, .8f, .5f, .95f, -2.05f, .93f, .36f, 1.08f, -.5f, .94f, .34f, 1.05f, 1f, .94f, .34f, 1f, 2f, .86f, .38f, .80f, 2.3f, .66f, .45f, .66f}};
    private static final float[][] CABINA = {
            {-1.55f, .7f, .9f, 1.06f, -1.0f, .74f, .9f, 1.38f, -.35f, .72f, .85f, 1.45f, .1f, .7f, .85f, 1.37f, 1.0f, .66f, .82f, .9f},
            {-1.72f, .82f, 1f, 1.3f, -1.45f, .82f, 1f, 1.7f, 0, .8f, .95f, 1.72f, .35f, .78f, .95f, 1.62f, 1.05f, .76f, .9f, 1.02f},
            {-1.6f, .72f, .98f, 1.1f, -.95f, .78f, .98f, 1.55f, .05f, .78f, .95f, 1.58f, .4f, .76f, .95f, 1.45f, 1.05f, .74f, .9f, 1.02f},
            {-2f, .9f, 1.25f, 1.75f, -1.75f, .9f, 1.25f, 2.02f, .2f, .88f, 1.2f, 2.02f, .5f, .86f, 1.2f, 1.9f, 1.05f, .85f, 1.15f, 1.3f},
            {-2.3f, .92f, 1.2f, 2f, -2.05f, .93f, 1.2f, 2.22f, .9f, .92f, 1.2f, 2.2f, 1.25f, .9f, 1.15f, 2f, 1.85f, .85f, 1.05f, 1.15f},
            {-1.6f, .72f, .98f, 1.1f, -.95f, .78f, .98f, 1.55f, .05f, .78f, .95f, 1.58f, .4f, .76f, .95f, 1.45f, 1.05f, .74f, .9f, 1.02f}};
    private static final float[] EJE = {1.4f, 1.25f, 1.45f, 1.38f, 1.6f, 1.45f};
    private static final float[] RADIO = {.44f, .39f, .4f, .53f, .42f, .4f};

    static float[] crear(int k) {
        Malla m = new Malla();
        loft(m, CUERPO[k], COLOR[k], Malla.PINTURA, .55f, LADOS);
        loft(m, CABINA[k], 0x0d141f, Malla.CRISTAL, .6f, LADOS);
        float[] c = CABINA[k];
        // techo de chapa sobre la parte alta del habitáculo
        float z0 = c[4], z1 = c[8], alto = Math.max(c[7], c[11]);
        m.caja(0, alto - .01f, (z0 + z1) / 2, c[5] * 1.35f, .05f, (z1 - z0) * .9f, k == 0 ? 0x14151a : COLOR[k], Malla.PINTURA);
        float atras = CUERPO[k][0], delante = CUERPO[k][CUERPO[k].length - 4];
        float yt = CUERPO[k][3], w = CUERPO[k][1];
        if (k == 0) {
            m.caja(0, 1.3f, -1.92f, 2.0f, .05f, .42f, 0x101116, Malla.PINTURA);
            for (float x : new float[]{-1f, 1f}) m.caja(x, 1.3f, -1.92f, .05f, .2f, .5f, 0x101116, Malla.PINTURA);
            for (float x : new float[]{-.6f, .6f}) m.caja(x, 1.14f, -1.9f, .07f, .3f, .14f, 0x101116, Malla.LISO);
            for (float x = -.72f; x <= .73f; x += .24f) m.caja(x, .42f, atras - .02f, .04f, .18f, .3f, 0x17181d, Malla.LISO);
            for (float x : new float[]{-.55f, -.38f, .38f, .55f}) tubo(m, x, .58f, atras - .04f, .075f);
        }
        for (float x : new float[]{-w * 1.02f, w * 1.02f}) m.caja(x, .38f, 0, .1f, .14f, EJE[k] * 1.3f, 0x15161b, Malla.LISO);
        m.caja(0, .34f, delante - .12f, w * 1.5f, .08f, .3f, 0x15161b, Malla.LISO);
        if (k == 5) m.caja(0, alto + .14f, (z0 + z1) / 2, .5f, .18f, .3f, 0x33ff66, Malla.LUZ);
        // franja trasera, pilotos, faros, matrícula y retrovisores
        m.caja(0, yt - .14f, atras - .01f, w * 1.75f, .2f, .05f, 0x0b0c10, Malla.CRISTAL);
        m.caja(0, yt - .13f, atras - .05f, w * 1.55f, .035f, .03f, 0xff1a14, Malla.LUZ);
        for (float x : new float[]{-w * .68f, w * .68f}) {
            m.caja(x, yt - .13f, atras - .05f, .34f, .09f, .04f, 0xff2a20, Malla.LUZ);
            m.caja(x * .8f, CUERPO[k][CUERPO[k].length - 1] + .03f, delante + .02f, .3f, .07f, .05f, 0xfff2cc, Malla.LUZ);
        }
        m.caja(0, .66f, atras - .04f, .52f, .15f, .03f, 0xf4f4f4, Malla.LISO);
        float zr = c[c.length - 4] - .25f, yr = c[c.length - 2] + .18f;
        for (float x : new float[]{-.98f, .98f}) m.caja(x, yr, zr, .24f, .14f, .14f, COLOR[k], Malla.PINTURA);
        for (float x : new float[]{-.94f, .94f})
            for (float z : new float[]{-EJE[k], EJE[k]}) rueda(m, x, RADIO[k], z, RADIO[k], .34f);
        return m.datos();
    }

    private static final int LADOS = 24;
    private static final int[] PINTURAS = {0xd8d8dc, 0x2b2e35, 0xa8232a, 0x1f4f8f, 0xf2f2ee, 0x6b6f76};

    /** Coche aparcado, de poco detalle, colocado en el mapa. */
    static void aparcado(Malla m, float x, float y, float z, float ux, float uz, int azar) {
        int k = azar % 3 == 0 ? 1 : azar % 3 == 1 ? 2 : 3;
        Malla t = new Malla();
        loft(t, CUERPO[k], PINTURAS[azar % PINTURAS.length], Malla.PINTURA, .55f, 10);
        loft(t, CABINA[k], 0x0d141f, Malla.CRISTAL, .6f, 8);
        for (float a : new float[]{-.9f, .9f})
            for (float b : new float[]{-EJE[k], EJE[k]}) t.caja(a, RADIO[k], b, .3f, RADIO[k] * 1.7f, RADIO[k] * 1.7f, 0x0e0f12, Malla.LISO);
        for (int i = 0; i < t.n; i += Malla.PASO) {
            float lx = t.d[i], lz = t.d[i + 2], nx = t.d[i + 3], nz = t.d[i + 5];
            int c = ((int) (t.d[i + 6] * 255 + .5f) << 16) | ((int) (t.d[i + 7] * 255 + .5f) << 8) | (int) (t.d[i + 8] * 255 + .5f);
            m.v(x + lx * uz + lz * ux, y + t.d[i + 1], z - lx * ux + lz * uz, nx * uz + nz * ux, t.d[i + 4], -nx * ux + nz * uz,
                    c, 0, 0, (int) t.d[i + 11]);
        }
    }

    private static float[][] seccion(float[] s, int i, float forma, int lados) {
        float z = s[i * 4], w = s[i * 4 + 1], b = s[i * 4 + 2], t = s[i * 4 + 3];
        float[][] r = new float[lados][];
        for (int k = 0; k < lados; k++) {
            double a = k * 2 * Math.PI / lados;
            float c = (float) Math.cos(a), n = (float) Math.sin(a);
            float x = w * Math.signum(c) * (float) Math.pow(Math.abs(c), forma);
            float y = (t + b) / 2 + (t - b) / 2 * Math.signum(n) * (float) Math.pow(Math.abs(n), forma);
            if (n > 0) x *= 1 - .1f * n * n;  // hombros recogidos
            r[k] = new float[]{x, y, z};
        }
        return r;
    }

    private static void loft(Malla m, float[] s, int color, int mat, float forma, int lados) {
        int n = s.length / 4;
        float[][][] p = new float[n][][], nor = new float[n][lados][];
        for (int i = 0; i < n; i++) p[i] = seccion(s, i, forma, lados);
        for (int i = 0; i < n; i++)
            for (int k = 0; k < lados; k++) {
                float[] a = p[i][(k + lados - 1) % lados], b = p[i][(k + 1) % lados], c = p[Math.max(0, i - 1)][k], d = p[Math.min(n - 1, i + 1)][k];
                float ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
                float x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
                float l = (float) Math.max(1e-6, Math.sqrt(x * x + y * y + z * z));
                nor[i][k] = new float[]{x / l, y / l, z / l};
            }
        for (int i = 0; i + 1 < n; i++)
            for (int k = 0; k < lados; k++) {
                int j = (k + 1) % lados;
                int[][] v = {{i, k}, {i, j}, {i + 1, j}, {i, k}, {i + 1, j}, {i + 1, k}};
                for (int[] q : v) {
                    float[] a = p[q[0]][q[1]], e = nor[q[0]][q[1]];
                    m.v(a[0], a[1], a[2], e[0], e[1], e[2], color, 0, 0, mat);
                }
            }
        for (int i : new int[]{0, n - 1}) {
            float nz = i == 0 ? -1 : 1, y = (s[i * 4 + 2] + s[i * 4 + 3]) / 2, z = s[i * 4];
            for (int k = 0; k < lados; k++) {
                float[] a = p[i][k], b = p[i][(k + 1) % lados];
                m.v(0, y, z, 0, 0, nz, color, 0, 0, mat);
                m.v(a[0], a[1], a[2], 0, 0, nz, color, 0, 0, mat);
                m.v(b[0], b[1], b[2], 0, 0, nz, color, 0, 0, mat);
            }
        }
    }

    private static void tubo(Malla m, float x, float y, float z, float r) {
        disco(m, x, y, z, r, 0x9aa0a8);
        disco(m, x, y, z - .005f, r * .6f, 0x050506);
    }

    private static void disco(Malla m, float x, float y, float z, float r, int color) {
        for (int i = 0; i < 16; i++) {
            double a = i * Math.PI / 8, b = (i + 1) * Math.PI / 8;
            m.v(x, y, z, 0, 0, -1, color, 0, 0, Malla.LISO);
            m.v(x + r * (float) Math.cos(a), y + r * (float) Math.sin(a), z, 0, 0, -1, color, 0, 0, Malla.LISO);
            m.v(x + r * (float) Math.cos(b), y + r * (float) Math.sin(b), z, 0, 0, -1, color, 0, 0, Malla.LISO);
        }
    }

    private static void rueda(Malla m, float x, float y, float z, float r, float ancho) {
        int n = 28;
        float x0 = x - ancho / 2, x1 = x + ancho / 2, fuera = x > 0 ? x1 + .005f : x0 - .005f, lado = Math.signum(x);
        for (int i = 0; i < n; i++) {
            double a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n;
            float sa = (float) Math.sin(a), ca = (float) Math.cos(a), sb = (float) Math.sin(b), cb = (float) Math.cos(b);
            // banda de rodadura
            float[][] v = {{x0, sa, ca}, {x1, sa, ca}, {x1, sb, cb}, {x0, sa, ca}, {x1, sb, cb}, {x0, sb, cb}};
            for (float[] q : v) m.v(q[0], y + r * q[1], z + r * q[2], 0, q[1], q[2], 0x0e0f12, 0, 0, Malla.LISO);
            anillo(m, fuera, y, z, 0, r, sa, ca, sb, cb, 0x131418, lado);
            anillo(m, fuera + lado * .004f, y, z, r * .56f, r * .66f, sa, ca, sb, cb, 0xd5d8de, lado);
            if (i % 6 < 2) anillo(m, fuera + lado * .006f, y, z, 0, r * .58f, sa, ca, sb, cb, 0xb9bec6, lado);
        }
    }

    private static void anillo(Malla m, float x, float y, float z, float r0, float r1, float sa, float ca, float sb, float cb, int color, float lado) {
        float[][] v = {{r0, sa, ca}, {r1, sa, ca}, {r1, sb, cb}, {r0, sa, ca}, {r1, sb, cb}, {r0, sb, cb}};
        for (float[] q : v) m.v(x, y + q[0] * q[1], z + q[0] * q[2], lado, 0, 0, color, 0, 0, Malla.PINTURA);
    }
}
