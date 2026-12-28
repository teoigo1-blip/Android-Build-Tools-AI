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

    Constructor(Mundo mundo, int i, int j) {
        this.mundo = mundo;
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

    Mundo.Zona construir(JSONArray e, Bitmap foto) throws Exception {
        List<float[]> arboles = new ArrayList<>(), luces = new ArrayList<>(), recintos = new ArrayList<>(), partes = new ArrayList<>();
        for (int n = 0; n < e.length(); n++) {
            JSONObject o = e.getJSONObject(n), t = o.optJSONObject("tags");
            if (t == null || !o.has("geometry")) continue;
            List<float[]> pts = puntos(o.getJSONArray("geometry"));
            if (t.has("building:part")) partes.add(centro(pts));
            if (t.has("building") && monumento(t)) recintos.add(plano(pts));
        }
        for (int n = 0; n < e.length(); n++) {
            JSONObject o = e.getJSONObject(n), t = o.optJSONObject("tags");
            if (t == null) continue;
            if ("node".equals(o.optString("type"))) {
                float x = mundo.x(o.getDouble("lon")), z = mundo.z(o.getDouble("lat"));
                if (!mio(x, z)) continue;
                if ("tree".equals(t.optString("natural"))) arboles.add(new float[]{x, z});
                else luces.add(new float[]{x, z});
                continue;
            }
            if (!o.has("geometry")) continue;
            List<float[]> pts = puntos(o.getJSONArray("geometry"));
            if ("water".equals(t.optString("natural"))) agua(pts);
            else if (t.has("highway")) calle(t, pts, n);
            else if ((t.has("building") || t.has("building:part")) && pts.size() > 3 && mio(pts.get(0)[0], pts.get(0)[1])) {
                boolean parte = t.has("building:part");
                float[] c = centro(pts);
                if (!parte) {
                    boolean tiene = false;
                    float[] r = plano(pts);
                    for (float[] q : partes) if (dentro(q[0], q[1], r)) { tiene = true; break; }
                    if (tiene) continue;
                }
                boolean mon = monumento(t);
                if (parte) for (float[] r : recintos) if (dentro(c[0], c[1], r)) { mon = true; break; }
                casa(t, pts, parte, mon, n);
            }
        }
        suelo(foto);
        if (foto != null) vegetacion(foto, arboles);
        for (float[] a : arboles) if (!enCasa(a[0], a[1])) arbol(a[0], a[1]);
        for (float[] l : luces) semaforo(l[0], l[1]);
        zona.datos = m.datos();
        zona.vertices = zona.datos.length / Malla.PASO;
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
        m.caja(x + hx, y + 5.9f, z + hz, .45f, .16f, .45f, 0xffd9a0, Malla.LUZ);
    }

    private void calle(JSONObject t, List<float[]> pts, int n) {
        if (t.has("tunnel") || t.optInt("layer") < 0 || "yes".equals(t.optString("area"))) return;
        String tipo = t.optString("highway");
        boolean coche = tipo.matches("(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service).*");
        boolean grande = tipo.matches("(motorway|trunk|primary|secondary).*");
        boolean unico = "yes".equals(t.optString("oneway")) || tipo.startsWith("motorway") || "roundabout".equals(t.optString("junction"));
        int carriles = Math.min(6, t.optInt("lanes", tipo.equals("service") ? 1 : unico ? (grande ? 2 : 1) : 2));
        float ancho = coche ? Math.max(tipo.equals("service") ? 4 : 5, carriles * 3.2f + .6f) : 4;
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
            if (l < .1f || !mio((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
            float ux = dx / l, uz = dz / l;
            Mundo.Calle c = new Mundo.Calle();
            c.ax = a[0]; c.az = a[1]; c.bx = b[0]; c.bz = b[1];
            c.ancho = ancho; c.limite = limite; c.coche = coche;
            c.nombre = t.optString("name", t.optString("ref"));
            zona.calles.add(c);
            if (!coche) {
                franja(a[0], a[1], ux, uz, -1, l + 1, ancho / 2, 0, .07f + alto, 0xc9bba3, Malla.PAVIMENTO);
                continue;
            }
            franja(a[0], a[1], ux, uz, -ancho / 4, l + ancho / 4, ancho / 2, 0, .14f + alto, 0x4a4c50, Malla.ASFALTO);
            franja(a[0], a[1], ux, uz, -1, l + 1, ancho / 2 + 2, 0, .08f + alto, 0xbdb3a4, Malla.PAVIMENTO);
            if (tipo.equals("service")) continue;
            for (float d = 9; d < l; d += 28) {
                int s = ((int) (d / 28)) % 2 == 0 ? 1 : -1;
                float o = s * (ancho / 2 + 1.3f), px = a[0] + ux * d - uz * o, pz = a[1] + uz * d + ux * o;
                if (farolas < 160 && !enCasa(px, pz)) { farola(px, pz, uz * s * 1.1f, -ux * s * 1.1f); farolas++; }
            }
            for (int s = -1; s <= 1; s += 2) {
                franja(a[0], a[1], ux, uz, 0, l, .07f, s * (ancho / 2 - .25f), .19f, 0xeeeeea, Malla.LISO);
                franja(a[0], a[1], ux, uz, 0, l, .18f, s * (ancho / 2 + .18f), .24f, 0xd8d3c8, Malla.LISO);
            }
            float w = (ancho - .6f) / Math.max(1, carriles);
            for (int k = 1; k < carriles; k++) {
                float lado = -(ancho - .6f) / 2 + k * w;
                if (!unico && k == carriles / 2 && grande) {
                    franja(a[0], a[1], ux, uz, 0, l, .06f, lado - .12f, .19f, 0xf2c230, Malla.LISO);
                    franja(a[0], a[1], ux, uz, 0, l, .06f, lado + .12f, .19f, 0xf2c230, Malla.LISO);
                } else for (float d = 2; d < l - 1; d += 8)
                    franja(a[0], a[1], ux, uz, d, Math.min(l, d + 3.5f), .08f, lado, .19f, 0xeeeeea, Malla.LISO);
            }
        }
    }

    private void casa(JSONObject t, List<float[]> pts, boolean parte, boolean mon, int n) {
        List<float[]> r = new ArrayList<>(pts.subList(0, pts.size() - 1));
        float area = 0;
        for (int i = 0; i < r.size(); i++) {
            float[] a = r.get(i), b = r.get((i + 1) % r.size());
            area += a[0] * b[1] - b[0] * a[1];
        }
        if (area > 0) Collections.reverse(r);
        float base = (float) t.optDouble("min_height", t.optInt("building:min_level") * 3.2);
        float altura = (float) t.optDouble("height", 0);
        int plantas = Math.max(parte ? 1 : 2, altura > 0 ? Math.round(altura / 3.2f) : t.optInt("building:levels", 4 + n % 3));
        float h = altura > 0 ? altura : 3.5f + (plantas - 1) * 3.2f;
        if (Float.isNaN(h) || h <= base) h = base + 3.2f;
        float[] c = centro(r);
        float suelo = mundo.alt(c[0], c[1]), y0 = suelo + base, yt = suelo + h;
        int color = mon ? 0xd8c29a : PAREDES[n % PAREDES.length];
        for (int i = 0; i < r.size(); i++) {
            float[] a = r.get(i), b = r.get((i + 1) % r.size());
            float l = (float) Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (l < .2f) continue;
            float bajo = base > 0 ? y0 : suelo - 4;
            if (mon) pared(a, b, bajo, yt, color, Malla.PIEDRA, Math.max(1, Math.round(l / 5)), Math.max(1, Math.round((h - base) / 12)), 0);
            else if (parte || l < 2.5f) pared(a, b, bajo, yt, color, Malla.FACHADA, Math.max(1, Math.round(l / 3)), Math.max(1, Math.round((h - base) / 3.2f)), 0);
            else {
                pared(a, b, suelo - 4, suelo, color, Malla.LISO, 1, 1, 0);
                pared(a, b, suelo, suelo + 3.5f, TOLDOS[n % 3], Malla.LOCAL, Math.max(1, Math.round(l / 4)), 1, 0);
                pared(a, b, suelo + 3.5f, yt, color, Malla.FACHADA, Math.max(1, Math.round(l / 3)), plantas - 1, 0);
            }
            pared(a, b, yt, yt + .45f, 0xeee6d6, Malla.LISO, 1, 1, .15f);
        }
        boolean punta = t.optString("roof:shape").matches("pyramidal|cone|dome|onion");
        int tejado = mon ? 0xb8a98c : 0xa9563a;
        if (punta) {
            float cima = yt + (float) t.optDouble("roof:height", 4);
            for (int i = 0; i < r.size(); i++) {
                float[] a = r.get(i), b = r.get((i + 1) % r.size());
                m.tri(Malla.p(a[0], yt, a[1]), Malla.p(b[0], yt, b[1]), Malla.p(c[0], cima, c[1]), tejado, Malla.LISO, true,
                        new float[]{0, 0}, new float[]{1, 0}, new float[]{.5f, 1});
            }
        } else for (int[] f : triangular(r)) {
            float[] a = r.get(f[0]), b = r.get(f[1]), d = r.get(f[2]);
            m.tri(Malla.p(a[0], yt + .1f, a[1]), Malla.p(b[0], yt + .1f, b[1]), Malla.p(d[0], yt + .1f, d[1]), tejado, Malla.LISO, true,
                    new float[]{0, 0}, new float[]{1, 0}, new float[]{0, 1});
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
                        mar ? 0x1d4f63 : urbano ? 0xa89e8f : 0x8f9a5c, mar ? Malla.AGUA : urbano ? Malla.PAVIMENTO : Malla.HIERBA, true, 1, 1);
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
        float y = mundo.alt(x, z), e = .8f + azar.nextFloat() * .5f;
        m.caja(x, y + 1.2f * e, z, .3f, 2.4f * e, .3f, 0x6b4a32, Malla.LISO);
        copa(x, y + 3.3f * e, z, 1.75f * e, 0x5c8f3a);
        copa(x + .7f * e, y + 4.1f * e, z - .4f * e, 1.15f * e, 0x78a845);
    }

    private static final float T = 1.618f;
    private static final float[][] ICO = {{-1, T, 0}, {1, T, 0}, {-1, -T, 0}, {1, -T, 0}, {0, -1, T}, {0, 1, T},
            {0, -1, -T}, {0, 1, -T}, {T, 0, -1}, {T, 0, 1}, {-T, 0, -1}, {-T, 0, 1}};
    private static final int[] CARAS = {0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8,
            3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1};

    /** Icosaedro irregular con normales suaves. */
    private void copa(float x, float y, float z, float r, int color) {
        float[][] p = new float[12][], n = new float[12][];
        for (int i = 0; i < 12; i++) {
            float l = (float) Math.sqrt(1 + T * T), k = r * (.8f + azar.nextFloat() * .4f);
            n[i] = new float[]{ICO[i][0] / l, ICO[i][1] / l, ICO[i][2] / l};
            p[i] = new float[]{x + n[i][0] * k, y + n[i][1] * k, z + n[i][2] * k};
        }
        for (int i : CARAS) m.v(p[i][0], p[i][1], p[i][2], n[i][0], n[i][1], n[i][2], color, 0, 0, Malla.FOLLAJE);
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

    static float distancia(float x, float z, Mundo.Calle c) {
        float dx = c.bx - c.ax, dz = c.bz - c.az, l = dx * dx + dz * dz;
        float t = l == 0 ? 0 : Math.max(0, Math.min(1, ((x - c.ax) * dx + (z - c.az) * dz) / l));
        return (float) Math.hypot(x - c.ax - dx * t, z - c.az - dz * t);
    }
}
