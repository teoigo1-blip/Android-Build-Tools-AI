"""Apply V20 changes to a copy of the V19 build.py, then run build.py and animate.py."""
from pathlib import Path
p=Path(__file__).with_name('build.py')
s=p.read_text()
changes=[
("[('c',(x-18,252,x-12,240,x+8,239,x+19,250,x+17,272,x-17,272),white)]","[('c',(x-19,252,x-12,240,x+8,239,x+21,250,x+19,274,x-19,274),white)]"),
("[('c',(x-19,258,x-12,244,x+12,244,x+19,258,x+17,319,x-17,319),white),('l',(x-16,309,x+16,309),'#c4b8a4')]","[('c',(x-20,252,x-13,240,x+13,240,x+20,252,x+17,319,x-17,319),white),('l',(x-16,309,x+16,309),'#c4b8a4')]"),
("[('r',(x-18,157,x+18,163),skin)]","[('l',(x-15,159,x-8,162,x,163,x+8,162,x+15,159),ink)]")]
for old,new in changes:
    assert old in s, old
    s=s.replace(old,new)
p.write_text(s)
