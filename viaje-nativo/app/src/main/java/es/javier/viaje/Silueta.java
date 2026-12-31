package es.javier.viaje;

/** Medidas de una malla de coche para colocar sombra, neón, resplandores y destellos. */
final class Silueta {
    float medio, delante, atras, ejeZ, ejeX;
    final float[] faro = new float[3], piloto = new float[3];

    /** "giro" son los cuartos de vuelta que se aplican al dibujar un coche importado. */
    static Silueta de(float[] d, int giro) {
        Silueta s = new Silueta();
        float mx = 0, z0 = 1e9f, z1 = -1e9f;
        float[] f = new float[4], p = new float[4];
        double ang = Math.toRadians(90 * giro);
        float co = (float) Math.round(Math.cos(ang)), se = (float) Math.round(Math.sin(ang));
        for (int i = 0; i < d.length; i += Malla.PASO) {
            float x = d[i] * co + d[i + 2] * se, z = -d[i] * se + d[i + 2] * co, y = d[i + 1];
            mx = Math.max(mx, Math.abs(x));
            z0 = Math.min(z0, z);
            z1 = Math.max(z1, z);
            int m = (int) d[i + 11];
            float[] q = m == Malla.FARO && z > 0 ? f : m == Malla.PILOTO && z < 0 && Math.abs(x) > .25f ? p : null;
            if (q != null) { q[0] += Math.abs(x); q[1] += y; q[2] += z; q[3]++; }
        }
        s.medio = Math.min(1.3f, mx);
        s.delante = z1;
        s.atras = z0;
        s.ejeZ = (z1 - z0) * .31f;
        s.ejeX = s.medio * .84f;
        lampara(s.faro, f, s.medio * .65f, .68f, z1);
        lampara(s.piloto, p, s.medio * .65f, .82f, z0);
        return s;
    }

    private static void lampara(float[] destino, float[] suma, float x, float y, float z) {
        if (suma[3] > 0) for (int i = 0; i < 3; i++) destino[i] = suma[i] / suma[3];
        else { destino[0] = x; destino[1] = y; destino[2] = z; }
    }
}
