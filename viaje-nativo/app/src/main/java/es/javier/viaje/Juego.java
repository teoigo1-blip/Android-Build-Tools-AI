package es.javier.viaje;

import java.util.*;
import org.json.JSONArray;
import org.json.JSONObject;

/** Física del coche, semáforos y GPS. Se actualiza desde el hilo de dibujo. */
final class Juego {
    final Mundo mundo = new Mundo();
    float x, z, ang, vel, pendiente, suelo;
    volatile float mira;
    volatile boolean mirando, izq, der, gas, freno, botonNitro, botonDerrape;
    /** Velocidad lateral (derrape), depósito de nitro de 0 a 1. */
    float vl, nitro = 1;
    boolean derrapando, usandoNitro;
    volatile Carrera carrera;
    volatile Partida partida;
    private Carrera puesta;
    private float giroSeguido, atascado, envio;
    /** Huellas de neumático en el suelo (malla circular). */
    final float[] huellas = new float[500 * 6 * Malla.PASO];
    int nHuellas, versionHuellas;
    private final float[][] rueda = new float[2][];
    volatile boolean listo;
    volatile boolean limitar = true, semaforos = true, inclinar, ayuda = true;
    /** Giro que llega del acelerómetro, de -1 (derecha) a 1 (izquierda). */
    volatile float inclinacion;
    /** Dirección de la cámara y balanceo de la carrocería (radianes). */
    float camAng, alabeo, cabeceo, acera;
    private float volante, aceraMeta;
    private Mundo.Calle via;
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
    /** Solo al llegar a una boca o estando dentro se dibujan los túneles. */
    volatile boolean verTunel;
    final Trafico trafico = new Trafico();
    /** Golpes dados (para chispas y sonido), fuerza de la sacudida, marcha y revoluciones de 0 a 1. */
    volatile int golpes;
    volatile float golpe;
    volatile int marcha = 1;
    volatile float rpm = .12f;
    /** Puntos por derrapar y por pasar rozando. */
    volatile int puntos, combo;
    volatile String rotulo = "";
    volatile float rotuloTiempo;
    private float esperaGolpe, pausaGolpe;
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
            bueno = null;
            x = z = vel = 0;
            suelo = 0;
            enTunel = false;
            listo = false;
            puesta = null;
            nHuellas = 0;
        }
        if (cuadro++ % 30 == 0) mundo.actualizar(x, z, (float) Math.sin(ang) * vel * 7, (float) Math.cos(ang) * vel * 7);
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
            camAng = ang;
            vl = 0;
            volante = alabeo = cabeceo = acera = aceraMeta = 0;
            suelo = c.puente ? (c.ya + c.yb) / 2 : mundo.alt(x, z);
        }
        // micropausa de impacto: el mundo se congela un instante tras un golpe fuerte
        if (pausaGolpe > 0) {
            pausaGolpe -= dt;
            return;
        }
        if (pruebaTunel) { colocarEnTunel(); camAng = ang; }
        Carrera c0 = carrera;
        if (c0 != null && puesta != c0) colocarEnSalida(c0);
        float antes = vel;
        Carrera ca = carrera;
        boolean salida = ca != null && ca.estado < Carrera.CORRIENDO;
        // giro directo; solo se suaviza el primer instante
        float pedido = (izq ? 1 : 0) - (der ? 1 : 0);
        if (pedido == 0 && inclinar) pedido = inclinacion;
        float ritmo = 9 * dt;
        volante += Math.max(-ritmo, Math.min(ritmo, pedido - volante));
        giroSeguido = Math.abs(pedido) > .9f ? giroSeguido + dt : 0;
        // derrape: con su botón, frenando en plena curva o girando a fondo muy rápido
        if (vel > 9 && (botonDerrape || (freno && Math.abs(pedido) > .5f && vel > 13) || (giroSeguido > .4f && vel > 23))) derrapando = true;
        if (derrapando && (vel < 6 || (Math.abs(pedido) < .1f && !botonDerrape && Math.abs(vl) < 3))) derrapando = false;

        if (gas) vel += (vel < 0 ? 25 : 12) * dt;
        else if (freno) {
            // la marcha atrás solo entra tras estar parado un momento con el freno pisado
            if (vel > .3f) { vel = Math.max(0, vel - (derrapando ? 7 : 25) * dt); paradoFreno = 0; }
            else if ((paradoFreno += dt) > .45f) vel -= 6 * dt;
            else vel = Math.min(0, vel);
        }
        else vel -= Math.signum(vel) * Math.min(Math.abs(vel), 4 * dt);
        if (!freno) paradoFreno = 0;
        usandoNitro = botonNitro && nitro > .02f && vel >= 0 && !salida;
        if (usandoNitro) {
            vel += 15 * dt;
            nitro = Math.max(0, nitro - dt / 3.5f);
        } else nitro = Math.min(1, nitro + dt * (derrapando && Math.abs(vl) > 3 ? .2f : .035f));
        float tope = usandoNitro ? 72 : 52;
        vel = Math.max(-8, vel - vel * Math.abs(vel) * .001f * dt);
        if (vel > tope) vel = Math.max(tope, vel - 9 * dt);
        if (ca == null && limitar && vel > limite / 3.6f) vel = Math.max(limite / 3.6f, vel - 14 * dt);
        if (ca == null && vel > 0 && semaforos) frenarEnRojo(t);
        if (salida) vel = vl = 0;

        float yaw = volante * Math.max(-1, Math.min(1, vel / 7)) * 1.75f / (1 + Math.abs(vel) / 30) * (derrapando ? 1.45f : 1);
        float giro = yaw * dt, cos = (float) Math.cos(giro), sen = (float) Math.sin(giro);
        ang += giro;
        // al girar el morro, la velocidad sigue hacia donde iba y el agarre la va reconduciendo
        float vf = vel * cos + vl * sen, lateral = -vel * sen + vl * cos;
        float agarre = (derrapando ? 2.1f : 11) * (mojado ? .75f : 1);
        float queda = lateral * (float) Math.exp(-agarre * dt);
        if (vf > 0) vf = (float) Math.sqrt(vf * vf + Math.max(0, lateral * lateral - queda * queda) * .9f);
        float maximo = Math.abs(vf) * .75f;
        vl = Math.max(-maximo, Math.min(maximo, queda));
        vel = vf;
        // ayuda: sin tocar el volante, el coche se endereza con la calle
        if (ayuda && pedido == 0 && !derrapando && ca == null && !enTunel && via != null && Math.abs(vel) > 2) {
            float eje = (float) Math.atan2(via.bx - via.ax, via.bz - via.az), d = diferencia(eje, ang);
            if (Math.abs(d) > Math.PI / 2) d = diferencia(eje + (float) Math.PI, ang);
            if (Math.abs(d) < .35f) ang += d * Math.min(1, dt * 1.8f);
        }
        float deriva = (float) Math.atan2(vl, Math.max(5, Math.abs(vel)));
        camAng += diferencia(ang + deriva * .75f, camAng) * Math.min(1, dt * 10);
        float fx = (float) Math.sin(ang), fz = (float) Math.cos(ang);
        float nx = x + (fx * vel + fz * vl) * dt, nz = z + (fz * vel - fx * vl) * dt, s = vel >= 0 ? 2.2f : -2.2f;
        float hx = fx * s, hz = fz * s;
        float impacto = Math.abs(vel);
        esperaGolpe -= dt;
        if (enTunel || libre(nx, nz, hx, hz)) { x = nx; z = nz; }
        else deslizar(dt, fx, fz, nx, nz, hx, hz, impacto);
        rescate(dt);
        marchas(dt);
        marcador(dt);
        if (derrapando && Math.abs(vl) > 2 && !enTunel) marcar(fx, fz);
        else rueda[0] = rueda[1] = null;
        if (ca != null) correr(ca, dt);
        float k = Math.min(1, dt * 7);
        alabeo += (Math.max(-.03f, Math.min(.03f, yaw * vel * .0035f)) - alabeo) * k;
        float empuje = dt > 0 ? (vel - antes) / dt : 0;
        cabeceo += (Math.max(-.045f, Math.min(.045f, -empuje * .0016f)) - cabeceo) * k;
        acera += (aceraMeta - acera) * Math.min(1, dt * 12);
        if (cuadro % 6 == 0 || enTunel) verTunel = enTunel || bocaDelante(fx, fz);
        Mundo.Tunel tn = tunelEn(x, z);
        float yt = tn == null ? 0 : firme(tn, x, z);
        // se entra por las bocas; pasar por encima no mete el coche dentro
        if (tn != null && (enTunel || (verTunel && Math.abs(yt - suelo) < 1.3f))) {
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
            // sobre un puente la barandilla no deja caer por el lado
            Mundo.Tunel pt = mundo.puenteEn(x, z, suelo);
            if (pt != null && suelo - mundo.alt(x, z) > .8f) {
                float l = (float) Math.hypot(pt.bx - pt.ax, pt.bz - pt.az), dx = (pt.bx - pt.ax) / l, dz = (pt.bz - pt.az) / l;
                float lat = (x - pt.ax) * -dz + (z - pt.az) * dx, max = pt.ancho / 2 - .6f;
                if (Math.abs(lat) > max) {
                    float sobra = lat - Math.signum(lat) * max;
                    x += dz * sobra;
                    z -= dx * sobra;
                    vel *= 1 - Math.min(.5f, dt * 3);
                }
            }
            // media de tres apoyos: las juntas y escalones del mapa no sacuden el coche
            float centroY = mundo.piso(x, z, suelo);
            suelo = (2 * centroY + mundo.piso(x + fx * 1.4f, z + fz * 1.4f, centroY) + mundo.piso(x - fx * 1.4f, z - fz * 1.4f, centroY)) / 4;
            pendiente = (mundo.piso(x + fx * 2, z + fz * 2, suelo) - mundo.piso(x - fx * 2, z - fz * 2, suelo)) / 4;
        }
        if (conTrafico && carrera == null) {
            trafico.actualizar(this, dt, t);
            if (!enTunel) for (Trafico.Otro o : trafico.coches) {
                float al = (o.x - x) * fx + (o.z - z) * fz, lat = Math.abs((o.x - x) * fz - (o.z - z) * fx);
                if (!o.pasado && Math.abs(al) < 2.5f && lat >= 1.9f && lat < 3.4f && Math.abs(vel) > 17) {
                    o.pasado = true;
                    puntos += 500;
                    nitro = Math.min(1, nitro + .15f);
                    rotular("¡Por poco! +500");
                }
                if (Math.abs(al) < 4.3f && lat < 1.9f && al * vel > 0 && Math.abs(vel) > 8 && esperaGolpe <= 0) chocar(Math.abs(vel - o.v));
                if (Math.abs(al) < 4.3f && lat < 1.9f) {
                    // se resbala por el costado en vez de quedarse clavado detrás
                    float lado = (o.x - x) * fz - (o.z - z) * fx >= 0 ? 1 : -1;
                    float ex = x - fz * lado * 5 * dt, ez = z + fx * lado * 5 * dt;
                    if (!choca(ex, ez)) { x = ex; z = ez; }
                    if (al * vel > 0) vel = Math.signum(vel) * Math.min(Math.abs(vel), Math.abs(o.v) * .85f + 3);
                }
            }
        } else trafico.coches.clear();
        if (!mirando && Math.abs(vel) > 1) mira *= (float) Math.exp(-2 * dt);
        if (cuadro % 8 == 0) {
            Mundo.Calle c = cercana(x, z);
            via = c != null && Constructor.distancia(x, z, c) < c.ancho / 2 + 1 ? c : null;
            if (c != null && Constructor.distancia(x, z, c) < 15) {
                limite = c.limite;
                calle = c.nombre;
            } else calle = "";
        }
        if (cuadro % 6 == 0) aceraMeta = sobreAcera() ? .13f : 0;
        if (cuadro % 20 == 0) guiar();
    }

    int roces;
    float rozaX, rozaZ;
    private float paradoFreno, esperaRoce, atasco, atascoX, atascoZ, guardado;
    private float[] bueno;

    /** Arista de edificio más cercana a un punto que está dentro: {tx, tz, nx, nz hacia fuera}. */
    private float[] pared(float px, float pz) {
        long c = Mundo.clave((int) Math.floor(px / Mundo.CELDA), (int) Math.floor(pz / Mundo.CELDA));
        float[] mejor = null;
        float md = 1e9f;
        for (Mundo.Zona zn : mundo.zonas.values()) {
            List<float[]> l = zn.casas.get(c);
            if (l == null) continue;
            for (float[] r : l) {
                if (!Constructor.dentro(px, pz, r)) continue;
                for (int i = 0, n = r.length / 2; i < n; i++) {
                    float ax = r[2 * i], az = r[2 * i + 1], dx = r[(2 * i + 2) % r.length] - ax, dz = r[(2 * i + 3) % r.length] - az;
                    float len = dx * dx + dz * dz;
                    if (len < .04f) continue;
                    float k = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len));
                    float qx = ax + dx * k - px, qz = az + dz * k - pz, d = (float) Math.hypot(qx, qz);
                    if (d >= md) continue;
                    md = d;
                    len = (float) Math.sqrt(len);
                    float nx = d > .01f ? qx / d : -dz / len, nz = d > .01f ? qz / d : dx / len;
                    mejor = new float[]{dx / len, dz / len, nx, nz};
                }
            }
        }
        return mejor;
    }

    /** Roce tangencial: se conserva la inercia a lo largo de la pared, sin rebotar ni meter marcha atrás. */
    private void deslizar(float dt, float fx, float fz, float nx, float nz, float hx, float hz, float impacto) {
        float[] w = pared(nx + hx, nz + hz);
        if (w == null) w = pared(nx, nz);
        if (w == null) { vel = 0; vl = 0; return; }
        float vx = fx * vel + fz * vl, vz = fz * vel - fx * vl, total = (float) Math.hypot(vx, vz);
        float vt = vx * w[0] + vz * w[1];
        float frontal = total > .1f ? Math.min(1, Math.abs(vx * w[2] + vz * w[3]) / total) : 1;
        if (impacto > 6 && esperaGolpe <= 0 && frontal > .5f) chocar(impacto * frontal);
        esperaRoce -= dt;
        if (impacto > 5 && esperaRoce <= 0) {
            esperaRoce = .06f;
            roces++;
            rozaX = x + hx * .8f - w[2] * .4f;
            rozaZ = z + hz * .8f - w[3] * .4f;
            vel *= 1 - .08f * frontal;
        }
        float sx = x + w[0] * vt * dt, sz = z + w[1] * vt * dt;
        if (!choca(sx, sz)) { x = sx; z = sz; }
        float ox = x + w[2] * dt * 2.5f, oz = z + w[3] * dt * 2.5f;
        if (!choca(ox, oz)) { x = ox; z = oz; }
        // el morro se alinea con la pared en el sentido en que se iba
        float s = vt >= 0 ? 1 : -1, marcha = vel >= 0 ? 1 : -1;
        float eje = (float) Math.atan2(w[0] * s * marcha, w[1] * s * marcha), d = diferencia(eje, ang);
        if (Math.abs(vt) > 1) ang += d * Math.min(1, dt * 7);
        vel = marcha * Math.min(Math.abs(vel), Math.abs(vt) + 2);
        vl *= .5f;
    }

    /** Recuerda el último sitio bueno de la calle y devuelve el coche allí si se queda atascado o dentro de un edificio. */
    private void rescate(float dt) {
        guardado += dt;
        if (guardado > 1 && via != null && Math.abs(vel) > 5 && !enTunel && !choca(x, z)) {
            guardado = 0;
            bueno = new float[]{x, z, ang, suelo};
        }
        boolean intenta = (gas || freno) && (carrera == null || carrera.estado == Carrera.CORRIENDO);
        if (!intenta || Math.hypot(x - atascoX, z - atascoZ) > 1.5f) { atasco = 0; atascoX = x; atascoZ = z; }
        else atasco += dt;
        if (bueno != null && (atasco > 2.5f || (!enTunel && choca(x, z)))) {
            x = bueno[0]; z = bueno[1]; ang = camAng = bueno[2]; suelo = bueno[3];
            vel = vl = volante = 0;
            atasco = 0;
            derrapando = false;
            rotular("De vuelta a la calle");
        }
    }

    private void chocar(float fuerza) {
        golpes++;
        golpe = Math.min(1, fuerza / 22);
        esperaGolpe = .5f;
        if (golpe > .3f) pausaGolpe = .05f + .05f * golpe;
        combo = 0;
        derrape = 0;
    }

    private void rotular(String t) {
        rotulo = t;
        rotuloTiempo = 1.6f;
    }

    private float derrape;

    private void marcador(float dt) {
        golpe = Math.max(0, golpe - dt * 2.2f);
        rotuloTiempo = Math.max(0, rotuloTiempo - dt);
        if (derrapando && Math.abs(vl) > 2.5f && Math.abs(vel) > 8) {
            derrape += Math.abs(vl) * Math.abs(vel) * dt * 1.5f;
            combo = 1 + (int) (derrape / 600);
            if (derrape >= 10) rotular("Derrape " + ((int) derrape / 10 * 10) + (combo > 1 ? "  x" + Math.min(5, combo) : ""));
        } else if (derrape > 0) {
            int gana = (int) derrape / 10 * 10 * Math.min(5, Math.max(1, combo));
            if (gana > 0) {
                puntos += gana;
                rotular("Derrape +" + gana);
            }
            derrape = 0;
            combo = 0;
        }
    }

    private float esperaMarcha;

    /** Caja de cambios de seis marchas, para el cuentarrevoluciones y el sonido. */
    private void marchas(float dt) {
        float v = Math.abs(vel) * 3.6f;
        float[] tope = {0, 38, 68, 100, 138, 185, 265};
        int m = marcha;
        esperaMarcha -= dt;
        // al frenar se reduce de golpe hasta la marcha que toca; para subir hay que acelerar y esperar el cambio anterior
        while (m > 1 && v < tope[m - 1] - 9) m--;
        if (m < 6 && v > tope[m] && esperaMarcha <= 0 && !freno && vel > 0) { m++; esperaMarcha = .35f; }
        marcha = m;
        float objetivo = v < 2 ? (gas ? .45f : .12f) : Math.max(.2f, Math.min(1, .34f + .66f * (v - tope[m - 1]) / (tope[m] - tope[m - 1])));
        rpm += (objetivo - rpm) * Math.min(1, dt * 10);
    }

    /** Hay una rampa de túnel justo delante y en la misma dirección. */
    private boolean bocaDelante(float fx, float fz) {
        for (Mundo.Zona zn : mundo.zonas.values())
            for (Mundo.Tunel s : zn.tuneles) {
                float mx = (s.ax + s.bx) / 2, mz = (s.az + s.bz) / 2;
                if (Math.abs(mx - x) > 80 || Math.abs(mz - z) > 80) continue;
                float al = (mx - x) * fx + (mz - z) * fz, lat = Math.abs((mx - x) * fz - (mz - z) * fx);
                if (al < -8 || al > 70 || lat > s.ancho / 2 + 2) continue;
                float l = (float) Math.hypot(s.bx - s.ax, s.bz - s.az);
                if (Math.abs(((s.bx - s.ax) * fx + (s.bz - s.az) * fz) / l) < .85f) continue;
                float hondo = mundo.alt(mx, mz) - (s.ya + s.yb) / 2;
                if (hondo < 5.2f) return true;
            }
        return false;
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

    private void marcar(float fx, float fz) {
        for (int l = 0; l < 2; l++) {
            float lado = l == 0 ? -.75f : .75f, px = x - fx * 1.35f + fz * lado, pz = z - fz * 1.35f - fx * lado;
            float[] antes = rueda[l];
            if (antes != null && Math.hypot(px - antes[0], pz - antes[1]) < .45f) continue;
            if (antes != null && Math.hypot(px - antes[0], pz - antes[1]) < 4) {
                float dx = px - antes[0], dz = pz - antes[1], d = (float) Math.hypot(dx, dz), ox = -dz / d * .12f, oz = dx / d * .12f;
                float y = suelo + .235f;
                float[][] q = {{antes[0] + ox, antes[1] + oz}, {px + ox, pz + oz}, {px - ox, pz - oz}, {antes[0] + ox, antes[1] + oz}, {px - ox, pz - oz}, {antes[0] - ox, antes[1] - oz}};
                int i = (nHuellas % 500) * 6 * Malla.PASO;
                for (float[] v : q) {
                    float[] r = {v[0], y, v[1], 0, 1, 0, .045f, .045f, .05f, 0, 0, Malla.MATE};
                    System.arraycopy(r, 0, huellas, i, Malla.PASO);
                    i += Malla.PASO;
                }
                nHuellas++;
                versionHuellas++;
            }
            rueda[l] = new float[]{px, pz};
        }
    }

    // ---------- carreras ----------
    private void colocarEnSalida(Carrera c) {
        float[][] local = new float[c.ruta.length][];
        for (int i = 0; i < local.length; i++) local[i] = new float[]{mundo.x(c.ruta[i][1]), mundo.z(c.ruta[i][0])};
        c.preparar(local);
        c.colocarParrilla();
        float[] k = c.casilla(c.parrilla), q = c.punto(k[0], k[1]);
        x = q[0]; z = q[1]; ang = camAng = q[2];
        vel = vl = 0; nitro = 1; derrapando = false; enTunel = false;
        suelo = mundo.alt(x, z);
        trafico.coches.clear();
        nHuellas = 0;
        versionHuellas++;
        puesta = c;
        if (partida != null) {
            if (!partida.anfitrion) partida.enviar("LISTO|" + partida.id);
        }
    }

    private void correr(Carrera c, float dt) {
        boolean antes = c.estado >= Carrera.CORRIENDO;
        c.actualizar(dt);
        if (!antes && c.estado == Carrera.CORRIENDO && voz != null) voz.decir("¡Ya!");
        c.miS = c.proyectar(x, z, c.miS);
        if (c.estado == Carrera.CORRIENDO && c.miFin < 0 && c.miS >= c.largo() - 8) {
            c.miFin = c.tiempo;
            c.estado = Carrera.TERMINADA;
            if (voz != null) voz.decir("Meta. Has quedado el " + c.puesto());
        }
        // coches remotos: se acercan suavemente a lo último recibido
        for (Carrera.Corredor o : c.otros) {
            if (!o.ia && o.hayRed) {
                float tx = mundo.x(o.lonRed), tz = mundo.z(o.latRed), k = Math.min(1, dt * 7);
                if (Math.hypot(tx - o.x, tz - o.z) > 40) k = 1;
                o.x += (float) Math.sin(o.angRed) * o.vRed * dt + (tx - o.x) * k;
                o.z += (float) Math.cos(o.angRed) * o.vRed * dt + (tz - o.z) * k;
                o.ang += diferencia(o.angRed, o.ang) * Math.min(1, dt * 10);
                o.v = o.vRed;
                o.s = c.proyectar(o.x, o.z, o.s);
            }
            // choque entre coches: se separan y pierden algo de velocidad
            float dx = x - o.x, dz = z - o.z, d = (float) Math.hypot(dx, dz);
            if (d < 2.3f && d > .01f) {
                if (esperaGolpe <= 0 && Math.abs(vel - o.v) > 4) chocar(Math.abs(vel - o.v));
                float empuje = (2.3f - d) * .6f;
                x += dx / d * empuje;
                z += dz / d * empuje;
                vel *= 1 - Math.min(.3f, dt * 2);
                if (o.ia) o.v *= 1 - Math.min(.3f, dt * 2);
            }
        }
        // atascado contra una pared: vuelve al recorrido
        atascado = gas && Math.abs(vel) < 2 && c.estado == Carrera.CORRIENDO ? atascado + dt : 0;
        if (atascado > 2.5f) {
            float[] q = c.punto(c.miS, 0);
            x = q[0]; z = q[1]; ang = camAng = q[2]; vel = 6; vl = 0; atascado = 0;
        }
        Partida p = partida;
        if (p != null && (envio += dt) > .066f) {
            envio = 0;
            p.enviar(String.format(Locale.US, "POS|%d|%.7f|%.7f|%.3f|%.1f|%d|%.2f", p.id, mundo.lat(z), mundo.lon(x), ang, vel, usandoNitro ? 1 : 0, c.miFin));
        }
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
