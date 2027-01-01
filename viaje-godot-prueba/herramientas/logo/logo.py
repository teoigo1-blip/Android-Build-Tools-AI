import subprocess,math
fondo='''<defs><linearGradient id="c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1038"/><stop offset=".48" stop-color="#5b1a6b"/><stop offset=".72" stop-color="#ff5a3c"/><stop offset=".80" stop-color="#ffb13b"/></linearGradient>
<linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c3f7d"/><stop offset="1" stop-color="#061033"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset="1" stop-color="#ff8a2b"/></linearGradient></defs>'''
def escena():
    o='<rect width="512" height="512" fill="url(#c)"/><circle cx="256" cy="300" r="118" fill="url(#s)"/>'
    # montes y faro de invención propia, mar con reflejos
    o+='<path d="M0 372 L70 326 L130 352 L205 318 L262 350 L340 322 L420 356 L512 318 L512 420 L0 420Z" fill="#2a0f45"/>'
    o+='<path d="M60 372 l6 -104 h20 l6 104z M58 268 h36 v-8 h-36z M64 260 h24 v-20 h-24z M62 240 q14 -18 28 0z" fill="#1a0a33"/>'
    o+='<rect y="384" width="512" height="128" fill="url(#m)"/>'
    for y,w in ((396,150),(412,110),(430,170),(450,90),(472,130)): o+=f'<rect x="{256-w/2}" y="{y}" width="{w}" height="4" rx="2" fill="#ffb867" opacity=".75"/>'
    return o
def eme():
    p='M108 440 L176 156 L256 296 L352 156 L368 440'
    t='<clipPath id="k"><rect x="-60" y="0" width="700" height="404"/></clipPath><g transform="translate(14 34) scale(.92)"><g clip-path="url(#k)"><g transform="translate(46 0) skewX(-9)">'
    for w,c in ((92,'#05081c'),(80,'#f7f9ff'),(66,'#161b33')): t+=f'<path d="{p}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round" stroke-linecap="butt"/>'
    t+=f'<path d="{p}" fill="none" stroke="#ffc23d" stroke-width="9" stroke-dasharray="30 20" stroke-dashoffset="-8" stroke-linejoin="round"/></g></g></g>'
    # estela de velocidad
    for y,x,l,c in ((214,20,86,'#39dcff'),(252,4,92,'#ffffff'),(290,26,62,'#39dcff'),(328,0,78,'#ff4d8d')): t+=f'<path d="M{x} {y} h{l} l-6 12 h{-l}z" fill="{c}"/>'
    return t
def arco():
    def p(a,r): return 256+r*math.cos(math.radians(a)),262+r*math.sin(math.radians(a))
    o=''
    for a0,a1,c in ((198,290,'#39dcff'),(292,318,'#ffc23d'),(320,342,'#ff3b4e')):
        x0,y0=p(a0,216);x1,y1=p(a1,216); o+=f'<path d="M{x0} {y0} A216 216 0 0 1 {x1} {y1}" fill="none" stroke="{c}" stroke-width="18"/>'
    return o
def svg(body,vb="0 0 512 512"): return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb}">{fondo}{body}</svg>'
open('icono.svg','w').write(svg(f'<clipPath id="r"><rect width="512" height="512" rx="112"/></clipPath><g clip-path="url(#r)">{escena()}{arco()}{eme()}</g>'))
open('fondo.svg','w').write(svg(escena()))
# el primer plano adaptable deja un tercio de margen
open('frente.svg','w').write(svg(f'<g transform="translate(256 262) scale(.66) translate(-256 -262)">{arco()}{eme()}</g>'))
letras='''<g font-family="DejaVu Sans, sans-serif" font-weight="bold" font-style="italic"><text x="470" y="250" font-size="150" fill="#f7f9ff" stroke="#05081c" stroke-width="14" paint-order="stroke" textLength="760">MÁLAGA</text><text x="436" y="400" font-size="150" fill="#ffc23d" stroke="#05081c" stroke-width="14" paint-order="stroke" textLength="640">SPEED</text></g><path d="M1050 372 h170 l-10 22 h-170z" fill="#39dcff"/><path d="M1070 332 h110 l-8 18 h-110z" fill="#ff4d8d"/>'''
open('logo.svg','w').write(svg(f'<g transform="translate(-20 0)">{arco()}{eme()}</g>{letras}',"-30 20 1330 430"))
for a,b,w in (('icono','icono512',512),('icono','icono192',192),('fondo','fondo432',432),('frente','frente432',432),('logo','logo',1000)):
    subprocess.run(['rsvg-convert','-w',str(w),f'{a}.svg','-o',f'{b}.png'],check=True)
