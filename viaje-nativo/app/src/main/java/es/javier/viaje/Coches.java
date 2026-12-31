package es.javier.viaje;

/** Carrocerías genéricas propias: secciones redondeadas unidas con normales suaves. */
final class Coches {
    static final int TOTAL = 17;
    static final String[] NOMBRES = {"Deportivo", "Compacto", "Berlina", "Todoterreno", "Furgoneta", "Taxi", "Utilitario 5 puertas", "Compacto 5 puertas", "Compacto GT", "Coupé", "Superdeportivo", "Muscle V8", "Descapotable", "Hot hatch RS", "Berlina deportiva", "Pick-up", "Hiperdeportivo"};
    private static final int[] COLOR = {0xf4581c, 0x2f7fd1, 0xb8bcc4, 0x3c6b3f, 0xf2f2ee, 0xf4f4f4, 0xc7202c, 0x9ea3ab, 0x1c56b0, 0xf2c21a, 0x0e7d4a, 0x14161c, 0xb00d1e, 0xd8e020, 0x1a2f6e, 0x5a6472, 0x00a4c8};
    private static final int[] LUNA = {0x2e465c, 0x1a2a3a, 0x080c11, 0x93a9bd};
    // por sección: z, semiancho, bajo, alto
    private static final float[][] CUERPO = {
            {-2.15f, .86f, .48f, .92f, -1.9f, .99f, .34f, 1.04f, -1.2f, 1.02f, .3f, 1.08f, -.3f, .93f, .3f, .95f, .8f, .96f, .3f, .92f, 1.6f, .98f, .32f, .80f, 2.15f, .82f, .36f, .62f, 2.3f, .6f, .42f, .52f},
            {-1.85f, .82f, .48f, 1.02f, -1.65f, .92f, .36f, 1.14f, 0, .92f, .34f, 1.05f, 1.2f, .92f, .34f, .98f, 1.8f, .84f, .38f, .80f, 1.95f, .65f, .45f, .65f},
            {-2.3f, .8f, .5f, .95f, -2.05f, .93f, .36f, 1.08f, -.5f, .94f, .34f, 1.05f, 1f, .94f, .34f, 1f, 2f, .86f, .38f, .80f, 2.3f, .66f, .45f, .66f},
            {-2.1f, .9f, .62f, 1.3f, -1.9f, 1f, .5f, 1.42f, 0, 1f, .48f, 1.34f, 1.3f, 1f, .48f, 1.24f, 1.95f, .92f, .52f, 1.06f, 2.1f, .75f, .62f, .9f},
            {-2.4f, .92f, .5f, 1.26f, -2.2f, .99f, .4f, 1.34f, .9f, .99f, .4f, 1.3f, 1.9f, .93f, .42f, 1.08f, 2.3f, .75f, .5f, .82f},
            {-2.3f, .8f, .5f, .95f, -2.05f, .93f, .36f, 1.08f, -.5f, .94f, .34f, 1.05f, 1f, .94f, .34f, 1f, 2f, .86f, .38f, .80f, 2.3f, .66f, .45f, .66f},
            {-2.0f, .80f, .48f, .92f, -1.88f, .89f, .32f, 1.02f, -1.2f, .91f, .28f, 1.03f, 0, .89f, .28f, .99f, .9f, .90f, .28f, .96f, 1.55f, .89f, .30f, .83f, 1.93f, .83f, .34f, .72f, 2.03f, .66f, .40f, .62f},
            {-2.15f, .80f, .48f, .92f, -2.02f, .91f, .32f, 1.02f, -1.3f, .93f, .28f, 1.03f, 0, .91f, .28f, .98f, 1.0f, .92f, .28f, .95f, 1.7f, .91f, .30f, .82f, 2.08f, .85f, .34f, .71f, 2.18f, .68f, .40f, .61f},
            {-2.17f, .82f, .44f, .90f, -2.04f, .93f, .28f, 1.0f, -1.3f, .96f, .24f, 1.01f, 0, .92f, .24f, .95f, 1.0f, .94f, .24f, .91f, 1.7f, .93f, .26f, .78f, 2.1f, .87f, .28f, .66f, 2.2f, .70f, .33f, .56f}};
    private static final float[][] CABINA = {
            {-1.55f, .7f, .9f, 1.06f, -1.0f, .74f, .9f, 1.38f, -.35f, .72f, .85f, 1.45f, .1f, .7f, .85f, 1.37f, 1.0f, .66f, .82f, .9f},
            {-1.72f, .82f, 1f, 1.3f, -1.45f, .82f, 1f, 1.7f, 0, .8f, .95f, 1.72f, .35f, .78f, .95f, 1.62f, 1.05f, .76f, .9f, 1.02f},
            {-1.6f, .72f, .98f, 1.1f, -.95f, .78f, .98f, 1.55f, .05f, .78f, .95f, 1.58f, .4f, .76f, .95f, 1.45f, 1.05f, .74f, .9f, 1.02f},
            {-2f, .9f, 1.25f, 1.75f, -1.75f, .9f, 1.25f, 2.02f, .2f, .88f, 1.2f, 2.02f, .5f, .86f, 1.2f, 1.9f, 1.05f, .85f, 1.15f, 1.3f},
            {-2.3f, .92f, 1.2f, 2f, -2.05f, .93f, 1.2f, 2.22f, .9f, .92f, 1.2f, 2.2f, 1.25f, .9f, 1.15f, 2f, 1.85f, .85f, 1.05f, 1.15f},
            {-1.6f, .72f, .98f, 1.1f, -.95f, .78f, .98f, 1.55f, .05f, .78f, .95f, 1.58f, .4f, .76f, .95f, 1.45f, 1.05f, .74f, .9f, 1.02f},
            {-1.93f, .74f, .96f, 1.08f, -1.68f, .77f, .96f, 1.47f, -.5f, .77f, .92f, 1.54f, .12f, .76f, .90f, 1.48f, 1.02f, .76f, .86f, .97f},
            {-2.06f, .75f, .96f, 1.08f, -1.75f, .78f, .96f, 1.44f, -.5f, .78f, .92f, 1.50f, .15f, .77f, .90f, 1.44f, 1.12f, .77f, .85f, .96f},
            {-2.04f, .76f, .94f, 1.06f, -1.62f, .78f, .94f, 1.38f, -.55f, .79f, .90f, 1.43f, .1f, .78f, .86f, 1.37f, 1.12f, .78f, .81f, .92f}};
    private static final float[] EJE = {1.4f, 1.25f, 1.45f, 1.38f, 1.6f, 1.45f, 1.27f, 1.37f, 1.39f};
    private static final float[] RADIO = {.44f, .39f, .4f, .53f, .42f, .4f, .34f, .35f, .37f};

