package es.javier.viaje;

/** Personalización de un coche. Se guarda y se envía como una cadena de números. */
final class Tuning {
    static final int COLOR = 0, ACABADO = 1, NEON = 2, FALDONES = 3, ALERON = 4, LUNAS = 5, PEGATINA = 6, COLOR_PEGATINA = 7, LLANTAS = 8, NITRO = 9;
    static final String[] TITULOS = {"Color", "Acabado", "Neón", "Faldones", "Alerón", "Cristales", "Pegatinas", "Color de pegatina", "Llantas", "Color del nitro"};
    static final int[] PALETA = {0xc7202c, 0x1c56b0, 0xf4581c, 0xf2c21a, 0x2e9e4f, 0x10b7c4, 0x6a2fb5, 0xd6357f, 0xf2f2ee, 0x9ea3ab, 0x2b2e35, 0x0c0d10, 0x6b3b1f, 0x9bdc28};
    private static final String[] COLORES = {"Rojo", "Azul", "Naranja", "Amarillo", "Verde", "Turquesa", "Morado", "Rosa", "Blanco", "Plata", "Grafito", "Negro", "Bronce", "Lima"};
    static final int[] NEONES = {0, 0x1fa2ff, 0xff2fa8, 0x2dff6a, 0x9b4dff, 0xff2a1a};
    static final int[] LLANTA = {0xc4c8d0, 0x22242a, 0xd9a520, 0xc7202c, 0xf2f2f2};
    static final int[] FUEGO = {0x2f9bff, 0x39ff88, 0xff3fb4, 0xff8a1f};
    static final String[][] OPCIONES = {
            concat("De serie", COLORES),
            {"Brillante", "Metalizado", "Mate", "Cromado"},
            {"Sin neón", "Azul", "Rosa", "Verde", "Morado", "Rojo"},
            {"De serie", "Faldones y difusor"},
            {"Sin alerón", "Labio", "Deportivo", "De competición"},
            {"Claros", "Tintado suave", "Tintado oscuro", "Espejo"},
            {"Ninguna", "Rayas de carreras", "Franja lateral", "Llamas", "Dorsal", "Rayos"},
            concat("Blanco", COLORES),
            {"Plata", "Negras", "Oro", "Rojas", "Blancas"},
            {"Azul", "Verde", "Rosa", "Naranja"}};

    final int[] v = new int[10];

    private static String[] concat(String a, String[] b) {
        String[] r = new String[b.length + 1];
        r[0] = a;
        System.arraycopy(b, 0, r, 1, b.length);
        return r;
    }

    static Tuning leer(String s) {
        Tuning t = new Tuning();
        if (s == null) return t;
        String[] p = s.split(",");
        for (int i = 0; i < t.v.length && i < p.length; i++)
            try { t.v[i] = Math.max(0, Math.min(OPCIONES[i].length - 1, Integer.parseInt(p[i].trim()))); } catch (NumberFormatException ignored) { }
        return t;
    }

    String codigo() {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < v.length; i++) b.append(i > 0 ? "," : "").append(v[i]);
        return b.toString();
    }

    int color(int deSerie) { return v[COLOR] == 0 ? deSerie : PALETA[v[COLOR] - 1]; }

    int colorPegatina() { return v[COLOR_PEGATINA] == 0 ? 0xf4f4f4 : PALETA[v[COLOR_PEGATINA] - 1]; }
}
