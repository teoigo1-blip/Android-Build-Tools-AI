package ai.abolafio.cnc;

import android.app.Activity;
import android.os.Bundle;
import android.graphics.*;
import android.view.*;
import android.widget.*;

public class MainActivity extends Activity {
  CncView cnc;
  boolean color = true;
  int pending = 0;
  int donorNumber = 0;
  TextView queueLabel;
  @Override public void onCreate(Bundle b) {
    super.onCreate(b);
    LinearLayout root = new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setPadding(16,24,16,16);
    root.setBackgroundColor(Color.rgb(15,18,30));
    TextView title = new TextView(this);
    title.setText("TikTok CNC Printer - DEMO SIN CONEXION LIVE");
    title.setTextColor(Color.WHITE);
    title.setTextSize(18);
    title.setGravity(Gravity.CENTER);
    root.addView(title);
    cnc = new CncView();
    root.addView(cnc,new LinearLayout.LayoutParams(-1,0,1));
    LinearLayout controls = new LinearLayout(this);
    controls.setOrientation(LinearLayout.HORIZONTAL);
    Button mode = new Button(this);
    mode.setText("Color / B&N");
    mode.setOnClickListener(v->{color=!color;cnc.reset();});
    Button start = new Button(this);
    start.setText("Dibujar");
    start.setOnClickListener(v->cnc.start());
    Button reset = new Button(this);
    reset.setText("Reiniciar");
    reset.setOnClickListener(v->cnc.reset());
    controls.addView(mode,new LinearLayout.LayoutParams(0,-2,1));
    controls.addView(start,new LinearLayout.LayoutParams(0,-2,1));
    controls.addView(reset,new LinearLayout.LayoutParams(0,-2,1));
    root.addView(controls);
    Button donate = new Button(this);
    donate.setText("Simular regalo + donador");
    donate.setOnClickListener(v -> {
      pending++;
      updateQueue();
      if (!cnc.running) nextDonor();
    });
    root.addView(donate);
    queueLabel = new TextView(this);
    queueLabel.setTextColor(Color.WHITE);
    queueLabel.setGravity(Gravity.CENTER);
    root.addView(queueLabel);
    updateQueue();
    TextView hint = new TextView(this);
    hint.setText("Prueba de cola de donadores ficticios. Sin conexión a TikTok LIVE.");
    hint.setTextColor(Color.LTGRAY);
    hint.setGravity(Gravity.CENTER);
    root.addView(hint);
    setContentView(root);
  }
  void updateQueue() {
    if (queueLabel != null) queueLabel.setText("Donadores en espera: " + pending + " | Dibujo: " + donorNumber);
  }
  void nextDonor() {
    if (pending <= 0) return;
    pending--;
    donorNumber++;
    updateQueue();
    cnc.reset();
    cnc.start();
  }
  class CncView extends View {
    Paint p=new Paint(3);
    float progress=0;
    boolean running=false;
    CncView(){super(MainActivity.this);}
    void start(){running=true;invalidate();}
    void reset(){running=false;progress=0;invalidate();}
    @Override protected void onDraw(Canvas canvas){
      super.onDraw(canvas);
      float w=getWidth(),h=getHeight(),side=Math.min(w-32,h-65);
      float x=(w-side)/2,y=(h-side)/2;
      p.setColor(Color.rgb(45,52,66));p.setStyle(Paint.Style.FILL);
      canvas.drawRoundRect(x-10,y-10,x+side+10,y+side+10,16,16,p);
      p.setColor(Color.WHITE);canvas.drawRect(x,y,x+side,y+side,p);
      canvas.save();canvas.clipRect(x,y,x+side,y+side*progress);
      float cx=x+side/2,cy=y+side/2,r=side*.36f;
      p.setStyle(Paint.Style.FILL);
      p.setColor(color?Color.rgb(46,180,232):Color.DKGRAY);
      canvas.drawCircle(cx,cy,r,p);
      p.setColor(color?Color.rgb(255,102,178):Color.GRAY);
      canvas.drawCircle(cx-r*.36f,cy-r*.20f,r*.28f,p);
      canvas.drawCircle(cx+r*.36f,cy-r*.20f,r*.28f,p);
      p.setColor(color?Color.YELLOW:Color.BLACK);
      canvas.drawArc(cx-r*.5f,cy-r*.05f,cx+r*.5f,cy+r*.58f,0,180,false,p);
      canvas.restore();
      float headY=y+side*progress;
      p.setColor(Color.rgb(255,183,60));
      canvas.drawRect(x-16,headY-8,x+side+16,headY+5,p);
      p.setColor(Color.RED);canvas.drawCircle(x+side*.7f,headY,9,p);
      p.setColor(Color.WHITE);p.setTextSize(30);p.setStyle(Paint.Style.FILL);
      canvas.drawText(Math.round(progress*100)+"%",x+12,y+side+40,p);
      if(running){progress=Math.min(1,progress+.003f);if(progress>=1){running=false;postDelayed(() -> nextDonor(), 900);}else postInvalidateDelayed(16);}
    }
  }
}
