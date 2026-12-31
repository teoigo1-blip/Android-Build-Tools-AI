package es.javier.viaje;

import android.graphics.Bitmap;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.*;

/** Convierte los datos de una zona en geometría. */
final class Constructor {
    private final Mundo mundo;
    private final Mundo.Zona zona = new Mundo.Zona();
    private final Malla m = new Malla();
    private final Random azar;
    private int farolas;
    private static final int[] PAREDES = {0xd9a46c, 0xb9604a, 0xe8dcc0, 0xc9c3b8, 0xe0b95e, 0xd4a090, 0xf1ebe0};
    private static final int[] TOLDOS = {0xa4262c, 0x1f5a45, 0x243a66};

    private final boolean ligera;

    Constructor(Mundo mundo, int i, int j, boolean ligera) {
        this.mundo = mundo;
        this.ligera = ligera;
        zona.ligera = ligera;
        zona.i = i;
        zona.j = j;
        azar = new Random(i * 7919L + j);
    }

    private boolean mio(float x, float z) {
        return Math.floor(x / Mundo.TAM + .5) == zona.i && Math.floor(z / Mundo.TAM + .5) == zona.j;
    }

    private float[] p(float x, float alto, float z) { return Malla.p(x, mundo.alt(x, z) + alto, z); }

    private List<float[]> puntos(JSONArray g) throws Exception {
        List<float[]> r = new ArrayList<>();
        for (int i = 0; i < g.length(); i++) {
            JSONObject q = g.getJSONObject(i);
            r.add(new float[]{mundo.x(q.getDouble("lon")), mundo.z(q.getDouble("lat"))});
        }
        return r;
    }

