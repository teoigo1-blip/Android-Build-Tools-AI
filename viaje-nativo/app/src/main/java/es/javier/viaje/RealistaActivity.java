package es.javier.viaje;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** Modo realista: 3D fotorrealista con Cesium dentro de un WebView (es la única pantalla web de la app). */
public class RealistaActivity extends Activity {
    static byte[] cocheGlb;
    private WebView web;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        final double lat = getIntent().getDoubleExtra("lat", 36.72), lon = getIntent().getDoubleExtra("lon", -4.42);
        final double rumbo = getIntent().getDoubleExtra("rumbo", 0);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public double lat() { return lat; }
            @JavascriptInterface public double lon() { return lon; }
            @JavascriptInterface public double rumbo() { return rumbo; }
            @JavascriptInterface public String coche() { return cocheGlb == null ? "" : Base64.encodeToString(cocheGlb, Base64.NO_WRAP); }
            @JavascriptInterface public void salir() { runOnUiThread(RealistaActivity.this::finish); }
        }, "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                return true;
            }
        });
        setContentView(web);
        try (InputStream in = getAssets().open("realista.html")) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] t = new byte[8192];
            for (int n; (n = in.read(t)) > 0; ) o.write(t, 0, n);
            web.loadDataWithBaseURL("https://appassets.androidplatform.net/", o.toString("UTF-8"), "text/html", "UTF-8", null);
        } catch (java.io.IOException e) {
            finish();
        }
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
