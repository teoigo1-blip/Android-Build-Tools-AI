package com.abolafio.rutadeceniza;

import android.content.res.AssetManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.RectF;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.Arrays;

final class VehicleArt {
    private static final int SIZE = 160;
    private static final int MODELS = 6;
    private static final int MAX_TRIANGLES = 1700;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Rect crop = new Rect();
    private final RectF target = new RectF();
    private final Path path = new Path();
    private final Bitmap sprites;
    private final Bitmap horizon;
    private final Mesh[] meshes;
    private final long[] drawOrder = new long[MAX_TRIANGLES];

    private static final class Mesh {
        final int count;
        final float[] world, screen, nx, ny, nz;
        final int[] rgb;

        Mesh(int size) {
            count = size;
            world = new float[count*9];
            screen = new float[count*6];
            nx = new float[count]; ny = new float[count]; nz = new float[count];
            rgb = new int[count];
        }

        void collectNormals() {
            for (int i=0;i<count;i++) {
                int n=i*9;
                float ux=world[n+3]-world[n], uy=world[n+4]-world[n+1], uz=world[n+5]-world[n+2];
                float vx=world[n+6]-world[n], vy=world[n+7]-world[n+1], vz=world[n+8]-world[n+2];
                float x=uy*vz-uz*vy, y=uz*vx-ux*vz, z=ux*vy-uy*vx;
                float magnitude=(float)Math.sqrt(x*x+y*y+z*z);
                if (magnitude>0.00001f) { nx[i]=x/magnitude;ny[i]=y/magnitude;nz[i]=z/magnitude; }
            }
        }
    }

    VehicleArt(AssetManager assets) throws IOException {
        try (InputStream source = assets.open("sprites.png")) {
            sprites = BitmapFactory.decodeStream(source);
        }
        try (InputStream source = assets.open("horizonte.jpg")) {
            horizon = BitmapFactory.decodeStream(source);
        }
        try (InputStream source = assets.open("vehiculos.rdm")) {
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] chunk = new byte[8192];
            int count;
            while((count=source.read(chunk))!=-1)buffer.write(chunk,0,count);
            ByteBuffer input=ByteBuffer.wrap(buffer.toByteArray()).order(ByteOrder.LITTLE_ENDIAN);
            if(input.getInt()!=0x44334352 || input.getInt()!=MODELS)throw new IOException("Asset de vehículos inválido");
            meshes=new Mesh[MODELS];
            for(int i=0;i<MODELS;i++){
                int faces=input.getInt();
                if(faces<1 || faces>MAX_TRIANGLES || input.remaining()<faces*40)throw new IOException("Malla incompleta");
                Mesh model=new Mesh(faces);
                for(int face=0;face<faces;face++){
                    model.rgb[face]=input.getInt();
                    for(int coordinate=0;coordinate<9;coordinate++)model.world[face*9+coordinate]=input.getFloat();
                }
                model.collectNormals();
                meshes[i]=model;
            }
        }
        if(sprites==null || horizon==null)throw new IOException("Textura del juego inválida");
    }

    void sky(Canvas canvas,float width,float height,float drift,int tone) {
        target.set(-32+drift,0,width+32+drift,height);
        paint.setAlpha(255);
        canvas.drawBitmap(horizon,null,target,paint);
        if(tone!=0){paint.setColor(tone);canvas.drawRect(0,0,width,height,paint);}
    }

    void sprite(Canvas canvas,int cell,float x,float y,float size,float bottomAnchor) {
        int left=cell%4*SIZE,top=cell/4*SIZE;
        crop.set(left,top,left+SIZE,top+SIZE);
        target.set(x-size*.5f,y-size*bottomAnchor,x+size*.5f,y+size*(1-bottomAnchor));
        paint.setAlpha(255);
        canvas.drawBitmap(sprites,crop,target,paint);
    }

    void vehicle(Canvas canvas,int tier,float x,float y,float size,float yaw,float roll,float pitch,boolean enemy) {
        Mesh model=meshes[tier];
        float sy=(float)Math.sin(yaw),cy=(float)Math.cos(yaw);
        float sr=(float)Math.sin(roll),cr=(float)Math.cos(roll);
        float si=(float)Math.sin(pitch),co=(float)Math.cos(pitch);
        int visible=0;
        for(int triangle=0;triangle<model.count;triangle++){
            float depth=0;
            int base=triangle*6;
            for(int point=0;point<3;point++){
                int v=triangle*9+point*3;
                float rx=model.world[v]*cr-model.world[v+2]*sr;
                float z=model.world[v]*sr+model.world[v+2]*cr;
                float horizontal=rx*cy+model.world[v+1]*sy;
                float forward=-rx*sy+model.world[v+1]*cy;
                float d=forward*co-z*si;
                float k=5.1f/(5.1f+d);
                model.screen[base+point*2]=x+horizontal*k*size;
                model.screen[base+point*2+1]=y-(z*co+forward*si)*k*size;
                depth+=d;
            }
            float ax=model.screen[base+2]-model.screen[base],ay=model.screen[base+3]-model.screen[base+1];
            float bx=model.screen[base+4]-model.screen[base],by=model.screen[base+5]-model.screen[base+1];
            if(ax*by-ay*bx>0.02f) continue;
            int key=(int)(depth*15000)+400000;
            drawOrder[visible++]=((long)key<<32)|triangle;
        }
        Arrays.sort(drawOrder,0,visible);
        for(int layer=visible-1;layer>=0;layer--){
            int face=(int)drawOrder[layer],base=face*6,rgb=model.rgb[face];
            float direction=model.nx[face]*(cy*(-.35f)+sy*.50f)+
                model.ny[face]*(sy*(-.35f)-cy*.50f)+model.nz[face]*.79f;
            float light=.49f+Math.max(0,direction)*.57f;
            if(rgb==0xe3735b || rgb==0xf6c783)light=1.09f;
            if(enemy && rgb!=0xe3735b && rgb!=0xf6c783 && (rgb&255)>70 && direction>.15f){
                rgb=mix(rgb,0x9b5550,.30f);
            }
            paint.setColor(shade(rgb,light));
            path.rewind();path.moveTo(model.screen[base],model.screen[base+1]);
            path.lineTo(model.screen[base+2],model.screen[base+3]);
            path.lineTo(model.screen[base+4],model.screen[base+5]);
            path.close();canvas.drawPath(path,paint);
        }
    }

    private static int mix(int a,int b,float blend) {
        int r=(int)((a>>16&255)*(1-blend)+(b>>16&255)*blend);
        int g=(int)((a>>8&255)*(1-blend)+(b>>8&255)*blend);
        int blue=(int)((a&255)*(1-blend)+(b&255)*blend);
        return (r<<16)|(g<<8)|blue;
    }

    private static int shade(int rgb,float light) {
        return 0xff000000|(Math.min(255,(int)((rgb>>16&255)*light))<<16)|
            (Math.min(255,(int)((rgb>>8&255)*light))<<8)|Math.min(255,(int)((rgb&255)*light));
    }
}
