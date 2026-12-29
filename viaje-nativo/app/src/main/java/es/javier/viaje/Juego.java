package es.javier.viaje;

import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Física del coche, semáforos y GPS. Se actualiza desde el hilo de dibujo. */
final class Juego {
    final Mundo mundo = new Mundo();
    float x, z, ang, vel, pendiente, suelo;
    volatile float mira;
    volatile boolean mirando, izq, der, gas, freno;
    volatile boolean listo;
    volatile boolean limitar = true, semaforos = true, inclinar;
    /** Giro que llega del acelerómetro, de -1 (derecha) a 1 (izquierda). */
    volatile float inclinacion;
    /** Dirección de la cámara y balanceo de la carrocería (radianes). */
    float camAng, alabeo, cabeceo, acera;
    private float volante, rumbo, parado, aceraMeta;
    volatile int limite = 50;
    volatile String calle = "", aviso = "";
    private int generacion = -1, cuadro;

    // GPS
    volatile double[][] ruta;
    private volatile List<Paso> pasos;
    private int paso;
    private String dicho = "";
    interface Voz { void decir(String t); }
    Voz voz;
    volatile boolean enTunel, conTrafico = true, mojado;
    final Trafico trafico = new Trafico();
    volatile boolean pruebaTunel;

    static final class Paso { double lat, lon; String tipo, giro, calle; }

    static int fase(int grupo, double t) {
        double s = (t + grupo * 15) % 30;
        return s < 12 ? 2 : s < 15 ? 1 : 0;
    }

    boolean choca(float px, float pz) {
        long c = Mundo.clave((int) Math.floor(px / Mundo.CELDA), (int) Math.floor(pz / Mundo.CELDA));
        for (Mundo.Zona zn : mundo.zonas.values()) {
            List<float[]> l = zn.casas.get(c);
            if (l != null) for (float[] r : l) if (Constructor.dentro(px, pz, r)) return true;
        }
        return false;
    }

    private Mundo.Calle cercana(float px, float pz) {
        Mundo.Calle mejor = null;
        float md = 1e9f;
        for (Mundo.Zona zn : mundo.zonas.values())
            for (Mundo.Calle c : zn.calles) {
                if (!c.coche || c.tunel != enTunel) continue;
                float d = Constructor.distancia(px, pz, c);
                if (d < md) { md = d; mejor = c; }
            }
        return mejor;
    }

    private Mundo.Calle avenida() {
        Mundo.Calle mejor = null;
        float md = 220;
        for (Mundo.Zona zn : mundo.zonas.values())
            for (Mundo.Calle c : zn.calles) {
                if (!c.coche || c.tunel || c.ancho < 6.5f || Math.hypot(c.bx - c.ax, c.bz - c.az) < 12) continue;
                float d = Constructor.distancia(0, 0, c);
                if (d < md) { md = d; mejor = c; }
            }
        return mejor;
    }