    static float[] crear(int k) { return crear(k, null); }

    static float[] crear(int k, Tuning tuning) {
        Tuning t = tuning == null ? new Tuning() : tuning;
        k = Math.max(0, Math.min(TOTAL - 1, k));
        Malla m = new Malla();
        int color = t.color(COLOR[k]);
        int pintura = new int[]{Malla.PINTURA, Malla.METAL, Malla.MATE, Malla.CROMO}[t.v[Tuning.ACABADO]];
        if (k != 4) turismo(m, k, color, true, t, pintura);
        else furgoneta(m, color, pintura, t);
        opticas(m);
        return m.datos();
    }

    private static void furgoneta(Malla m, int color, int pintura, Tuning t) {
        int k = 4;
        loft(m, CUERPO[k], color, pintura, .55f, LADOS);
        loft(m, CABINA[k], LUNA[t.v[Tuning.LUNAS]], t.v[Tuning.LUNAS] == 3 ? Malla.CROMO : Malla.CRISTAL, .6f, LADOS);
        float[] c = CABINA[k];
        float z0 = c[4], z1 = c[8], alto = Math.max(c[7], c[11]);
        m.caja(0, alto - .01f, (z0 + z1) / 2, c[5] * 1.35f, .05f, (z1 - z0) * .9f, color, pintura);
        float atras = CUERPO[k][0], delante = CUERPO[k][CUERPO[k].length - 4], w = CUERPO[k][1], yt = CUERPO[k][3];
        for (float x : new float[]{-w * .68f, w * .68f}) {
            m.caja(x, yt - .13f, atras - .05f, .34f, .09f, .04f, 0xff2a20, Malla.LUZ);
            m.caja(x * .8f, CUERPO[k][CUERPO[k].length - 1] + .03f, delante + .02f, .3f, .07f, .05f, 0xfff2cc, Malla.LUZ);
        }
        m.caja(0, .66f, atras - .04f, .52f, .15f, .03f, 0xf4f4f4, Malla.LISO);
        for (float x : new float[]{-1.04f, 1.04f}) m.caja(x, 1.35f, 1.25f, .2f, .2f, .12f, color, pintura);
        for (float x : new float[]{-.94f, .94f})
            for (float z : new float[]{-1.6f, 1.6f}) llanta(m, x, .42f, z, .42f, .3f, Tuning.LLANTA[t.v[Tuning.LLANTAS]], true);
    }

    /** Las luces rojas pasan a ser pilotos con lente y las blancas, faros. El neón es un calco en el suelo. */
    private static void opticas(Malla m) {
        for (int i = 0; i < m.n; i += Malla.PASO) {
            if ((int) m.d[i + 11] != Malla.LUZ) continue;
            float r = m.d[i + 6], g = m.d[i + 7], b = m.d[i + 8];
            if (r > .6f && g < .25f) m.d[i + 11] = Malla.PILOTO;
            else if (r > .9f && g > .9f && b > .65f && b < .85f) m.d[i + 11] = Malla.FARO;
        }
    }

    private static final int LADOS = 24;

    // ---------- turismos ----------
    private static boolean turismo(int k) { return k != 0 && k != 3 && k != 4; }

    // por sección: z, semiancho, bajos, cintura, techo
    private static final float[] HATCH = {
            -2.03f, .70f, .46f, .80f, .80f, -1.97f, .82f, .35f, .95f, .99f, -1.85f, .87f, .29f, .99f, 1.20f,
            -1.55f, .89f, .26f, .99f, 1.42f, -.95f, .90f, .25f, .97f, 1.49f, -.25f, .90f, .25f, .95f, 1.50f,
            .25f, .90f, .25f, .94f, 1.45f, .68f, .90f, .25f, .93f, 1.21f, 1.08f, .90f, .26f, .91f, .91f,
            1.52f, .89f, .27f, .84f, .84f, 1.88f, .85f, .30f, .74f, .74f, 2.02f, .72f, .36f, .65f, .65f};
    private static final float[] SEDAN = {
            -2.28f, .70f, .47f, .84f, .84f, -2.18f, .83f, .34f, .98f, .98f, -1.65f, .89f, .27f, 1.01f, 1.02f,
            -1.3f, .90f, .26f, .99f, 1.18f, -.8f, .90f, .25f, .97f, 1.45f, -.2f, .90f, .25f, .95f, 1.49f,
            .28f, .90f, .25f, .94f, 1.44f, .72f, .90f, .25f, .93f, 1.20f, 1.12f, .90f, .26f, .91f, .91f,
            1.60f, .89f, .27f, .83f, .83f, 2.02f, .85f, .30f, .73f, .73f, 2.18f, .72f, .36f, .63f, .63f};

