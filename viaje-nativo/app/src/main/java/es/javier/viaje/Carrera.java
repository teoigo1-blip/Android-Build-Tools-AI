package es.javier.viaje;

import java.util.*;

/** Una carrera de punto a punto sobre un recorrido: rivales de la IA, jugadores remotos y clasificación. */
final class Carrera {
    static final int ESPERANDO = 0, CUENTA = 1, CORRIENDO = 2, TERMINADA = 3;
    private static final String[] NOMBRES = {"Lucía", "Marco", "Inés", "Dani", "Vega", "Hugo", "Nora"};

    static final class Corredor {
        String nombre, tuning;
        int coche, id;
        boolean ia, nitro;
        float x, z, ang, v, s, carril, habilidad, fin = -1, recarga, turbo;
        // destino recibido por la red, para interpolar
        double latRed, lonRed;
        float angRed, vRed;
        boolean hayRed;
    }

    /** Recorrido en latitud y longitud. */
    final double[][] ruta;
    final List<Corredor> otros = new ArrayList<>();
    volatile int estado = ESPERANDO;
    volatile float tiempo = -3.5f;
    float miS, miFin = -1;
    boolean enLinea;
    /** En línea: el anfitrión da la salida. */
    volatile boolean salida;
    int parrilla;

    float[][] p = new float[0][];
    private float[] acum = new float[0];

    Carrera(double[][] ruta) { this.ruta = ruta; }

    void crearRivales(int cuantos, int dificultad, int miCoche) {
        Random r = new Random();
        for (int i = 0; i < cuantos; i++) {
            Corredor c = new Corredor();
            c.ia = true;
            c.id = 100 + i;
            c.nombre = NOMBRES[i % NOMBRES.length];
            c.coche = r.nextInt(3) == 0 ? miCoche : r.nextInt(Coches.TOTAL);
            Tuning t = new Tuning();
            t.v[Tuning.COLOR] = 1 + r.nextInt(Tuning.PALETA.length);
            t.v[Tuning.ACABADO] = r.nextInt(3);
            t.v[Tuning.NEON] = r.nextInt(Tuning.NEONES.length);
            t.v[Tuning.FALDONES] = r.nextInt(2);
            t.v[Tuning.ALERON] = r.nextInt(4);
            t.v[Tuning.LUNAS] = 1 + r.nextInt(2);
            t.v[Tuning.PEGATINA] = r.nextInt(6);
            t.v[Tuning.LLANTAS] = r.nextInt(5);
            c.tuning = t.codigo();
            float[] base = {26, 33, 41};
            c.habilidad = base[Math.max(0, Math.min(2, dificultad))] * (.94f + .12f * r.nextFloat());
            otros.add(c);
        }
    }

    /** Pasa el recorrido a metros locales, con las esquinas redondeadas y un punto cada 4 m. */
    void preparar(float[][] local) {
        List<float[]> suave = new ArrayList<>();
        suave.add(local[0]);
        for (int i = 0; i + 1 < local.length; i++) {
            float[] a = local[i], b = local[i + 1];
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.min(.25f, 6 / Math.max(.1f, l));
            suave.add(new float[]{a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k});
            suave.add(new float[]{b[0] - (b[0] - a[0]) * k, b[1] - (b[1] - a[1]) * k});
        }
        suave.add(local[local.length - 1]);
        List<float[]> r = new ArrayList<>();
        r.add(suave.get(0));
        for (float[] q : suave) {
            float[] u = r.get(r.size() - 1);
            float l = (float) Math.hypot(q[0] - u[0], q[1] - u[1]);
            for (float d = 4; d < l; d += 4) r.add(new float[]{u[0] + (q[0] - u[0]) * d / l, u[1] + (q[1] - u[1]) * d / l});
            if (l > .5f) r.add(q);
        }
        if (r.size() < 2) r.add(new float[]{r.get(0)[0] + 1, r.get(0)[1]});
        p = r.toArray(new float[0][]);
        acum = new float[p.length];
        for (int i = 1; i < p.length; i++) acum[i] = acum[i - 1] + (float) Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    }

    float largo() { return acum.length == 0 ? 0 : acum[acum.length - 1]; }

    private int tramo(float s) {
        int i = Arrays.binarySearch(acum, s);
        if (i < 0) i = -i - 2;
        return Math.max(0, Math.min(p.length - 2, i));
    }

