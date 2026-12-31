package es.javier.viaje;

/** Lista de triángulos: posición(3), normal(3), color(3), uv(2), material(1). */
final class Malla {
    static final int PASO = 12;
    static final int LISO = 0, FACHADA = 1, PIEDRA = 2, ASFALTO = 3, PAVIMENTO = 4, HIERBA = 5,
            PINTURA = 6, CRISTAL = 7, LUZ = 8, SEMAFORO = 9, LOCAL = 10, FOLLAJE = 11, AGUA = 12, TUNEL = 13, CALZADA_TUNEL = 14, TEJA = 15,
            METAL = 16, MATE = 17, CROMO = 18, HOJAS = 19, HUMO = 20, CHISPA = 21,
            F_HISTORICO = 22, F_ENSANCHE = 23, F_MODERNO = 24, F_INDUSTRIAL = 25,
            GOMA = 26, LLANTA = 27, PILOTO = 28, FARO = 29;
    float[] d = new float[4096];
    int n = 0;
    /** Variante del edificio (0..15)/32: viaja en la parte decimal del material de fachadas y locales. */
    float variante = 0;

    void v(float x, float y, float z, float nx, float ny, float nz, int c, float u, float w, int m) {
        if (n + PASO > d.length) d = java.util.Arrays.copyOf(d, d.length * 2);
        d[n++] = x; d[n++] = y; d[n++] = z; d[n++] = nx; d[n++] = ny; d[n++] = nz;
        d[n++] = ((c >> 16) & 255) / 255f; d[n++] = ((c >> 8) & 255) / 255f; d[n++] = (c & 255) / 255f;
        d[n++] = u; d[n++] = w; d[n++] = m == FACHADA || m == LOCAL || (m >= F_HISTORICO && m <= F_INDUSTRIAL) ? m + variante : m;
    }

    /** Triángulo con la normal calculada; si arriba es true, la normal mira hacia arriba. */
    void tri(float[] a, float[] b, float[] c, int color, int m, boolean arriba, float[] ua, float[] ub, float[] uc) {
        float ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
        float nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        float l = (float) Math.sqrt(nx * nx + ny * ny + nz * nz);
        if (l < 1e-6f) return;
        nx /= l; ny /= l; nz /= l;
        if (arriba && ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        v(a[0], a[1], a[2], nx, ny, nz, color, ua[0], ua[1], m);
        v(b[0], b[1], b[2], nx, ny, nz, color, ub[0], ub[1], m);
        v(c[0], c[1], c[2], nx, ny, nz, color, uc[0], uc[1], m);
    }

    private static final float[] U0 = {0, 0};

    void quad(float[] a, float[] b, float[] c, float[] e, int color, int m, boolean arriba, float u, float w) {
        float[] ub = {u, 0}, uc = {u, w}, ue = {0, w};
        tri(a, b, c, color, m, arriba, U0, ub, uc);
        tri(a, c, e, color, m, arriba, U0, uc, ue);
    }

    void caja(float cx, float cy, float cz, float sx, float sy, float sz, int color, int m) {
        float x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
        quad(p(x0, y0, z1), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z1), color, m, false, 1, 1);
        quad(p(x1, y0, z0), p(x0, y0, z0), p(x0, y1, z0), p(x1, y1, z0), color, m, false, 1, 1);
        quad(p(x1, y0, z1), p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), color, m, false, 1, 1);
        quad(p(x0, y0, z0), p(x0, y0, z1), p(x0, y1, z1), p(x0, y1, z0), color, m, false, 1, 1);
        quad(p(x0, y1, z1), p(x1, y1, z1), p(x1, y1, z0), p(x0, y1, z0), color, m, true, 1, 1);
    }

    static float[] p(float x, float y, float z) { return new float[]{x, y, z}; }

    float[] datos() { return java.util.Arrays.copyOf(d, n); }

    static final int SOLIDO = 0, DETALLE = 1, HOJARASCA = 2;

    /** Trozo de una zona: cuadro de 100 m y clase, para no dibujar lo que no se ve. */
    static final class Bloque {
        float x0 = 1e9f, x1 = -1e9f, z0 = 1e9f, z1 = -1e9f;
        int ini, num, clase;
    }

    /** Reordena los triángulos por cuadro y clase (piezas pequeñas y hojas aparte) y devuelve sus bloques. */
    static java.util.List<Bloque> trocear(float[] datos) {
        final int tri = PASO * 3;
        int total = datos.length / tri;
        java.util.Map<Long, Bloque> mapa = new java.util.HashMap<>();
        Bloque[] de = new Bloque[total];
        for (int t = 0; t < total; t++) {
            int a = t * tri, b = a + PASO, c = b + PASO;
            float ux = datos[b] - datos[a], uy = datos[b + 1] - datos[a + 1], uz = datos[b + 2] - datos[a + 2];
            float vx = datos[c] - datos[a], vy = datos[c + 1] - datos[a + 1], vz = datos[c + 2] - datos[a + 2];
            float nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            int clase = (int) datos[a + 11] == HOJAS ? HOJARASCA : nx * nx + ny * ny + nz * nz < 4 ? DETALLE : SOLIDO;
            float cx = (datos[a] + datos[b] + datos[c]) / 3, cz = (datos[a + 2] + datos[b + 2] + datos[c + 2]) / 3;
            long k = (((long) Math.floor(cx / 100) + 100000) << 24 | ((long) Math.floor(cz / 100) + 100000)) << 2 | clase;
            Bloque q = mapa.get(k);
            if (q == null) { q = new Bloque(); q.clase = clase; mapa.put(k, q); }
            for (int v = a; v <= c; v += PASO) {
                q.x0 = Math.min(q.x0, datos[v]); q.x1 = Math.max(q.x1, datos[v]);
                q.z0 = Math.min(q.z0, datos[v + 2]); q.z1 = Math.max(q.z1, datos[v + 2]);
            }
            q.num += 3;
            de[t] = q;
        }
        int ini = 0;
        java.util.Map<Bloque, Integer> sig = new java.util.IdentityHashMap<>();
        for (Bloque q : mapa.values()) { q.ini = ini; sig.put(q, ini * PASO); ini += q.num; }
        float[] orden = new float[datos.length];
        for (int t = 0; t < total; t++) {
            int p = sig.get(de[t]);
            System.arraycopy(datos, t * tri, orden, p, tri);
            sig.put(de[t], p + tri);
        }
        System.arraycopy(orden, 0, datos, 0, total * tri);
        return new java.util.ArrayList<>(mapa.values());
    }
}
