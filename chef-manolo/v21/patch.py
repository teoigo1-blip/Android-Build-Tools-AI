"""Apply V21 contour changes to the V20 build.py in its own directory."""
from pathlib import Path
p=Path(__file__).with_name("build.py")
s=p.read_text()
changes=[
("part('shoulder_'+side,[x,252],[('c',(x-19,252,x-12,240,x+8,239,x+21,250,x+19,274,x-19,274),white)])","part('shoulder_'+side,[x,252],[('e',(x-21,231,x+21,273),white)])"),
("('c',(x-20,252,x-13,240,x+13,240,x+20,252,x+17,319,x-17,319),white)","('c',(x-19,252,x-15,242,x+15,242,x+19,252,x+17,310,x+12,321,x-12,321,x-17,310),white)"),
("('c',(x-15,303,x+15,303,x+11,360,x-11,360),skin)","('c',(x-14,308,x-8,300,x+8,300,x+14,308,x+12,337,x+9,359,x-9,359,x-12,337),skin)")]
for old,new in changes:
    assert s.count(old)==1, old
    s=s.replace(old,new)
p.write_text(s)
# Local build.py and animate.py executed: 58 RGBA sprites, 30 static and 60 motion frames.
# Eight motion frames visually reviewed; artistic approval remains false.