    static boolean dentro(float x, float z, float[] r) {
        boolean v = false;
        for (int i = 0, j = r.length - 2; i < r.length; j = i, i += 2)
            if ((r[i + 1] > z) != (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) v = !v;
        return v;
    }

    private boolean enCasa(float x, float z) {
        List<float[]> l = zona.casas.get(Mundo.clave((int) Math.floor(x / Mundo.CELDA), (int) Math.floor(z / Mundo.CELDA)));
        if (l != null) for (float[] r : l) if (dentro(x, z, r)) return true;
        return false;
    }

    private static boolean monumento(JSONObject t) {
        return t.has("historic") || t.optString("building").matches(".*(church|cathedral|chapel|monastery|castle|palace|basilica).*")
                || "place_of_worship".equals(t.optString("amenity"));
    }

    private static float[] centro(List<float[]> a) {
        float x = 0, z = 0;
        for (float[] q : a) { x += q[0]; z += q[1]; }
        return new float[]{x / a.size(), z / a.size()};
    }

    private Bitmap aerea;
    /** Alturas medidas con láser; pueden faltar (fuera de España o sin conexión). */
    Lidar edificios, superficie;

    /** Altura medida del edificio sobre el suelo, o 0 si el láser no lo vio. */
    private float alturaLaser(List<float[]> r) {
        if (edificios == null) return 0;
        float x0 = 1e9f, x1 = -1e9f, z0 = 1e9f, z1 = -1e9f;
        for (float[] q : r) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
        float[] poli = plano(r);
        float paso = Math.max(2.5f, Math.max(x1 - x0, z1 - z0) / 24);
        List<Float> v = new ArrayList<>();
        int dentro = 0;
        for (float x = x0 + paso / 2; x < x1; x += paso)
            for (float z = z0 + paso / 2; z < z1; z += paso) {
                if (!dentro(x, z, poli)) continue;
                dentro++;
                float h = edificios.en(mundo.lat(z), mundo.lon(x));
                if (h >= 2) v.add(h);
            }
        if (v.size() < 2 || v.size() < dentro / 4) return 0;
        Collections.sort(v);
        return v.get((int) (v.size() * .6f));
    }
    private static final int[] BLANCOS = {0xf4f1ea, 0xefe9dc, 0xf7f5f0, 0xeadfc8, 0xf2ece0, 0xe4c58a, 0xf6f3ee};

    /** Color medio de la foto aérea alrededor de un punto, o el dado si no hay foto. */
    private int colorAereo(float x, float z, int defecto, float brillo) {
        if (aerea == null) return defecto;
        float x0 = zona.i * Mundo.TAM - Mundo.TAM / 2, z0 = zona.j * Mundo.TAM - Mundo.TAM / 2;
        int w = aerea.getWidth(), px = (int) ((x - x0) / Mundo.TAM * w), pz = (int) ((z - z0) / Mundo.TAM * aerea.getHeight());
        if (px < 1 || pz < 1 || px >= w - 1 || pz >= aerea.getHeight() - 1) return defecto;
        int r = 0, g = 0, b = 0;
        for (int a = -1; a <= 1; a++)
            for (int k = -1; k <= 1; k++) {
                int c = aerea.getPixel(px + a, pz + k);
                r += (c >> 16) & 255; g += (c >> 8) & 255; b += c & 255;
            }
        return Math.min(255, (int) (r / 9f * brillo)) << 16 | Math.min(255, (int) (g / 9f * brillo)) << 8 | Math.min(255, (int) (b / 9f * brillo));
    }

    Mundo.Zona construir(JSONArray e, Bitmap foto) throws Exception {
        aerea = foto;
        List<float[]> arboles = new ArrayList<>(), luces = new ArrayList<>(), recintos = new ArrayList<>(), partes = new ArrayList<>();
        for (int n = 0; n < e.length(); n++) {
            JSONObject o = e.getJSONObject(n), t = o.optJSONObject("tags");
            if (t == null || !o.has("geometry")) continue;
            List<float[]> pts = puntos(o.getJSONArray("geometry"));
            if (t.has("building:part")) { float[] c = centro(pts); partes.add(new float[]{c[0], c[1], superficie(pts)}); }
            if (t.has("building") && monumento(t)) recintos.add(plano(pts));
        }
        for (int n = 0; n < e.length(); n++) registrar(e.getJSONObject(n), n);
        for (int n = 0; n < e.length(); n++) {
            JSONObject o = e.getJSONObject(n), t = o.optJSONObject("tags");
            if (t == null) continue;
            if ("node".equals(o.optString("type"))) {
                float x = mundo.x(o.getDouble("lon")), z = mundo.z(o.getDouble("lat"));
                if (!mio(x, z)) continue;
                if ("tree".equals(t.optString("natural"))) arboles.add(new float[]{x, z, esPalmera(t) ? 1 : 0});
                else if ("traffic_signals".equals(t.optString("highway"))) luces.add(new float[]{x, z});
                else nodos.add(new Nodo(x, z, t));
                continue;
            }
            if (!o.has("geometry")) continue;
            List<float[]> pts = puntos(o.getJSONArray("geometry"));
            if ("water".equals(t.optString("natural"))) agua(pts);
            else if (t.has("highway") && esTunel(t)) tuneles.add(new Via(t, pts));
            else if (t.has("highway")) calle(t, pts, n);
            else if ((t.has("building") || t.has("building:part")) && pts.size() > 3 && mio(pts.get(0)[0], pts.get(0)[1])) {
                boolean parte = t.has("building:part");
                float[] c = centro(pts);
                if (!parte) {
                    // el contorno solo sobra si sus partes cubren buena parte de él
                    float cubierto = 0;
                    float[] r = plano(pts);
                    for (float[] q : partes) if (dentro(q[0], q[1], r)) cubierto += q[2];
                    if (cubierto > superficie(pts) * .6f) continue;
                }
                boolean mon = monumento(t);
                if (parte) for (float[] r : recintos) if (dentro(c[0], c[1], r)) { mon = true; break; }
                casa(t, pts, parte, mon, n);
            }
        }
        if (!ligera) {
            cruces(luces);
            esquinas();
            for (Object[] f : pendientes) ((Runnable) f[0]).run();
            senales();
        }
        hacerTuneles();
        hacerPuentes();
        suelo(foto);
        if (foto != null && !ligera) vegetacion(foto, arboles);
        for (float[] a : arboles) {
            if (enCasa(a[0], a[1]) || enCalzada(a[0], a[1], 1.8f, -1)) continue;
            boolean palma = a.length > 2 && a[2] > 0;
            Float base = mundo.cota0;
            if (!palma && base != null && mundo.alt(a[0], a[1]) + base < 25) palma = azar.nextFloat() < .22f;
            if (palma) palmera(a[0], a[1]); else arbol(a[0], a[1]);
        }
        if (!ligera) for (float[] l : luces) semaforo(l[0], l[1]);
        zona.datos = m.datos();
        zona.vertices = zona.datos.length / Malla.PASO;
        zona.bloques = Malla.trocear(zona.datos);
        zona.datosTunel = mt.datos();
        zona.verticesTunel = zona.datosTunel.length / Malla.PASO;
        return zona;
    }

    private static float[] plano(List<float[]> a) {
        float[] r = new float[a.size() * 2];
        for (int i = 0; i < a.size(); i++) { r[2 * i] = a.get(i)[0]; r[2 * i + 1] = a.get(i)[1]; }
        return r;
    }

    private void franja(float ax, float az, float ux, float uz, float d0, float d1, float medio, float lado, float alto, int color, int mat) {
        int n = Math.max(1, (int) Math.ceil((d1 - d0) / 5));
        float paso = (d1 - d0) / n;
        for (int q = 0; q < n; q++) {
            float f = d0 + q * paso, g = f + paso;
            m.quad(p(ax + ux * f - uz * (lado + medio), alto, az + uz * f + ux * (lado + medio)),
                    p(ax + ux * g - uz * (lado + medio), alto, az + uz * g + ux * (lado + medio)),
                    p(ax + ux * g - uz * (lado - medio), alto, az + uz * g + ux * (lado - medio)),
                    p(ax + ux * f - uz * (lado - medio), alto, az + uz * f + ux * (lado - medio)), color, mat, true, 1, 1);
        }
    }

    private void agua(List<float[]> pts) {
        if (pts.size() < 4 || !pts.get(0).equals(pts.get(pts.size() - 1))
                && Math.hypot(pts.get(0)[0] - pts.get(pts.size() - 1)[0], pts.get(0)[1] - pts.get(pts.size() - 1)[1]) > 1) return;
        float[] c = centro(pts);
        if (!mio(c[0], c[1])) return;
        List<float[]> r = pts.subList(0, pts.size() - 1);
        for (int[] f : triangular(r)) {
            float[] a = r.get(f[0]), b = r.get(f[1]), d = r.get(f[2]), u = {0, 0};
            m.tri(p(a[0], -.1f, a[1]), p(b[0], -.1f, b[1]), p(d[0], -.1f, d[1]), 0x1d4f63, Malla.AGUA, true, u, u, u);
        }
    }

    private void farola(float x, float z, float hx, float hz) {
        float y = mundo.alt(x, z);
        m.caja(x, y + 3, z, .16f, 6, .16f, 0x2a2e36, Malla.LISO);
        m.caja(x + hx * .5f, y + 6, z + hz * .5f, Math.abs(hx) + .12f, .1f, Math.abs(hz) + .12f, 0x2a2e36, Malla.LISO);
        m.caja(x + hx, y + 5.9f, z + hz, .45f, .16f, .45f, 0xffb86c, Malla.LUZ);
    }

    private void calle(JSONObject t, List<float[]> pts, int n) {
        if (t.optInt("layer") < 0 && !t.has("tunnel") || "yes".equals(t.optString("area"))) return;
        String tipo = t.optString("highway");
        boolean coche = tipo.matches("(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service).*");
        if (coche && esPuente(t)) { puentes.add(new Via(t, pts)); return; }
        boolean grande = tipo.matches("(motorway|trunk|primary|secondary).*");
        boolean unico = unico(t);
        int carriles = carriles(t);
        float ancho = ancho(t);
        int limite = 30;
        if (tipo.startsWith("motorway")) limite = 120;
        else if (tipo.startsWith("trunk")) limite = 100;
        else if (tipo.startsWith("primary") || tipo.startsWith("secondary")) limite = 50;
        else if (tipo.equals("living_street")) limite = 20;
        try { limite = Integer.parseInt(t.optString("maxspeed").trim()); } catch (NumberFormatException ignored) { }
        float alto = (n % 20) * .001f;
        for (int j = 1; j < pts.size(); j++) {
            float[] a = pts.get(j - 1), b = pts.get(j);
            float dx = b[0] - a[0], dz = b[1] - a[1], l = (float) Math.hypot(dx, dz);
            if (l < .1f) continue;
            float ux = dx / l, uz = dz / l;
            if (!ligera && coche && !tipo.equals("service") && t.optInt("layer") == 0) {
                float medio = ancho / 2 + (tipo.matches("(residential|tertiary|unclassified).*") ? 2 : 0);
                brazo(a, ux, uz, l, medio, n);
                brazo(b, -ux, -uz, l, medio, n);
            }
            if (!mio((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
            Mundo.Calle c = new Mundo.Calle();
            c.ax = a[0]; c.az = a[1]; c.bx = b[0]; c.bz = b[1];
            c.ancho = ancho; c.limite = limite; c.coche = coche;
            c.sentido = unico ? 1 : 0;
            c.via = n;
            c.acera = coche && tipo.matches("(primary|secondary|tertiary|unclassified|residential|living_street).*") && t.optInt("layer") == 0;
            c.arcen = c.acera && tipo.matches("(residential|tertiary|unclassified).*") ? 2 : 0;
            c.limitada = t.has("maxspeed") || grande;
            c.nombre = t.optString("name", t.optString("ref"));
            zona.calles.add(c);
            if (!coche) {
                franja(a[0], a[1], ux, uz, -1, l + 1, ancho / 2, 0, .07f + alto, 0xc9bba3, Malla.PAVIMENTO);
                continue;
            }
            franja(a[0], a[1], ux, uz, -ancho / 4, l + ancho / 4, ancho / 2, 0, .14f + alto, 0x4a4c50, Malla.ASFALTO);
            franja(a[0], a[1], ux, uz, -1, l + 1, ancho / 2 + 2, 0, .08f + alto, 0xbdb3a4, Malla.PAVIMENTO);
            if (tipo.equals("service")) continue;
            // lo que va junto a la calzada se coloca cuando ya se conocen todas las calles
            final float largo = l, vx = ux, vz = uz, al = alto;
            final float[] ini = a;
            final int via = n;
            final float arcen = c.arcen;
            if (c.acera) pendientes.add(new Object[]{(Runnable) () -> aceras(ini, vx, vz, largo, ancho, arcen, via)});
            pendientes.add(new Object[]{(Runnable) () -> bordes(ini, vx, vz, largo, ancho, al, carriles, unico, grande, via, arcen, c.acera)});
            if (arcen > 0) pendientes.add(new Object[]{(Runnable) () -> aparcados(ini, vx, vz, largo, ancho, via)});
        }
    }

    private static boolean unico(JSONObject t) {
        return "yes".equals(t.optString("oneway")) || t.optString("highway").startsWith("motorway") || "roundabout".equals(t.optString("junction"));
    }

    private static int carriles(JSONObject t) {
        String tipo = t.optString("highway");
        return Math.min(6, t.optInt("lanes", tipo.equals("service") ? 1 : unico(t) ? (tipo.matches("(motorway|trunk|primary|secondary).*") ? 2 : 1) : 2));
    }

    private static float ancho(JSONObject t) {
        String tipo = t.optString("highway");
        if (!tipo.matches("(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service).*")) return 4;
        return Math.max(tipo.equals("service") ? 4 : 5, carriles(t) * 3.2f + .6f);
    }

    private static final class Asfalto { float ax, az, bx, bz, medio; int via; }

    private final Map<Long, List<Asfalto>> calzadas = new HashMap<>();
    private final List<Object[]> pendientes = new ArrayList<>();
    private final List<float[]> postes = new ArrayList<>();

    private void registrar(JSONObject o, int n) throws Exception {
        JSONObject t = o.optJSONObject("tags");
        if (t == null || !o.has("geometry") || !t.optString("highway").matches("(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service).*")
                || esTunel(t) || esPuente(t) || t.optInt("layer") != 0 || "yes".equals(t.optString("area"))) return;
        List<float[]> p = puntos(o.getJSONArray("geometry"));
        for (int i = 1; i < p.size(); i++) {
            Asfalto s = new Asfalto();
            s.ax = p.get(i - 1)[0]; s.az = p.get(i - 1)[1]; s.bx = p.get(i)[0]; s.bz = p.get(i)[1];
            s.medio = ancho(t) / 2;
            s.via = n;
            for (int gx = (int) Math.floor((Math.min(s.ax, s.bx) - 12) / 40); gx <= Math.floor((Math.max(s.ax, s.bx) + 12) / 40); gx++)
                for (int gz = (int) Math.floor((Math.min(s.az, s.bz) - 12) / 40); gz <= Math.floor((Math.max(s.az, s.bz) + 12) / 40); gz++)
                    calzadas.computeIfAbsent(Mundo.clave(gx, gz), k -> new ArrayList<>()).add(s);
        }
    }

    /** Indica si el punto pisa la calzada de alguna vía distinta de la indicada. */
    private boolean enCalzada(float x, float z, float margen, int salvo) {
        List<Asfalto> l = calzadas.get(Mundo.clave((int) Math.floor(x / 40), (int) Math.floor(z / 40)));
        if (l != null) for (Asfalto s : l) {
            if (s.via == salvo) continue;
            float dx = s.bx - s.ax, dz = s.bz - s.az, q = dx * dx + dz * dz;
            float k = q == 0 ? 0 : Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / q));
            if (Math.hypot(x - s.ax - dx * k, z - s.az - dz * k) < s.medio + margen) return true;
        }
        return false;
    }

    private void linea(float[] a, float ux, float uz, float d0, float d1, float medio, float lado, float alto, int color, int mat, int via) {
        int n = Math.max(1, (int) Math.ceil((d1 - d0) / 2.5f));
        float paso = (d1 - d0) / n;
        for (int q = 0; q < n; q++) {
            float f = d0 + q * paso, centro = f + paso / 2;
            float x = a[0] + ux * centro - uz * lado, z = a[1] + uz * centro + ux * lado;
            if (!enCalzada(x, z, -.05f, via)) franja(a[0], a[1], ux, uz, f, f + paso, medio, lado, alto, color, mat);
        }
    }

    private void bordes(float[] a, float ux, float uz, float l, float ancho, float alto, int carriles, boolean unico, boolean grande, int via, float arcen, boolean acera) {
        for (int s = -1; s <= 1; s += 2) {
            linea(a, ux, uz, 0, l, .09f, s * (ancho / 2 - .28f), .19f, 0xeeeeea, Malla.LISO, via);
            if (!acera) linea(a, ux, uz, 0, l, .18f, s * (ancho / 2 + .18f), .24f, 0xd8d3c8, Malla.LISO, via);
        }
        float w = (ancho - .6f) / Math.max(1, carriles);
        for (int k = 1; k < carriles; k++) {
            float lado = -(ancho - .6f) / 2 + k * w;
            if (!unico && k == carriles / 2 && grande) {
                linea(a, ux, uz, 0, l, .06f, lado - .12f, .19f + alto, 0xf2c230, Malla.LISO, via);
                linea(a, ux, uz, 0, l, .06f, lado + .12f, .19f + alto, 0xf2c230, Malla.LISO, via);
            } else for (float d = 2; d < l - 1; d += 8)
                linea(a, ux, uz, d, Math.min(l, d + 3.5f), .1f, lado, .19f + alto, 0xeeeeea, Malla.LISO, via);
        }
        for (float d = 9; d < l && farolas < 160; d += 28) {
            int primero = ((int) (d / 28)) % 2 == 0 ? 1 : -1;
            for (int s : new int[]{primero, -primero}) {
                float o = s * (ancho / 2 + arcen + 1.7f), px = a[0] + ux * d - uz * o, pz = a[1] + uz * d + ux * o;
                if (!mio(px, pz) || enCasa(px, pz) || enCalzada(px, pz, 1.1f, -1) || hayPoste(px, pz)) continue;
                farola(px, pz, uz * s * 1.5f, -ux * s * 1.5f);
                postes.add(new float[]{px, pz});
                zona.faroles.add(new float[]{px + uz * s * 1.5f, mundo.alt(px, pz) + 5.7f, pz - ux * s * 1.5f});
                farolas++;
                break;
            }
        }
    }

    // ---------- aceras ----------
    /** Acera elevada a los dos lados, con bordillo, recortada en cruces y donde hay edificio. */
    private void aceras(float[] a, float ux, float uz, float l, float ancho, float arcen, int via) {
        for (int s = -1; s <= 1; s += 2) {
            float dentro = ancho / 2 + arcen + .05f, medio = dentro + 1.1f;
            final int sg = s;
            if (arcen > 0) tramosLibres(a, ux, uz, l, s * (ancho / 2 + arcen / 2), arcen / 2, via, (d0, d1) ->
                    franja(a[0], a[1], ux, uz, d0, d1, arcen / 2, sg * (ancho / 2 + arcen / 2), .135f, 0x46484c, Malla.ASFALTO));
            tramosLibres(a, ux, uz, l, s * medio, 1.1f, via, (d0, d1) -> {
                franja(a[0], a[1], ux, uz, d0, d1, 1.1f, sg * medio, .28f, 0xc7bfb1, Malla.PAVIMENTO);
                franja(a[0], a[1], ux, uz, d0, d1, .14f, sg * (dentro + .14f), .287f, 0xe4e0d6, Malla.LISO);
                canto(a, ux, uz, d0, d1, sg * dentro, sg, .1f, .287f, 0x9d978c);
                canto(a, ux, uz, d0, d1, sg * (dentro + 2.2f), -sg, -.45f, .28f, 0xa89f92);
            });
        }
    }

    private interface Trozo { void poner(float d0, float d1); }

    /** Recorre la calle y entrega los trozos que no pisan otra calzada ni un edificio. */
    private void tramosLibres(float[] a, float ux, float uz, float l, float lado, float medio, int via, Trozo t) {
        int n = Math.max(1, (int) Math.ceil(l / 1.25f));
        float paso = l / n, desde = -1;
        for (int q = 0; q <= n; q++) {
            boolean libre = false;
            if (q < n) {
                float d = (q + .5f) * paso, x = a[0] + ux * d - uz * lado, z = a[1] + uz * d + ux * lado;
                libre = !enCalzada(x, z, medio - .1f, via) && !enCasa(x, z) && !enEsquina(x, z);
            }
            if (libre && desde < 0) desde = q * paso;
            else if (!libre && desde >= 0) { t.poner(desde, q * paso); desde = -1; }
        }
    }

    /** Cara vertical de la acera, mirando hacia -sg. */
    private void canto(float[] a, float ux, float uz, float d0, float d1, float lado, int sg, float y0, float y1, int color) {
        int n = Math.max(1, (int) Math.ceil((d1 - d0) / 5));
        for (int q = 0; q < n; q++) {
            float f = d0 + (d1 - d0) * q / n, g = d0 + (d1 - d0) * (q + 1) / n;
            if (sg > 0) { float t = f; f = g; g = t; }
            float x0 = a[0] + ux * f - uz * lado, z0 = a[1] + uz * f + ux * lado, x1 = a[0] + ux * g - uz * lado, z1 = a[1] + uz * g + ux * lado;
            m.quad(p(x0, y0, z0), p(x1, y0, z1), p(x1, y1, z1), p(x0, y1, z0), color, Malla.LISO, false, 1, 1);
        }
    }

    // ---------- pasos de cebra y señales ----------
    private static final class Nodo {
        final float x, z;
        final JSONObject t;
        Nodo(float x, float z, JSONObject t) { this.x = x; this.z = z; this.t = t; }
    }

    private final List<Nodo> nodos = new ArrayList<>();
    private final List<float[]> marcas = new ArrayList<>();
    private int senales;

    private boolean cercaDeNodo(float x, float z, float r) {
        for (float[] q : marcas) if (Math.abs(q[0] - x) < r && Math.hypot(q[0] - x, q[1] - z) < r) return true;
        return false;
    }

    private Mundo.Calle calleEn(float x, float z, float max) {
        Mundo.Calle mejor = null;
        float md = max;
        for (Mundo.Calle c : zona.calles) {
            if (!c.coche || c.tunel) continue;
            float d = distancia(x, z, c);
            if (d < md) { md = d; mejor = c; }
        }
        return mejor;
    }

    /** Proyección del punto sobre el eje: {x, z, ux, uz}. */
    private static float[] eje(Mundo.Calle c, float x, float z) {
        float dx = c.bx - c.ax, dz = c.bz - c.az, l = (float) Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
        float d = Math.max(0, Math.min(l, (x - c.ax) * ux + (z - c.az) * uz));
        return new float[]{c.ax + ux * d, c.az + uz * d, ux, uz};
    }

    private void cebra(float[] e, float ancho) {
        float[] o = {e[0], e[1]};
        for (float lado = -ancho / 2 + .5f; lado < ancho / 2 - .3f; lado += 1)
            franja(o[0], o[1], e[2], e[3], -1.6f, 1.6f, .25f, lado, .215f, 0xf4f4ee, Malla.LISO);
    }

    /** Línea de detención antes del punto, para cada sentido de circulación. */
    private void detencion(Mundo.Calle c, float[] e, float distancia) {
        for (int s = 1; s >= -1; s -= 2) {
            if (s < 0 && c.sentido == 1) break;
            float medio = c.sentido == 1 ? c.ancho / 2 - .3f : c.ancho / 4 - .15f, lado = c.sentido == 1 ? 0 : s * c.ancho / 4;
            float d = -s * distancia;
            franja(e[0], e[1], e[2], e[3], d - .2f, d + .2f, medio, lado, .216f, 0xf4f4ee, Malla.LISO);
        }
    }

    private void cruces(List<float[]> luces) {
        List<float[]> cebras = new ArrayList<>();
        for (Nodo n : nodos) {
            if (!"crossing".equals(n.t.optString("highway")) || "no".equals(n.t.optString("crossing:markings"))
                    || "unmarked".equals(n.t.optString("crossing"))) continue;
            Mundo.Calle c = calleEn(n.x, n.z, 3);
            if (c == null) continue;
            float[] e = eje(c, n.x, n.z);
            if (cercaDeNodo(e[0], e[1], 4)) continue;
            cebra(e, c.ancho);
            marcas.add(new float[]{e[0], e[1]});
            cebras.add(new float[]{e[0], e[1]});
            for (int s = -1; s <= 1; s += 2)
                if (c.sentido == 0 || s > 0) senalEn(c, e, s, -1.9f, 2);
        }
        for (float[] l : luces) {
            Mundo.Calle c = calleEn(l[0], l[1], 8);
            if (c == null) continue;
            float[] e = eje(c, l[0], l[1]);
            boolean hay = false;
            for (float[] q : cebras) if (Math.hypot(q[0] - e[0], q[1] - e[1]) < 10) { hay = true; break; }
            if (!hay) {
                cebra(e, c.ancho);
                marcas.add(new float[]{e[0], e[1]});
                cebras.add(new float[]{e[0], e[1]});
            }
            detencion(c, e, 3.4f);
        }
    }

    /** Señales de STOP, ceda el paso, velocidad máxima y flechas de sentido único. */
    private void senales() {
        for (Nodo n : nodos) {
            String h = n.t.optString("highway");
            if (!h.equals("stop") && !h.equals("give_way")) continue;
            Mundo.Calle c = calleEn(n.x, n.z, 3);
            if (c == null) continue;
            float[] e = eje(c, n.x, n.z);
            // sentido al que afecta: el indicado o, si no, hacia el cruce más próximo
            int s = "backward".equals(n.t.optString("direction")) ? -1 : 1;
            if (c.sentido == 0 && !n.t.has("direction"))
                for (float d = 4; d <= 16; d += 4) {
                    if (enCalzada(e[0] + e[2] * d, e[1] + e[3] * d, 0, c.via)) { s = 1; break; }
                    if (enCalzada(e[0] - e[2] * d, e[1] - e[3] * d, 0, c.via)) { s = -1; break; }
                }
            float medio = c.sentido == 1 ? c.ancho / 2 - .3f : c.ancho / 4 - .15f, lado = c.sentido == 1 ? 0 : s * c.ancho / 4;
            if (h.equals("stop")) franja(e[0], e[1], e[2], e[3], -.2f, .2f, medio, lado, .216f, 0xf4f4ee, Malla.LISO);
            else for (float q = lado - medio + .2f; q < lado + medio; q += .8f)
                franja(e[0], e[1], e[2], e[3], -.25f, .25f, .25f, q, .216f, 0xf4f4ee, Malla.LISO);
            senalEn(c, e, s, 0, h.equals("stop") ? 0 : 1);
        }
        List<float[]> limites = new ArrayList<>();
        Set<Integer> vias = new HashSet<>();
        for (Mundo.Calle c : zona.calles) {
            if (!c.coche || c.tunel) continue;
            float l = (float) Math.hypot(c.bx - c.ax, c.bz - c.az);
            if (l < 14) continue;
            float[] e = eje(c, (c.ax + c.bx) / 2, (c.az + c.bz) / 2);
            if (c.sentido == 1 && l > 24 && c.ancho >= 4.9f && vias.add(c.via) && !cercaDeNodo(e[0], e[1], 8)) flechas(c, e);
            if (!c.limitada || l < 25) continue;
            boolean cerca = false;
            for (float[] q : limites) if (Math.hypot(q[0] - e[0], q[1] - e[1]) < 150) { cerca = true; break; }
            if (cerca) continue;
            limites.add(new float[]{e[0], e[1]});
            for (int s = 1; s >= -1; s -= 2) if (c.sentido == 0 || s > 0) senalEn(c, e, s, s * 3, 100 + c.limite);
        }
    }

    private void flechas(Mundo.Calle c, float[] e) {
        int carriles = Math.max(1, Math.round((c.ancho - .6f) / 3.2f));
        float w = (c.ancho - .6f) / carriles, ux = e[2], uz = e[3];
        for (int k = 0; k < carriles; k++) {
            float lado = -(c.ancho - .6f) / 2 + (k + .5f) * w, x = e[0] - uz * lado, z = e[1] + ux * lado;
            if (enCalzada(x, z, 0, c.via)) continue;
            franja(e[0], e[1], ux, uz, -1.8f, .4f, .09f, lado, .217f, 0xeeeeea, Malla.LISO);
            float[] a = p(x + ux * .3f - uz * .45f, .217f, z + uz * .3f + ux * .45f), b = p(x + ux * .3f + uz * .45f, .217f, z + uz * .3f - ux * .45f);
            float[] punta = p(x + ux * 1.6f, .217f, z + uz * 1.6f), u = {0, 0};
            m.tri(a, punta, b, 0xeeeeea, Malla.LISO, true, u, u, u);
        }
    }

    /** Coloca a la derecha del que circula en sentido s una señal: 0 stop, 1 ceda, 2 paso de peatones, 100+n velocidad. */
    private void senalEn(Mundo.Calle c, float[] e, int s, float avance, int tipo) {
        if (senales >= 140) return;
        float tx = e[2] * s, tz = e[3] * s, o = c.ancho / 2 + c.arcen + .7f;
        float x = e[0] + e[2] * avance - tz * o, z = e[1] + e[3] * avance + tx * o;
        if (!mio(x, z) || enCasa(x, z) || enCalzada(x, z, .25f, -1)) return;
        for (float[] q : postes) if (Math.hypot(q[0] - x, q[1] - z) < 1.4f) return;
        senales++;
        float y = mundo.alt(x, z);
        m.caja(x, y + 1.25f, z, .09f, 2.5f, .09f, 0x8d949c, Malla.LISO);
        Placa pl = new Placa(x, y + 2.6f, z, tx, tz);
        if (tipo == 0) {
            pl.poligono(8, .5f, 22.5f, 0, 0xf4f4f0);
            pl.poligono(8, .45f, 22.5f, .012f, 0xc81e1e);
            pl.letras("STOP", .052f, .024f, 0xffffff);
        } else if (tipo == 1) {
            pl.poligono(3, .62f, -90, 0, 0xc81e1e);
            pl.poligono(3, .4f, -90, .012f, 0xf4f4f0);
        } else if (tipo == 2) {
            pl.poligono(4, .56f, 45, 0, 0x1857b8);
            pl.poligono(3, .34f, 90, .012f, 0xf4f4f0);
            pl.letras("I", .06f, .024f, 0x15171a);
        } else {
            pl.poligono(16, .48f, 0, 0, 0xc81e1e);
            pl.poligono(16, .37f, 0, .012f, 0xf4f4f0);
            String n = String.valueOf(tipo - 100);
            pl.letras(n, n.length() > 2 ? .052f : .075f, .024f, 0x15171a);
        }
    }

    /** Dibuja sobre el plano de una señal, de cara al conductor. */
    private final class Placa {
        final float x, y, z, tx, tz;
        Placa(float x, float y, float z, float tx, float tz) { this.x = x; this.y = y; this.z = z; this.tx = tx; this.tz = tz; }

        private void punto(float u, float v, float fuera, int color) {
            m.v(x - tz * u - tx * (fuera + .06f), y + v, z + tx * u - tz * (fuera + .06f), -tx, 0, -tz, color, 0, 0, Malla.LISO);
        }

        void poligono(int lados, float radio, float giro, float fuera, int color) {
            for (int i = 0; i < lados; i++) {
                double a = Math.toRadians(giro + 360.0 * i / lados), b = Math.toRadians(giro + 360.0 * (i + 1) / lados);
                punto(0, 0, fuera, color);
                punto((float) Math.cos(a) * radio, (float) Math.sin(a) * radio, fuera, color);
                punto((float) Math.cos(b) * radio, (float) Math.sin(b) * radio, fuera, color);
            }
        }

        /** Texto de 3x5 puntos centrado; px es el tamaño de cada punto. */
        void letras(String s, float px, float fuera, int color) {
            float u0 = -(s.length() * 4 - 1) * px / 2;
            for (int i = 0; i < s.length(); i++) {
                int g = "0123456789STOPI".indexOf(s.charAt(i));
                if (g < 0) continue;
                for (int b = 0; b < 15; b++) {
                    if (GLIFOS[g].charAt(b) != '1') continue;
                    float u = u0 + (i * 4 + b % 3) * px, v = (2.5f - b / 3) * px;
                    punto(u, v, fuera, color); punto(u + px, v, fuera, color); punto(u + px, v - px, fuera, color);
                    punto(u, v, fuera, color); punto(u + px, v - px, fuera, color); punto(u, v - px, fuera, color);
                }
            }
        }
    }

    private static final String[] GLIFOS = {"111101101101111", "010110010010111", "111001111100111", "111001111001111",
            "101101111001001", "111100111001111", "111100111101111", "111001001001001", "111101111101111", "111101111001111",
            "111100111001111", "111010010010010", "111101101101111", "111101111100100", "010010010010010"};

    private boolean hayPoste(float x, float z) {
        for (float[] p : postes) if (Math.abs(p[0] - x) < 16 && Math.hypot(p[0] - x, p[1] - z) < 16) return true;
        return false;
    }

    static final int POPULAR = 0, HISTORICO = 1, ENSANCHE = 2, MODERNO = 3, INDUSTRIAL = 4;
    private static final int[] FACHADAS = {Malla.FACHADA, Malla.F_HISTORICO, Malla.F_ENSANCHE, Malla.F_MODERNO, Malla.F_INDUSTRIAL};
    private static final int[][] TONOS = {
            PAREDES,
            {0xd9a46c, 0xc9735a, 0xe9cf9a, 0xd4a090, 0xe8dcc0, 0xb9604a},
            {0xe8dcc0, 0xd8c3a0, 0xc9c3b8, 0xb9785c, 0xf1ebe0},
            {0xeef0f2, 0xc9ced4, 0xd9d4ca, 0x8f9aa6, 0xe5ddd0},
            {0xb9bcc0, 0x9fb0ba, 0xc8b89a, 0xa7a9a2}};

    /** Kit de fachada según las etiquetas de OSM, la altura, el tamaño de la huella y el centro de Málaga. */
    private int estilo(JSONObject t, float[] c, float area, int plantas) {
        String tipo = t.optString("building");
        if (tipo.matches("industrial|warehouse|hangar|retail|supermarket|service|garage|garages")) return INDUSTRIAL;
        if (plantas >= 8 || tipo.matches("office|commercial|hotel|hospital|university")) return MODERNO;
        double lat = mundo.lat(c[1]), lon = mundo.lon(c[0]);
        if (plantas >= 2 && lat > 36.7155 && lat < 36.7250 && lon > -4.4260 && lon < -4.4160) return HISTORICO;
        if (plantas <= 3) return POPULAR;
        if (area < 220) return HISTORICO;
        return area < 700 ? ENSANCHE : MODERNO;
    }

    private static int matiz(int color, float f) {
        int r = Math.min(255, (int) (((color >> 16) & 255) * f)), g = Math.min(255, (int) (((color >> 8) & 255) * f)), b = Math.min(255, (int) ((color & 255) * f));
        return r << 16 | g << 8 | b;
    }

    private void casa(JSONObject t, List<float[]> pts, boolean parte, boolean mon, int n) {
        List<float[]> r = new ArrayList<>(pts.subList(0, pts.size() - 1));
        float area = 0;
        for (int i = 0; i < r.size(); i++) {
            float[] a = r.get(i), b = r.get((i + 1) % r.size());
            area += a[0] * b[1] - b[0] * a[1];
        }
        if (area > 0) Collections.reverse(r);
        // todo arranca del suelo: las partes "en alto" se quedaban flotando
        float base = 0;
        float altura = (float) t.optDouble("height", 0);
        int plantas = Math.max(parte ? 1 : 2, altura > 0 ? Math.round(altura / 3.2f) : t.optInt("building:levels", 4 + n % 3));
        float h = altura > 0 ? altura : 3.5f + (plantas - 1) * 3.2f;
        // lo medido manda sobre lo anotado o inventado
        float medida = alturaLaser(r);
        if (medida > 0) {
            h = Math.max(3.2f, medida);
            plantas = Math.max(1, Math.round((h - 3.5f) / 3.2f) + 1);
        }
        if (Float.isNaN(h) || h <= base) h = base + 3.2f;
        float[] c = centro(r);
        float suelo = mundo.alt(c[0], c[1]), y0 = suelo + base, yt = suelo + h;
        // en el sur y en casas bajas, fachadas encaladas
        boolean pueblo = mundo.lat0 < 38.9 && plantas <= 3;
        // la variante sale de la posición: el mismo edificio se ve igual en cada carga
        int id = Math.floorMod(Math.round(c[0] * 7.3f) * 31 + Math.round(c[1] * 5.9f), 16);
        float superficieHuella = 0;
        for (int i = 0; i < r.size(); i++) {
            float[] a = r.get(i), b = r.get((i + 1) % r.size());
            superficieHuella += (a[0] - c[0]) * (b[1] - c[1]) - (b[0] - c[0]) * (a[1] - c[1]);
        }
        int kit = pueblo ? POPULAR : estilo(t, c, Math.abs(superficieHuella) / 2, plantas);
        int muro = FACHADAS[kit];
        int color = mon ? 0xd8c29a : matiz(pueblo ? BLANCOS[n % BLANCOS.length] : TONOS[kit][(n + id) % TONOS[kit].length], .93f + (id % 5) * .03f);
        m.variante = mon ? 0 : id / 32f;
        for (int i = 0; i < r.size(); i++) {
            float[] a = r.get(i), b = r.get((i + 1) % r.size());
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (l < .2f) continue;
            float bajo = base > 0 ? y0 : suelo - 4;
            if (mon) pared(a, b, bajo, yt, color, Malla.PIEDRA, Math.max(1, Math.round(l / 5)), Math.max(1, Math.round((h - base) / 12)), 0);
            else if (parte || l < 2.5f) pared(a, b, bajo, yt, color, muro, Math.max(1, Math.round(l / 3)), Math.max(1, Math.round((h - base) / 3.2f)), 0);
            else {
                pared(a, b, suelo - 4, suelo, color, Malla.LISO, 1, 1, 0);
                // zócalo y planta baja: escaparates y portales, o portones en las naves
                int vanos = Math.max(1, Math.round(l / (kit == INDUSTRIAL ? 5 : kit == MODERNO ? 3.6f : 3)));
                if (kit == INDUSTRIAL) pared(a, b, suelo, yt, color, muro, vanos, plantas, 0);
                else {
                    pared(a, b, suelo, suelo + 3.5f, TOLDOS[(n + id) % 3], Malla.LOCAL, Math.max(1, Math.round(l / 4)), 1, 0);
                    pared(a, b, suelo + 3.5f, yt, color, muro, vanos, plantas - 1, 0);
                }
            }
            pared(a, b, yt, yt + .45f, kit == INDUSTRIAL ? 0x8d9096 : kit == MODERNO ? 0xdfe3e8 : 0xeee6d6, Malla.LISO, 1, 1, .15f);
        }
        m.variante = 0;
        boolean punta = t.optString("roof:shape").matches("pyramidal|cone|dome|onion");
        int tejado = colorAereo(c[0], c[1], mon ? 0xb8a98c : 0xa9563a, 1.08f);
        if (punta) {
            float cima = yt + (float) t.optDouble("roof:height", 4);
            for (int i = 0; i < r.size(); i++) {
                float[] a = r.get(i), b = r.get((i + 1) % r.size());
                m.tri(Malla.p(a[0], yt, a[1]), Malla.p(b[0], yt, b[1]), Malla.p(c[0], cima, c[1]), tejado, Malla.LISO, true,
                        new float[]{0, 0}, new float[]{1, 0}, new float[]{.5f, 1});
            }
        } else if (!mon && !parte && kit != INDUSTRIAL && plantas <= 3 && r.size() == 4) aguas(r, c, yt, tejado);
        else for (int[] f : triangular(r)) {
            float[] a = r.get(f[0]), b = r.get(f[1]), d = r.get(f[2]);
            m.tri(Malla.p(a[0], yt + .1f, a[1]), Malla.p(b[0], yt + .1f, b[1]), Malla.p(d[0], yt + .1f, d[1]), tejado, Malla.LISO, true,
                    new float[]{0, 0}, new float[]{1, 0}, new float[]{0, 1});
        }
        if (!mon && !parte && base <= 0 && !ligera) {
            detalles(r, suelo, plantas, color, kit, id);
            if (!punta && (kit == INDUSTRIAL || plantas > 3 || r.size() != 4)) azotea(r, c, yt, n, kit);
        }
        if (base > 3) return;
        float[] plano = plano(r);
        float x0 = plano[0], x1 = x0, z0 = plano[1], z1 = z0;
        for (float[] q : r) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
        for (int gx = (int) Math.floor(x0 / Mundo.CELDA); gx <= Math.floor(x1 / Mundo.CELDA); gx++)
            for (int gz = (int) Math.floor(z0 / Mundo.CELDA); gz <= Math.floor(z1 / Mundo.CELDA); gz++)
                zona.casas.computeIfAbsent(Mundo.clave(gx, gz), k -> new ArrayList<>()).add(plano);
    }

    private void pared(float[] a, float[] b, float y0, float y1, int color, int mat, float u, float v, float fuera) {
        float dx = b[0] - a[0], dz = b[1] - a[1], l = (float) Math.hypot(dx, dz), nx = -dz / l * fuera, nz = dx / l * fuera;
        m.quad(Malla.p(a[0] + nx, y0, a[1] + nz), Malla.p(b[0] + nx, y0, b[1] + nz), Malla.p(b[0] + nx, y1, b[1] + nz),
                Malla.p(a[0] + nx, y1, a[1] + nz), color, mat, false, u, v);
    }

    /** Recorte de orejas. */
    static List<int[]> triangular(List<float[]> r) {
        List<int[]> out = new ArrayList<>();
        List<Integer> v = new ArrayList<>();
        float area = 0;
        for (int i = 0; i < r.size(); i++) {
            v.add(i);
            float[] a = r.get(i), b = r.get((i + 1) % r.size());
            area += a[0] * b[1] - b[0] * a[1];
        }
        float s = area > 0 ? 1 : -1;
        int fallos = 0, i = 0;
        while (v.size() > 3 && fallos < v.size()) {
            int ia = v.get(i % v.size()), ib = v.get((i + 1) % v.size()), ic = v.get((i + 2) % v.size());
            float[] a = r.get(ia), b = r.get(ib), c = r.get(ic);
            boolean oreja = cruz(a, b, c) * s > 0;
            if (oreja) for (int q : v) {
                if (q == ia || q == ib || q == ic) continue;
                float[] p = r.get(q);
                if (cruz(a, b, p) * s >= 0 && cruz(b, c, p) * s >= 0 && cruz(c, a, p) * s >= 0) { oreja = false; break; }
            }
            if (oreja) {
                out.add(new int[]{ia, ib, ic});
                v.remove((i + 1) % v.size());
                fallos = 0;
            } else { i++; fallos++; }
        }
        if (v.size() == 3) out.add(new int[]{v.get(0), v.get(1), v.get(2)});
        return out;
    }

    private static float cruz(float[] a, float[] b, float[] c) {
        return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    }

    private static boolean verde(Bitmap f, float u, float v) {
        if (u < 0 || v < 0 || u >= 1 || v >= 1) return false;
        int c = f.getPixel((int) (u * f.getWidth()), (int) (v * f.getHeight()));
        int r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
        return g > r * 1.04f && g > b * 1.02f && g > 35 && g < 175;
    }

    private static boolean azul(Bitmap f, float u, float v) {
        int c = f.getPixel((int) (u * f.getWidth()), (int) (v * f.getHeight()));
        return (c & 255) > ((c >> 16) & 255) * 1.08f;
    }

    private void suelo(Bitmap foto) {
        float d = Mundo.TAM / Mundo.REJ, x0 = zona.i * Mundo.TAM - Mundo.TAM / 2, z0 = zona.j * Mundo.TAM - Mundo.TAM / 2;
        for (int a = 0; a < Mundo.REJ; a++)
            for (int b = 0; b < Mundo.REJ; b++) {
                float x = x0 + a * d, z = z0 + b * d;
                boolean urbano = zona.casas.containsKey(Mundo.clave((int) Math.floor((x + d / 2) / Mundo.CELDA), (int) Math.floor((z + d / 2) / Mundo.CELDA)))
                        && !(foto != null && verde(foto, (a + .5f) / Mundo.REJ, (b + .5f) / Mundo.REJ));
                Float base = mundo.cota0;
                boolean mar = !urbano && base != null && foto != null && mundo.alt(x + d / 2, z + d / 2) + base < .6f
                        && azul(foto, (a + .5f) / Mundo.REJ, (b + .5f) / Mundo.REJ);
                m.quad(p(x, -.45f, z), p(x, -.45f, z + d), p(x + d, -.45f, z + d), p(x + d, -.45f, z),
                        mar ? 0x1d4f63 : urbano ? 0xa89e8f : colorAereo(x + d / 2, z + d / 2, 0x8f9a5c, 1.05f), mar ? Malla.AGUA : urbano ? Malla.PAVIMENTO : Malla.HIERBA, true, 1, 1);
            }
    }

    private void vegetacion(Bitmap foto, List<float[]> arboles) {
        Set<Long> ocupado = new HashSet<>();
        for (Mundo.Calle c : zona.calles) {
            float l = (float) Math.hypot(c.bx - c.ax, c.bz - c.az);
            int n = Math.max(1, (int) Math.ceil(l / 2)), r = (int) Math.ceil((c.ancho / 2 + 2) / 3);
            for (int q = 0; q <= n; q++)
                for (int u = -r; u <= r; u++)
                    for (int v = -r; v <= r; v++)
                        ocupado.add(Mundo.clave(Math.round((c.ax + (c.bx - c.ax) * q / n + u * 3) / 3), Math.round((c.az + (c.bz - c.az) * q / n + v * 3) / 3)));
        }
        List<float[]> nuevos = new ArrayList<>();
        float x0 = zona.i * Mundo.TAM - Mundo.TAM / 2, z0 = zona.j * Mundo.TAM - Mundo.TAM / 2;
        for (float x = x0 + 3; x < x0 + Mundo.TAM; x += 7)
            for (float z = z0 + 3; z < z0 + Mundo.TAM; z += 7) {
                float a = x + (azar.nextFloat() - .5f) * 4, b = z + (azar.nextFloat() - .5f) * 4;
                int votos = 0;
                for (int[] o : new int[][]{{0, 0}, {2, 0}, {-2, 0}, {0, 2}, {0, -2}})
                    if (verde(foto, (a + o[0] - x0) / Mundo.TAM, (b + o[1] - z0) / Mundo.TAM)) votos++;
                if (votos >= 4 && !ocupado.contains(Mundo.clave(Math.round(a / 3), Math.round(b / 3)))) nuevos.add(new float[]{a, b});
            }
        float salto = Math.max(1, nuevos.size() / 450f);
        for (float q = 0; q < nuevos.size(); q += salto) arboles.add(nuevos.get((int) q));
    }

    private void arbol(float x, float z) {
        float y = mundo.alt(x, z), e = .85f + azar.nextFloat() * .5f;
        m.caja(x, y + 1.1f * e, z, .34f, 2.2f * e, .34f, 0x5a3e2a, Malla.LISO);
        m.caja(x + .12f, y + 2.7f * e, z - .1f, .2f, 1.4f * e, .2f, 0x654630, Malla.LISO);
        int[] verdes = {0x4f7f2e, 0x63983a, 0x77a844, 0x88b450};
        float cy = y + 3.8f * e, rx = 2.0f * e, ry = 1.65f * e;
        for (int i = 0; i < 24; i++) {
            float dx, dy, dz, l;
            do {
                dx = azar.nextFloat() * 2 - 1; dy = azar.nextFloat() * 2 - 1; dz = azar.nextFloat() * 2 - 1;
                l = dx * dx + dy * dy + dz * dz;
            } while (l > 1 || l < .08f);
            hoja(x + dx * rx, cy + dy * ry, z + dz * rx, (.8f + azar.nextFloat() * .45f) * e, dx, dy + .35f, dz,
                    verdes[Math.min(3, (int) ((dy + 1) * 2))], azar.nextInt(60));
        }
    }

    /** Racimo de hojas: un cuadro recortado por el sombreador; la normal mira hacia fuera de la copa. */
    private void hoja(float x, float y, float z, float r, float nx, float ny, float nz, int color, int semilla) {
        float l = (float) Math.max(.01, Math.sqrt(nx * nx + ny * ny + nz * nz));
        nx /= l; ny /= l; nz /= l;
        double a = azar.nextFloat() * Math.PI, b = (azar.nextFloat() - .5f) * 1.6;
        float ux = (float) Math.cos(a) * r, uz = (float) Math.sin(a) * r;
        float vx = (float) (-Math.sin(a) * Math.sin(b)) * r, vy = (float) Math.cos(b) * r, vz = (float) (Math.cos(a) * Math.sin(b)) * r;
        float[][] q = {{x - ux - vx, y - vy, z - uz - vz, 0, 0}, {x + ux - vx, y - vy, z + uz - vz, 1, 0},
                {x + ux + vx, y + vy, z + uz + vz, 1, 1}, {x - ux + vx, y + vy, z - uz + vz, 0, 1}};
        for (int i : new int[]{0, 1, 2, 0, 2, 3}) m.v(q[i][0], q[i][1], q[i][2], nx, ny, nz, color, q[i][3] + 2 * semilla, q[i][4], Malla.HOJAS);
    }

    private void semaforo(float x, float z) {
        Mundo.Calle mejor = null;
        float md = 12;
        for (Mundo.Calle c : zona.calles) {
            if (!c.coche) continue;
            float d = distancia(x, z, c);
            if (d < md) { md = d; mejor = c; }
        }
        if (mejor == null) return;
        float l = (float) Math.hypot(mejor.bx - mejor.ax, mejor.bz - mejor.az);
        Mundo.Semaforo s = new Mundo.Semaforo();
        s.x = x; s.z = z; s.dx = (mejor.bx - mejor.ax) / l; s.dz = (mejor.bz - mejor.az) / l; s.ancho = mejor.ancho;
        s.grupo = Math.abs(s.dx) > Math.abs(s.dz) ? 0 : 1;
        zona.semaforos.add(s);
        float y = mundo.alt(x, z), off = s.ancho / 2 + .5f;
        for (int lado = -1; lado <= 1; lado += 2) {
            float px = x - s.dz * off * lado, pz = z + s.dx * off * lado;
            if (enCalzada(px, pz, -.2f, -1) || enCasa(px, pz)) continue;
            m.caja(px, y + 1.5f, pz, .16f, 3, .16f, 0x16181c, Malla.LISO);
            m.caja(px, y + 3.5f, pz, .42f, 1.15f, .42f, 0x16181c, Malla.LISO);
            int[] col = {0xff2a1a, 0xffb000, 0x22ff66};
            for (int k = 0; k < 3; k++) {
                int desde = m.n;
                m.caja(px, y + 3.85f - k * .35f, pz, .5f, .24f, .5f, col[k], Malla.SEMAFORO);
                for (int q = desde; q < m.n; q += Malla.PASO) { m.d[q + 9] = s.grupo; m.d[q + 10] = k; }
            }
        }
    }

    // ---------- detalle ----------
    private int balcones, aparcadosN;

    private void aguas(List<float[]> r, float[] c, float yt, int color) {
        float cima = yt + 2.2f;
        for (int i = 0; i < 4; i++) {
            float[] a = r.get(i), b = r.get((i + 1) % 4);
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            m.tri(Malla.p(a[0], yt + .1f, a[1]), Malla.p(b[0], yt + .1f, b[1]), Malla.p(c[0], cima, c[1]), color, Malla.TEJA, true,
                    new float[]{0, 0}, new float[]{l, 0}, new float[]{l / 2, 4});
        }
    }

    private void azotea(List<float[]> r, float[] c, float yt, int n, int kit) {
        float[] plano = plano(r);
        for (int k = 0; k < 3; k++) {
            float[] a = r.get((n + k) % r.size());
            float x = c[0] + (a[0] - c[0]) * .45f, z = c[1] + (a[1] - c[1]) * .45f;
            if (!dentro(x, z, plano)) continue;
            if (kit == INDUSTRIAL) m.caja(x, yt + .35f, z, 2.6f, .5f, 1.4f, 0x9fc0d0, Malla.CRISTAL);
            else if (kit == MODERNO) m.caja(x, yt + .55f, z, 1.6f, .9f, 1.2f, 0xaeb4bb, Malla.LISO);
            else if (k == 0) m.caja(x, yt + 1.1f, z, 2.2f, 2, 2.2f, 0xd9d2c4, Malla.LISO);
            else if (k == 1) m.caja(x, yt + .8f, z, .6f, 1.4f, .6f, 0xa9654a, Malla.LISO);
            else {
                m.caja(x, yt + 1.4f, z, .07f, 2.6f, .07f, 0x3a3d42, Malla.LISO);
                m.caja(x, yt + 2.5f, z, .9f, .05f, .05f, 0x3a3d42, Malla.LISO);
            }
        }
    }

    /** Caja orientada según la pared: u a lo largo, w hacia fuera. */
    private void saliente(float x, float z, float ux, float uz, float y, float largo, float alto, float fondo, float fuera, int color) {
        saliente(x, z, ux, uz, y, largo, alto, fondo, fuera, color, Malla.LISO);
    }

    private void saliente(float x, float z, float ux, float uz, float y, float largo, float alto, float fondo, float fuera, int color, int mat) {
        float nx = -uz, nz = ux;
        float[][] q = new float[8][];
        for (int i = 0; i < 8; i++) {
            float u = ((i & 1) == 0 ? -.5f : .5f) * largo, w = fuera + ((i & 4) == 0 ? -.5f : .5f) * fondo;
            q[i] = Malla.p(x + ux * u + nx * w, y + ((i & 2) == 0 ? -.5f : .5f) * alto, z + uz * u + nz * w);
        }
        int[][] caras = {{4, 5, 7, 6}, {0, 1, 3, 2}, {1, 5, 7, 3}, {0, 4, 6, 2}, {2, 3, 7, 6}, {0, 1, 5, 4}};
        for (int[] f : caras) m.quad(q[f[0]], q[f[1]], q[f[2]], q[f[3]], color, mat, false, 1, 1);
    }

    private boolean daACalle(float x, float z) {
        for (Mundo.Calle c : zona.calles) if (distancia(x, z, c) < c.ancho / 2 + 9) return true;
        return false;
    }

    /** Piezas con volumen de cada kit en las fachadas que dan a la calle. Van en la malla por bloques de 100 m. */
    private void detalles(List<float[]> r, float suelo, int plantas, int color, int kit, int id) {
        for (int i = 0; i < r.size() && balcones < 1100; i++) {
            float[] a = r.get(i), b = r.get((i + 1) % r.size());
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (l < 4) continue;
            float ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
            if (!daACalle(mx - uz * 3, mz + ux * 3)) continue;
            float alero = suelo + 3.5f + (plantas - 1) * 3.2f;
            if (kit == INDUSTRIAL) {
                saliente(mx, mz, ux, uz, suelo + 4.1f, l * .9f, .18f, .9f, .45f, 0x4b5058);
                continue;
            }
            // zócalo de piedra e imposta sobre la planta baja
            saliente(mx, mz, ux, uz, suelo + .22f, l, .45f, .14f, .07f, kit == MODERNO ? 0x3c4048 : 0x8f8578);
            saliente(mx, mz, ux, uz, suelo + 3.55f, l, .22f, .3f, .15f, kit == MODERNO ? 0xd5d9de : 0xe4dccb);
            if (kit != MODERNO) {
                saliente(mx, mz, ux, uz, alero + .12f, l + .3f, .2f, .5f, .25f, 0xded3bf);
                saliente(mx, mz, ux, uz, alero - .08f, l, .2f, .26f, .13f, 0xcfc3ac);
            }
            // toldos y marquesinas sobre los escaparates
            int locales = Math.max(1, Math.round(l / 4));
            float paso = l / locales;
            for (int v = 0; v < locales && toldos < 500; v++) {
                float azarT = azar.nextFloat();
                if (azarT > .6f) continue;
                float x = a[0] + ux * (v + .5f) * paso, z = a[1] + uz * (v + .5f) * paso, an = paso * .8f;
                if (azarT < .42f && kit != MODERNO) toldo(x, z, ux, uz, an, suelo, TOLDOS[(int) (azarT * 997) % TOLDOS.length]);
                else saliente(x, z, ux, uz, suelo + 2.85f, an, .16f, 1f, .5f, 0x30343c);
                toldos++;
            }
            int vanos = Math.max(1, Math.round(l / (kit == MODERNO ? 3.6f : 3)));
            float w = l / vanos;
            if (kit == MODERNO) {
                // terrazas corridas con peto de cristal; una de cada dos variantes, solo el forjado
                for (int p = 0; p < plantas - 1 && p < 8 && balcones < 1100; p++, balcones++) {
                    float y = suelo + 3.5f + p * 3.2f + .12f;
                    saliente(mx, mz, ux, uz, y, l - .3f, .2f, id % 2 == 0 ? .9f : .3f, id % 2 == 0 ? .45f : .15f, 0xe8eaee);
                    if (id % 2 == 0) saliente(mx, mz, ux, uz, y + .6f, l - .3f, .9f, .05f, .88f, 0x7f9db0, Malla.CRISTAL);
                }
                continue;
            }
            // mirador acristalado del ensanche, en el centro de la fachada
            int mirador = kit == ENSANCHE && vanos >= 3 && plantas > 2 ? vanos / 2 : -1;
            if (mirador >= 0) {
                float x = a[0] + ux * (mirador + .5f) * w, z = a[1] + uz * (mirador + .5f) * w, an = Math.min(2.4f, w * .85f);
                float alto = Math.min(plantas - 1, 6) * 3.2f - .6f;
                saliente(x, z, ux, uz, suelo + 3.8f + alto / 2, an, alto, .6f, .3f, 0x6f8ea3, Malla.CRISTAL);
                for (int p = 0; p < plantas && p < 7; p++) saliente(x, z, ux, uz, suelo + 3.6f + p * 3.2f, an + .2f, .22f, .75f, .36f, 0xe9e2d2);
            }
            float frecuencia = kit == HISTORICO ? .42f : kit == ENSANCHE ? .24f : .16f;
            for (int p = 0; p < plantas - 1 && p < 6; p++)
                for (int v = 0; v < vanos && balcones < 1100; v++) {
                    if (v == mirador || azar.nextFloat() > frecuencia) continue;
                    float x = a[0] + ux * (v + .5f) * w, z = a[1] + uz * (v + .5f) * w, y = suelo + 3.5f + p * 3.2f + .25f;
                    float an = Math.min(2.2f, w * .8f);
                    saliente(x, z, ux, uz, y, an, .14f, .75f, .38f, 0xd9d0bd);
                    saliente(x, z, ux, uz, y + 1.05f, an, .06f, .06f, .73f, 0x1d1f24);
                    for (float q = -.5f; q <= .51f; q += .5f)
                        saliente(x + ux * q * an, z + uz * q * an, ux, uz, y + .55f, .05f, 1f, .05f, .73f, 0x1d1f24);
                    if (azar.nextFloat() < .3f) saliente(x, z, ux, uz, y + .3f, an * .7f, .4f, .25f, .55f, azar.nextBoolean() ? 0x4f8a3a : 0xb8405a);
                    balcones++;
                }
        }
    }

    private int toldos;

    /** Toldo inclinado con faldón, en una fachada con dirección (ux, uz). */
    private void toldo(float x, float z, float ux, float uz, float an, float suelo, int color) {
        float nx = -uz, nz = ux, h = an / 2;
        float[] a = Malla.p(x - ux * h, suelo + 3.15f, z - uz * h), b = Malla.p(x + ux * h, suelo + 3.15f, z + uz * h);
        float[] c = Malla.p(x + ux * h + nx * 1.1f, suelo + 2.55f, z + uz * h + nz * 1.1f);
        float[] e = Malla.p(x - ux * h + nx * 1.1f, suelo + 2.55f, z - uz * h + nz * 1.1f);
        m.quad(a, b, c, e, color, Malla.LISO, true, 1, 1);
        m.quad(e, c, Malla.p(c[0], c[1] - .28f, c[2]), Malla.p(e[0], e[1] - .28f, e[2]), color, Malla.LISO, false, 1, 1);
    }

    private void aparcados(float[] a, float ux, float uz, float l, float ancho, int via) {
        for (float d = 6; d < l - 6 && aparcadosN < 60; d += 7) {
            if (azar.nextFloat() > .3f) continue;
            int s = azar.nextBoolean() ? 1 : -1;
            float o = s * (ancho / 2 + 1.05f), x = a[0] + ux * d - uz * o, z = a[1] + uz * d + ux * o;
            if (enCasa(x + ux * 2, z + uz * 2) || enCasa(x - ux * 2, z - uz * 2) || enCasa(x, z)) continue;
            if (cercaDeNodo(x, z, 9)) continue;
            if (enCalzada(x, z, 1, via) || enCalzada(x + ux * 2.2f, z + uz * 2.2f, .9f, via) || enCalzada(x - ux * 2.2f, z - uz * 2.2f, .9f, via) || hayPoste(x, z)) continue;
            Coches.aparcado(m, x, mundo.alt(x, z) + .08f, z, ux, uz, azar.nextInt(100));
            aparcadosN++;
        }
    }

    private static boolean esPalmera(JSONObject t) {
        return (t.optString("genus") + t.optString("species") + t.optString("leaf_type") + t.optString("taxon"))
                .matches("(?i).*(palm|phoenix|washingtonia|chamaerops).*");
    }

    private void palmera(float x, float z) {
        float y = mundo.alt(x, z), h = 5.5f + azar.nextFloat() * 3;
        for (int i = 0; i < 7; i++) m.caja(x, y + h * (i + .5f) / 7, z, .42f - i * .025f, h / 7 + .05f, .42f - i * .025f, i % 2 == 0 ? 0x7a5c41 : 0x8a6a4a, Malla.LISO);
        float giro = azar.nextFloat() * 6;
        for (int i = 0; i < 9; i++) {
            float a = giro + i * .698f, cx = (float) Math.cos(a), cz = (float) Math.sin(a);
            float[] c0 = Malla.p(x, y + h, z), m1 = Malla.p(x + cx * 1.6f - cz * .45f, y + h + .6f, z + cz * 1.6f + cx * .45f);
            float[] m2 = Malla.p(x + cx * 1.6f + cz * .45f, y + h + .6f, z + cz * 1.6f - cx * .45f);
            float[] fin = Malla.p(x + cx * 3.3f, y + h - .7f, z + cz * 3.3f), u = {0, 0};
            m.tri(c0, m1, m2, 0x4e8a33, Malla.FOLLAJE, true, u, u, u);
            m.tri(m1, fin, m2, 0x67a33e, Malla.FOLLAJE, true, u, u, u);
        }
    }

    // ---------- túneles ----------
    private static final class Via {
        final JSONObject t;
        final List<float[]> p;
        boolean usada;
        Via(JSONObject t, List<float[]> p) { this.t = t; this.p = p; }
    }

    private final List<Via> tuneles = new ArrayList<>();
    private final Malla mt = new Malla();

    private static boolean esTunel(JSONObject t) {
        String v = t.optString("tunnel");
        return !v.isEmpty() && !v.equals("no") && !v.equals("building_passage")
                && t.optString("highway").matches("(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service).*");
    }

    private static boolean junto(float[] a, float[] b) { return Math.hypot(a[0] - b[0], a[1] - b[1]) < 1; }

    /** Une los tramos seguidos y les da un perfil que baja bajo tierra entre las dos bocas. */
    private void hacerTuneles() {
        for (Object[] u : unir(tuneles)) tunel((JSONObject) u[0], lista(u[1]));
        // la geometría se crea al final para no levantar muros dentro de otro tubo
        for (Tramo t : tramos)
            if (mio((t.s.ax + t.s.bx) / 2, (t.s.az + t.s.bz) / 2)) trozo(t);
    }

    @SuppressWarnings("unchecked")
    private static List<float[]> lista(Object o) { return (List<float[]>) o; }

    /** Une las vías que se continúan: devuelve {etiquetas, línea}. */
    private static List<Object[]> unir(List<Via> vias) {
        List<Object[]> r = new ArrayList<>();
        for (Via v : vias) {
            if (v.usada) continue;
            v.usada = true;
            List<float[]> linea = new ArrayList<>(v.p);
            for (boolean sigue = true; sigue; ) {
                sigue = false;
                for (Via w : vias) {
                    if (w.usada) continue;
                    float[] ini = linea.get(0), fin = linea.get(linea.size() - 1), a = w.p.get(0), b = w.p.get(w.p.size() - 1);
                    List<float[]> q = new ArrayList<>(w.p);
                    if (junto(fin, a)) linea.addAll(q.subList(1, q.size()));
                    else if (junto(fin, b)) { Collections.reverse(q); linea.addAll(q.subList(1, q.size())); }
                    else if (junto(ini, b)) linea.addAll(0, q.subList(0, q.size() - 1));
                    else if (junto(ini, a)) { Collections.reverse(q); linea.addAll(0, q.subList(0, q.size() - 1)); }
                    else continue;
                    w.usada = true;
                    sigue = true;
                }
            }
            r.add(new Object[]{v.t, linea});
        }
        return r;
    }

    private static final class Tramo {
        Mundo.Tunel s;
        float ux, uz, terreno;
        boolean luz;
        int tubo;
    }

    private final List<Tramo> tramos = new ArrayList<>();
    private int tubos;

    private boolean dentroDeOtro(Tramo t, float x, float z, float y) {
        for (Tramo o : tramos) {
            if (o.tubo == t.tubo) continue;
            float dx = o.s.bx - o.s.ax, dz = o.s.bz - o.s.az;
            float k = ((x - o.s.ax) * dx + (z - o.s.az) * dz) / (dx * dx + dz * dz);
            if (k < -.05f || k > 1.05f || Math.abs(o.s.ya + (o.s.yb - o.s.ya) * k - y) > 2.5f) continue;
            if (Math.hypot(x - o.s.ax - dx * k, z - o.s.az - dz * k) < o.s.ancho / 2 - .4f) return true;
        }
        return false;
    }

    private void tunel(JSONObject t, List<float[]> linea) {
        float total = 0;
        for (int i = 1; i < linea.size(); i++) total += Math.hypot(linea.get(i)[0] - linea.get(i - 1)[0], linea.get(i)[1] - linea.get(i - 1)[1]);
        if (total < 8) return;
        float[] p0 = linea.get(0), p1 = linea.get(linea.size() - 1);
        mundo.asegurar(p0[0], p0[1]);
        mundo.asegurar(p1[0], p1[1]);
        float h0 = mundo.alt(p0[0], p0[1]) + .15f, h1 = mundo.alt(p1[0], p1[1]) + .15f;
        int carriles = Math.min(4, t.optInt("lanes", 2));
        float ancho = Math.max(7, carriles * 3.1f + .8f);
        int limite = 50;
        try { limite = Integer.parseInt(t.optString("maxspeed").trim()); } catch (NumberFormatException ignored) { }
        tubos++;
        float hecho = 0;
        for (int i = 1; i < linea.size(); i++) {
            float[] a = linea.get(i - 1), b = linea.get(i);
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (l < .1f) continue;
            int n = (int) Math.ceil(l / 8);
            float ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
            for (int k = 0; k < n; k++) {
                float d0 = hecho + l * k / n, d1 = hecho + l * (k + 1) / n;
                Mundo.Tunel s = new Mundo.Tunel();
                s.ax = a[0] + ux * l * k / n; s.az = a[1] + uz * l * k / n;
                s.bx = a[0] + ux * l * (k + 1) / n; s.bz = a[1] + uz * l * (k + 1) / n;
                float mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2;
                s.ancho = ancho;
                s.ya = h0 + (h1 - h0) * d0 / total - Math.min(6.5f, .12f * Math.min(d0, total - d0));
                s.yb = h0 + (h1 - h0) * d1 / total - Math.min(6.5f, .12f * Math.min(d1, total - d1));
                Tramo tr = new Tramo();
                tr.s = s; tr.ux = ux; tr.uz = uz; tr.luz = k % 2 == 0; tr.tubo = tubos;
                tramos.add(tr);
                if (!mio(mx, mz)) continue;
                tr.terreno = mundo.alt(mx, mz);
                zona.tuneles.add(s);
                Mundo.Calle c = new Mundo.Calle();
                c.ax = s.ax; c.az = s.az; c.bx = s.bx; c.bz = s.bz;
                c.ancho = ancho; c.limite = limite; c.coche = true; c.tunel = true;
                c.nombre = t.optString("name", t.optString("ref", "Túnel"));
                zona.calles.add(c);
            }
            hecho += l;
        }
    }

    private void trozo(Tramo t) {
        Mundo.Tunel s = t.s;
        float ux = t.ux, uz = t.uz, terreno = t.terreno;
        boolean luz = t.luz;
        float w = s.ancho / 2, nx = -uz * w, nz = ux * w, medio = (s.ya + s.yb) / 2;
        boolean cubierto = terreno - medio >= 5;
        float alto = cubierto ? 5.2f : Math.max(1, terreno - medio + .8f);
        float largo = (float) Math.hypot(s.bx - s.ax, s.bz - s.az);
        mt.quad(Malla.p(s.ax - nx, s.ya, s.az - nz), Malla.p(s.bx - nx, s.yb, s.bz - nz), Malla.p(s.bx + nx, s.yb, s.bz + nz),
                Malla.p(s.ax + nx, s.ya, s.az + nz), 0x3d3f43, Malla.CALZADA_TUNEL, true, 1, 1);
        for (int l = -1; l <= 1; l += 2) {
            float x = nx * l, z = nz * l;
            if (dentroDeOtro(t, (s.ax + s.bx) / 2 + x, (s.az + s.bz) / 2 + z, medio)) continue;
            mt.quad(Malla.p(s.ax + x, s.ya, s.az + z), Malla.p(s.bx + x, s.yb, s.bz + z), Malla.p(s.bx + x, s.yb + alto, s.bz + z),
                    Malla.p(s.ax + x, s.ya + alto, s.az + z), 0xcfc8ba, Malla.TUNEL, false, largo, alto);
            mt.quad(Malla.p(s.ax + x * .9f, s.ya + .03f, s.az + z * .9f), Malla.p(s.bx + x * .9f, s.yb + .03f, s.bz + z * .9f),
                    Malla.p(s.bx + x * .86f, s.yb + .03f, s.bz + z * .86f), Malla.p(s.ax + x * .86f, s.ya + .03f, s.az + z * .86f),
                    0xf0f0ea, Malla.LUZ, true, 1, 1);
        }
        if (cubierto) {
            mt.quad(Malla.p(s.ax - nx, s.ya + 5.2f, s.az - nz), Malla.p(s.bx - nx, s.yb + 5.2f, s.bz - nz),
                    Malla.p(s.bx + nx, s.yb + 5.2f, s.bz + nz), Malla.p(s.ax + nx, s.ya + 5.2f, s.az + nz), 0x77736c, Malla.TUNEL, false, largo, s.ancho);
            if (luz) mt.caja((s.ax + s.bx) / 2, medio + 5.05f, (s.az + s.bz) / 2, .5f, .14f, .5f, 0xffd9a0, Malla.LUZ);
        }
    }

    // ---------- puentes ----------
    private final List<Via> puentes = new ArrayList<>();

    private static boolean esPuente(JSONObject t) {
        String v = t.optString("bridge");
        return !v.isEmpty() && !v.equals("no");
    }

    private static float superficie(List<float[]> r) {
        float a = 0;
        for (int i = 0; i < r.size(); i++) {
            float[] p = r.get(i), q = r.get((i + 1) % r.size());
            a += p[0] * q[1] - q[0] * p[1];
        }
        return Math.abs(a) / 2;
    }

    /** Tablero elevado entre los dos estribos, con barandilla y pilares. */
    private void hacerPuentes() {
        for (Object[] u : unir(puentes)) puente((JSONObject) u[0], lista(u[1]));
    }

    private void puente(JSONObject t, List<float[]> linea) {
        float total = 0;
        for (int i = 1; i < linea.size(); i++) total += Math.hypot(linea.get(i)[0] - linea.get(i - 1)[0], linea.get(i)[1] - linea.get(i - 1)[1]);
        if (total < 3) return;
        float[] p0 = linea.get(0), p1 = linea.get(linea.size() - 1);
        mundo.asegurar(p0[0], p0[1]);
        mundo.asegurar(p1[0], p1[1]);
        float h0 = mundo.alt(p0[0], p0[1]) + .16f, h1 = mundo.alt(p1[0], p1[1]) + .16f;
        // si pasa por encima de otra calle necesita gálibo; sobre un río, algo de lomo
        float tope = 2.2f, hecho = 0;
        for (int i = 1; i < linea.size(); i++) {
            float[] a = linea.get(i - 1), b = linea.get(i);
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            for (float d = 0; d < l; d += 4) {
                float s = hecho + d;
                if (s > 18 && s < total - 18 && enCalzada(a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l, 0, -1))
                    tope = 5.5f * Math.max(1, t.optInt("layer", 1));
            }
            hecho += l;
        }
        // perfil real del tablero según el modelo de superficie, suavizado
        int muestras = Math.max(2, (int) (total / 4) + 1);
        float[] real = null;
        float mayor = 0;
        if (superficie != null) {
            float[] z = new float[muestras];
            boolean completo = true;
            for (int q = 0; q < muestras; q++) {
                float[] c = enLinea(linea, total * q / (muestras - 1));
                z[q] = superficie.en(mundo.lat(c[1]), mundo.lon(c[0]));
                if (Float.isNaN(z[q])) completo = false;
            }
            if (completo) {
                real = new float[muestras];
                for (int q = 0; q < muestras; q++) {
                    float a = z[Math.max(0, q - 1)], b = z[q], c = z[Math.min(muestras - 1, q + 1)];
                    float medio = Math.max(Math.min(a, b), Math.min(Math.max(a, b), c));
                    real[q] = Math.max(0, Math.min(14, medio - z[0] - (z[muestras - 1] - z[0]) * q / (muestras - 1)));
                    mayor = Math.max(mayor, real[q]);
                }
            }
        }
        float ancho = ancho(t);
        int carriles = carriles(t), limite = 50;
        try { limite = Integer.parseInt(t.optString("maxspeed").trim()); } catch (NumberFormatException ignored) { }
        boolean unico = unico(t);
        hecho = 0;
        for (int i = 1; i < linea.size(); i++) {
            float[] a = linea.get(i - 1), b = linea.get(i);
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (l < .1f) continue;
            int n = (int) Math.ceil(l / 4);
            float ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
            for (int k = 0; k < n; k++) {
                float d0 = hecho + l * k / n, d1 = hecho + l * (k + 1) / n;
                float ax = a[0] + ux * l * k / n, az = a[1] + uz * l * k / n, bx = a[0] + ux * l * (k + 1) / n, bz = a[1] + uz * l * (k + 1) / n;
                float mx = (ax + bx) / 2, mz = (az + bz) / 2;
                if (!mio(mx, mz)) continue;
                Mundo.Tunel s = new Mundo.Tunel();
                s.ax = ax; s.az = az; s.bx = bx; s.bz = bz; s.ancho = ancho;
                s.ya = Math.max(h0 + (h1 - h0) * d0 / total + lomo(real, mayor, tope, d0, total), mundo.alt(ax, az) + .16f);
                s.yb = Math.max(h0 + (h1 - h0) * d1 / total + lomo(real, mayor, tope, d1, total), mundo.alt(bx, bz) + .16f);
                zona.puentes.add(s);
                Mundo.Calle c = new Mundo.Calle();
                c.ax = ax; c.az = az; c.bx = bx; c.bz = bz; c.ancho = ancho; c.limite = limite; c.coche = true;
                c.puente = true; c.ya = s.ya; c.yb = s.yb; c.sentido = unico ? 1 : 0; c.via = -2;
                c.nombre = t.optString("name", t.optString("ref", "Puente"));
                zona.calles.add(c);
                tablero(s, ux, uz, carriles, d0);
                // un pilar cada unos 20 m donde hay hueco debajo y no pasa otra calle
                if ((int) (d0 / 20) != (int) (d1 / 20) && (s.ya + s.yb) / 2 - mundo.alt(mx, mz) > 1.6f && !enCalzada(mx, mz, 1, -1)) {
                    float y0 = mundo.alt(mx, mz) - 3, y1 = (s.ya + s.yb) / 2 - .5f;
                    m.caja(mx, (y0 + y1) / 2, mz, 1.3f, y1 - y0, 1.3f, 0xb7b0a2, Malla.LISO);
                }
            }
            hecho += l;
        }
    }

    /** Cuánto sube el tablero sobre la recta entre estribos: lo medido y, si no se ve, una estimación. */
    private static float lomo(float[] real, float mayor, float tope, float d, float total) {
        float rampa = .09f * Math.min(d, total - d);
        if (real == null || mayor < 2) return Math.min(tope, rampa);
        float k = d / total * (real.length - 1);
        int i = Math.min(real.length - 2, (int) k);
        float medido = real[i] + (real[i + 1] - real[i]) * (k - i);
        return Math.max(medido, Math.min(1.2f, rampa));
    }

    private static float[] enLinea(List<float[]> linea, float s) {
        for (int i = 1; i < linea.size(); i++) {
            float[] a = linea.get(i - 1), b = linea.get(i);
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (s <= l && l > 0) return new float[]{a[0] + (b[0] - a[0]) * s / l, a[1] + (b[1] - a[1]) * s / l};
            s -= l;
        }
        return linea.get(linea.size() - 1);
    }

    /** Cinta entre dos separaciones laterales, a una altura sobre el tablero. */
    private void cinta(Mundo.Tunel s, float ux, float uz, float l0, float l1, float dy, int color, int mat) {
        m.quad(Malla.p(s.ax - uz * l0, s.ya + dy, s.az + ux * l0), Malla.p(s.bx - uz * l0, s.yb + dy, s.bz + ux * l0),
                Malla.p(s.bx - uz * l1, s.yb + dy, s.bz + ux * l1), Malla.p(s.ax - uz * l1, s.ya + dy, s.az + ux * l1), color, mat, true, 1, 1);
    }

    private void muro(Mundo.Tunel s, float ux, float uz, float lado, float y0, float y1, int color) {
        float x = -uz * lado, z = ux * lado;
        m.quad(Malla.p(s.ax + x, s.ya + y0, s.az + z), Malla.p(s.bx + x, s.yb + y0, s.bz + z),
                Malla.p(s.bx + x, s.yb + y1, s.bz + z), Malla.p(s.ax + x, s.ya + y1, s.az + z), color, Malla.LISO, false, 1, 1);
    }

    private void tablero(Mundo.Tunel s, float ux, float uz, int carriles, float d0) {
        float w = s.ancho / 2, ext = w + 1.4f;
        cinta(s, ux, uz, -w, w, 0, 0x4a4c50, Malla.ASFALTO);
        float ancho = (s.ancho - .6f) / Math.max(1, carriles);
        for (int l = -1; l <= 1; l += 2) {
            cinta(s, ux, uz, l * w, l * ext, .14f, 0xc7bfb1, Malla.PAVIMENTO);
            cinta(s, ux, uz, l * (w - .37f), l * (w - .19f), .03f, 0xeeeeea, Malla.LISO);
            muro(s, ux, uz, l * w, 0, .14f, 0xa89f92);
            muro(s, ux, uz, l * ext, -.8f, .14f, 0x9d978c);
            // barandilla
            muro(s, ux, uz, l * ext, .95f, 1.1f, 0x40454d);
            m.caja(s.ax - uz * l * ext, s.ya + .55f, s.az + ux * l * ext, .09f, 1, .09f, 0x40454d, Malla.LISO);
        }
        for (int k = 1; k < carriles; k++) {
            float lado = -(s.ancho - .6f) / 2 + k * ancho;
            if (((int) (d0 / 4)) % 2 == 0) cinta(s, ux, uz, lado - .09f, lado + .09f, .03f, 0xeeeeea, Malla.LISO);
        }
        cinta(s, ux, uz, -ext, ext, -.8f, 0x8d877c, Malla.LISO);
    }

    // ---------- esquinas redondeadas ----------
    private final Map<Long, List<float[]>> cruz = new HashMap<>();
    /** Cada esquina: {x, z de la punta, dirección A, dirección B, distancia de tangencia}. */
    private final List<float[]> rincones = new ArrayList<>();

    private void brazo(float[] p, float ux, float uz, float largo, float medio, int via) {
        if (!mio(p[0], p[1])) return;
        cruz.computeIfAbsent(Mundo.clave(Math.round(p[0] * 2), Math.round(p[1] * 2)), k -> new ArrayList<>())
                .add(new float[]{p[0], p[1], ux, uz, medio, (float) Math.atan2(uz, ux), largo});
    }

    private boolean enEsquina(float x, float z) {
        for (float[] r : rincones) {
            float vx = x - r[0], vz = z - r[1];
            if (Math.abs(vx) > 12 || Math.abs(vz) > 12) continue;
            float det = r[2] * r[5] - r[3] * r[4];
            float a = (vx * r[5] - vz * r[4]) / det, b = (r[2] * vz - r[3] * vx) / det;
            if (a > -.5f && b > -.05f && a < r[6] && b < r[6]) return true;
        }
        return false;
    }

    private void esquinas() {
        for (List<float[]> n : cruz.values()) {
            if (n.size() < 3) continue;
            n.sort((a, b) -> Float.compare(a[5], b[5]));
            for (int i = 0; i < n.size(); i++) esquina(n.get(i), n.get((i + 1) % n.size()));
        }
    }

    private void esquina(float[] a, float[] b) {
        double giro = b[5] - a[5];
        if (giro < 0) giro += 2 * Math.PI;
        if (giro < .7 || giro > 2.5) return;
        float det = a[2] * b[3] - a[3] * b[2];
        // punta donde se cortan los dos bordillos
        float rx = b[3] * b[4] + a[3] * a[4], rz = -b[2] * b[4] - a[2] * a[4];
        float s = (rx * b[3] - rz * b[2]) / det;
        float cx = a[0] - a[3] * a[4] + a[2] * s, cz = a[1] + a[2] * a[4] + a[3] * s;
        float tg = (float) Math.tan(giro / 2), t = Math.min(7, 4.5f / tg), radio = t * tg;
        if (radio < 1.2f || Math.abs(s) > a[6] + 8) return;
        float bx = a[2] + b[2], bz = a[3] + b[3], bl = (float) Math.hypot(bx, bz);
        float lejos = radio / (float) Math.sin(giro / 2), ox = cx + bx / bl * lejos, oz = cz + bz / bl * lejos;
        if (enCasa(ox, oz) || enCasa(cx, cz)) return;
        rincones.add(new float[]{cx, cz, a[2], a[3], b[2], b[3], t});
        double i0 = Math.atan2(cz + a[3] * t - oz, cx + a[2] * t - ox), i1 = Math.atan2(cz + b[3] * t - oz, cx + b[2] * t - ox);
        double paso = Math.atan2(Math.sin(i1 - i0), Math.cos(i1 - i0)) / 8;
        float[] u = {0, 0};
        for (int k = 0; k < 8; k++) {
            float c0 = (float) Math.cos(i0 + paso * k), s0 = (float) Math.sin(i0 + paso * k);
            float c1 = (float) Math.cos(i0 + paso * (k + 1)), s1 = (float) Math.sin(i0 + paso * (k + 1));
            float x0 = ox + c0 * radio, z0 = oz + s0 * radio, x1 = ox + c1 * radio, z1 = oz + s1 * radio;
            float dentro = radio - .3f;
            float ix = ox + c0 * dentro, iz = oz + s0 * dentro, jx = ox + c1 * dentro, jz = oz + s1 * dentro;
            m.tri(p(cx, .15f, cz), p(x0, .15f, z0), p(x1, .15f, z1), 0x4a4c50, Malla.ASFALTO, true, u, u, u);
            m.tri(p(ox, .283f, oz), p(ix, .283f, iz), p(jx, .283f, jz), 0xc7bfb1, Malla.PAVIMENTO, true, u, u, u);
            m.quad(p(x0, .288f, z0), p(x1, .288f, z1), p(jx, .288f, jz), p(ix, .288f, iz), 0xe4e0d6, Malla.LISO, true, 1, 1);
            m.quad(p(x0, .1f, z0), p(x1, .1f, z1), p(x1, .288f, z1), p(x0, .288f, z0), 0x9d978c, Malla.LISO, false, 1, 1);
        }
    }

    static float distancia(float x, float z, Mundo.Calle c) {
        float dx = c.bx - c.ax, dz = c.bz - c.az, l = dx * dx + dz * dz;
        float t = l == 0 ? 0 : Math.max(0, Math.min(1, ((x - c.ax) * dx + (z - c.az) * dz) / l));
        return (float) Math.hypot(x - c.ax - dx * t, z - c.az - dz * t);
    }
}
