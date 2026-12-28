package es.javier.viaje;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.opengl.GLSurfaceView;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.File;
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
    private boolean voz = true;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Red.carpeta = new File(getFilesDir(), "mapas");
        Red.carpeta.mkdirs();
        ajustes = getSharedPreferences("viaje", MODE_PRIVATE);
        juego.limitar = ajustes.getBoolean("limitar", true);
        juego.semaforos = ajustes.getBoolean("semaforos", true);
        voz = ajustes.getBoolean("voz", true);
        juego.mundo.viajar(ajustes.getFloat("lat", 36.7196f), ajustes.getFloat("lon", -4.42f));
        tts = new TextToSpeech(this, s -> { if (s == TextToSpeech.SUCCESS) tts.setLanguage(new Locale("es", "ES")); });
        juego.voz = t -> { if (voz) tts.speak(t, TextToSpeech.QUEUE_FLUSH, null, "gps"); };

        dibujo = new Dibujo(juego);
        dibujo.coche = ajustes.getInt("coche", 0);
        dibujo.sombras = ajustes.getBoolean("sombras", true);
        dibujo.tarde = ajustes.getBoolean("tarde", true);
        dibujo.mojado = ajustes.getBoolean("mojado", true);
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
    }

    private void menu() {
        String[] o = {"Viajar a una ciudad", "Buscar pueblo o monumento", "Guiarme a un destino (GPS)", "Quitar ruta",
                "Elegir coche", "Descargar esta zona (jugar sin conexión)", "Calidad gráfica", "Ajustes"};
        new AlertDialog.Builder(this).setTitle("Viaje por la Península").setItems(o, (d, i) -> {
            if (i == 0) lista("Viajar a", CIUDADES, n -> viajar(COORD[n][0], COORD[n][1]));
            else if (i == 1) buscar(false);
            else if (i == 2) buscar(true);
            else if (i == 3) juego.quitarRuta();
            else if (i == 4) lista("Coche", Coches.NOMBRES, n -> { dibujo.coche = n; ajustes.edit().putInt("coche", n).apply(); });
            else if (i == 5) juego.mundo.descargar(juego.x, juego.z);
            else if (i == 6) lista("Calidad gráfica", new String[]{"Baja (más fluido)", "Media", "Alta"},
                    n -> { dibujo.calidad = n; ajustes.edit().putInt("calidad", n).apply(); });
            else opciones();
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
        String[] n = {"Limitar a la velocidad de la vía", "Frenar en semáforos en rojo", "Voz del GPS", "Sombras", "Mostrar fps", "Atardecer", "Asfalto mojado", "Resolución automática"};
        boolean[] v = {juego.limitar, juego.semaforos, voz, dibujo.sombras, panel.mostrarFps, dibujo.tarde, dibujo.mojado, dibujo.automatica};
        String[] k = {"limitar", "semaforos", "voz", "sombras", "fps", "tarde", "mojado", "automatica"};
        new AlertDialog.Builder(this).setTitle("Ajustes").setMultiChoiceItems(n, v, (d, i, on) -> {
            if (i == 0) juego.limitar = on;
            else if (i == 1) juego.semaforos = on;
            else if (i == 2) voz = on;
            else if (i == 3) dibujo.sombras = on;
            else if (i == 4) panel.mostrarFps = on;
            else if (i == 5) dibujo.tarde = on;
            else if (i == 6) dibujo.mojado = on;
            else dibujo.automatica = on;
            ajustes.edit().putBoolean(k[i], on).apply();
        }).setPositiveButton("Hecho", null).show();
    }

    @Override
    public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        if (f) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
    }

    @Override protected void onPause() { super.onPause(); gl.onPause(); tts.stop(); juego.gas = juego.freno = juego.izq = juego.der = false; }
    @Override protected void onResume() { super.onResume(); gl.onResume(); }
    @Override protected void onDestroy() { juego.mundo.cerrar(); tts.shutdown(); super.onDestroy(); }
}