    private static final float[] COUPE = {
            -2.20f, .72f, .44f, .80f, .80f, -2.08f, .86f, .31f, .94f, .94f, -1.75f, .92f, .25f, .97f, .98f,
            -1.35f, .93f, .24f, .95f, 1.08f, -.75f, .93f, .23f, .92f, 1.30f, -.2f, .92f, .23f, .89f, 1.34f,
            .2f, .92f, .23f, .88f, 1.29f, .75f, .92f, .23f, .86f, 1.03f, 1.05f, .92f, .24f, .85f, .85f,
            1.60f, .91f, .25f, .76f, .76f, 2.05f, .87f, .27f, .65f, .65f, 2.24f, .72f, .32f, .53f, .53f};
    private static final float[] SUPER = {
            -2.12f, .84f, .42f, .82f, .82f, -2.0f, .97f, .28f, .93f, .93f, -1.45f, 1.01f, .21f, .94f, .95f,
            -.95f, .99f, .20f, .89f, 1.02f, -.45f, .97f, .20f, .80f, 1.17f, .05f, .96f, .20f, .76f, 1.18f,
            .45f, .96f, .20f, .74f, 1.07f, 1.0f, .97f, .20f, .72f, .74f, 1.3f, .98f, .21f, .70f, .70f,
            1.75f, .95f, .22f, .60f, .60f, 2.10f, .87f, .24f, .48f, .48f, 2.28f, .66f, .28f, .40f, .40f};
    private static final float[] SUV = {
            -2.15f, .76f, .58f, 1.02f, 1.05f, -2.08f, .90f, .46f, 1.17f, 1.40f, -1.92f, .95f, .40f, 1.20f, 1.70f,
            -1.55f, .96f, .38f, 1.20f, 1.82f, -.9f, .96f, .38f, 1.17f, 1.84f, -.2f, .96f, .38f, 1.15f, 1.84f,
            .35f, .96f, .38f, 1.14f, 1.78f, .75f, .96f, .38f, 1.13f, 1.52f, 1.12f, .96f, .39f, 1.12f, 1.12f,
            1.55f, .95f, .40f, 1.06f, 1.06f, 2.0f, .92f, .42f, .96f, .96f, 2.14f, .78f, .48f, .84f, .84f};

    // capó largo y zaga corta
    private static final float[] MUSCLE = {
            -2.30f, .78f, .46f, .88f, .88f, -2.18f, .92f, .32f, 1.0f, 1.0f, -1.75f, .97f, .26f, 1.02f, 1.04f,
            -1.3f, .97f, .25f, 1.0f, 1.22f, -.85f, .96f, .25f, .97f, 1.37f, -.35f, .95f, .25f, .95f, 1.38f,
            0f, .95f, .25f, .94f, 1.30f, .45f, .96f, .25f, .94f, .98f, .8f, .96f, .25f, .94f, .94f,
            1.70f, .97f, .26f, .90f, .90f, 2.20f, .93f, .29f, .82f, .82f, 2.36f, .84f, .36f, .72f, .72f};
    // sin techo: el parabrisas y el arco antivuelco se añaden aparte
    private static final float[] ROADSTER = {
            -1.98f, .70f, .44f, .76f, .76f, -1.86f, .85f, .32f, .90f, .90f, -1.45f, .91f, .25f, .94f, .94f,
            -1.0f, .91f, .24f, .90f, .91f, -.55f, .90f, .24f, .84f, .84f, 0f, .89f, .24f, .82f, .82f,
            .45f, .89f, .24f, .84f, .84f, .7f, .90f, .24f, .86f, .86f, 1.05f, .91f, .25f, .84f, .84f,
            1.50f, .90f, .26f, .75f, .75f, 1.90f, .85f, .28f, .64f, .64f, 2.05f, .70f, .33f, .52f, .52f};
    private static final float[] PICKUP = {
            -2.45f, .86f, .60f, 1.10f, 1.10f, -2.35f, .96f, .46f, 1.18f, 1.18f, -1.6f, .98f, .42f, 1.18f, 1.18f,
            -.75f, .98f, .42f, 1.18f, 1.19f, -.62f, .97f, .42f, 1.18f, 1.80f, 0f, .97f, .42f, 1.17f, 1.86f,
            .5f, .97f, .42f, 1.16f, 1.82f, .95f, .97f, .42f, 1.15f, 1.50f, 1.25f, .97f, .43f, 1.14f, 1.16f,
            1.7f, .97f, .44f, 1.10f, 1.10f, 2.2f, .94f, .47f, 1.02f, 1.02f, 2.34f, .82f, .54f, .90f, .90f};

    private static final class Forma {
        float ancho = 1;
        float[] perfil = HATCH;
        float largo = 1, alto = 1, pilarC = -1.22f, radio = .34f, eje = 1.30f;
    }

    private static Forma forma(int k) {
        Forma f = new Forma();
        if (k == 0) { f.perfil = COUPE; f.pilarC = -.62f; f.eje = 1.36f; f.radio = .37f; }
        else if (k == 9) { f.perfil = COUPE; f.largo = 1.03f; f.alto = 1.02f; f.pilarC = -.7f; f.eje = 1.36f; f.radio = .36f; }
        else if (k == 10) { f.perfil = SUPER; f.pilarC = -.38f; f.eje = 1.40f; f.radio = .37f; }
        else if (k == 11) { f.perfil = MUSCLE; f.pilarC = -.75f; f.eje = 1.44f; f.radio = .39f; }
        else if (k == 12) { f.perfil = ROADSTER; f.pilarC = -.6f; f.eje = 1.30f; f.radio = .36f; }
        else if (k == 13) { f.largo = 1.03f; f.alto = .93f; f.ancho = 1.05f; f.pilarC = -1.15f; f.eje = 1.34f; f.radio = .38f; }
        else if (k == 14) { f.perfil = SEDAN; f.alto = .93f; f.ancho = 1.05f; f.pilarC = -.82f; f.eje = 1.42f; f.radio = .38f; }
        else if (k == 15) { f.perfil = PICKUP; f.pilarC = -.55f; f.eje = 1.55f; f.radio = .46f; }
        else if (k == 16) { f.perfil = SUPER; f.alto = .94f; f.ancho = 1.06f; f.largo = 1.04f; f.pilarC = -.38f; f.eje = 1.42f; f.radio = .39f; }
        else if (k == 3) { f.perfil = SUV; f.pilarC = -1.3f; f.eje = 1.38f; f.radio = .43f; }
        else if (k == 2 || k == 5) { f.perfil = SEDAN; f.pilarC = -.82f; f.eje = 1.40f; f.radio = .35f; }
        else if (k == 7) { f.largo = 1.05f; f.alto = .985f; f.pilarC = -1.08f; f.eje = 1.36f; f.radio = .35f; }
        else if (k == 8) { f.largo = 1.07f; f.alto = .94f; f.pilarC = -1.18f; f.eje = 1.40f; f.radio = .36f; }
        else if (k == 1) { f.largo = .97f; f.alto = 1.02f; f.pilarC = -1.2f; f.eje = 1.25f; }
        return f;
    }