    void actualizar(float dt, double t) {
        if (generacion != mundo.generacion) {
            generacion = mundo.generacion;
            x = z = vel = 0;
            suelo = 0;
            enTunel = false;
            listo = false;
        }
        if (cuadro++ % 30 == 0) mundo.actualizar(x, z);
        if (!listo) {
            // espera a la zona central y coloca el coche en la calle más próxima
            if (!mundo.zonas.containsKey(Mundo.clave(0, 0))) return;
            Mundo.Calle c = avenida();
            if (c == null) c = cercana(0, 0);
            if (c == null) return;
            x = (c.ax + c.bx) / 2;
            z = (c.az + c.bz) / 2;
            ang = (float) Math.atan2(c.bx - c.ax, c.bz - c.az);
            listo = true;
            rumbo = camAng = ang;
            volante = alabeo = cabeceo = acera = aceraMeta = 0;
            suelo = mundo.alt(x, z);
        }
        if (pruebaTunel) { colocarEnTunel(); rumbo = camAng = ang; }
        float antes = vel, v = Math.abs(vel);
        // acelerador que pierde empuje con la velocidad, freno y marcha atrás solo tras parar
        if (gas) vel += (vel < -.3f ? 20 : 1 + 8.5f * Math.max(0, 1 - v / 52)) * dt;
        else if (freno) {
            if (vel > .3f) vel = Math.max(0, vel - 19 * dt);
            else if ((parado += dt) > .35f) vel -= 5 * dt;
            else vel = 0;
        } else vel -= Math.signum(vel) * Math.min(v, (1.2f + v * .04f) * dt);
        if (!freno || vel > .3f) parado = 0;
        vel = Math.max(-8, Math.min(50, vel - vel * Math.abs(vel) * .0012f * dt));
        if (limitar && vel > limite / 3.6f) vel = Math.max(limite / 3.6f, vel - 14 * dt);
        if (vel > 0 && semaforos) frenarEnRojo(t);
        // volante progresivo: entra poco a poco y vuelve solo más deprisa
        float pedido = (izq ? 1 : 0) - (der ? 1 : 0);
        if (pedido == 0 && inclinar) pedido = inclinacion;
        float ritmo = (Math.abs(pedido) > Math.abs(volante) && pedido * volante >= 0 ? 3.2f : 7) * dt;
        volante += Math.max(-ritmo, Math.min(ritmo, pedido - volante));
        float yaw = volante * Math.max(-1, Math.min(1, vel / 5)) * Math.min(1.15f, 9 / Math.max(1, Math.abs(vel)));
        ang += yaw * dt;
        // la trayectoria sigue al morro con algo de retraso (más en mojado)
        rumbo += diferencia(ang, rumbo) * Math.min(1, dt * (mojado ? 4.5f : 9));
        camAng += diferencia(ang, camAng) * Math.min(1, dt * 5);
        float fx = (float) Math.sin(rumbo), fz = (float) Math.cos(rumbo);
        float nx = x + fx * vel * dt, nz = z + fz * vel * dt, s = vel >= 0 ? 2.2f : -2.2f;
        float hx = (float) Math.sin(ang) * s, hz = (float) Math.cos(ang) * s;
        if (enTunel || libre(nx, nz, hx, hz)) { x = nx; z = nz; }
        else if (libre(nx, z, hx, hz) && Math.abs(nx - x) > .01f) { x = nx; vel *= 1 - Math.min(.5f, 2.5f * dt); }
        else if (libre(x, nz, hx, hz) && Math.abs(nz - z) > .01f) { z = nz; vel *= 1 - Math.min(.5f, 2.5f * dt); }
        else { vel *= -.2f; rumbo = ang; }
        float k = Math.min(1, dt * 7);
        alabeo += (Math.max(-.055f, Math.min(.055f, yaw * vel * .0065f)) - alabeo) * k;
        float empuje = dt > 0 ? (vel - antes) / dt : 0;
        cabeceo += (Math.max(-.045f, Math.min(.045f, -empuje * .0028f)) - cabeceo) * k;
        acera += (aceraMeta - acera) * Math.min(1, dt * 12);
        Mundo.Tunel tn = tunelEn(x, z);
        float yt = tn == null ? 0 : firme(tn, x, z);
        // se entra por las bocas; pasar por encima no mete el coche dentro
        if (tn != null && (enTunel || Math.abs(yt - suelo) < 1.3f)) {
            enTunel = true;
            float l = (float) Math.hypot(tn.bx - tn.ax, tn.bz - tn.az), dx = (tn.bx - tn.ax) / l, dz = (tn.bz - tn.az) / l;
            float lat = (x - tn.ax) * -dz + (z - tn.az) * dx, max = tn.ancho / 2 - 1.1f;
            if (Math.abs(lat) > max) {
                float sobra = lat - Math.signum(lat) * max;
                x += dz * sobra;
                z -= dx * sobra;
                vel *= 1 - Math.min(.5f, dt * 4);
            }
            suelo = yt;
            Mundo.Tunel a = tunelEn(x + fx * 2, z + fz * 2), b = tunelEn(x - fx * 2, z - fz * 2);
            pendiente = a != null && b != null ? (firme(a, x + fx * 2, z + fz * 2) - firme(b, x - fx * 2, z - fz * 2)) / 4 : 0;
        } else {
            enTunel = false;
            suelo = mundo.alt(x, z);
            pendiente = (mundo.alt(x + fx * 2, z + fz * 2) - mundo.alt(x - fx * 2, z - fz * 2)) / 4;
        }
        if (conTrafico) {
            trafico.actualizar(this, dt, t);
            if (!enTunel) for (Trafico.Otro o : trafico.coches) {
                float al = (o.x - x) * fx + (o.z - z) * fz, lat = Math.abs((o.x - x) * fz - (o.z - z) * fx);
                if (Math.abs(al) < 4.3f && lat < 1.9f && al * vel > 0) vel = Math.signum(vel) * Math.min(Math.abs(vel), Math.abs(o.v) * .6f);
            }
        } else trafico.coches.clear();
        if (!mirando && Math.abs(vel) > 1) mira *= (float) Math.exp(-2 * dt);
        if (cuadro % 8 == 0) {
            Mundo.Calle c = cercana(x, z);
            if (c != null && Constructor.distancia(x, z, c) < 15) {
                limite = c.limite;
                calle = c.nombre;
            } else calle = "";
        }
        if (cuadro % 6 == 0) aceraMeta = sobreAcera() ? .13f : 0;
        if (cuadro % 20 == 0) guiar();
    }

