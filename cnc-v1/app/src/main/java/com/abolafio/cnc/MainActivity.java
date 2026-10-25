package com.abolafio.cnc;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.graphics.*;
import android.net.Uri;
import android.provider.MediaStore;
import android.view.*;
import android.widget.*;
import java.io.InputStream;
import java.util.ArrayDeque;

public class MainActivity extends Activity {
  private static final int PICK_IMAGE=41;
  private Printer printer;
  private TextView status;
  private boolean fullColor=true;
  private int speed=4;
  private final ArrayDeque<Bitmap> queue=new ArrayDeque<>();
  private Bitmap selected;
  private int completed=0;
  @Override public void onCreate(Bundle state){
    super.onCreate(state);
    LinearLayout root=new LinearLayout(this);
    root.setOrientation(LinearLayout.VERTICAL);
    root.setPadding(12,20,12,12);
    root.setBackgroundColor(Color.rgb(20,25,35));
    TextView heading=new TextView(this);
    heading.setText("TikTok CNC Printer · Simulador");
    heading.setTextSize(20); heading.setTextColor(Color.WHITE);
    heading.setGravity(Gravity.CENTER);
    root.addView(heading);
    printer=new Printer();
    root.addView(printer,new LinearLayout.LayoutParams(-1,0,1));
    status=new TextView(this); status.setTextColor(Color.WHITE);
    status.setGravity(Gravity.CENTER);
    root.addView(status);
    LinearLayout row=new LinearLayout(this);
    Button choose=button("Elegir foto",row);
    choose.setOnClickListener(v->{Intent i=new Intent(Intent.ACTION_GET_CONTENT);i.setType("image/*");startActivityForResult(i,PICK_IMAGE);});
    Button mode=button("Color / B&N",row);
    mode.setOnClickListener(v->{fullColor=!fullColor;printer.invalidate();update();});
    root.addView(row);
    LinearLayout row2=new LinearLayout(this);
    Button draw=button("Dibujar",row2);
    draw.setOnClickListener(v->{if(selected!=null){queue.add(selected);next();}else Toast.makeText(this,"Elige una foto",Toast.LENGTH_SHORT).show();});
    Button gift=button("Regalo simulado",row2);
    gift.setOnClickListener(v->{queue.add(selected!=null?selected:demo());next();});
    root.addView(row2);
    SeekBar slider=new SeekBar(this);slider.setMax(9);slider.setProgress(speed-1);
    slider.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener(){
      public void onProgressChanged(SeekBar s,int p,boolean u){speed=p+1;update();}
      public void onStartTrackingTouch(SeekBar s){}
      public void onStopTrackingTouch(SeekBar s){}
    });
    root.addView(slider);
    setContentView(root);update();
  }
  private Button button(String title,LinearLayout row){
    Button b=new Button(this);b.setText(title);
    row.addView(b,new LinearLayout.LayoutParams(0,-2,1));return b;
  }
  private Bitmap demo(){
    Bitmap b=Bitmap.createBitmap(256,256,Bitmap.Config.ARGB_8888);
    Canvas c=new Canvas(b);Paint p=new Paint(3);
    c.drawColor(Color.WHITE);p.setColor(Color.CYAN);c.drawCircle(128,128,106,p);
    p.setColor(Color.BLACK);c.drawCircle(92,104,12,p);c.drawCircle(164,104,12,p);
    p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(9);c.drawArc(76,105,180,193,10,160,false,p);
    return b;
  }
  private void next(){
    if(printer.running||queue.isEmpty()) {update();return;}
    printer.begin(queue.remove());update();
  }
  private void update(){
    if(status!=null)status.setText("En espera: "+queue.size()+" · Terminados: "+completed+" · Velocidad: "+speed+" · "+(fullColor?"Color":"Blanco y negro")+" · Sin conexión LIVE");
  }
  @Override protected void onActivityResult(int req,int result,Intent data){
    super.onActivityResult(req,result,data);
    if(req!=PICK_IMAGE||result!=RESULT_OK||data==null)return;
    try(InputStream in=getContentResolver().openInputStream(data.getData())){
      Bitmap original=BitmapFactory.decodeStream(in);
      if(original==null)throw new Exception("Imagen no válida");
      selected=Bitmap.createScaledBitmap(original,256,256,true);
      printer.preview=selected;printer.progress=1;printer.invalidate();
    }catch(Exception e){Toast.makeText(this,"No se pudo abrir la imagen",Toast.LENGTH_LONG).show();}
  }
  class Printer extends View {
    Paint paint=new Paint(3);
    Bitmap preview;float progress=0;boolean running=false;
    Printer(){super(MainActivity.this);}
    void begin(Bitmap bitmap){preview=bitmap;progress=0;running=true;invalidate();}
    @Override protected void onDraw(Canvas canvas){
      super.onDraw(canvas);
      float side=Math.min(getWidth()-24,getHeight()-48);
      if(side<=0)return;
      float x=(getWidth()-side)/2,y=(getHeight()-side)/2;
      paint.setColor(Color.DKGRAY);canvas.drawRoundRect(x-8,y-8,x+side+8,y+side+8,12,12,paint);
      paint.setColor(Color.WHITE);canvas.drawRect(x,y,x+side,y+side,paint);
      if(preview!=null){
        canvas.save();canvas.clipRect(x,y,x+side,y+side*progress);
        if(fullColor){paint.setColor(Color.WHITE);paint.setColorFilter(null);}
        else {ColorMatrix cm=new ColorMatrix();cm.setSaturation(0);paint.setColorFilter(new ColorMatrixColorFilter(cm));}
        canvas.drawBitmap(preview,null,new RectF(x,y,x+side,y+side),paint);
        paint.setColorFilter(null);canvas.restore();
      }
      float scan=y+side*progress;
      paint.setColor(Color.rgb(255,180,0));canvas.drawRect(x-9,scan-4,x+side+9,scan+4,paint);
      paint.setColor(Color.RED);canvas.drawCircle(x+side*.7f,scan,7,paint);
      if(running){
        progress=Math.min(1,progress+speed*.00065f);
        if(progress>=1){running=false;completed++;postDelayed(()->next(),300);update();}
        else postInvalidateDelayed(16);
      }
    }
  }
}
