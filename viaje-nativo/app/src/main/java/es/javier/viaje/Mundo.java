package es.javier.viaje;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import org.json.JSONArray;
import org.json.JSONObject;
import java.net.URLEncoder;
import java.util.*;
import java.util.concurrent.*;

/** Mapa del mundo por zonas: OpenStreetMap, relieve y vegetación de la foto aérea. */
final class Mundo {
    static final float TAM = 400, CELDA = 40;
    static final int RADIO = 2;
    static final int REJ = 40, DEM = 13;
    private static final double M = 111320;
    private static final String[] SERVIDORES = {"https://overpass-api.de/api/interpreter",
            "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"};

    static final class Calle {
        float ax, az, bx, bz, ancho;
        int limite;
        boolean coche, tunel, acera, puente;
        /** Cota del tablero en cada extremo, si es puente. */
        float ya, yb;
        float arcen;
        int sentido, via;
        boolean limitada;
        String nombre;
    }

    static final class Semaforo { float x, z, dx, dz, ancho; int grupo; }

    /** Tramo de túnel con la cota del firme en cada extremo. */
    static final class Tunel { float ax, az, bx, bz, ya, yb, ancho; }

    static final class Zona {
        final List<Tunel> tuneles = new ArrayList<>();
        final List<Tunel> puentes = new ArrayList<>();
        /** Los túneles van aparte: solo se dibujan al entrar. */
        float[] datosTunel;
        int vboTunel, verticesTunel;
        final List<float[]> faroles = new ArrayList<>();
        int i, j, vbo, vertices;
        /** Versión sencilla para las zonas lejanas. */
        boolean ligera;
        float[] datos;
        List<Malla.Bloque> bloques;
        final List<Calle> calles = new ArrayList<>();
        final List<Semaforo> semaforos = new ArrayList<>();
        final Map<Long, List<float[]>> casas = new HashMap<>();
    }

    volatile double lat0 = 36.72, lon0 = -4.42, k = M * Math.cos(Math.toRadians(36.72));
    volatile Float cota0 = null;
    final ConcurrentHashMap<Long, Zona> zonas = new ConcurrentHashMap<>();
    final ConcurrentLinkedQueue<Integer> borrar = new ConcurrentLinkedQueue<>();
    private final Set<Long> pidiendo = ConcurrentHashMap.newKeySet();
    private final ConcurrentHashMap<Long, float[]> alturas = new ConcurrentHashMap<>();
    private final ExecutorService hilo = Executors.newSingleThreadExecutor();
    volatile int generacion = 0;
    private volatile int turno;
    volatile String estado = "Cargando mapa…";

    static long clave(int a, int b) { return ((long) a << 32) ^ (b & 0xffffffffL); }

    void viajar(double lat, double lon) {
        generacion++;
        // origen alineado a una rejilla para reutilizar la caché
        lat0 = Math.round(lat / .004) * .004;
        lon0 = Math.round(lon / .004) * .004;
        k = M * Math.cos(Math.toRadians(lat0));
        cota0 = null;
        for (Zona z : zonas.values()) if (z.vbo != 0) borrar.add(z.vbo);
        zonas.clear();
        pidiendo.clear();
        estado = "Cargando mapa…";
    }

    float x(double lon) { return (float) ((lon - lon0) * k); }
    float z(double lat) { return (float) (-(lat - lat0) * M); }
    double lat(float z) { return lat0 - z / M; }
    double lon(float x) { return lon0 + x / k; }

    void cerrar() { generacion++; hilo.shutdownNow(); }

