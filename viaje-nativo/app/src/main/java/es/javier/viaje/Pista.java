package es.javier.viaje;

/** Geometría propia de las carreras: arcos de salida y meta, balizas y llamas del nitro. */
final class Pista {
    static float[] crear(Carrera c, Mundo mundo) {
        Malla m = new Malla();
        arco(m, c, mundo, Math.min(26, c.largo() / 2), 0x1fa2ff);
        arco(m, c, mundo, Math.max(0, c.largo() - 8), 0xf4f4f4);
        // balizas luminosas que marcan el recorrido
        for (float s = 70; s < c.largo() - 30; s += 45) {
            float ahora = c.punto(s, 0)[2], luego = c.punto(s + 30, 0)[2];
            float giro = (float) Math.atan2(Math.sin(luego - ahora), Math.cos(luego - ahora));
            boolean curva = Math.abs(giro) > .4f;
            for (int l = -1; l <= 1; l += 2) {
                // en las curvas, solo por fuera y en color de aviso
                if (curva && l != (giro > 0 ? 1 : -1)) continue;
                float[] q = c.punto(s, l * 4.2f);
                float y = mundo.alt(q[0], q[1]);
                m.caja(q[0], y + .6f, q[1], .16f, 1.2f, .16f, 0x20242c, Malla.LISO);
                m.caja(q[0], y + 1.35f, q[1], .26f, .35f, .26f, curva ? 0xff6a1a : 0x1fa2ff, Malla.LUZ);
            }
        }
        return m.datos();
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
