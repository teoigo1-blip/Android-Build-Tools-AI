package es.javier.viaje;

import java.util.*;

/** Coches que circulan por las calles cercanas, respetando semáforos. */
final class Trafico {
    static final class Otro { Mundo.Calle c; float s, v, x, z, y, ang; int tipo; boolean atras, pasado, frena; }

    final List<Otro> coches = new ArrayList<>();
    private final Random azar = new Random(7);
    private int generacion = -1, caduca;
    private final List<Mundo.Calle> cerca = new ArrayList<>();

    void actualizar(Juego j, float dt, double t) {
        if (generacion != j.mundo.generacion) {
            coches.clear();
            cerca.clear();
            generacion = j.mundo.generacion;
        }
        // la lista de calles se rehace dos veces por segundo, no en cada cuadro
        if (--caduca <= 0 || cerca.isEmpty()) {
            caduca = 25;
            cerca.clear();
            for (Mundo.Zona z : j.mundo.zonas.values())
                for (Mundo.Calle c : z.calles)
                    if (c.coche && !c.tunel && c.ancho >= 5.5f && Math.abs(c.ax - j.x) < 260 && Math.abs(c.az - j.z) < 260) cerca.add(c);
        }
        if (cerca.isEmpty()) return;
        coches.removeIf(o -> Math.hypot(o.x - j.x, o.z - j.z) > 300);
        for (int k = 0; k < 3 && coches.size() < 14; k++) {
            Otro o = new Otro();
            o.c = cerca.get(azar.nextInt(cerca.size()));
            o.tipo = 1 + azar.nextInt(8);
            o.atras = o.c.sentido == 0 && azar.nextBoolean();
            o.s = azar.nextFloat() * largo(o.c);
            situar(j, o);
            // nunca aparecen cerca del jugador, ni delante de sus narices
            float dx = o.x - j.x, dz = o.z - j.z, d = (float) Math.hypot(dx, dz);
            boolean aLaVista = dx * Math.sin(j.ang) + dz * Math.cos(j.ang) > 0;
            if (d > (aLaVista ? 90 : 45)) coches.add(o);
        }
        for (Iterator<Otro> it = coches.iterator(); it.hasNext(); ) {
            Otro o = it.next();
            float fx = (float) Math.sin(o.ang), fz = (float) Math.cos(o.ang);
            float meta = Math.min(o.c.limite, 50) / 3.6f * .8f;
            float alJugador = delante(o, fx, fz, j.x, j.z);
            // guardan mucha más distancia con el jugador que entre ellos
            if (alJugador < 25) meta = Math.min(meta, Math.max(0, (alJugador - 14) * .5f));
            float hueco = alJugador;
            for (Otro q : coches) if (q != o) hueco = Math.min(hueco, delante(o, fx, fz, q.x, q.z));
            for (Mundo.Zona z : j.mundo.zonas.values())
                for (Mundo.Semaforo s : z.semaforos) {
                    if (Math.abs(fx * s.dx + fz * s.dz) < .75f || Juego.fase(s.grupo, t) == 2) continue;
                    float h = delante(o, fx, fz, s.x, s.z);
                    if (h > 4) hueco = Math.min(hueco, h);
                }
            if (hueco < 30) meta = Math.min(meta, Math.max(0, (hueco - 6) * .5f));
            o.frena = meta < o.v - .4f || o.v < .4f;
            o.v += Math.max(-14 * dt, Math.min(4 * dt, meta - o.v));
            o.s += o.v * dt;
            if (o.s > largo(o.c) && !seguir(o, cerca)) { it.remove(); continue; }
            situar(j, o);
        }
    }

    private static float delante(Otro o, float fx, float fz, float x, float z) {
        float al = (x - o.x) * fx + (z - o.z) * fz, lat = Math.abs((x - o.x) * fz - (z - o.z) * fx);
        return al > 0 && al < 40 && lat < 2.2f ? al : 1e9f;
    }

    private static float largo(Mundo.Calle c) { return (float) Math.hypot(c.bx - c.ax, c.bz - c.az); }

    private void situar(Juego j, Otro o) {
        float l = largo(o.c), dx = (o.c.bx - o.c.ax) / l, dz = (o.c.bz - o.c.az) / l;
        float s = o.atras ? l - o.s : o.s;
        if (o.atras) { dx = -dx; dz = -dz; }
        float lado = o.c.ancho / 4;
        // carril derecho
        o.x = o.c.ax + (o.c.bx - o.c.ax) / l * s - dz * lado;
        o.z = o.c.az + (o.c.bz - o.c.az) / l * s + dx * lado;
        o.y = (o.c.puente ? o.c.ya + (o.c.yb - o.c.ya) * s / l : j.mundo.alt(o.x, o.z)) + .1f;
        o.ang = (float) Math.atan2(dx, dz);
    }

    private boolean seguir(Otro o, List<Mundo.Calle> cerca) {
        float ex = o.atras ? o.c.ax : o.c.bx, ez = o.atras ? o.c.az : o.c.bz;
        float fx = (float) Math.sin(o.ang), fz = (float) Math.cos(o.ang);
        List<Mundo.Calle> sig = new ArrayList<>();
        List<Boolean> rev = new ArrayList<>();
        for (Mundo.Calle c : cerca) {
            if (c == o.c) continue;
            float l = largo(c), dx = (c.bx - c.ax) / l, dz = (c.bz - c.az) / l;
            if (Math.hypot(c.ax - ex, c.az - ez) < 2 && dx * fx + dz * fz > -.3f) { sig.add(c); rev.add(false); }
            else if (c.sentido == 0 && Math.hypot(c.bx - ex, c.bz - ez) < 2 && dx * fx + dz * fz < .3f) { sig.add(c); rev.add(true); }
        }
        if (sig.isEmpty()) return false;
        int i = azar.nextInt(sig.size());
        o.c = sig.get(i);
        o.atras = rev.get(i);
        o.s = 0;
        return true;
    }
}
