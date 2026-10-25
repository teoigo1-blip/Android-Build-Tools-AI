package ai.abolafio.buildtools.smoketest;
import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;
public class MainActivity extends Activity {
  @Override public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    TextView view = new TextView(this);
    view.setText("Android Build Tools AI: APK compilada correctamente");
    view.setTextSize(22);
    view.setPadding(32, 64, 32, 32);
    setContentView(view);
  }
}