    /** Punto del recorrido a s metros, desplazado "lado" metros: {x, z, rumbo}. */
    float[] punto(float s, float lado) {
        int i = tramo(s);
        float[] a = p[i], b = p[i + 1];
        float l = Math.max(.01f, acum[i + 1] - acum[i]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, d = s - acum[i];
        return new float[]{a[0] + ux * d - uz * lado, a[1] + uz * d + ux * lado, (float) Math.atan2(ux, uz)};
    }

    /** Avance sobre el recorrido del punto dado, buscando cerca del avance anterior. */
    float proyectar(float x, float z, float antes) {
        int desde = tramo(Math.max(0, antes - 60)), hasta = tramo(antes + 120);
        float mejor = antes, md = 40 * 40;
        for (int i = desde; i <= hasta; i++) {
            float[] a = p[i], b = p[i + 1];
            float dx = b[0] - a[0], dz = b[1] - a[1], q = dx * dx + dz * dz;
            float k = q == 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / q));
            float ex = x - a[0] - dx * k, ez = z - a[1] - dz * k, d = ex * ex + ez * ez;
            if (d < md) { md = d; mejor = acum[i] + (acum[i + 1] - acum[i]) * k; }
        }
        return mejor;
    }

    private static float giro(float a, float b) { return Math.abs((float) Math.atan2(Math.sin(a - b), Math.cos(a - b))); }

    /** Velocidad máxima para llegar bien a las curvas que vienen. */
    float velocidadSegura(float s, float tope) {
        float v = tope;
        for (float d = 0; d < 90; d += 8) {
            float curva = giro(punto(s + d + 14, 0)[2], punto(s + d, 0)[2]);
            if (curva < .08f) continue;
            float vc = (float) Math.sqrt(14 * 14 / curva);
            v = Math.min(v, (float) Math.sqrt(vc * vc + 2 * 14 * d));
        }
        return Math.max(7, v);
    }

    /** Posición en la parrilla: dos coches por fila. */
    float[] casilla(int n) { return new float[]{2 + Math.max(0, 21 - (n / 2) * 7), n % 2 == 0 ? 1.7f : -1.7f}; }

    void colocarParrilla() {
        int n = 0;
        for (Corredor c : otros) {
            int puesto = n >= parrilla ? n + 1 : n;
            n++;
            float[] k = casilla(puesto), q = punto(k[0], k[1]);
            c.x = q[0]; c.z = q[1]; c.ang = q[2]; c.s = k[0]; c.carril = k[1]; c.v = 0;
        }
        miS = casilla(parrilla)[0];
    }

    void actualizar(float dt) {
        if (p.length < 2) return;
        if (estado == ESPERANDO && (!enLinea || salida)) estado = CUENTA;
        if (estado != ESPERANDO) tiempo += dt;
        if (estado == CUENTA && tiempo >= 0) estado = CORRIENDO;
        if (estado < CORRIENDO) return;
        for (Corredor c : otros) {
            if (!c.ia) continue;
            if (c.fin >= 0) {
                c.v = Math.max(0, c.v - 12 * dt);
            } else {
                // goma elástica suave: aprieta si va por detrás y afloja si se escapa
                float ventaja = Math.max(-.08f, Math.min(.12f, (miS - c.s) / 700));
                c.recarga += dt;
                if (c.recarga > 9 && velocidadSegura(c.s, 99) > 45) { c.turbo = 2; c.recarga = (float) Math.random() * 3; }
                c.nitro = c.turbo > 0;
                c.turbo -= dt;
                float meta = velocidadSegura(c.s, c.habilidad * (1 + ventaja) + (c.nitro ? 9 : 0));
                c.v += Math.max(-18 * dt, Math.min((c.nitro ? 16 : 8.5f) * dt, meta - c.v));
            }
            c.s = Math.min(largo() + 30, c.s + c.v * dt);
            c.carril += ((c.id % 2 == 0 ? 1.6f : -1.6f) * (c.s < 40 ? 1 : (float) Math.sin(c.s / 90 + c.id)) - c.carril) * Math.min(1, dt);
            float[] q = punto(Math.min(c.s, largo()), c.carril);
            c.x = q[0]; c.z = q[1];
            c.ang += (float) Math.atan2(Math.sin(q[2] - c.ang), Math.cos(q[2] - c.ang)) * Math.min(1, dt * 8);
            if (c.fin < 0 && c.s >= largo() - 6) c.fin = tiempo;
        }
    }

    /** Puesto del jugador local (1 = primero). */
    int puesto() {
        int n = 1;
        for (Corredor c : otros) {
            boolean delante = miFin >= 0 ? c.fin >= 0 && c.fin < miFin : c.fin >= 0 || c.s > miS;
            if (delante) n++;
        }
        return n;
    }

    /** Clasificación: primero los que han llegado, por tiempo; después por avance. */
    List<String> clasificacion() {
        List<Object[]> l = new ArrayList<>();
        l.add(new Object[]{"Tú", miFin, miS});
        for (Corredor c : otros) l.add(new Object[]{c.nombre, c.fin, c.s});
        l.sort((a, b) -> {
            float fa = (float) a[1], fb = (float) b[1];
            if (fa >= 0 && fb >= 0) return Float.compare(fa, fb);
            if (fa >= 0 || fb >= 0) return fa >= 0 ? -1 : 1;
            return Float.compare((float) b[2], (float) a[2]);
        });
        List<String> r = new ArrayList<>();
        for (int i = 0; i < l.size(); i++)
            r.add((i + 1) + "º  " + l.get(i)[0] + ((float) l.get(i)[1] >= 0 ? "  " + reloj((float) l.get(i)[1]) : ""));
        return r;
    }

    static String reloj(float t) {
        t = Math.max(0, t);
        return String.format(Locale.US, "%d:%04.1f", (int) t / 60, t % 60);
    }
}
