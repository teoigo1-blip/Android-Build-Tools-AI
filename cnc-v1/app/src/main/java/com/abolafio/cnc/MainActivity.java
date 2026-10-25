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
  private final java.util.ArrayList<Bitmap> finished=new java.util.ArrayList<>();
  private Bitmap active;
  private int slot=0;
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
    active=queue.remove();slot=finished.size()%9;
    if(finished.size()>=9){finished.clear();slot=0;}
    printer.begin(active);update();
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
      printer.invalidate();
    }catch(Exception e){Toast.makeText(this,"No se pudo abrir la imagen",Toast.LENGTH_LONG).show();}
  }
  class Printer extends View {
    final Paint p=new Paint(3);
    Bitmap current;
    float progress=0;
    boolean running=false;
    Printer(){super(MainActivity.this);setLayerType(View.LAYER_TYPE_SOFTWARE,null);}
    void begin(Bitmap image){current=image;progress=0;running=true;invalidate();}
    void portrait(Canvas c,Bitmap img,float cx,float cy,float radius,float reveal){
      if(img==null)return;
      c.save();
      Path circle=new Path();circle.addCircle(cx,cy,radius,Path.Direction.CW);
      c.clipPath(circle);
      // Only the pixels already visited by the moving CNC head become visible.
      float count=80f,done=reveal*count;
      int full=(int)done;
      if(full>0){
        c.save();c.clipRect(cx-radius,cy-radius,cx+radius,cy-radius+2*radius*Math.min(full/count,1));
        paintPhoto(c,img,cx,cy,radius);
        c.restore();
      }
      if(full<80){
        float top=cy-radius+2*radius*full/count;
        float bottom=cy-radius+2*radius*(full+1)/count;
        float part=done-full;
        boolean forward=full%2==0;
        float tip=forward?cx-radius+2*radius*part:cx+radius-2*radius*part;
        c.save();c.clipRect(forward?cx-radius:tip,top,forward?tip:cx+radius,bottom);
        paintPhoto(c,img,cx,cy,radius);
        c.restore();
      }
      c.restore();
    }
    void paintPhoto(Canvas c,Bitmap img,float cx,float cy,float radius){
      p.setColorFilter(null);
      if(machine!=2 || !fullColor){
        ColorMatrix matrix=new ColorMatrix();matrix.setSaturation(0);
        p.setColorFilter(new ColorMatrixColorFilter(matrix));
      }
      c.drawBitmap(img,null,new RectF(cx-radius,cy-radius,cx+radius,cy+radius),p);
      p.setColorFilter(null);
      if(machine==1){
        p.setColor(0x55844A21);
        c.drawCircle(cx,cy,radius,p);
      }
    }
    @Override protected void onDraw(Canvas c){
      super.onDraw(c);
      float w=getWidth(),h=getHeight();
      float bedW=Math.min(w-72,(h-80)*.68f),bedH=bedW*1.43f;
      float left=(w-bedW)/2,top=(h-bedH)/2;
      p.setStyle(Paint.Style.FILL);
      c.drawColor(Color.rgb(15,19,25));
      // Steel gantry frame, aluminium rails and work bed.
      p.setColor(Color.rgb(41,47,55));
      c.drawRoundRect(left-23,top-34,left+bedW+23,top+bedH+34,14,14,p);
      p.setColor(machine==1?Color.rgb(167,124,81):Color.rgb(234,230,217));
      c.drawRect(left,top,left+bedW,top+bedH,p);
      float colW=bedW/3f,rowH=bedH/3f;
      float radius=Math.min(colW,rowH)*.36f;
      for(int i=0;i<9;i++){
        float cx=left+(i%3+.5f)*colW;
        float cy=top+(i/3+.43f)*rowH;
        p.setColor(0x22000000);
        c.drawCircle(cx,cy,radius+3,p);
        p.setColor(machine==1?0xFFB99972:0xFFFAF9F4);
        c.drawCircle(cx,cy,radius,p);
        if(i<finished.size())portrait(c,finished.get(i),cx,cy,radius,1);
        if(i==slot && current!=null && (running||progress>0))portrait(c,current,cx,cy,radius,progress);
        p.setColor(machine==1?Color.rgb(65,40,22):Color.DKGRAY);
        p.setTextSize(Math.max(10,colW*.105f));
        p.setTextAlign(Paint.Align.CENTER);
        if(i<finished.size() || (i==slot && current!=null && (running||progress>0))){
          c.drawText("DONADOR "+(i+1),cx,cy+radius+rowH*.14f,p);
        }
      }
      // Moving X/Y tool follows the active circular portrait raster.
      float cx=left+(slot%3+.5f)*colW;
      float cy=top+(slot/3+.43f)*rowH;
      int scan=Math.min(79,(int)(progress*80));
      float fraction=progress*80-(int)(progress*80);
      float headX=cx-radius+2*radius*(scan%2==0?fraction:1-fraction);
      float headY=cy-radius+2*radius*(scan+.5f)/80f;
      p.setColor(Color.rgb(150,161,171));
      c.drawRoundRect(left-30,top-30,left-17,top+bedH+30,3,3,p);
      c.drawRoundRect(left+bedW+17,top-30,left+bedW+30,top+bedH+30,3,3,p);
      p.setColor(Color.rgb(177,192,204));
      c.drawRoundRect(left-31,headY-9,left+bedW+31,headY+2,4,4,p);
      p.setColor(Color.rgb(56,65,75));
      c.drawRoundRect(headX-16,headY-25,headX+16,headY+12,5,5,p);
      p.setColor(machine==0?Color.rgb(32,32,35):machine==1?Color.rgb(230,150,38):Color.rgb(20,177,210));
      c.drawRoundRect(headX-7,headY-19,headX+7,headY+15,3,3,p);
      if(machine==1 && running){
        p.setColor(Color.rgb(255,100,0));c.drawCircle(headX,headY+16,7,p);
        p.setColor(Color.YELLOW);c.drawCircle(headX,headY+16,3,p);
      }else if(machine==2){
        p.setColor(Color.MAGENTA);c.drawCircle(headX-5,headY+14,3,p);
        p.setColor(Color.CYAN);c.drawCircle(headX+5,headY+14,3,p);
      }else{
        p.setColor(Color.BLACK);c.drawCircle(headX,headY+16,3,p);
      }
      p.setTextAlign(Paint.Align.LEFT);
      p.setColor(Color.WHITE);p.setTextSize(24);
      c.drawText("CNC "+(int)(progress*100)+"%",left,top+bedH+58,p);
      if(running){
        progress=Math.min(1,progress+speed*.00048f);
        if(progress>=1){
          running=false;finished.add(current);current=null;completed++;
          update();postDelayed(()->next(),350);
        }else postInvalidateDelayed(16);
      }
    }
  }
}