    /** Valor de la columna c en z, con curva suave (Catmull-Rom) entre secciones. */
    private static float curva(float[] p, float z, int c) {
        int n = p.length / 5, i = 0;
        while (i < n - 2 && z > p[(i + 1) * 5]) i++;
        float z1 = p[i * 5], z2 = p[(i + 1) * 5], h = z2 - z1, t = Math.max(0, Math.min(1, (z - z1) / h));
        float v1 = p[i * 5 + c], v2 = p[(i + 1) * 5 + c];
        float m1 = i > 0 ? (v2 - p[(i - 1) * 5 + c]) / (z2 - p[(i - 1) * 5]) : (v2 - v1) / h;
        float m2 = i < n - 2 ? (p[(i + 2) * 5 + c] - v1) / (p[(i + 2) * 5] - z1) : (v2 - v1) / h;
        float t2 = t * t, t3 = t2 * t;
        return (2 * t3 - 3 * t2 + 1) * v1 + (t3 - 2 * t2 + t) * h * m1 + (-2 * t3 + 3 * t2) * v2 + (t3 - t2) * h * m2;
    }

    private static final int PUNTOS = 9;

    /** Media sección (lado derecho), de los bajos al centro del techo, con el hueco de las ruedas. */
    private static float[][] anillo(Forma f, float z) {
        float w = curva(f.perfil, z, 1) * f.ancho, bajo = curva(f.perfil, z, 2), cintura = curva(f.perfil, z, 3) * f.alto;
        float techo = Math.max(cintura, curva(f.perfil, z, 4) * f.alto), cab = Math.min(1, (techo - cintura) / .3f);
        float rt = w * .74f;
        float[][] r = {{0, bajo}, {w * .8f, bajo}, {w * .965f, bajo + .14f}, {w, bajo + (cintura - bajo) * .62f},
                {w * .975f, cintura - .09f}, {w * .91f, cintura},
                {mezcla(w * .66f, rt + .03f, cab), mezcla(cintura + .03f, techo - .09f, cab)},
                {mezcla(w * .42f, rt * .84f, cab), mezcla(cintura + .045f, techo - .012f, cab)},
                {0, mezcla(cintura + .058f, techo + .022f, cab)}};
        float hueco = f.radio + .06f, dz = Math.min(Math.abs(z - f.eje), Math.abs(z + f.eje));
        if (dz < hueco) {
            float arco = f.radio + (float) Math.sqrt(hueco * hueco - dz * dz);
            for (int i = 1; i <= 4; i++) r[i][1] = Math.max(r[i][1], Math.min(cintura - .07f, arco + (i - 1) * .006f));
        }
        return r;
    }

    private static float mezcla(float a, float b, float t) { return a + (b - a) * t; }

