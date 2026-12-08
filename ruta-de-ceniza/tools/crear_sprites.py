"""Generate the PNG sprite atlas and JPEG sky using the Blender export and Pillow."""
from pathlib import Path
import math
import random
import struct
from PIL import Image, ImageDraw, ImageFilter

root=Path(__file__).resolve().parents[1]/'android/assets'
data=(root/'vehiculos.rdm').read_bytes()
assert data[:4]==b'RC3D'
width=160
atlas=Image.new('RGBA',(width*4,width*4))
offset=8
light=(-.34,-.51,.79)

def shade(rgb, amount):
    return tuple(round(min(255,((rgb>>bit)&255)*amount)) for bit in (16,8,0))

def normal(vertices):
    a,b,c=vertices
    u=tuple(b[i]-a[i] for i in range(3));v=tuple(c[i]-a[i] for i in range(3))
    n=(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])
    length=math.sqrt(sum(i*i for i in n)) or 1
    return tuple(i/length for i in n)

def vehicle(triangles):
    frame=Image.new('RGBA',(width*2,width*2))
    draw=ImageDraw.Draw(frame)
    prepared=[]
    for rgb,*numbers in triangles:
        vs=[numbers[j:j+3] for j in (0,3,6)]
        n=normal(vs)
        lighting=.48+.53*max(0,sum(a*b for a,b in zip(n,light)))
        if rgb in (0xf6c783,0xe3735b): lighting=1.07
        shape=[]
        coords=[]
        for x,y,z in vs:
            sx=x*.978+y*.208
            length=-x*.208+y*.978
            depth=length*.90-z*.38
            zoom=5.1/(5.1+depth)
            shape.append((160+55*sx*zoom,223+55*(-z*.90-length*.38)*zoom))
            coords.append(depth)
        prepared.append((sum(coords),shape,shade(rgb,lighting)))
    for _,shape,color in sorted(prepared,reverse=True):
        draw.polygon(shape,fill=color+(255,))
    return frame.resize((width,width),Image.Resampling.LANCZOS)

def put(index, image):
    atlas.paste(image,(index%4*width,index//4*width))

for model in range(6):
    count,=struct.unpack_from('<I',data,offset);offset+=4
    vertices=[struct.unpack_from('<I9f',data,offset+i*40) for i in range(count)]
    offset+=count*40
    put(model,vehicle(vertices))
assert offset==len(data)

def icon(index, shape, color):
    frame=Image.new('RGBA',(320,320))
    d=ImageDraw.Draw(frame)
    d.ellipse((35,73,285,282),fill=color+(35,))
    d.polygon([(66,113),(113,61),(221,61),(269,114),(246,227),(189,252),(91,246),(61,199)],fill=(34,58,58,255))
    d.polygon([(67,113),(113,61),(221,61),(269,114),(222,120),(102,120)],fill=color+(255,))
    d.line([(66,113),(61,199),(91,246),(189,252),(246,227),(269,114)],fill=color+(255,),width=6)
    d.line([(100,131),(224,131)],fill=(168,177,150,160),width=4)
    if shape=='scrap':
        d.polygon([(87,183),(118,142),(199,148),(229,193),(199,218),(108,217)],fill=(147,113,80,255))
        d.polygon([(91,184),(119,148),(168,141),(157,177),(123,199)],fill=color+(255,))
        d.line([(109,212),(168,197),(198,166),(227,193)],fill=(224,218,191,255),width=6)
    elif shape=='alloy':
        for shift in range(3):
            y=195-shift*19
            d.polygon([(95,y),(126,y-22),(220,y-22),(239,y),(209,y+20),(113,y+19)],fill=tuple(max(0,c-shift*5) for c in color)+(255,))
            d.line([(112,y+7),(212,y+7)],fill=(39,77,91,255),width=4)
    elif shape=='cell':
        d.rounded_rectangle((123,138,196,228),13,fill=color+(255,))
        d.rectangle((142,128,176,139),fill=(160,213,181,255))
        d.polygon([(171,143),(135,188),(159,188),(149,215),(183,174),(161,174)],fill=(33,66,55,255))
    elif shape=='credit':
        d.ellipse((116,143,204,229),fill=color+(255,))
        d.ellipse((130,153,191,218),outline=(125,92,44,255),width=7)
        d.line((160,162,160,209),fill=(113,87,46,255),width=7)
    put(index,frame.resize((width,width),Image.Resampling.LANCZOS))

for i,shape,color in [(6,'scrap',(218,169,102)),(7,'alloy',(143,193,208)),(8,'cell',(134,225,172)),(9,'credit',(244,208,113))]:
    icon(i,shape,color)

drone=Image.new('RGBA',(320,320));d=ImageDraw.Draw(drone)
d.polygon([(31,158),(87,153),(120,119),(199,117),(233,151),(289,158),(247,175),(213,194),(108,194),(73,176)],fill='#63716b')
d.polygon([(87,153),(122,120),(197,118),(231,154),(199,168),(124,167)],fill='#a1aaa0')
d.polygon([(128,169),(193,169),(182,200),(141,200)],fill='#35454a')
d.ellipse((143,166,178,188),fill='#f19a81')
for x in (62,258):
    d.ellipse((x-35,135,x+35,155),outline='#a0b8b31e',width=7)
    d.rectangle((x-13,151,x+13,164),fill='#bd6f57')
put(10,drone.resize((width,width),Image.Resampling.LANCZOS))
atlas.save(root/'sprites.png',optimize=True)

random.seed(4326)
w,h=1120,330
sky=Image.new('RGB',(w,h))
d=ImageDraw.Draw(sky)
for y in range(h):
    a=y/h
    color=tuple(round(top+(bottom-top)*a**1.28) for top,bottom in zip((22,40,49),(200,152,112)))
    d.line((0,y,w,y),fill=color)
lightmap=Image.new('RGBA',(w,h));ld=ImageDraw.Draw(lightmap)
for j in range(25,2,-1):
    r=j*4
    ld.ellipse((812-r,125-r,812+r,125+r),fill=(255,203,133,round(75*(1-j/26))))
sky=Image.alpha_composite(sky.convert('RGBA'),lightmap.filter(ImageFilter.GaussianBlur(14)))
d=ImageDraw.Draw(sky)
d.ellipse((792,105,832,145),fill=(255,224,175,250))
clouds=Image.new('RGBA',(w,h));cd=ImageDraw.Draw(clouds)
for i in range(40):
    x=random.randint(-80,w);y=random.randint(20,215)
    reach=random.randint(30,170)
    cd.ellipse((x,y,x+reach,y+random.randint(2,16)), fill=(191,181,156,random.randint(12,60)))
sky=Image.alpha_composite(sky,clouds.filter(ImageFilter.GaussianBlur(5)))
d=ImageDraw.Draw(sky)
for layer,c in enumerate(((95,103,103),(74,89,87),(52,68,65))):
    pts=[(0,h)]
    for x in range(0,w+9,8):
        ridge=math.sin(x/131+layer*4)*24+math.sin(x/34+layer*3)*11+math.sin(x/13)*3
        pts.append((x,218+layer*20+ridge))
    pts.append((w,h))
    d.polygon(pts,fill=c)
sky.convert('RGB').save(root/'horizonte.jpg',quality=88,optimize=True)
