package es.javier.viaje;

/** Geometría propia de las carreras: arcos de salida y meta, balizas y llamas del nitro. */
final class Pista {
    static float[] crear(Carrera c, Mundo mundo) {
        Malla m = new Malla();
        arco(m, c, mundo, Math.min(26, c.largo() / 2), 0x1fa2ff);
        arco(m, c, mundo, Math.max(0, c.largo() - 8), 0xf4f4f4);
        // chevrones por fuera de las curvas cerradas, apuntando hacia donde gira la calle
        for (float s = 40; s < c.largo() - 30; s += 9) {
            float ahora = c.punto(s - 6, 0)[2], luego = c.punto(s + 24, 0)[2];
            float giro = (float) Math.atan2(Math.sin(luego - ahora), Math.cos(luego - ahora));
            if (Math.abs(giro) < .5f) continue;
            float lado = giro > 0 ? 1 : -1;
            float[] eje = c.punto(s, 0), q = c.punto(s, lado * 6f);
            float ox = q[0] - eje[0], oz = q[1] - eje[1], l = (float) Math.max(.1f, Math.hypot(ox, oz));
            flecha(m, q[0], mundo.alt(q[0], q[1]), q[1], -ox / l, -oz / l, (float) Math.sin(eje[2]), (float) Math.cos(eje[2]));
        }
        return m.datos();
    }

    /** Panel oscuro con una punta de flecha luminosa; (hx, hz) señala hacia el interior de la curva. */
    private static void flecha(Malla m, float x, float y, float z, float hx, float hz, float fx, float fz) {
        m.caja(x, y + .45f, z, .12f, .9f, .12f, 0x20242c, Malla.LISO);
        float[][] fondo = {{-1, .8f}, {1, .8f}, {1, 2f}, {-1, 2f}};
        float[][] alta = {{-.55f, 1.9f}, {-.1f, 1.9f}, {.6f, 1.4f}, {.15f, 1.4f}};
        float[][] baja = {{-.55f, .9f}, {-.1f, .9f}, {.6f, 1.4f}, {.15f, 1.4f}};
        panel(m, x, y, z, hx, hz, 0, 0, fondo, 0x101114, Malla.LISO);
        // un poco por delante del fondo, hacia quien llega
        panel(m, x, y, z, hx, hz, -fx * .04f, -fz * .04f, alta, 0xff4a20, Malla.LUZ);
        panel(m, x, y, z, hx, hz, -fx * .04f, -fz * .04f, baja, 0xff4a20, Malla.LUZ);
    }

    private static void panel(Malla m, float x, float y, float z, float hx, float hz, float dx, float dz, float[][] v, int color, int mat) {
        float[][] p = new float[4][];
        for (int i = 0; i < 4; i++) p[i] = Malla.p(x + dx + hx * v[i][0], y + v[i][1], z + dz + hz * v[i][0]);
        m.quad(p[0], p[1], p[2], p[3], color, mat, false, 1, 1);
    }

    private static void arco(Malla m, Carrera c, Mundo mundo, float s, int color) {
        float[] centro = c.punto(s, 0);
        float y = mundo.alt(centro[0], centro[1]);
        for (int l = -1; l <= 1; l += 2) {
            float[] q = c.punto(s, l * 5.2f);
            m.caja(q[0], y + 2.6f, q[1], .35f, 5.2f, .35f, 0x20242c, Malla.LISO);
        }
        // banda a cuadros
        for (int i = 0; i < 16; i++)
            for (int f = 0; f < 2; f++) {
                float a = -5.2f + i * .65f;
                float[] q = c.punto(s, a), r = c.punto(s, a + .65f);
                float y0 = y + 4.6f + f * .4f, y1 = y0 + .4f;
                m.quad(Malla.p(q[0], y0, q[1]), Malla.p(r[0], y0, r[1]), Malla.p(r[0], y1, r[1]), Malla.p(q[0], y1, q[1]),
                        (i + f) % 2 == 0 ? color : 0x101114, (i + f) % 2 == 0 ? Malla.LUZ : Malla.LISO, false, 1, 1);
            }
    }

    /** Dos llamas hacia atrás desde los escapes. */
    static float[] fuego(int color) {
        Malla m = new Malla();
        for (int l = -1; l <= 1; l += 2)
            for (int i = 0; i < 8; i++) {
                double a = i * Math.PI / 4, b = (i + 1) * Math.PI / 4;
                float x = l * .48f, r = .09f;
                float ax = x + r * (float) Math.cos(a), ay = r * (float) Math.sin(a), bx = x + r * (float) Math.cos(b), by = r * (float) Math.sin(b);
                m.v(ax, ay, 0, 0, 1, 0, color, 0, 0, Malla.LUZ);
                m.v(bx, by, 0, 0, 1, 0, color, 0, 0, Malla.LUZ);
                m.v(x, 0, -.85f, 0, 1, 0, 0xffffff, 0, 0, Malla.LUZ);
            }
        return m.datos();
    }
}