    /** Pide las zonas que faltan en un cuadro de 5 x 5 (2 km de lado) y suelta las lejanas. */
    void actualizar(float px, float pz, float adelanteX, float adelanteZ) {
        int ci = Math.round(px / TAM), cj = Math.round(pz / TAM);
        // zona a la que se va, para cargar antes lo que viene
        int ai = Math.round((px + adelanteX) / TAM), aj = Math.round((pz + adelanteZ) / TAM);
        for (Iterator<Zona> it = zonas.values().iterator(); it.hasNext(); ) {
            Zona z = it.next();
            if (Math.abs(z.i - ci) > RADIO || Math.abs(z.j - cj) > RADIO) {
                if (z.vbo != 0) borrar.add(z.vbo);
                if (z.vboTunel != 0) borrar.add(z.vboTunel);
                it.remove();
            }
        }
        if (pidiendo.size() >= 2) return;  // la cola se mantiene corta para poder cambiar de prioridad
        List<int[]> faltan = new ArrayList<>();
        for (int di = -RADIO; di <= RADIO; di++)
            for (int dj = -RADIO; dj <= RADIO; dj++) {
                int i = ci + di, j = cj + dj;
                boolean cerca = Math.max(Math.abs(i - ci), Math.abs(j - cj)) <= 1 || Math.max(Math.abs(i - ai), Math.abs(j - aj)) <= 1;
                Zona z = zonas.get(clave(i, j));
                if (z != null && (!z.ligera || !cerca)) continue;
                int orden = Math.abs(i - ci) + Math.abs(j - cj) + Math.abs(i - ai) + Math.abs(j - aj);
                // primero que no queden huecos; mejorar el detalle va después
                faltan.add(new int[]{i, j, cerca ? 0 : 1, orden + (z != null ? 3 : 0)});
            }
        faltan.sort((a, b) -> a[3] - b[3]);
        for (int[] f : faltan) {
            if (pidiendo.size() >= 2) break;
            final int i = f[0], j = f[1], g = generacion;
            final boolean ligera = f[2] == 1;
            final long c = clave(i, j);
            if (!pidiendo.add(c)) continue;
            hilo.execute(() -> {
                try {
                    if (g != generacion) return;
                    Zona z = cargar(i, j, ligera);
                    if (g != generacion) return;
                    if (z != null) {
                        Zona vieja = zonas.put(c, z);
                        if (vieja != null && vieja.vbo != 0) borrar.add(vieja.vbo);
                        if (vieja != null && vieja.vboTunel != 0) borrar.add(vieja.vboTunel);
                        estado = "";
                    } else {
                        estado = "Los mapas no responden. Reintentando…";
                        Thread.sleep(6000);
                    }
                } catch (Throwable e) {
                    android.util.Log.e("Viaje", "Zona", e);
                    estado = "Error al construir la zona";
                } finally {
                    pidiendo.remove(c);
                }
            });
        }
    }