    private static void turismo(Malla m, int k, int color, boolean detalle, Tuning tu, int pintura) {
        int luna = LUNA[tu.v[Tuning.LUNAS]], vidrio = tu.v[Tuning.LUNAS] == 3 ? Malla.CROMO : Malla.CRISTAL;
        int pegatina = detalle ? tu.v[Tuning.PEGATINA] : 0, tinta = tu.colorPegatina();
        Forma f = forma(k);
        float[] p = f.perfil;
        float atras = p[0], delante = p[p.length - 5];
        int n = detalle ? 104 : 18;
        float[] zs = new float[n];
        float[][][][] v = new float[2][n][PUNTOS][];
        for (int i = 0; i < n; i++) {
            zs[i] = atras + (delante - atras) * i / (n - 1);
            float[][] a = anillo(f, zs[i]);
            for (int j = 0; j < PUNTOS; j++) {
                v[0][i][j] = new float[]{a[j][0], a[j][1], zs[i] * f.largo};
                v[1][i][j] = new float[]{-a[j][0], a[j][1], zs[i] * f.largo};
            }
        }
        for (int lado = 0; lado < 2; lado++) {
            float[][][] q = v[lado], nor = new float[n][PUNTOS][];
            for (int i = 0; i < n; i++)
                for (int j = 0; j < PUNTOS; j++) {
                    float[] a = q[i][Math.max(0, j - 1)], b = q[i][Math.min(PUNTOS - 1, j + 1)], c = q[Math.max(0, i - 1)][j], d = q[Math.min(n - 1, i + 1)][j];
                    float ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
                    float x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
                    if (lado == 1) { x = -x; y = -y; z = -z; }
                    float l = (float) Math.max(1e-6, Math.sqrt(x * x + y * y + z * z));
                    nor[i][j] = new float[]{x / l, y / l, z / l};
                }
            for (int i = 0; i + 1 < n; i++) {
                float zm = (zs[i] + zs[i + 1]) / 2;
                boolean cabina = curva(p, zm, 4) - curva(p, zm, 3) > .1f, lunas = cabina && techoEnPendiente(p, zm);
                boolean morro = zm > delante - .24f, cola = zm < atras + .2f;
                for (int j = 0; j + 1 < PUNTOS; j++) {
                    int c = color, mat = pintura;
                    if (j == 0) { c = 0x08090a; mat = Malla.LISO; }
                    else if (j == 1 || (j == 2 && (morro || cola))) { c = 0x17181b; mat = Malla.LISO; }
                    else if (cabina && j == 5) {
                        if (Math.abs(zm + .12f) < .055f) { c = 0x0b0c0e; mat = Malla.PINTURA; }
                        else if (Math.abs(zm - f.pilarC) > (k == 7 ? .17f : .11f) && zm > f.pilarC - .55f) { c = luna; mat = vidrio; }
                    } else if (lunas && j >= 6) {
                        if (j == 7) { c = luna; mat = vidrio; }
                    } else if (k == 8 && cabina && j >= 6) c = 0x121317;
                    if (pegatina == 2 && j == 2 && !morro && !cola) c = tinta;
                    if (morro && j == 4 && zm > delante - .2f) { c = 0xfff0c8; mat = Malla.LUZ; }
                    if (cola && j == 4) { c = 0xc4120c; mat = Malla.LUZ; }
                    if (cola && j == 3 && zm < atras + .14f) { c = 0x7e0c09; mat = Malla.PINTURA; }
                    int[][] t = {{i, j}, {i, j + 1}, {i + 1, j + 1}, {i, j}, {i + 1, j + 1}, {i + 1, j}};
                    for (int[] e : t) {
                        float[] a = q[e[0]][e[1]], u = nor[e[0]][e[1]];
                        m.v(a[0], a[1], a[2], u[0], u[1], u[2], c, 0, 0, mat);
                    }
                }
            }
            // tapas del morro y de la zaga
            for (int i : new int[]{0, n - 1}) {
                float nz = i == 0 ? -1 : 1, yc = (q[i][0][1] + q[i][PUNTOS - 1][1]) / 2, z = q[i][0][2];
                for (int j = 0; j + 1 < PUNTOS; j++) {
                    float[] a = q[i][j], b = q[i][j + 1];
                    m.v(0, yc, z, 0, 0, nz, color, 0, 0, pintura);
                    m.v(a[0], a[1], a[2], 0, 0, nz, color, 0, 0, pintura);
                    m.v(b[0], b[1], b[2], 0, 0, nz, color, 0, 0, pintura);
                }
            }
        }
        float eje = f.eje * f.largo, r = f.radio, w = curva(p, f.eje, 1) * f.ancho;
        float za = atras * f.largo, zd = delante * f.largo;
        for (int l = -1; l <= 1; l += 2)
            for (float z : new float[]{-eje, eje}) {
                if (detalle) {
                    paso(m, l, z, r - .005f, curva(p, z / f.largo, 1) * f.ancho * .975f, curva(p, z / f.largo, 3) * f.alto - .02f);
                    llanta(m, l * (w - .12f), r, z, r, .24f, Tuning.LLANTA[tu.v[Tuning.LLANTAS]], true);
                } else m.caja(l * (w - .12f), r, z, .24f, r * 1.75f, r * 1.75f, 0x0e0f12, Malla.LISO);
            }
        if (!detalle) return;
        float ym = curva(p, delante, 3) * f.alto, yt = curva(p, atras, 3) * f.alto;
        // parrilla, toma inferior, matrículas, escape
        m.caja(0, ym - .045f, zd + .008f, .66f, .08f, .02f, 0x0d0e11, Malla.PINTURA);
        for (int i = 0; i < 3; i++) m.caja(0, ym - .07f + i * .025f, zd + .022f, .56f, .007f, .006f, 0x9aa0a8, Malla.PINTURA);
        m.caja(0, .4f, zd + .006f, .9f, .075f, .02f, 0x0d0e11, Malla.LISO);
        m.caja(0, .49f, zd + .02f, .46f, .095f, .014f, 0xf4f4f4, Malla.LISO);
        m.caja(-.245f, .49f, zd + .024f, .042f, .095f, .014f, 0x1c3f9e, Malla.LISO);
        m.caja(0, yt - .15f, za - .012f, .52f, .115f, .014f, 0xf4f4f4, Malla.LISO);
        m.caja(-.278f, yt - .15f, za - .016f, .046f, .115f, .014f, 0x1c3f9e, Malla.LISO);
        m.caja(0, yt - .035f, za - .008f, 1.0f, .018f, .012f, 0xc4120c, Malla.LUZ);
        if (k == 8) for (float x : new float[]{-.46f, .46f}) tubo(m, x, .42f, za - .03f, .06f);
        else tubo(m, .5f, .4f, za - .02f, .04f);
        // retrovisores, tiradores, juntas de puertas y antena
        for (int l = -1; l <= 1; l += 2) {
            float cint = curva(p, .82f, 3) * f.alto, ancho = curva(p, .82f, 1) * f.ancho;
            m.caja(l * (ancho + .04f), cint + .04f, .82f * f.largo, .14f, .035f, .06f, 0x101114, Malla.LISO);
            m.caja(l * (ancho + .13f), cint + .09f, .8f * f.largo, .16f, .11f, .1f, color, pintura);
            m.caja(l * (ancho + .13f), cint + .09f, .8f * f.largo - .053f, .13f, .085f, .008f, 0x223447, Malla.CRISTAL);
            for (float z : new float[]{.12f, -.72f})
                m.caja(l * (curva(p, z, 1) * f.ancho * .98f + .008f), curva(p, z, 3) * f.alto - .13f, z * f.largo, .02f, .032f, .15f, 0x1b1d21, Malla.PINTURA);
            for (float z : new float[]{.86f, -.12f, -.95f}) {
                float y1 = curva(p, z, 3) * f.alto - .03f, y0 = z < -.9f ? .7f : .4f;
                m.caja(l * (curva(p, z, 1) * f.ancho * .995f), (y0 + y1) / 2, z * f.largo, .008f, y1 - y0, .012f, 0x101114, Malla.LISO);
            }
        }
        accesorios(m, k, f, tu, color, pintura, tinta);
        if (k != 12) {
            float zt = (k == 2 || k == 5 || k == 14) ? -.55f : k == 15 ? -.3f : k == 0 || k == 9 || k == 10 || k == 11 || k == 16 ? -.45f : -1.25f;
            float alto = curva(p, zt, 4) * f.alto;
            m.caja(0, alto + .055f, zt * f.largo, .035f, .07f, .18f, 0x101114, Malla.PINTURA);
        }
        extras(m, k, f, color, pintura, tu.v[Tuning.ALERON] == 0);
        if (k == 5) m.caja(0, curva(p, -.2f, 4) * f.alto + .12f, -.2f, .5f, .17f, .26f, 0x33ff66, Malla.LUZ);
    }

