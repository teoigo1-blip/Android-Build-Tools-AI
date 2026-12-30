package es.javier.viaje;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.opengl.GLSurfaceView;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.view.Gravity;
import android.net.wifi.WifiManager;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.app.Dialog;
import android.content.Intent;
import android.net.Uri;
import android.database.Cursor;
import android.provider.OpenableColumns;
import java.io.*;
import java.net.URLEncoder;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public class MainActivity extends Activity {
    private static final String[] CIUDADES = {"Málaga", "Madrid", "Barcelona", "Valencia", "Sevilla", "Granada", "Córdoba",
            "Cádiz", "Zaragoza", "Murcia", "Alicante", "Bilbao", "Santander", "San Sebastián", "Oviedo", "A Coruña",
            "Santiago", "Vigo", "León", "Salamanca", "Valladolid", "Toledo", "Badajoz", "Palma", "Las Palmas",
            "Santa Cruz de Tenerife", "Lisboa", "Oporto", "Coimbra", "Faro"};
    private static final double[][] COORD = {{36.7196, -4.42}, {40.4169, -3.7035}, {41.387, 2.17}, {39.4699, -.3763},
            {37.3886, -5.9953}, {37.1761, -3.5976}, {37.885, -4.7794}, {36.5298, -6.292}, {41.6521, -.8809}, {37.9861, -1.13},
            {38.3453, -.4831}, {43.263, -2.935}, {43.4623, -3.81}, {43.32, -1.984}, {43.362, -5.849}, {43.3682, -8.4097},
            {42.8766, -8.546}, {42.2376, -8.7247}, {42.5987, -5.5671}, {40.965, -5.664}, {41.652, -4.7286}, {39.859, -4.0226},
            {38.8786, -6.9703}, {39.5712, 2.6466}, {28.1235, -15.4363}, {28.4682, -16.2546}, {38.7139, -9.1394},
            {41.1496, -8.6109}, {40.2111, -8.4291}, {37.0194, -7.9304}};

    private final Juego juego = new Juego();
    private Dibujo dibujo;
    private Panel panel;
    private GLSurfaceView gl;
    private TextToSpeech tts;
    private SharedPreferences ajustes;
    private boolean voz = true, sonido = true;
    private final Motor motor = new Motor(juego);

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Red.carpeta = new File(getFilesDir(), "mapas");
        Red.carpeta.mkdirs();
        ajustes = getSharedPreferences("viaje", MODE_PRIVATE);
        juego.limitar = ajustes.getBoolean("limitar", true);
        juego.semaforos = ajustes.getBoolean("semaforos", true);
        juego.inclinar = ajustes.getBoolean("inclinar", false);
        juego.ayuda = ajustes.getBoolean("ayuda", true);
        voz = ajustes.getBoolean("voz", true);
        juego.mundo.viajar(ajustes.getFloat("lat", 36.7196f), ajustes.getFloat("lon", -4.42f));
        tts = new TextToSpeech(this, s -> { if (s == TextToSpeech.SUCCESS) tts.setLanguage(new Locale("es", "ES")); });
        juego.voz = t -> { if (voz) tts.speak(t, TextToSpeech.QUEUE_FLUSH, null, "gps"); };

        dibujo = new Dibujo(juego);
        dibujo.coche = ajustes.getInt("coche", 7);
        dibujo.tuning = ajustes.getString("tuning" + dibujo.coche, "");
        dibujo.sombras = ajustes.getBoolean("sombras", true);
        dibujo.mojado = ajustes.getBoolean("mojado", true);
        dibujo.lluvia = ajustes.getBoolean("lluvia", false);
        dibujo.hora = ajustes.getInt("hora", 1);
        dibujo.giroModelo = ajustes.getInt("giro", 0);
        juego.conTrafico = ajustes.getBoolean("trafico", true);
        sonido = ajustes.getBoolean("sonido", true);
        motor.musica = ajustes.getBoolean("musica", true);
        dibujo.calidad = ajustes.getInt("calidad", 2);
        dibujo.automatica = ajustes.getBoolean("automatica", true) && !getIntent().getBooleanExtra("prueba", false);
        if (android.os.Build.VERSION.SDK_INT >= 28)
        {
            WindowManager.LayoutParams atributos = getWindow().getAttributes();
            atributos.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(atributos);
        }
        gl = new GLSurfaceView(this);
        gl.setEGLContextClientVersion(3);
        gl.setEGLConfigChooser(8, 8, 8, 0, 24, 0);
        gl.setPreserveEGLContextOnPause(true);
        gl.setRenderer(dibujo);
        panel = new Panel(this, juego, dibujo, this::menu);
        panel.mostrarFps = ajustes.getBoolean("fps", true);
        FrameLayout f = new FrameLayout(this);
        f.addView(gl);
        f.addView(panel);
        setContentView(f);
        panel.mapa = this::mapa;
        panel.salirCarrera = this::salirCarrera;
        cargarModelo(false);
        if (getIntent().getBooleanExtra("prueba", false)) probar(getIntent());
    }

    /** Opciones que usa la prueba automática en el emulador. */
    private void probar(Intent i) {
        if (i.hasExtra("hora")) dibujo.hora = i.getIntExtra("hora", 1);
        dibujo.lluvia = i.getBooleanExtra("lluvia", false);
        juego.pruebaTunel = i.getBooleanExtra("tunel", false);
        if (i.getBooleanExtra("mapa", false)) panel.postDelayed(this::mapa, 3000);
        if (i.getBooleanExtra("realista", false)) panel.postDelayed(this::realista, 8000);
        dibujo.coche = i.getIntExtra("coche", 7);
        juego.mira = i.getFloatExtra("mira", 0);
        juego.mundo.viajar(i.getFloatExtra("lat", 36.7196f), i.getFloatExtra("lon", -4.42f));
        dibujo.tuning = i.hasExtra("tuning") ? i.getStringExtra("tuning") : "";
        if (i.getBooleanExtra("carrera", false)) panel.postDelayed(this::carreraDePrueba, 45000);
        if (i.getBooleanExtra("garaje", false)) panel.postDelayed(this::garaje, 20000);
        if (i.getBooleanExtra("nitro", false)) juego.botonNitro = juego.gas = true;
    }

    /** Carrera por la calle en la que está el coche, para la prueba automática. */
    private void carreraDePrueba() {
        double[][] r = new double[8][];
        for (int i = 0; i < r.length; i++) {
            float d = i * 40;
            r[i] = new double[]{juego.mundo.lat(juego.z + (float) Math.cos(juego.ang) * d), juego.mundo.lon(juego.x + (float) Math.sin(juego.ang) * d)};
        }
        Carrera c = new Carrera(r);
        c.crearRivales(5, 1, dibujo.coche);
        c.parrilla = 5;
        empezar(c);
    }

    private static byte[] leer(InputStream in) throws IOException {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        byte[] t = new byte[16384];
        for (int n; (n = in.read(t)) > 0; ) {
            o.write(t, 0, n);
            if (o.size() > 40_000_000) throw new IOException("Archivo demasiado grande");
        }
        return o.toByteArray();
    }

    // ---------- coches importados ----------
    private void cargarModelo(boolean avisar) {
        final File glb = new File(getFilesDir(), "coche.glb"), png = new File(getFilesDir(), "coche.png");
        if (!glb.exists()) { if (dibujo.coche < 0) dibujo.coche = 0; return; }
        new Thread(() -> {
            try (InputStream a = new FileInputStream(glb)) {
                byte[] t = null;
                if (png.exists()) try (InputStream b = new FileInputStream(png)) { t = leer(b); }
                dibujo.importado = Modelo.leer(leer(a), t);
                if (avisar) {
                    dibujo.coche = -1;
                    ajustes.edit().putInt("coche", -1).apply();
                    runOnUiThread(() -> Toast.makeText(this, "Coche importado. Si mira hacia otro lado, usa «Girar coche».", Toast.LENGTH_LONG).show());
                }
            } catch (Exception e) {
                if (dibujo.coche < 0) dibujo.coche = 0;
                runOnUiThread(() -> Toast.makeText(this, "No se pudo leer el modelo: " + e.getMessage(), Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private void importar() {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        Toast.makeText(this, "Elige el .glb (y su colormap.png si lo tiene)", Toast.LENGTH_LONG).show();
        startActivityForResult(i, 1);
    }

    @Override
    protected void onActivityResult(int peticion, int resultado, Intent datos) {
        if (peticion != 1 || resultado != RESULT_OK || datos == null) return;
        java.util.List<Uri> us = new java.util.ArrayList<>();
        if (datos.getClipData() != null)
            for (int i = 0; i < datos.getClipData().getItemCount(); i++) us.add(datos.getClipData().getItemAt(i).getUri());
        else if (datos.getData() != null) us.add(datos.getData());
        boolean hayGlb = false, hayPng = false;
        for (Uri u : us) {
            String n = "";
            try (Cursor c = getContentResolver().query(u, null, null, null, null)) {
                if (c != null && c.moveToFirst()) n = c.getString(c.getColumnIndexOrThrow(OpenableColumns.DISPLAY_NAME)).toLowerCase();
            }
            String destino = n.endsWith(".glb") ? "coche.glb" : n.endsWith(".png") ? "coche.png" : null;
            if (destino == null) continue;
            try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(new File(getFilesDir(), destino))) {
                o.write(leer(in));
                if (destino.endsWith("glb")) hayGlb = true; else hayPng = true;
            } catch (IOException e) {
                Toast.makeText(this, "No se pudo copiar " + n, Toast.LENGTH_LONG).show();
            }
        }
        if (hayGlb && !hayPng) new File(getFilesDir(), "coche.png").delete();
        if (hayGlb || hayPng) cargarModelo(true);
        else Toast.makeText(this, "No has elegido ningún .glb", Toast.LENGTH_LONG).show();
    }

    // ---------- mapa y modo realista ----------
    private void mapa() {
        Dialog dl = new Dialog(this, android.R.style.Theme_Material_Light_NoActionBar_Fullscreen);
        dl.setContentView(new Mapa(this, juego.mundo.lat(juego.z), juego.mundo.lon(juego.x), (la, lo, guiar) -> {
            dl.dismiss();
            if (guiar) juego.ir(la, lo); else viajar(la, lo);
        }, dl::dismiss));
        dl.show();
    }

    private void realista() {
        float[] c = dibujo.coche < 0 && dibujo.importado != null ? dibujo.importado : Coches.crear(Math.max(0, dibujo.coche));
        try {
            RealistaActivity.cocheGlb = c.length < 3_000_000 ? Modelo.escribir(c) : Modelo.escribir(Coches.crear(0));
        } catch (Exception e) {
            RealistaActivity.cocheGlb = null;
        }
        startActivity(new Intent(this, RealistaActivity.class).putExtra("lat", juego.mundo.lat(juego.z))
                .putExtra("lon", juego.mundo.lon(juego.x)).putExtra("rumbo", Math.PI - juego.ang));
    }

    private void menu() {
        java.util.List<String> o = new java.util.ArrayList<>();
        java.util.List<Runnable> r = new java.util.ArrayList<>();
        if (juego.carrera != null) { o.add("Abandonar la carrera"); r.add(this::salirCarrera); }
        if (juego.partida != null) { o.add("Salir del multijugador"); r.add(this::salirPartida); }
        else { o.add("📶 Multijugador wifi"); r.add(this::multijugador); }
        o.add("🏁 Carrera contra la IA"); r.add(this::carreraIA);
        o.add("🔧 Garaje: tunear el coche"); r.add(this::garaje);
        o.add("Elegir coche"); r.add(this::elegirCoche);
        o.add("Viajar a una ciudad"); r.add(() -> lista("Viajar a", CIUDADES, n -> viajar(COORD[n][0], COORD[n][1])));
        o.add("Buscar pueblo o monumento"); r.add(() -> buscar(false));
        o.add("Guiarme a un destino (GPS)"); r.add(() -> buscar(true));
        o.add("Marcar destino en el mapa"); r.add(this::mapa);
        o.add("Quitar ruta"); r.add(juego::quitarRuta);
        o.add("Descargar ciudad (sin conexión)"); r.add(() -> lista("Descargar alrededor", new String[]{"Barrio (1,6 km de radio)", "Ciudad (3 km de radio)", "Ciudad grande (4 km de radio)"},
                n -> juego.mundo.descargar(juego.x, juego.z, new int[]{4, 7, 10}[n])));
        o.add("Hora del día"); r.add(() -> lista("Hora del día", new String[]{"Día", "Atardecer", "Noche"},
                n -> { dibujo.hora = n; ajustes.edit().putInt("hora", n).apply(); }));
        o.add("Calidad gráfica"); r.add(() -> lista("Calidad gráfica", new String[]{"Baja (más fluido)", "Media", "Alta"},
                n -> { dibujo.calidad = n; ajustes.edit().putInt("calidad", n).apply(); }));
        o.add("Ajustes"); r.add(this::opciones);
        o.add("Importar coche 3D (.glb)"); r.add(this::importar);
        o.add("Girar coche importado"); r.add(() -> {
            dibujo.giroModelo = (dibujo.giroModelo + 1) % 4;
            ajustes.edit().putInt("giro", dibujo.giroModelo).apply();
        });
        o.add("Modo realista 3D (clave Cesium)"); r.add(this::realista);
        lista("Viaje por la Península", o.toArray(new String[0]), n -> r.get(n).run());
    }

    // ---------- coche y garaje ----------
    private String tuningDe(int coche) { return ajustes.getString("tuning" + coche, ""); }

    private void ponerCoche(int n) {
        dibujo.coche = n;
        dibujo.tuning = tuningDe(n);
        ajustes.edit().putInt("coche", n).apply();
    }

    private void elegirCoche() {
        String[] n = java.util.Arrays.copyOf(Coches.NOMBRES, Coches.TOTAL + (dibujo.importado != null ? 1 : 0));
        if (dibujo.importado != null) n[n.length - 1] = "Mi coche importado";
        lista("Coche", n, i -> ponerCoche(i < Coches.TOTAL ? i : -1));
    }

    /** Panel arriba con el coche a la vista para ir probando cambios. */
    private void garaje() {
        if (dibujo.coche < 0) ponerCoche(0);
        final Dialog dl = new Dialog(this, android.R.style.Theme_Material_Dialog);
        final LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        final Button[] bs = new Button[Tuning.TITULOS.length];
        final Button coche = new Button(this);
        final Runnable pintar = () -> {
            Tuning t = Tuning.leer(dibujo.tuning);
            coche.setText("Coche: " + Coches.NOMBRES[dibujo.coche] + "  ▶");
            for (int i = 0; i < bs.length; i++) bs[i].setText(Tuning.TITULOS[i] + ": " + Tuning.OPCIONES[i][t.v[i]] + "  ▶");
        };
        coche.setOnClickListener(v -> { ponerCoche((dibujo.coche + 1) % Coches.TOTAL); pintar.run(); });
        l.addView(coche);
        for (int i = 0; i < bs.length; i++) {
            final int k = i;
            bs[i] = new Button(this);
            bs[i].setOnClickListener(v -> {
                Tuning t = Tuning.leer(dibujo.tuning);
                t.v[k] = (t.v[k] + 1) % Tuning.OPCIONES[k].length;
                dibujo.tuning = t.codigo();
                ajustes.edit().putString("tuning" + dibujo.coche, dibujo.tuning).apply();
                pintar.run();
            });
            l.addView(bs[i]);
        }
        Button listo = new Button(this);
        listo.setText("✔ Listo");
        listo.setOnClickListener(v -> dl.dismiss());
        l.addView(listo);
        pintar.run();
        ScrollView sv = new ScrollView(this);
        sv.addView(l);
        dl.setContentView(sv);
        juego.mira = 2.3f;
        juego.mirando = true;
        dl.setOnDismissListener(x -> { juego.mirando = false; juego.mira = 0; });
        android.view.Window w = dl.getWindow();
        w.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        w.setGravity(Gravity.TOP);
        dl.show();
        w.setLayout(-1, getResources().getDisplayMetrics().heightPixels * 42 / 100);
    }

    // ---------- carreras ----------
    private void carreraIA() {
        if (juego.partida != null) salirPartida();
        lista("Rivales", new String[]{"1 rival", "3 rivales", "5 rivales", "7 rivales"}, n ->
                lista("Dificultad", new String[]{"Fácil", "Normal", "Difícil"}, dif -> elegirRecorrido(pts -> {
                    Carrera c = new Carrera(pts);
                    c.crearRivales(n * 2 + 1, dif, Math.max(0, dibujo.coche));
                    c.parrilla = n * 2 + 1;
                    empezar(c);
                })));
    }

    private interface ConRuta { void en(double[][] ruta); }

    private void elegirRecorrido(ConRuta hecho) {
        Toast.makeText(this, "Sales desde donde estás. Toca las calles por donde quieres correr.", Toast.LENGTH_LONG).show();
        Dialog dl = new Dialog(this, android.R.style.Theme_Material_Light_NoActionBar_Fullscreen);
        dl.setContentView(new Mapa(this, juego.mundo.lat(juego.z), juego.mundo.lon(juego.x), (java.util.List<double[]> puntos) -> {
            dl.dismiss();
            calcular(puntos, hecho);
        }, dl::dismiss));
        dl.show();
    }

    private void calcular(java.util.List<double[]> puntos, ConRuta hecho) {
        Toast.makeText(this, "Preparando el recorrido…", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            double[][] ruta = null;
            try {
                StringBuilder u = new StringBuilder("https://router.project-osrm.org/route/v1/driving/");
                for (int i = 0; i < puntos.size(); i++)
                    u.append(i > 0 ? ";" : "").append(String.format(Locale.US, "%f,%f", puntos.get(i)[1], puntos.get(i)[0]));
                byte[] b = Red.pedir(u + "?overview=full&geometries=geojson", null);
                JSONArray c = new JSONObject(new String(b, "UTF-8")).getJSONArray("routes").getJSONObject(0).getJSONObject("geometry").getJSONArray("coordinates");
                ruta = new double[c.length()][];
                for (int i = 0; i < ruta.length; i++) ruta[i] = new double[]{c.getJSONArray(i).getDouble(1), c.getJSONArray(i).getDouble(0)};
            } catch (Exception e) {
                ruta = sinConexion(puntos);
            }
            final double[][] r = ruta;
            runOnUiThread(() -> {
                if (r == null || r.length < 2) Toast.makeText(this, "No se pudo trazar el recorrido. Sin conexión solo vale lo que está cargado a tu alrededor.", Toast.LENGTH_LONG).show();
                else hecho.en(r);
            });
        }).start();
    }

    private double[][] sinConexion(java.util.List<double[]> puntos) {
        java.util.List<float[]> calles = new java.util.ArrayList<>();
        try {
            for (Mundo.Zona z : juego.mundo.zonas.values())
                for (Mundo.Calle c : z.calles) if (c.coche && !c.tunel) calles.add(new float[]{c.ax, c.az, c.bx, c.bz});
        } catch (java.util.ConcurrentModificationException e) {
            return null;
        }
        java.util.List<double[]> r = new java.util.ArrayList<>();
        for (int i = 0; i + 1 < puntos.size(); i++) {
            java.util.List<float[]> t = Rutas.camino(calles, juego.mundo.x(puntos.get(i)[1]), juego.mundo.z(puntos.get(i)[0]),
                    juego.mundo.x(puntos.get(i + 1)[1]), juego.mundo.z(puntos.get(i + 1)[0]));
            if (t == null) return null;
            for (float[] q : t) r.add(new double[]{juego.mundo.lat(q[1]), juego.mundo.lon(q[0])});
        }
        return r.toArray(new double[0][]);
    }

    private void empezar(Carrera c) {
        juego.quitarRuta();
        // el mapa se centra en la salida (lo ya descargado carga al momento)
        juego.mundo.viajar(c.ruta[0][0], c.ruta[0][1]);
        juego.carrera = c;
        juego.ruta = c.ruta;
    }

    private void salirCarrera() {
        juego.carrera = null;
        juego.quitarRuta();
        if (juego.partida != null && !juego.partida.anfitrion) Toast.makeText(this, "Espera a que el anfitrión prepare otra carrera", Toast.LENGTH_LONG).show();
    }

    // ---------- multijugador por wifi ----------
    /** Jugadores conocidos: número -> {nombre, coche, tuning}. */
    private final java.util.Map<Integer, String[]> jugadores = new java.util.TreeMap<>();
    private final java.util.Set<Integer> listos = new java.util.HashSet<>();
    private AlertDialog sala;
    private WifiManager.MulticastLock cerrojo;

    private String miNombre() { return Partida.limpiar(android.os.Build.MODEL).replace("#", "").replace("/", " "); }

    private void multijugador() {
        lista("Multijugador en la misma wifi", new String[]{"Crear partida (anfitrión)", "Unirme a una partida"}, n -> {
            if (n == 0) anfitrion(); else invitado();
        });
    }

    private final Partida.Oyente oyente = new Partida.Oyente() {
        @Override public void mensaje(String[] f) { runOnUiThread(() -> recibido(f)); }
        @Override public void cerrada(String motivo) {
            runOnUiThread(() -> {
                Toast.makeText(MainActivity.this, motivo, Toast.LENGTH_LONG).show();
                salirPartida();
            });
        }
    };

    private void escuchaWifi(boolean on) {
        if (cerrojo == null) {
            cerrojo = ((WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).createMulticastLock("viaje");
            cerrojo.setReferenceCounted(false);
        }
        if (on) cerrojo.acquire(); else cerrojo.release();
    }

    private void anfitrion() {
        try {
            juego.partida = Partida.crear(miNombre(), oyente);
        } catch (IOException e) {
            Toast.makeText(this, "No se pudo crear la partida: " + e.getMessage(), Toast.LENGTH_LONG).show();
            return;
        }
        jugadores.clear();
        abrirSala();
    }

    private void abrirSala() {
        sala = new AlertDialog.Builder(this).setTitle("Tu partida").setMessage(textoSala())
                .setPositiveButton("Elegir recorrido", (d, w) -> elegirRecorrido(this::lanzar))
                .setNegativeButton("Cerrar partida", (d, w) -> salirPartida()).setCancelable(false).show();
    }

    private String textoSala() {
        StringBuilder b = new StringBuilder("Tu dirección: " + Partida.direcciones() + "\n\nJugadores:\n• " + miNombre() + " (tú)");
        for (String[] j : jugadores.values()) b.append("\n• ").append(j[0]);
        if (jugadores.isEmpty()) b.append("\n\nEsperando a que se unan…");
        return b.toString();
    }

    private void invitado() {
        escuchaWifi(true);
        Toast.makeText(this, "Buscando partidas…", Toast.LENGTH_SHORT).show();
        new Thread(() -> {
            java.util.Map<String, String> h = Partida.buscar(3000);
            runOnUiThread(() -> {
                escuchaWifi(false);
                String[] ips = h.keySet().toArray(new String[0]), o = new String[ips.length + 1];
                for (int i = 0; i < ips.length; i++) o[i] = h.get(ips[i]) + " (" + ips[i] + ")";
                o[ips.length] = "Escribir la dirección a mano";
                lista("Partidas encontradas", o, n -> {
                    if (n < ips.length) unirse(ips[n]);
                    else {
                        EditText e = new EditText(this);
                        e.setSingleLine();
                        e.setHint("192.168.1.20");
                        new AlertDialog.Builder(this).setTitle("Dirección del anfitrión").setView(e)
                                .setPositiveButton("Unirme", (d, w) -> unirse(e.getText().toString().trim())).show();
                    }
                });
            });
        }).start();
    }

    private void unirse(String ip) {
        jugadores.clear();
        new Thread(() -> {
            try {
                Partida p = Partida.unirse(ip, oyente);
                runOnUiThread(() -> {
                    juego.partida = p;
                    Toast.makeText(this, "Conectado. El anfitrión elige el recorrido.", Toast.LENGTH_LONG).show();
                });
            } catch (IOException e) {
                runOnUiThread(() -> Toast.makeText(this, "No se pudo conectar con " + ip, Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    private String miFicha() { return miNombre() + "|" + Math.max(0, dibujo.coche) + "|" + (dibujo.tuning.isEmpty() ? new Tuning().codigo() : dibujo.tuning); }

    private void lanzar(double[][] ruta) {
        Partida p = juego.partida;
        if (p == null) return;
        // recorrido aligerado: puntos cada 8 m como mínimo
        StringBuilder r = new StringBuilder();
        java.util.List<double[]> pts = new java.util.ArrayList<>();
        double[] u = null;
        for (int i = 0; i < ruta.length; i++) {
            double[] q = ruta[i];
            if (u != null && i < ruta.length - 1 && Math.hypot(q[0] - u[0], q[1] - u[1]) < .00008) continue;
            u = q;
            pts.add(q);
            r.append(String.format(Locale.US, "%.6f,%.6f;", q[0], q[1]));
        }
        if (r.length() > 55000) { Toast.makeText(this, "Recorrido demasiado largo", Toast.LENGTH_LONG).show(); return; }
        StringBuilder lista = new StringBuilder("0/" + miFicha().replace("|", "/"));
        for (java.util.Map.Entry<Integer, String[]> j : jugadores.entrySet())
            lista.append('#').append(j.getKey()).append('/').append(j.getValue()[0]).append('/').append(j.getValue()[1]).append('/').append(j.getValue()[2]);
        p.enviar("CARRERA|0|" + r + "|" + lista);
        listos.clear();
        empezar(enLinea(pts.toArray(new double[0][]), lista.toString(), 0));
        final Carrera c = juego.carrera;
        // si alguien tarda demasiado en cargar, se sale igualmente
        panel.postDelayed(() -> darSalida(c), 40000);
    }

    private Carrera enLinea(double[][] ruta, String lista, int yo) {
        Carrera c = new Carrera(ruta);
        c.enLinea = true;
        int puesto = 0;
        for (String linea : lista.split("#")) {
            String[] j = linea.split("/");
            if (j.length < 4) continue;
            int id = Integer.parseInt(j[0]);
            if (id == yo) c.parrilla = puesto;
            else {
                Carrera.Corredor o = new Carrera.Corredor();
                o.id = id;
                o.nombre = j[1];
                o.coche = Integer.parseInt(j[2]);
                o.tuning = j[3];
                c.otros.add(o);
            }
            puesto++;
        }
        return c;
    }

    private void darSalida(Carrera c) {
        Partida p = juego.partida;
        if (p == null || c == null || juego.carrera != c || c.salida) return;
        p.enviar("YA|0");
        c.salida = true;
    }

    private void recibido(String[] f) {
        Partida p = juego.partida;
        if (p == null && !f[0].equals("ID")) return;
        try {
            Carrera c = juego.carrera;
            switch (f[0]) {
                case "ID":
                    // puede llegar antes de que juego.partida esté puesta
                    panel.postDelayed(() -> { if (juego.partida != null) juego.partida.enviar("HOLA|" + juego.partida.id + "|" + miFicha()); }, 300);
                    break;
                case "HOLA":
                    jugadores.put(Integer.parseInt(f[1]), new String[]{f[2].replace("#", "").replace("/", " "), f[3], f[4]});
                    if (sala != null && sala.isShowing()) sala.setMessage(textoSala());
                    break;
                case "FUERA": {
                    int id = Integer.parseInt(f[1]);
                    jugadores.remove(id);
                    if (c != null) {
                        java.util.List<Carrera.Corredor> quedan = new java.util.ArrayList<>(c.otros);
                        for (Carrera.Corredor o : quedan) if (o.id == id) o.v = o.vRed = 0;
                    }
                    if (sala != null && sala.isShowing()) sala.setMessage(textoSala());
                    break;
                }
                case "CARRERA": {
                    if (p.anfitrion) break;
                    String[] q = f[2].split(";");
                    double[][] r = new double[q.length][];
                    for (int i = 0; i < q.length; i++) {
                        String[] a = q[i].split(",");
                        r[i] = new double[]{Double.parseDouble(a[0]), Double.parseDouble(a[1])};
                    }
                    if (r.length > 1) empezar(enLinea(r, f[3], p.id));
                    break;
                }
                case "LISTO":
                    if (p.anfitrion && c != null) {
                        listos.add(Integer.parseInt(f[1]));
                        if (listos.size() >= c.otros.size() && juego.listo) darSalida(c);
                        else if (listos.size() >= c.otros.size()) panel.postDelayed(() -> darSalida(c), 6000);
                    }
                    break;
                case "YA":
                    if (!p.anfitrion && c != null) c.salida = true;
                    break;
                case "POS":
                    if (c != null) for (Carrera.Corredor o : c.otros) if (o.id == Integer.parseInt(f[1])) {
                        o.latRed = Double.parseDouble(f[2]);
                        o.lonRed = Double.parseDouble(f[3]);
                        o.angRed = Float.parseFloat(f[4]);
                        o.vRed = Float.parseFloat(f[5]);
                        o.nitro = f[6].equals("1");
                        o.fin = Float.parseFloat(f[7]);
                        o.hayRed = true;
                    }
                    break;
                default:
            }
        } catch (NumberFormatException | ArrayIndexOutOfBoundsException e) {
            android.util.Log.w("Viaje", "Mensaje no válido: " + e);
        }
    }

    private void salirPartida() {
        Partida p = juego.partida;
        juego.partida = null;
        if (p != null) p.cerrar(null);
        if (juego.carrera != null && juego.carrera.enLinea) salirCarrera();
        if (sala != null) sala.dismiss();
        jugadores.clear();
    }

    private interface Elegir { void en(int n); }

    private void lista(String titulo, String[] o, Elegir e) {
        new AlertDialog.Builder(this).setTitle(titulo).setItems(o, (d, i) -> e.en(i)).show();
    }

    private void viajar(double lat, double lon) {
        juego.quitarRuta();
        juego.mundo.viajar(lat, lon);
        ajustes.edit().putFloat("lat", (float) lat).putFloat("lon", (float) lon).apply();
    }

    private void buscar(boolean guiar) {
        EditText e = new EditText(this);
        e.setSingleLine();
        e.setHint("Ej.: Alcazaba de Málaga");
        new AlertDialog.Builder(this).setTitle(guiar ? "¿A dónde vamos?" : "Buscar").setView(e)
                .setNegativeButton("Cancelar", null).setPositiveButton("Ir", (d, w) -> {
            final String q = e.getText().toString().trim();
            if (q.isEmpty()) return;
            new Thread(() -> {
                try {
                    byte[] b = Red.pedir("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=es,pt&q="
                            + URLEncoder.encode(q, "UTF-8"), null);
                    JSONObject r = new JSONArray(new String(b, "UTF-8")).getJSONObject(0);
                    double la = r.getDouble("lat"), lo = r.getDouble("lon");
                    runOnUiThread(() -> { if (guiar) juego.ir(la, lo); else viajar(la, lo); });
                } catch (Exception x) {
                    runOnUiThread(() -> Toast.makeText(this, "No encontrado o sin conexión", Toast.LENGTH_LONG).show());
                }
            }).start();
        }).show();
    }

    private void opciones() {
        String[] n = {"Limitar a la velocidad de la vía", "Frenar en semáforos en rojo", "Voz del GPS", "Sombras", "Mostrar fps",
                "Asfalto mojado", "Lluvia", "Tráfico", "Sonido del motor", "Resolución automática", "Girar inclinando el móvil", "Ayuda para ir recto", "Música en las carreras"};
        boolean[] v = {juego.limitar, juego.semaforos, voz, dibujo.sombras, panel.mostrarFps, dibujo.mojado, dibujo.lluvia,
                juego.conTrafico, sonido, dibujo.automatica, juego.inclinar, juego.ayuda, motor.musica};
        String[] k = {"limitar", "semaforos", "voz", "sombras", "fps", "mojado", "lluvia", "trafico", "sonido", "automatica", "inclinar", "ayuda", "musica"};
        new AlertDialog.Builder(this).setTitle("Ajustes").setMultiChoiceItems(n, v, (d, i, on) -> {
            switch (i) {
                case 0: juego.limitar = on; break;
                case 1: juego.semaforos = on; break;
                case 2: voz = on; break;
                case 3: dibujo.sombras = on; break;
                case 4: panel.mostrarFps = on; break;
                case 5: dibujo.mojado = on; break;
                case 6: dibujo.lluvia = on; break;
                case 7: juego.conTrafico = on; break;
                case 8: sonido = on; if (on) motor.arrancar(); else motor.parar(); break;
                case 9: dibujo.automatica = on; break;
                case 10: juego.inclinar = on; sensor(on); break;
                case 11: juego.ayuda = on; break;
                default: motor.musica = on;
            }
            ajustes.edit().putBoolean(k[i], on).apply();
        }).setPositiveButton("Hecho", null).show();
    }

    @Override
    public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        if (f) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }

    @Override protected void onPause() { super.onPause(); motor.parar(); sensor(false); gl.onPause(); tts.stop(); juego.gas = juego.freno = juego.izq = juego.der = juego.botonNitro = juego.botonDerrape = false; }
    @Override protected void onResume() { super.onResume(); gl.onResume(); if (sonido) motor.arrancar(); if (juego.inclinar) sensor(true); }

    /** Volante con el acelerómetro (en vertical o en horizontal). */
    private final SensorEventListener volanteSensor = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent e) {
            // el eje que hace de volante depende de cómo esté girada la pantalla
            int giro = getWindowManager().getDefaultDisplay().getRotation();
            float eje = giro == android.view.Surface.ROTATION_90 ? -e.values[1]
                    : giro == android.view.Surface.ROTATION_270 ? e.values[1] : e.values[0];
            float g = eje / 3.5f;
            juego.inclinacion = Math.abs(g) < .12f ? 0 : Math.max(-1, Math.min(1, g));
        }
        @Override public void onAccuracyChanged(Sensor s, int a) { }
    };

    private void sensor(boolean on) {
        SensorManager sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        sm.unregisterListener(volanteSensor);
        juego.inclinacion = 0;
        if (on) sm.registerListener(volanteSensor, sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER), SensorManager.SENSOR_DELAY_GAME);
    }
    @Override protected void onDestroy() { if (juego.partida != null) juego.partida.cerrar(null); juego.mundo.cerrar(); tts.shutdown(); super.onDestroy(); }
}