    // ---------- relieve ----------
    private double tx(double lon) { return (lon + 180) / 360 * (1 << DEM); }
    private double ty(double lat) {
        double r = Math.toRadians(lat);
        return (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * (1 << DEM);
    }

    void asegurar(float x, float z) { cargarAltura((int) tx(lon(x)), (int) ty(lat(z))); }

    private void cargarAltura(int X, int Y) {
        long c = clave(X, Y);
        if (alturas.containsKey(c)) return;
        String nombre = "dem_" + X + "_" + Y;
        byte[] b = Red.guardado(nombre);
        if (b == null) {
            b = Red.pedir("https://s3.amazonaws.com/elevation-tiles-prod/terrarium/" + DEM + "/" + X + "/" + Y + ".png", null);
            if (b != null) Red.guardar(nombre, b);
        }
        if (b == null) return;
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inPremultiplied = false;
        o.inPreferredConfig = Bitmap.Config.ARGB_8888;
        Bitmap bm = BitmapFactory.decodeByteArray(b, 0, b.length, o);
        if (bm == null || bm.getWidth() != 256) return;
        int[] px = new int[65536];
        bm.getPixels(px, 0, 256, 0, 0, 256, 256);
        float[] a = new float[65536];
        for (int i = 0; i < a.length; i++)
            a[i] = ((px[i] >> 16) & 255) * 256 + ((px[i] >> 8) & 255) + (px[i] & 255) / 256f - 32768;
        alturas.put(c, a);
    }

    private Float bruto(float x, float z) {
        double fx = tx(lon(x)), fy = ty(lat(z));
        int X = (int) Math.floor(fx), Y = (int) Math.floor(fy);
        float[] a = alturas.get(clave(X, Y));
        if (a == null) return null;
        double px = Math.min(254.999, (fx - X) * 256), py = Math.min(254.999, (fy - Y) * 256);
        int i = (int) px, j = (int) py, n = j * 256 + i;
        float u = (float) (px - i), v = (float) (py - j);
        return (a[n] * (1 - u) + a[n + 1] * u) * (1 - v) + (a[n + 256] * (1 - u) + a[n + 257] * u) * v;
    }

    private float cota(float x, float z) {
        Float a = bruto(x, z), b = cota0;
        return a == null || b == null ? 0 : a - b;
    }

    /** Altura interpolada sobre la misma malla que el terreno. */
    float alt(float x, float z) {
        float d = TAM / REJ;
        double fx = (x + TAM / 2) / d, fz = (z + TAM / 2) / d;
        int i = (int) Math.floor(fx), j = (int) Math.floor(fz);
        float u = (float) (fx - i), v = (float) (fz - j), X = i * d - TAM / 2, Z = j * d - TAM / 2;
        float b = cota(X + d, Z), c = cota(X, Z + d);
        return u + v <= 1 ? cota(X, Z) * (1 - u - v) + b * u + c * v
                : cota(X + d, Z + d) * (u + v - 1) + b * (1 - v) + c * (1 - u);
    }

    /** Suelo que pisa quien va a la cota indicada: el terreno o el tablero de un puente. */
    float piso(float x, float z, float cota) {
        float r = alt(x, z);
        Tunel t = puenteEn(x, z, cota);
        return t == null ? r : Math.max(r, enTramo(t, x, z));
    }

    static float enTramo(Tunel t, float x, float z) {
        float dx = t.bx - t.ax, dz = t.bz - t.az;
        float k = Math.max(0, Math.min(1, ((x - t.ax) * dx + (z - t.az) * dz) / (dx * dx + dz * dz)));
        return t.ya + (t.yb - t.ya) * k;
    }

    /** Altura del tablero más bajo que pasa por encima de ese punto entre las dos cotas, o NaN. */
    float tableroEntre(float x, float z, float desde, float hasta) {
        float mejor = Float.NaN;
        for (Zona zn : zonas.values())
            for (Tunel t : zn.puentes) {
                float dx = t.bx - t.ax, dz = t.bz - t.az, l = dx * dx + dz * dz;
                float k = ((x - t.ax) * dx + (z - t.az) * dz) / l;
                if (k < -.08f || k > 1.08f) continue;
                if (Math.abs((x - t.ax) * dz - (z - t.az) * dx) / Math.sqrt(l) > t.ancho / 2 + .8f) continue;
                float h = enTramo(t, x, z);
                if (h > desde && h < hasta && !(h >= mejor)) mejor = h;
            }
        return mejor;
    }

    Tunel puenteEn(float x, float z, float cota) {
        for (Zona zn : zonas.values())
            for (Tunel t : zn.puentes) {
                float dx = t.bx - t.ax, dz = t.bz - t.az, l = dx * dx + dz * dz;
                float k = ((x - t.ax) * dx + (z - t.az) * dz) / l;
                if (k < -.08f || k > 1.08f) continue;
                if (Math.abs((x - t.ax) * dz - (z - t.az) * dx) / Math.sqrt(l) > t.ancho / 2 + .3f) continue;
                if (Math.abs(enTramo(t, x, z) - cota) < 1.6f) return t;
            }
        return null;
    }

    // ---------- descarga ----------
    private String nombre(int i, int j) { return String.format(Locale.US, "z2_%.3f_%.3f_%d_%d", lat0, lon0, i, j); }

    private static String consulta(String caja) {
        return "[out:json][timeout:50];(way[\"highway\"]" + caja + ";way[\"building\"]" + caja
                + ";way[\"building:part\"]" + caja + ";node[\"natural\"=\"tree\"]" + caja
                + ";node[\"highway\"~\"^(traffic_signals|crossing|stop|give_way)$\"]" + caja + ";way[\"natural\"=\"water\"]" + caja + ";);out tags geom;";
    }

    private byte[] overpass(String q) throws Exception {
        byte[] b = null;
        for (int s = 0; s < SERVIDORES.length && b == null; s++)
            b = Red.pedir(SERVIDORES[(s + turno) % SERVIDORES.length], "data=" + URLEncoder.encode(q, "UTF-8"));
        turno++;
        return b;
    }

    private String caja(float x0, float x1, float z0, float z1) {
        return String.format(Locale.US, "(%f,%f,%f,%f)", lat(z1), lon(x0), lat(z0), lon(x1));
    }

    /** Pide de una vez un bloque de 3 x 3 zonas y lo reparte en la caché: nueve veces menos peticiones. */
    private boolean bloque(int i, int j) {
        int bi = Math.floorDiv(i + 1, 3) * 3, bj = Math.floorDiv(j + 1, 3) * 3;
        try {
            byte[] b = overpass(consulta(caja((bi - 1.5f) * TAM, (bi + 1.5f) * TAM, (bj - 1.5f) * TAM, (bj + 1.5f) * TAM)));
            if (b == null) return false;
            JSONArray e = new JSONObject(new String(b, "UTF-8")).getJSONArray("elements");
            if (e.length() == 0) return false;
            float[][] limites = new float[e.length()][];
            for (int n = 0; n < e.length(); n++) {
                JSONObject o = e.getJSONObject(n);
                JSONArray g = o.optJSONArray("geometry");
                float x0 = 1e9f, x1 = -1e9f, z0 = 1e9f, z1 = -1e9f;
                for (int q = 0; q < (g == null ? 1 : g.length()); q++) {
                    JSONObject p = g == null ? o : g.getJSONObject(q);
                    float x = x(p.getDouble("lon")), z = z(p.getDouble("lat"));
                    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
                }
                limites[n] = new float[]{x0, x1, z0, z1};
            }
            float h = TAM / 2;
            for (int a = bi - 1; a <= bi + 1; a++)
                for (int c = bj - 1; c <= bj + 1; c++) {
                    JSONArray parte = new JSONArray();
                    for (int n = 0; n < e.length(); n++) {
                        float[] l = limites[n];
                        if (l[1] >= a * TAM - h && l[0] <= a * TAM + h && l[3] >= c * TAM - h && l[2] <= c * TAM + h) parte.put(e.getJSONObject(n));
                    }
                    Red.guardar("s" + nombre(a, c), new JSONObject().put("elements", parte).toString().getBytes("UTF-8"));
                }
            return true;
        } catch (Exception | OutOfMemoryError ex) {
            android.util.Log.w("Viaje", "Bloque: " + ex);
            return false;
        }
    }

    private JSONArray osm(int i, int j) throws Exception {
        // caché con pasos de cebra y señales; la anterior sirve si no hay conexión
        String nuevo = "s" + nombre(i, j);
        byte[] b = Red.guardado(nuevo);
        if (b == null && bloque(i, j)) b = Red.guardado(nuevo);
        if (b == null) {
            float h = TAM / 2;
            b = overpass(consulta(caja(i * TAM - h, i * TAM + h, j * TAM - h, j * TAM + h)));
            if (b == null) b = Red.guardado(nombre(i, j));
            else if (new JSONObject(new String(b, "UTF-8")).getJSONArray("elements").length() > 0) Red.guardar(nuevo, b);
            if (b == null) return null;
        }
        return new JSONObject(new String(b, "UTF-8")).getJSONArray("elements");
    }

    private final Map<Long, JSONArray> tuneles = new HashMap<>();
    private String origenTuneles = "";

    /** Túneles de un cuadro de 4 km (más margen): se piden una sola vez y completos. Si fallan, el mapa carga igual. */
    private JSONArray tuneles(int i, int j) {
        String origen = String.format(Locale.US, "%.3f_%.3f", lat0, lon0);
        if (!origen.equals(origenTuneles)) { tuneles.clear(); origenTuneles = origen; }
        int a = Math.floorDiv(i + 5, 10), b = Math.floorDiv(j + 5, 10);
        JSONArray r = tuneles.get(clave(a, b));
        if (r != null) return r;
        String nombre = "t_" + origen + "_" + a + "_" + b;
        byte[] d = Red.guardado(nombre);
        try {
            if (d == null) {
                float cx = a * 10 * TAM, cz = b * 10 * TAM, h = 5 * TAM + 1500;
                String q = String.format(Locale.US, "[out:json][timeout:25];way[\"highway\"][\"tunnel\"](%f,%f,%f,%f);out tags geom;",
                        lat(cz + h), lon(cx - h), lat(cz - h), lon(cx + h));
                for (int s = 0; s < SERVIDORES.length && d == null; s++)
                    d = Red.pedir(SERVIDORES[(s + turno) % SERVIDORES.length], "data=" + URLEncoder.encode(q, "UTF-8"));
                if (d == null) return new JSONArray();
                r = new JSONObject(new String(d, "UTF-8")).getJSONArray("elements");
                Red.guardar(nombre, d);
            } else r = new JSONObject(new String(d, "UTF-8")).getJSONArray("elements");
        } catch (Exception e) {
            return new JSONArray();
        }
        tuneles.put(clave(a, b), r);
        return r;
    }

    private Bitmap foto(int i, int j) {
        String n = "foto_" + nombre(i, j);
        byte[] b = Red.guardado(n);
        if (b == null) {
            float cx = i * TAM, cz = j * TAM, h = TAM / 2;
            b = Red.pedir(String.format(Locale.US, "https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0"
                    + "&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=CRS:84&FORMAT=image/jpeg&WIDTH=256&HEIGHT=256"
                    + "&BBOX=%f,%f,%f,%f", lon(cx - h), lat(cz + h), lon(cx + h), lat(cz - h)), null);
            if (b == null) return null;
            if (BitmapFactory.decodeByteArray(b, 0, b.length) != null) Red.guardar(n, b);
        }
        return BitmapFactory.decodeByteArray(b, 0, b.length);
    }

    private Zona cargar(int i, int j, boolean ligera) throws Exception {
        JSONArray e = osm(i, j);
        if (e == null) return null;
        float m = TAM / 2 + 60, cx = i * TAM, cz = j * TAM;
        for (int X = (int) tx(lon(cx - m)); X <= (int) tx(lon(cx + m)); X++)
            for (int Y = (int) ty(lat(cz - m)); Y <= (int) ty(lat(cz + m)); Y++) cargarAltura(X, Y);
        if (cota0 == null) cota0 = bruto(0, 0);
        JSONArray ts = tuneles(i, j);
        Set<Long> vistos = new HashSet<>();
        JSONArray todo = new JSONArray();
        for (JSONArray lista : new JSONArray[]{ts, e})
            for (int n = 0; n < lista.length(); n++) {
                JSONObject o = lista.getJSONObject(n);
                if (!"way".equals(o.optString("type")) || vistos.add(o.optLong("id"))) todo.put(o);
            }
        Constructor k = new Constructor(this, i, j, ligera);
        k.edificios = laser(i, j, false);
        k.superficie = ligera ? null : laser(i, j, true);
        return k.construir(todo, foto(i, j));
    }

    private static final String LASER = "https://wcs-mds.idee.es/mds?service=WCS&version=2.0.1&request=GetCoverage&format=image/tiff"
            + "&subsettingCrs=http://www.opengis.net/def/crs/EPSG/0/4258&outputCrs=http://www.opengis.net/def/crs/EPSG/0/4258";

    /** Alturas LiDAR del IGN alrededor de la zona: de los edificios sobre el suelo, o de la superficie (puentes). Solo España. */
    private Lidar laser(int i, int j, boolean superficie) {
        String n = (superficie ? "mds_" : "lidar_") + nombre(i, j);
        Lidar r = Lidar.leer(Red.guardado(n));
        if (r != null) return r;
        float h = TAM / 2 + 150, cx = i * TAM, cz = j * TAM;
        byte[] b = Red.pedir(LASER + String.format(Locale.US, "&coverageId=%s&subset=Lat(%.6f,%.6f)&subset=Long(%.6f,%.6f)",
                superficie ? "mds05" : "mdsn_e025", lat(cz + h), lat(cz - h), lon(cx - h), lon(cx + h)), null);
        r = Lidar.leer(b);
        android.util.Log.w("Viaje", "LiDAR " + n + (r != null ? " ok " + r.ancho + "x" + r.alto : " sin datos"));
        if (r != null) Red.guardar(n, b);
        return r;
    }

    /** Guarda en el móvil todo lo que hay en un radio de zonas, para jugar sin conexión. */
    void descargar(float px, float pz, int radio) {
        final int ci = Math.round(px / TAM), cj = Math.round(pz / TAM), g = generacion;
        new Thread(() -> {
            int total = (2 * radio + 1) * (2 * radio + 1), n = 0, mal = 0;
            for (int i = ci - radio; i <= ci + radio; i++)
                for (int j = cj - radio; j <= cj + radio; j++) {
                    if (g != generacion) return;
                    estado = "Descargando " + (++n) + " de " + total + (mal > 0 ? " (" + mal + " fallos)" : "");
                    try {
                        boolean habia = Red.guardado("s" + nombre(i, j)) != null;
                        JSONArray e = osm(i, j);
                        float m = TAM / 2 + 60, cx = i * TAM, cz = j * TAM;
                        for (int X = (int) tx(lon(cx - m)); X <= (int) tx(lon(cx + m)); X++)
                            for (int Y = (int) ty(lat(cz - m)); Y <= (int) ty(lat(cz + m)); Y++) cargarAltura(X, Y);
                        laser(i, j, false);
                        laser(i, j, true);
                        if (e == null || foto(i, j) == null) mal++;
                        if (!habia) Thread.sleep(600);
                    } catch (Exception ex) { mal++; }
                }
            estado = mal == 0 ? "Ciudad descargada" : "Descarga terminada; fallaron " + mal + " zonas. Repítela para completarlas.";
            try { Thread.sleep(5000); } catch (InterruptedException ignored) { }
            estado = "";
        }, "descarga").start();
    }
}