    /** Piezas propias de cada modelo. */
    private static void extras(Malla m, int k, Forma f, int color, int pintura, boolean sinAleron) {
        float[] p = f.perfil;
        float atras = p[0] * f.largo, delante = p[p.length - 5] * f.largo;
        if (k == 11) {
            m.caja(0, .97f, 1.35f, .52f, .1f, .8f, 0x0d0e11, Malla.PINTURA);
            for (int l = -1; l <= 1; l += 2) m.caja(l * .2f, .958f, 1.35f, .1f, .01f, 1.9f, 0xf4f4f4, pintura);
            for (int l = -1; l <= 1; l += 2) for (int i = 0; i < 3; i++) tubo(m, l * (.34f + i * .13f), .78f, delante + .03f, .045f);
            if (sinAleron) m.caja(0, 1.06f, atras + .2f, 1.6f, .05f, .24f, 0x0d0e11, Malla.PINTURA);
        }
        if (k == 12) {
            // parabrisas inclinado, asientos y arcos
            plano(m, Malla.p(-.74f, .86f, .72f), Malla.p(.74f, .86f, .72f), Malla.p(.66f, 1.27f, .28f), Malla.p(-.66f, 1.27f, .28f), 0, .68f, .73f, 0x2e465c, Malla.CRISTAL);
            m.caja(0, 1.28f, .27f, 1.36f, .045f, .05f, 0x0d0e11, Malla.PINTURA);
            m.caja(0, .83f, -.2f, 1.3f, .05f, 1.0f, 0x17130f, Malla.MATE);
            for (int l = -1; l <= 1; l += 2) {
                m.caja(l * .34f, 1.02f, -.45f, .4f, .42f, .14f, 0x5a1a14, Malla.MATE);
                m.caja(l * .34f, 1.06f, -.72f, .46f, .28f, .06f, 0x9aa0a8, Malla.CROMO);
                m.caja(l * .34f, .96f, -.98f, .34f, .1f, .5f, color, pintura);
            }
        }
        if (k == 13 || k == 14 || k == 16) {
            float w = curva(p, f.eje, 1) * f.ancho;
            m.caja(0, curva(p, p[p.length - 5], 2) - .05f, delante - .02f, w * 1.95f, .035f, .3f, 0x14151a, Malla.PINTURA);
            for (int l = -1; l <= 1; l += 2) {
                m.caja(l * (w * .99f), curva(p, 0, 2) + .02f, 0, .09f, .07f, f.eje * f.largo * 2 - f.radio * 2.4f, 0x14151a, Malla.PINTURA);
                m.caja(l * w * .62f, .45f, delante - .03f, .3f, .14f, .06f, 0x050506, Malla.LISO);
            }
            for (float x = -.45f; x <= .46f; x += .3f) m.caja(x, .32f, atras + .03f, .035f, .14f, .3f, 0x14151a, Malla.LISO);
        }
        if (k == 13 && sinAleron) m.caja(0, 1.42f, -1.7f, 1.2f, .05f, .34f, 0x14151a, Malla.PINTURA);
        if (k == 14 && sinAleron) m.caja(0, 1.01f, atras + .18f, 1.5f, .045f, .2f, 0x14151a, Malla.PINTURA);
        if (k == 16) {
            for (int l = -1; l <= 1; l += 2) {
                m.caja(l * .62f, 1.0f, atras + .28f, .05f, .34f, .12f, 0x14151a, Malla.PINTURA);
                m.caja(l * .99f, .56f, -.66f, .06f, .16f, .34f, 0x050506, Malla.LISO);
            }
            m.caja(0, 1.19f, atras + .26f, 1.9f, .04f, .42f, 0x14151a, Malla.PINTURA);
        }
        if (k == 15) {
            for (int l = -1; l <= 1; l += 2) {
                m.caja(l * .93f, 1.24f, -1.55f, .09f, .12f, 1.75f, 0x14151a, Malla.MATE);
                m.caja(l * .75f, 1.45f, -.82f, .09f, .55f, .09f, 0x14151a, Malla.MATE);
            }
            m.caja(0, 1.72f, -.82f, 1.6f, .09f, .09f, 0x14151a, Malla.MATE);
            for (int i = 0; i < 4; i++) m.caja(-.45f + i * .3f, 1.8f, -.82f, .2f, .09f, .09f, 0xfff2cc, Malla.LUZ);
        }
    }

    private static final String[] DIGITOS = {"111101101101111", "010110010010111", "111001111100111", "111001111001111",
            "101101111001001", "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111"};

    private static void plano(Malla m, float[] a, float[] b, float[] c, float[] d, float nx, float ny, float nz, int color, int mat) {
        for (float[] q : new float[][]{a, b, c, a, c, d}) m.v(q[0], q[1], q[2], nx, ny, nz, color, 0, 0, mat);
    }

    /** Altura de la chapa superior a una distancia x del centro. */
    private static float alturaArriba(float[][] a, float x) {
        for (int i = 8; i > 5; i--)
            if (x <= a[i - 1][0]) return mezcla(a[i][1], a[i - 1][1], (x - a[i][0]) / Math.max(.001f, a[i - 1][0] - a[i][0]));
        return a[5][1];
    }

