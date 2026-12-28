package es.javier.viaje;

/** Carrocerías genéricas propias, generadas por extrusión de un perfil lateral. */
final class Coches {
    static final String[] NOMBRES = {"Deportivo", "Compacto", "Berlina", "Todoterreno", "Furgoneta", "Taxi"};
    private static final int[] COLOR = {0xf4581c, 0x2f7fd1, 0xb8bcc4, 0x3c6b3f, 0xf2f2ee, 0xf4f4f4};
    // pares (z, y)
    private static final float[][] CHAPA = {
            {-2.1f, .42f, 2.1f, .42f, 2.15f, .66f, 1.55f, .84f, .7f, .98f, -1.6f, 1.04f, -2.12f, .92f},
            {-1.75f, .45f, 1.8f, .45f, 1.85f, .8f, 1.5f, .98f, .8f, 1.08f, -1.75f, 1.12f},
            {-2.25f, .45f, 2.15f, .45f, 2.2f, .75f, 1.7f, .95f, .85f, 1.05f, -1.55f, 1.08f, -2.25f, 1f},
            {-2f, .62f, 2f, .62f, 2.08f, 1.02f, 1.7f, 1.22f, .85f, 1.32f, -2.05f, 1.36f},
            {-2.3f, .5f, 2.1f, .5f, 2.2f, .95f, 1.75f, 1.25f, -2.3f, 1.3f},
            {-2.25f, .45f, 2.15f, .45f, 2.2f, .75f, 1.7f, .95f, .85f, 1.05f, -1.55f, 1.08f, -2.25f, 1f}};
    private static final float[][] VIDRIO = {
            {-1.35f, 1.0f, .75f, .97f, -.05f, 1.46f, -.85f, 1.48f},
            {-1.68f, 1.08f, .78f, 1.05f, .2f, 1.68f, -1.5f, 1.7f},
            {-1.45f, 1.04f, .8f, 1.02f, .15f, 1.56f, -.95f, 1.57f},
            {-1.95f, 1.32f, .82f, 1.29f, .35f, 2f, -1.85f, 2.02f},
            {-2.25f, 1.26f, 1.7f, 1.22f, 1.15f, 2.15f, -2.2f, 2.2f},
            {-1.45f, 1.04f, .8f, 1.02f, .15f, 1.56f, -.95f, 1.57f}};
    private static final float[] EJE = {1.38f, 1.22f, 1.42f, 1.35f, 1.55f, 1.42f};
    private static final float[] RADIO = {.42f, .38f, .39f, .52f, .4f, .39f};

    static float[] crear(int k) {
        Malla m = new Malla();
        extruir(m, CHAPA[k], .93f, COLOR[k], Malla.PINTURA);
        extruir(m, VIDRIO[k], .76f, 0x1a2533, Malla.CRISTAL);
        float[] v = VIDRIO[k];
        float zt = (v[4] + v[6]) / 2, yt = (v[5] + v[7]) / 2, largo = v[4] - v[6];
        m.caja(0, yt + .03f, zt, 1.55f, .07f, largo, COLOR[k], Malla.PINTURA);
        if (k == 0) {
            m.caja(0, 1.22f, -1.95f, 1.9f, .07f, .38f, 0x14151a, Malla.LISO);
            for (float x : new float[]{-.78f, .78f}) m.caja(x, 1.1f, -1.9f, .08f, .2f, .1f, 0x14151a, Malla.LISO);
        }
        if (k == 5) m.caja(0, yt + .17f, zt, .5f, .18f, .3f, 0x33ff66, Malla.LUZ);
        for (float x : new float[]{-.98f, .98f})
            for (float z : new float[]{-EJE[k], EJE[k]}) {
                rueda(m, x, RADIO[k], z, RADIO[k], .32f, 0x111216);
                rueda(m, x, RADIO[k], z, RADIO[k] * .62f, .35f, 0xc9ccd2);
            }
        float atras = 0, delante = 0;
        for (int i = 0; i < CHAPA[k].length; i += 2) {
            atras = Math.min(atras, CHAPA[k][i]);
            delante = Math.max(delante, CHAPA[k][i]);
        }
        for (float x : new float[]{-.62f, .62f}) {
            m.caja(x, .82f, atras - .02f, .46f, .11f, .06f, 0xff2a2a, Malla.LUZ);
            m.caja(x, .68f, delante + .02f, .46f, .09f, .06f, 0xfff6cc, Malla.LUZ);
        }
        m.caja(0, .62f, atras - .02f, .6f, .16f, .04f, 0xf4f4f4, Malla.LISO);
        return m.datos();
    }

    private static void extruir(Malla m, float[] p, float medio, int color, int mat) {
        int n = p.length / 2;
        for (int i = 0; i < n; i++) {
            int j = (i + 1) % n;
            float z0 = p[2 * i], y0 = p[2 * i + 1], z1 = p[2 * j], y1 = p[2 * j + 1];
            m.quad(Malla.p(-medio, y0, z0), Malla.p(medio, y0, z0), Malla.p(medio, y1, z1), Malla.p(-medio, y1, z1), color, mat, false, 1, 1);
        }
        for (int i = 1; i + 1 < n; i++)
            for (float x : new float[]{-medio, medio})
                m.tri(Malla.p(x, p[1], p[0]), Malla.p(x, p[2 * i + 1], p[2 * i]), Malla.p(x, p[2 * i + 3], p[2 * i + 2]),
                        color, mat, false, new float[]{0, 0}, new float[]{1, 0}, new float[]{1, 1});
    }

    private static void rueda(Malla m, float x, float y, float z, float r, float ancho, int color) {
        int n = 18;
        for (int i = 0; i < n; i++) {
            double a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n;
            float ay = y + r * (float) Math.sin(a), az = z + r * (float) Math.cos(a);
            float by = y + r * (float) Math.sin(b), bz = z + r * (float) Math.cos(b);
            float x0 = x - ancho / 2, x1 = x + ancho / 2;
            m.quad(Malla.p(x0, ay, az), Malla.p(x1, ay, az), Malla.p(x1, by, bz), Malla.p(x0, by, bz), color, Malla.LISO, false, 1, 1);
            for (float lado : new float[]{x0, x1})
                m.tri(Malla.p(lado, y, z), Malla.p(lado, ay, az), Malla.p(lado, by, bz), color, Malla.LISO, false,
                        new float[]{0, 0}, new float[]{1, 0}, new float[]{1, 1});
        }
    }
}
