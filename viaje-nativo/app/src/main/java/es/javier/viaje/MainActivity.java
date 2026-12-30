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
        dibujo.sombras = ajustes.getBoolean("sombras", true);
        dibujo.mojado = ajustes.getBoolean("mojado", true);
        dibujo.lluvia = ajustes.getBoolean("lluvia", false);
        dibujo.hora = ajustes.getInt("hora", 1);
        dibujo.giroModelo = ajustes.getInt("giro", 0);
        juego.conTrafico = ajustes.getBoolean("trafico", true);
        sonido = ajustes.getBoolean("sonido", true);
        dibujo.calidad = ajustes.getInt("calidad", 2);
        dibujo.automatica = ajustes.getBoolean("automatica", true) && !getIntent().getBooleanExtra("prueba", false);
        if (android.os.Build.VERSION.SDK_INT >= 28)
            getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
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
        String[] o = {"Viajar a una ciudad", "Buscar pueblo o monumento", "Guiarme a un destino (GPS)", "Marcar destino en el mapa",
                "Quitar ruta", "Elegir coche", "Importar coche 3D (.glb)", "Girar coche importado", "Modo realista 3D (clave Cesium)",
                "Hora del día", "Descargar esta zona (jugar sin conexión)", "Calidad gráfica", "Ajustes"};
        new AlertDialog.Builder(this).setTitle("Viaje por la Península").setItems(o, (d, i) -> {
            switch (i) {
                case 0: lista("Viajar a", CIUDADES, n -> viajar(COORD[n][0], COORD[n][1])); break;
                case 1: buscar(false); break;
                case 2: buscar(true); break;
                case 3: mapa(); break;
                case 4: juego.quitarRuta(); break;
                case 5:
                    String[] n2 = java.util.Arrays.copyOf(Coches.NOMBRES, Coches.NOMBRES.length + (dibujo.importado != null ? 1 : 0));
                    if (dibujo.importado != null) n2[n2.length - 1] = "Mi coche importado";
                    lista("Coche", n2, n -> {
                        dibujo.coche = n < Coches.NOMBRES.length ? n : -1;
                        ajustes.edit().putInt("coche", dibujo.coche).apply();
                    });
                    break;
                case 6: importar(); break;
                case 7:
                    dibujo.giroModelo = (dibujo.giroModelo + 1) % 4;
                    ajustes.edit().putInt("giro", dibujo.giroModelo).apply();
                    break;
                case 8: realista(); break;
                case 9: lista("Hora del día", new String[]{"Día", "Atardecer", "Noche"},
                        n -> { dibujo.hora = n; ajustes.edit().putInt("hora", n).apply(); }); break;
                case 10: juego.mundo.descargar(juego.x, juego.z); break;
                case 11: lista("Calidad gráfica", new String[]{"Baja (más fluido)", "Media", "Alta"},
                        n -> { dibujo.calidad = n; ajustes.edit().putInt("calidad", n).apply(); }); break;
                default: opciones();
            }
        }).show();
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
                "Asfalto mojado", "Lluvia", "Tráfico", "Sonido del motor", "Resolución automática", "Girar inclinando el móvil", "Ayuda para ir recto"};
        boolean[] v = {juego.limitar, juego.semaforos, voz, dibujo.sombras, panel.mostrarFps, dibujo.mojado, dibujo.lluvia,
                juego.conTrafico, sonido, dibujo.automatica, juego.inclinar, juego.ayuda};
        String[] k = {"limitar", "semaforos", "voz", "sombras", "fps", "mojado", "lluvia", "trafico", "sonido", "automatica", "inclinar", "ayuda"};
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
                default: juego.ayuda = on;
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

    @Override protected void onPause() { super.onPause(); motor.parar(); sensor(false); gl.onPause(); tts.stop(); juego.gas = juego.freno = juego.izq = juego.der = false; }
    @Override protected void onResume() { super.onResume(); gl.onResume(); if (sonido) motor.arrancar(); if (juego.inclinar) sensor(true); }

    /** Volante con el acelerómetro (la app va en vertical). */
    private final SensorEventListener volanteSensor = new SensorEventListener() {
        @Override public void onSensorChanged(SensorEvent e) {
            float g = e.values[0] / 3.5f;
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
    @Override protected void onDestroy() { juego.mundo.cerrar(); tts.shutdown(); super.onDestroy(); }
}