    /** Alerones, faldones y pegatinas. */
    private static void accesorios(Malla m, int k, Forma f, Tuning tu, int color, int pintura, int tinta) {
        float[] p = f.perfil;
        float atras = p[0], delante = p[p.length - 5], za = atras * f.largo, zd = delante * f.largo;
        boolean porton = f.perfil == HATCH || f.perfil == SUV;
        int aleron = tu.v[Tuning.ALERON];
        if (aleron > 0 && k != 12 && k != 15) {
            float z = porton ? (k == 3 ? -1.78f : -1.62f) : atras + .3f;
            float y = curva(p, z, porton ? 4 : 3) * f.alto, w = curva(p, z, 1) * (porton ? .66f : .86f), zz = z * f.largo;
            if (aleron == 1) m.caja(0, y + .045f, zz - .06f, w * 2, .035f, .22f, color, pintura);
            else {
                float alto = aleron == 2 ? .17f : .34f, fondo = aleron == 2 ? .28f : .38f;
                for (int l = -1; l <= 1; l += 2) {
                    m.caja(l * w * .7f, y + alto / 2, zz, .05f, alto + .06f, .1f, 0x14151a, Malla.LISO);
                    if (aleron == 3) m.caja(l * (w + .07f), y + alto, zz - .05f, .035f, .2f, fondo + .08f, 0x14151a, Malla.PINTURA);
                }
                m.caja(0, y + alto, zz - .05f, w * 2 + .12f, .04f, fondo, aleron == 3 ? 0x14151a : color, aleron == 3 ? Malla.PINTURA : pintura);
            }
        }
        if (tu.v[Tuning.FALDONES] == 1) {
            float w = curva(p, 0, 1), bajo = curva(p, 0, 2), largo = f.eje * f.largo * 2 - f.radio * 2.3f;
            for (int l = -1; l <= 1; l += 2) {
                m.caja(l * (w + .015f), bajo + .035f, 0, .09f, .11f, largo, color, pintura);
                m.caja(l * (w + .02f), bajo - .035f, 0, .12f, .03f, largo, 0x14151a, Malla.PINTURA);
            }
            m.caja(0, curva(p, delante, 2) - .03f, zd - .03f, curva(p, delante, 1) * 2.05f, .035f, .24f, 0x14151a, Malla.PINTURA);
            float y = curva(p, atras, 2);
            m.caja(0, y - .02f, za + .06f, curva(p, atras, 1) * 1.6f, .05f, .22f, 0x14151a, Malla.LISO);
            for (float x = -.5f; x <= .51f; x += .25f) m.caja(x, y - .06f, za + .02f, .03f, .1f, .26f, 0x14151a, Malla.LISO);
        }
        int pg = tu.v[Tuning.PEGATINA];
        if (pg == 1) {
            float antes = 0;
            float[][] ra = null;
            for (int i = 0; i <= 48; i++) {
                float z = atras + .03f + (delante - atras - .06f) * i / 48;
                float[][] rb = anillo(f, z);
                boolean cristal = curva(p, z, 4) - curva(p, z, 3) > .1f && techoEnPendiente(p, z);
                if (ra != null && !cristal)
                    for (int l = -1; l <= 1; l += 2) {
                        float x0 = l * .08f, x1 = l * .27f;
                        plano(m, Malla.p(x0, alturaArriba(ra, .08f) + .012f, antes * f.largo), Malla.p(x1, alturaArriba(ra, .27f) + .012f, antes * f.largo),
                                Malla.p(x1, alturaArriba(rb, .27f) + .012f, z * f.largo), Malla.p(x0, alturaArriba(rb, .08f) + .012f, z * f.largo),
                                0, 1, 0, tinta, pintura);
                    }
                ra = rb;
                antes = z;
            }
        }
        float media = curva(p, 0, 2) + (curva(p, 0, 3) * f.alto - curva(p, 0, 2)) * .5f;
        for (int l = -1; l <= 1 && pg >= 3; l += 2) {
            float x = l * (curva(p, 0, 1) + .014f);
            if (pg == 3) for (int i = 0; i < 4; i++) {
                // lenguas de fuego desde el paso de rueda delantero hacia atrás
                float y = media - .2f + i * .1f, z0 = .9f, largo = 1.5f - Math.abs(i - 1.6f) * .35f;
                for (float[] q : new float[][]{{x, y - .07f, z0}, {x, y + .07f, z0}, {x, y + .05f, z0 - largo}}) m.v(q[0], q[1], q[2], l, 0, 0, i % 2 == 0 ? tinta : 0xff8a1f, 0, 0, pintura);
            }
            else if (pg == 4) {
                for (int i = 0; i < 20; i++) {
                    double a = i * Math.PI / 10, b = (i + 1) * Math.PI / 10;
                    m.v(x, media, -.2f, l, 0, 0, 0xf4f4f4, 0, 0, pintura);
                    m.v(x, media + .23f * (float) Math.sin(a), -.2f + .23f * (float) Math.cos(a), l, 0, 0, 0xf4f4f4, 0, 0, pintura);
                    m.v(x, media + .23f * (float) Math.sin(b), -.2f + .23f * (float) Math.cos(b), l, 0, 0, 0xf4f4f4, 0, 0, pintura);
                }
                String g = DIGITOS[(k * 7 + tu.v[Tuning.COLOR]) % 10];
                for (int b = 0; b < 15; b++) {
                    if (g.charAt(b) != '1') continue;
                    float z = -.2f - l * (b % 3 - 1) * .065f, y = media + (2 - b / 3) * .065f, xx = x + l * .004f;
                    plano(m, Malla.p(xx, y - .033f, z - .033f), Malla.p(xx, y - .033f, z + .033f), Malla.p(xx, y + .033f, z + .033f), Malla.p(xx, y + .033f, z - .033f),
                            l, 0, 0, 0x101114, pintura);
                }
            } else if (pg == 5) {
                float[][] rayo = {{1.0f, .2f}, {.35f, .02f}, {.55f, .0f}, {-.2f, -.16f}, {.1f, -.02f}, {-.6f, -.05f}};
                for (int i = 0; i + 1 < rayo.length; i++)
                    plano(m, Malla.p(x, media + rayo[i][1] - .045f, rayo[i][0]), Malla.p(x, media + rayo[i][1] + .045f, rayo[i][0]),
                            Malla.p(x, media + rayo[i + 1][1] + .045f, rayo[i + 1][0]), Malla.p(x, media + rayo[i + 1][1] - .045f, rayo[i + 1][0]),
                            l, 0, 0, tinta, pintura);
            }
        }
    }

    private static boolean techoEnPendiente(float[] p, float z) {
        return Math.abs(curva(p, z + .05f, 4) - curva(p, z - .05f, 4)) > .022f;
    }

