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
  private int machine=0;
  private final String[] machines={"Plotter con bolígrafo","Grabadora láser","Impresora de color"};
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
    Spinner machinePicker=new Spinner(this);
    ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,machines);
    machinePicker.setAdapter(adapter);
    machinePicker.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener(){
      public void onNothingSelected(android.widget.AdapterView<?> parent){}
      public void onItemSelected(android.widget.AdapterView<?> parent,View view,int position,long id){
        machine=position;
        if(printer!=null)printer.invalidate();
        update();
      }
    });
    root.addView(machinePicker);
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
    if(status!=null)status.setText("En espera: "+queue.size()+" · Terminados: "+completed+" · Velocidad: "+speed+" · "+(fullColor?"Color":"Blanco y negro")+" · "+machines[machine]+" · Sin conexión LIVE");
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
    void drawImage(Canvas canvas,float x,float y,float side){
      paint.setColorFilter(null);
      if(machine!=2 || !fullColor){
        ColorMatrix cm=new ColorMatrix();cm.setSaturation(0);
        paint.setColorFilter(new ColorMatrixColorFilter(cm));
      }
      canvas.drawBitmap(preview,null,new RectF(x,y,x+side,y+side),paint);
      paint.setColorFilter(null);
      if(machine==1){
        paint.setColor(0x4486532B);
        canvas.drawRect(x,y,x+side,y+side,paint);
      }
    }
    @Override protected void onDraw(Canvas canvas){
      super.onDraw(canvas);
      float side=Math.min(getWidth()-24,getHeight()-48);
      if(side<=0)return;
      float x=(getWidth()-side)/2,y=(getHeight()-side)/2;
      // Mesa, soporte y superficie de trabajo
      paint.setStyle(Paint.Style.FILL);
      paint.setColor(Color.rgb(37,43,51));
      canvas.drawRoundRect(x-20,y-34,x+side+20,y+side+28,14,14,paint);
      paint.setColor(machine==1?Color.rgb(191,147,92):Color.rgb(244,241,232));
      canvas.drawRect(x,y,x+side,y+side,paint);
      // Dibujo trazado de izquierda a derecha, en pasadas alternas.
      if(preview!=null){
        canvas.save();
        float rows=100f;
        float done=progress*rows;
        int complete=(int)done;
        float fraction=done-complete;
        if(complete>0){
          canvas.clipRect(x,y,x+side,y+side*Math.min(complete/rows,1f));
          drawImage(canvas,x,y,side);
          canvas.restore();
          canvas.save();
        }
        if(complete<100){
          float top=y+side*complete/rows;
          float bottom=y+side*(complete+1)/rows;
          boolean leftToRight=complete%2==0;
          float cut=leftToRight?x+side*fraction:x+side*(1-fraction);
          canvas.clipRect(leftToRight?x:cut,top,leftToRight?cut:x+side,bottom);
          drawImage(canvas,x,y,side);
        }
        canvas.restore();
      }
      float scanRow=Math.min(99,(int)(progress*100));
      float headY=y+side*(scanRow+.5f)/100f;
      float fractional=progress*100-(int)(progress*100);
      float headX=x+side*(scanRow%2==0?fractional:1-fractional);
      // Guías y puente X/Y
      paint.setColor(Color.rgb(135,149,165));
      canvas.drawRoundRect(x-20,y-35,x-11,y+side+28,3,3,paint);
      canvas.drawRoundRect(x+side+11,y-35,x+side+20,y+side+28,3,3,paint);
      paint.setColor(Color.rgb(185,198,211));
      canvas.drawRoundRect(x-23,headY-11,x+side+23,headY+1,4,4,paint);
      paint.setColor(Color.rgb(48,55,65));
      canvas.drawRoundRect(headX-19,headY-35,headX+19,headY+12,6,6,paint);
      paint.setColor(machine==0?Color.rgb(30,30,30):machine==1?Color.rgb(250,156,29):Color.rgb(42,183,225));
      canvas.drawRoundRect(headX-9,headY-24,headX+9,headY+17,4,4,paint);
      if(machine==1 && running){
        paint.setColor(Color.rgb(255,78,12));
        canvas.drawCircle(headX,headY+18,7,paint);
        paint.setColor(Color.YELLOW);
        canvas.drawCircle(headX,headY+18,3,paint);
      }else if(machine==0){
        paint.setColor(Color.BLACK);
        canvas.drawCircle(headX,headY+17,3,paint);
      }else if(machine==2){
        paint.setColor(Color.MAGENTA);
        canvas.drawCircle(headX-6,headY+14,3,paint);
        paint.setColor(Color.CYAN);
        canvas.drawCircle(headX+6,headY+14,3,paint);
      }
      paint.setColor(Color.WHITE);paint.setTextSize(26);
      canvas.drawText((int)(progress*100)+"%",x+6,y+side+55,paint);
      if(running){
        progress=Math.min(1,progress+speed*.00065f);
        if(progress>=1){running=false;completed++;postDelayed(()->next(),300);update();}
        else postInvalidateDelayed(16);
      }
    }
  }
}