    private boolean libre(float px, float pz, float hx, float hz) {
        return !choca(px + hx, pz + hz) && !choca(px, pz);
    }

    static float diferencia(float a, float b) {
        return (float) Math.atan2(Math.sin(a - b), Math.cos(a - b));
    }

    private boolean sobreAcera() {
        if (enTunel) return false;
        boolean junto = false;
        for (Mundo.Zona zn : mundo.zonas.values())
            for (Mundo.Calle c : zn.calles) {
                if (!c.coche || c.tunel || Math.abs(c.ax - x) > 300 || Math.abs(c.az - z) > 300) continue;
                float d = Constructor.distancia(x, z, c), borde = c.ancho / 2 + c.arcen;
                if (d < borde) return false;
                if (c.acera && d < borde + 2.3f) junto = true;
            }
        return junto;
    }

    static float firme(Mundo.Tunel s, float x, float z) {
        float dx = s.bx - s.ax, dz = s.bz - s.az, k = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz)));
        return s.ya + (s.yb - s.ya) * k;
    }

    /** Tramo de túnel bajo ese punto, si lo hay. */
    Mundo.Tunel tunelEn(float px, float pz) {
        Mundo.Tunel mejor = null;
        float md = 1e9f;
        for (Mundo.Zona zn : mundo.zonas.values())
            for (Mundo.Tunel s : zn.tuneles) {
                float dx = s.bx - s.ax, dz = s.bz - s.az, l = dx * dx + dz * dz;
                float k = ((px - s.ax) * dx + (pz - s.az) * dz) / l;
                if (k < -.15f || k > 1.15f) continue;
                k = Math.max(0, Math.min(1, k));
                float d = (float) Math.hypot(px - s.ax - dx * k, pz - s.az - dz * k);
                if (d < s.ancho / 2 + .5f && d < md) { md = d; mejor = s; }
            }
        return mejor;
    }

    /** Solo para la prueba automática: coloca el coche en el túnel cubierto más cercano. */
    private void colocarEnTunel() {
        Mundo.Tunel mejor = null;
        double md = 1e18;
        for (Mundo.Zona zn : mundo.zonas.values())
            for (Mundo.Tunel s : zn.tuneles) {
                if (mundo.alt(s.ax, s.az) - s.ya < 5.2f) continue;
                double d = Math.hypot(s.ax, s.az);
                if (d < md) { md = d; mejor = s; }
            }
        if (mejor == null) return;
        pruebaTunel = false;
        x = mejor.ax; z = mejor.az; suelo = mejor.ya; vel = 0; enTunel = true;
        ang = (float) Math.atan2(mejor.bx - mejor.ax, mejor.bz - mejor.az);
    }

    private void frenarEnRojo(double t) {
        float hx = (float) Math.sin(ang), hz = (float) Math.cos(ang);
        for (Mundo.Zona zn : mundo.zonas.values())
            for (Mundo.Semaforo s : zn.semaforos) {
                float al = (s.x - x) * hx + (s.z - z) * hz, lat = Math.abs((s.x - x) * hz - (s.z - z) * hx);
                if (al < 4 || al > 45 || lat > s.ancho / 2 + 1 || Math.abs(hx * s.dx + hz * s.dz) < .75f) continue;
                int f = fase(s.grupo, t);
                if (f == 2 || (f == 1 && al < 10)) continue;
                vel = Math.min(vel, (float) Math.sqrt(Math.max(0, 14 * (al - 7))));
            }
    }

    // ---------- GPS (ruta calculada por OSRM sobre OpenStreetMap) ----------
    void ir(double lat, double lon) {
        final double la = mundo.lat(z), lo = mundo.lon(x);
        aviso = "Calculando ruta…";
        new Thread(() -> {
            try {
                byte[] b = Red.pedir(String.format(Locale.US, "https://router.project-osrm.org/route/v1/driving/%f,%f;%f,%f"
                        + "?overview=full&geometries=geojson&steps=true", lo, la, lon, lat), null);
                JSONObject r = new JSONObject(new String(b, "UTF-8")).getJSONArray("routes").getJSONObject(0);
                JSONArray c = r.getJSONObject("geometry").getJSONArray("coordinates");
                double[][] rt = new double[c.length()][];
                for (int i = 0; i < rt.length; i++) rt[i] = new double[]{c.getJSONArray(i).getDouble(1), c.getJSONArray(i).getDouble(0)};
                JSONArray st = r.getJSONArray("legs").getJSONObject(0).getJSONArray("steps");
                List<Paso> l = new ArrayList<>();
                for (int i = 0; i < st.length(); i++) {
                    JSONObject s = st.getJSONObject(i), m = s.getJSONObject("maneuver");
                    Paso p = new Paso();
                    p.lon = m.getJSONArray("location").getDouble(0);
                    p.lat = m.getJSONArray("location").getDouble(1);
                    p.tipo = m.getString("type");
                    p.giro = m.optString("modifier");
                    p.calle = s.optString("name");
                    l.add(p);
                }
                synchronized (this) { pasos = l; ruta = rt; paso = Math.min(1, l.size() - 1); dicho = ""; }
                if (voz != null) voz.decir("Ruta calculada");
            } catch (Exception e) {
                aviso = "No se ha podido calcular la ruta (hace falta conexión)";
            }
        }).start();
    }

    synchronized void quitarRuta() { ruta = null; pasos = null; aviso = ""; }

    private static String texto(Paso p) {
        if (p.tipo.equals("arrive")) return "destino";
        if (p.tipo.contains("roundabout") || p.tipo.contains("rotary")) return "entra en la rotonda";
        switch (p.giro) {
            case "left": return "gira a la izquierda";
            case "right": return "gira a la derecha";
            case "slight left": return "mantente a la izquierda";
            case "slight right": return "mantente a la derecha";
            case "sharp left": return "gira cerrado a la izquierda";
            case "sharp right": return "gira cerrado a la derecha";
            case "uturn": return "cambia de sentido";
            default: return "continúa";
        }
    }

    private synchronized void guiar() {
        if (ruta == null || pasos == null) return;
        double[] fin = ruta[ruta.length - 1];
        double resto = Math.hypot(mundo.x(fin[1]) - x, mundo.z(fin[0]) - z);
        if (resto < 30) {
            if (voz != null) voz.decir("Has llegado a tu destino");
            quitarRuta();
            return;
        }
        Paso p = pasos.get(paso);
        double d = Math.hypot(mundo.x(p.lon) - x, mundo.z(p.lat) - z);
        if (d < 22 && paso < pasos.size() - 1) paso++;
        String t = texto(p) + (p.calle.isEmpty() ? "" : ", " + p.calle);
        boolean lejos = d > 60;
        String marca = paso + (lejos ? "a" : "b");
        if (!marca.equals(dicho) && d < (lejos ? 250 : 60)) {
            dicho = marca;
            if (voz != null) voz.decir(lejos ? "En " + Math.max(50, Math.round(d / 50) * 50) + " metros, " + t : "Ahora, " + t);
        }
        aviso = "En " + (d > 1000 ? String.format(Locale.US, "%.1f km", d / 1000) : Math.round(d / 10) * 10 + " m") + ": " + t;
    }
}