    /** Rueda con neumático de hombro redondeado y llanta de cinco radios dobles. */
    private static void llanta(Malla m, float x, float y, float z, float r, float ancho, int metal, boolean freno) {
        int n = 30;
        float lado = Math.signum(x), dentro = x - lado * ancho / 2, fuera = x + lado * ancho / 2;
        for (int i = 0; i < n; i++) {
            double a = i * 2 * Math.PI / n, b = (i + 1) * 2 * Math.PI / n;
            float sa = (float) Math.sin(a), ca = (float) Math.cos(a), sb = (float) Math.sin(b), cb = (float) Math.cos(b);
            aro(m, dentro, r * .97f, fuera - lado * .035f, r, y, z, sa, ca, sb, cb, 0x101114, Malla.GOMA, 0);
            aro(m, fuera - lado * .035f, r, fuera, r * .9f, y, z, sa, ca, sb, cb, 0x141518, Malla.GOMA, lado * .5f);
            aro(m, fuera, r * .9f, fuera, r * .68f, y, z, sa, ca, sb, cb, 0x17181c, Malla.GOMA, lado);
            aro(m, fuera, r * .68f, fuera - lado * .012f, r * .61f, y, z, sa, ca, sb, cb, metal, Malla.LLANTA, lado);
            aro(m, fuera - lado * .05f, r * .61f, fuera - lado * .05f, 0, y, z, sa, ca, sb, cb, 0x17181c, Malla.LISO, lado);
            aro(m, fuera - lado * .035f, r * .46f, fuera - lado * .035f, r * .2f, y, z, sa, ca, sb, cb, 0x7d828a, Malla.LLANTA, lado);
            if (freno && i >= 2 && i < 8) aro(m, fuera - lado * .025f, r * .52f, fuera - lado * .025f, r * .3f, y, z, sa, ca, sb, cb, 0xd4211a, Malla.PINTURA, lado);
            aro(m, fuera + lado * .002f, r * .16f, fuera + lado * .002f, 0, y, z, sa, ca, sb, cb, 0xcfd3da, Malla.LLANTA, lado);
        }
        for (int s = 0; s < 5; s++)
            for (int d = -1; d <= 1; d += 2) {
                double a = s * 2 * Math.PI / 5 + d * .12, b = s * 2 * Math.PI / 5 + d * .19;
                float[][] q = {{r * .12f, (float) (a - .09 / 1), 0}, {r * .12f, (float) (a + .09), 0}, {r * .63f, (float) (b + .055), 0}, {r * .63f, (float) (b - .055), 0}};
                for (int i : new int[]{0, 1, 2, 0, 2, 3})
                    m.v(fuera - lado * .004f, y + q[i][0] * (float) Math.sin(q[i][1]), z + q[i][0] * (float) Math.cos(q[i][1]), lado, 0, 0, metal, 0, 0, Malla.LLANTA);
            }
    }

    private static void aro(Malla m, float x0, float r0, float x1, float r1, float y, float z, float sa, float ca, float sb, float cb, int color, int mat, float nx) {
        float[][] q = {{x0, r0, sa, ca}, {x1, r1, sa, ca}, {x1, r1, sb, cb}, {x0, r0, sa, ca}, {x1, r1, sb, cb}, {x0, r0, sb, cb}};
        float k = (float) Math.sqrt(Math.max(0, 1 - nx * nx));
        for (float[] e : q) m.v(e[0], y + e[1] * e[2], z + e[1] * e[3], nx, k * e[2], k * e[3], color, 0, 0, mat);
    }

    /** Arco negro sobre la rueda. */
    private static void paso(Malla m, int lado, float z, float r, float w, float tope) {
        float x = lado * (w + .012f);
        for (int i = 0; i < 18; i++) {
            double a = i * Math.PI / 18, b = (i + 1) * Math.PI / 18;
            float sa = (float) Math.sin(a), ca = (float) Math.cos(a), sb = (float) Math.sin(b), cb = (float) Math.cos(b);
            float r0 = r + .055f, r1 = r + .105f;
            float[][] v = {{r0, sa, ca}, {r1, sa, ca}, {r1, sb, cb}, {r0, sa, ca}, {r1, sb, cb}, {r0, sb, cb}};
            for (float[] q : v) m.v(x, Math.min(tope, r + q[0] * q[1]), z + q[0] * q[2], lado, 0, 0, 0x131417, 0, 0, Malla.LISO);
        }
    }
    private static final int[] PINTURAS = {0xd8d8dc, 0x2b2e35, 0xa8232a, 0x1f4f8f, 0xf2f2ee, 0x6b6f76};

    /** Coche aparcado, de poco detalle, colocado en el mapa. */
    static void aparcado(Malla m, float x, float y, float z, float ux, float uz, int azar) {
        int k = azar % 3 == 0 ? 6 : azar % 3 == 1 ? 7 : 2;
        Malla t = new Malla();
        turismo(t, k, PINTURAS[azar % PINTURAS.length], false, new Tuning(), Malla.PINTURA);
        for (int i = 0; i < t.n; i += Malla.PASO) {
            float lx = t.d[i], lz = t.d[i + 2], nx = t.d[i + 3], nz = t.d[i + 5];
            int c = ((int) (t.d[i + 6] * 255 + .5f) << 16) | ((int) (t.d[i + 7] * 255 + .5f) << 8) | (int) (t.d[i + 8] * 255 + .5f);
            // en los coches aparcados (dibujados con la ciudad) se usan los materiales generales
            int mat = (int) t.d[i + 11];
            mat = mat == Malla.GOMA ? Malla.LISO : mat == Malla.LLANTA ? Malla.PINTURA : mat == Malla.PILOTO || mat == Malla.FARO ? Malla.LUZ : mat;
            m.v(x + lx * uz + lz * ux, y + t.d[i + 1], z - lx * ux + lz * uz, nx * uz + nz * ux, t.d[i + 4], -nx * ux + nz * uz,
                    c, 0, 0, mat);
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
}
