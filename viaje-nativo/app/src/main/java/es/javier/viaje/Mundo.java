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
    static final int REJ = 40, DEM = 13;
    private static final double M = 111320;
    private static final String[] SERVIDORES = {"https://overpass-api.de/api/interpreter",
            "https://overpass.private.coffee/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"};

    static final class Calle {
        float ax, az, bx, bz, ancho;
        int limite;
        boolean coche, tunel, acera;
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
        final List<float[]> faroles = new ArrayList<>();
        int i, j, vbo, vertices;
        float[] datos;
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
    private int turno;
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

    /** Pide las zonas que faltan alrededor y suelta las lejanas. */
    void actualizar(float px, float pz) {
        int ci = Math.round(px / TAM), cj = Math.round(pz / TAM);
        for (Iterator<Zona> it = zonas.values().iterator(); it.hasNext(); ) {
            Zona z = it.next();
            if (Math.abs(z.i - ci) > 1 || Math.abs(z.j - cj) > 1) {
                if (z.vbo != 0) borrar.add(z.vbo);
                it.remove();
            }
        }
        int[][] orden = {{0, 0}, {0, -1}, {1, 0}, {-1, 0}, {0, 1}, {1, -1}, {-1, -1}, {1, 1}, {-1, 1}};
        for (int[] d : orden) {
            final int i = ci + d[0], j = cj + d[1], g = generacion;
            final long c = clave(i, j);
            if (zonas.containsKey(c) || !pidiendo.add(c)) continue;
            hilo.execute(() -> {
                try {
                    if (g != generacion) return;
                    Zona z = cargar(i, j);
                    if (g != generacion) return;
                    if (z != null) { zonas.put(c, z); estado = ""; }
                    else {
                        estado = "Los mapas no responden. Reintentando…";
                        Thread.sleep(8000);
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

    // ---------- descarga ----------
    private String nombre(int i, int j) { return String.format(Locale.US, "z2_%.3f_%.3f_%d_%d", lat0, lon0, i, j); }

    private JSONArray osm(int i, int j) throws Exception {
        // caché nueva (con pasos de cebra y señales); la anterior sirve si no hay conexión
        String nuevo = "s" + nombre(i, j);
        byte[] b = Red.guardado(nuevo);
        if (b == null) {
            float cx = i * TAM, cz = j * TAM, h = TAM / 2;
            String caja = String.format(Locale.US, "(%f,%f,%f,%f)", lat(cz + h), lon(cx - h), lat(cz - h), lon(cx + h));
            String q = "[out:json][timeout:25];(way[\"highway\"]" + caja + ";way[\"building\"]" + caja
                    + ";way[\"building:part\"]" + caja + ";node[\"natural\"=\"tree\"]" + caja
                    + ";node[\"highway\"~\"^(traffic_signals|crossing|stop|give_way)$\"]" + caja + ";way[\"natural\"=\"water\"]" + caja + ";);out tags geom;";
            for (int s = 0; s < SERVIDORES.length && b == null; s++)
                b = Red.pedir(SERVIDORES[(s + turno) % SERVIDORES.length], "data=" + URLEncoder.encode(q, "UTF-8"));
            turno++;
            if (b == null) b = Red.guardado(nombre(i, j));
            else {
                JSONArray e = new JSONObject(new String(b, "UTF-8")).getJSONArray("elements");
                if (e.length() > 0) Red.guardar(nuevo, b);
                return e;
            }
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

    private Zona cargar(int i, int j) throws Exception {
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
        return new Constructor(this, i, j).construir(todo, foto(i, j));
    }

    /** Guarda en el móvil las zonas de alrededor para jugar sin conexión. */
    void descargar(float px, float pz) {
        final int ci = Math.round(px / TAM), cj = Math.round(pz / TAM), g = generacion;
        hilo.execute(() -> {
            int n = 0, mal = 0;
            for (int i = ci - 3; i <= ci + 3; i++)
                for (int j = cj - 3; j <= cj + 3; j++) {
                    if (g != generacion) return;
                    estado = "Descargando zona " + (++n) + " de 49";
                    try {
                        if (cargar(i, j) == null) mal++;
                        Thread.sleep(800);
                    } catch (Exception ex) { mal++; }
                }
            estado = mal == 0 ? "" : "Descarga terminada; fallaron " + mal + " zonas";
        });
    }
}
