package es.javier.viaje;

/** Lista de triángulos: posición(3), normal(3), color(3), uv(2), material(1). */
final class Malla {
    static final int PASO = 12;
    static final int LISO = 0, FACHADA = 1, PIEDRA = 2, ASFALTO = 3, PAVIMENTO = 4, HIERBA = 5,
            PINTURA = 6, CRISTAL = 7, LUZ = 8, SEMAFORO = 9, LOCAL = 10, FOLLAJE = 11, AGUA = 12, TUNEL = 13, CALZADA_TUNEL = 14, TEJA = 15,
            METAL = 16, MATE = 17, CROMO = 18, HOJAS = 19, HUMO = 20, CHISPA = 21;
    float[] d = new float[4096];
    int n = 0;

    void v(float x, float y, float z, float nx, float ny, float nz, int c, float u, float w, int m) {
        if (n + PASO > d.length) d = java.util.Arrays.copyOf(d, d.length * 2);
        d[n++] = x; d[n++] = y; d[n++] = z; d[n++] = nx; d[n++] = ny; d[n++] = nz;
        d[n++] = ((c >> 16) & 255) / 255f; d[n++] = ((c >> 8) & 255) / 255f; d[n++] = (c & 255) / 255f;
        d[n++] = u; d[n++] = w; d[n++] = m;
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
}
