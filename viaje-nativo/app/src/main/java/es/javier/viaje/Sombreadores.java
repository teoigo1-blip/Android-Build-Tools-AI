package es.javier.viaje;

/** Código GLSL ES 3.0. */
final class Sombreadores {
    private static final String CAB = "#version 300 es\nprecision highp float; precision highp sampler2DShadow;\n";

    private static final String RUIDO = "float azar(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n"
            + "float ruido(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);"
            + " return mix(mix(azar(i),azar(i+vec2(1,0)),f.x),mix(azar(i+vec2(0,1)),azar(i+vec2(1,1)),f.x),f.y);}\n"
            + "float fbm(vec2 p){return ruido(p)*.55+ruido(p*2.3)*.3+ruido(p*5.1)*.15;}\n";

    /** Cielo procedural: degradado, sol, nubes y montañas lejanas. */
    private static final String CIELO = "uniform vec3 uSol; uniform float uTarde;\n"
            + "vec3 horizonte(){return mix(vec3(.74,.82,.92),vec3(.86,.56,.52),uTarde);}\n"
            + "vec3 cielo(vec3 r, float montes){ float h=max(r.y,0.);"
            + " vec3 c=mix(horizonte(),mix(vec3(.38,.6,.92),vec3(.40,.40,.66),uTarde),smoothstep(0.,.22,h));"
            + " c=mix(c,mix(vec3(.16,.34,.72),vec3(.13,.17,.38),uTarde),smoothstep(.18,.75,h));"
            + " float s=max(dot(r,uSol),0.);"
            + " c+=mix(vec3(1.,.95,.85)*pow(s,600.)*1.6,vec3(1.,.6,.3)*(pow(s,400.)*1.8+pow(s,12.)*.45),uTarde);"
            + " vec2 q=r.xz/(h+.12); float n=smoothstep(.55,.85,fbm(q*1.3+7.))*smoothstep(.03,.2,h);"
            + " c=mix(c,mix(vec3(1.),vec3(1.,.68,.6),uTarde),n*.6);"
            + " if(montes>.5){ float a=atan(r.x,r.z);"
            + "  float m1=.035+.11*fbm(vec2(a*4.,2.))+.02*ruido(vec2(a*40.,5.));"
            + "  float m2=.012+.055*fbm(vec2(a*7.+9.,4.));"
            + "  if(r.y<m1){ float nieve=smoothstep(m1-.035,m1-.008,r.y+.02*ruido(vec2(a*70.,r.y*90.)));"
            + "   vec3 roca=mix(vec3(.36,.45,.58),vec3(.34,.22,.34),uTarde);"
            + "   vec3 cum=mix(vec3(.88,.91,.96),vec3(1.,.62,.56),uTarde);"
            + "   c=mix(mix(roca,cum,nieve*step(.1,m1)),horizonte(),.3); }"
            + "  if(r.y<m2) c=mix(mix(vec3(.2,.32,.26),vec3(.16,.12,.2),uTarde),horizonte(),.3);"
            + " } return c; }\n";

    static final String VS = "#version 300 es\n"
            + "layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC;"
            + "layout(location=3) in vec2 aU; layout(location=4) in float aM;"
            + "uniform mat4 uVP,uM,uLuz; uniform float uEspejo,uPlano; out vec3 vP,vN,vC; out vec2 vU; out vec4 vS; flat out int vMat;"
            + "void main(){vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; vC=aC; vU=aU; vMat=int(aM+.5);"
            + "vS=uLuz*vec4(w.xyz+vN*.12,1.); if(uEspejo>.5) w.y=2.*uPlano-w.y; gl_Position=uVP*w;}";

    static final String FS = CAB
            + "in vec3 vP,vN,vC; in vec2 vU; in vec4 vS; flat in int vMat; out vec4 o;\n"
            + "uniform sampler2DShadow uSombra; uniform sampler2D uRef; uniform vec3 uOjo,uCoche; uniform vec2 uDir,uTam;"
            + "uniform float uConSombra,uHayRef,uMojado,uEspejo,uPlano,uTiempo; uniform ivec2 uFase;\n"
            + RUIDO + CIELO
            + "float caja(vec2 p,vec2 a,vec2 b){vec2 s=step(a,p)*step(p,b); return s.x*s.y;}\n"
            + "vec3 relieve(vec3 n,float altura){ vec3 dx=dFdx(vP),dy=dFdy(vP); float hx=dFdx(altura),hy=dFdy(altura);"
            + " vec3 r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1);"
            + " return normalize(abs(det)*n-sign(det)*(hx*r1+hy*r2)); }\n"
            + "void main(){ if(uEspejo>.5 && vP.y<uPlano+.3) discard;"
            + " vec3 n=normalize(vN); vec3 v=normalize(uOjo-vP); if(dot(n,v)<0.) n=-n;"
            + " vec3 c=vC; float brillo=0.; float emite=0.; float ao=1.; float refl=0.; float sss=0.; float borde=0.;"
            + " float dist=length(uOjo-vP); float cerca=1.-smoothstep(30.,90.,dist);"
            + " if(vMat==1){ vec2 f=fract(vU); vec2 id=floor(vU);"
            + "  float marco=caja(f,vec2(.24,.14),vec2(.76,.86)); float vidrio=caja(f,vec2(.29,.18),vec2(.71,.81));"
            + "  float persiana=(caja(f,vec2(.14,.18),vec2(.24,.81))+caja(f,vec2(.76,.18),vec2(.86,.81)));"
            + "  c*=.9+.16*fbm(vU*9.); c=mix(c,vec3(.93,.9,.83),marco);"
            + "  c=mix(c,vec3(.07,.1,.15),vidrio); c=mix(c,vec3(.93,.9,.83),vidrio*step(abs(f.x-.5),.015));"
            + "  if(uTarde>.5 && azar(id+vC.rg*31.)>.72){ emite=vidrio*.55; c=mix(c,vec3(1.,.72,.38),vidrio); } else brillo=vidrio*.9;"
            + "  c=mix(c,vec3(.23,.32,.25)*(.8+.4*step(.5,fract(f.y*14.))),persiana*step(.5,azar(vC.rg*7.)));"
            + "  float balcon=step(f.y,.42)*step(.1,f.x)*step(f.x,.9)*step(.3,azar(vC.gb*3.));"
            + "  float reja=max(step(.8,fract(f.x*16.)),step(.38,f.y))*balcon*step(.13,f.y);"
            + "  c=mix(c,vec3(.08),reja); c=mix(c,vec3(.82,.79,.73),balcon*step(f.y,.13)*step(.04,f.y));"
            + "  emite*=1.-reja; ao=1.-.45*balcon*step(f.y,.04)-.3*marco*(1.-vidrio)*step(.81,f.y);"
            + "  n=relieve(n,(-.05*marco+.08*balcon*step(f.y,.13))*cerca); }"
            + " else if(vMat==2){ vec2 f=fract(vU); vec2 b=vU*vec2(5.,14.); b.x+=mod(floor(b.y),2.)*.5;"
            + "  c*=.86+.24*fbm(vU*vec2(14.,34.)); float junta=step(fract(b.y),.08)+step(fract(b.x),.04); c*=1.-.18*junta;"
            + "  float r=length((f-vec2(.5,.62))*vec2(1.,1.4));"
            + "  float arco=max(caja(f,vec2(.3,.12),vec2(.7,.62)),step(r,.2)*step(.62,f.y));"
            + "  float aro=max(caja(f,vec2(.24,.08),vec2(.76,.62)),step(r,.28)*step(.62,f.y));"
            + "  c=mix(c,c*1.18,aro); c=mix(c,vec3(.08,.1,.15),arco); brillo=arco*.6;"
            + "  ao=.6+.4*smoothstep(0.,.4,vU.y);"
            + "  n=relieve(n,(aro*.12-arco*.3-junta*.02+fbm(vU*vec2(30.,70.))*.04)*cerca); }"
            + " else if(vMat==3){ float g=fbm(vP.xz*9.); c=vec3(.16,.165,.18)*(.7+.6*g)+.05*ruido(vP.xz*.5);"
            + "  float grieta=1.-smoothstep(0.,.025,abs(fbm(vP.xz*.45)-.5)); c*=1.-.35*grieta;"
            + "  float charco=smoothstep(.45,.68,fbm(vP.xz*.11+3.));"
            + "  n=relieve(n,(g*.012*(1.-charco*uMojado)-grieta*.006)*cerca);"
            + "  c*=1.-.45*uMojado*(.4+.6*charco); refl=uMojado*mix(.22,.92,charco); brillo=.1+uMojado*.5; }"
            + " else if(vMat==4){ vec2 g=vP.xz*1.6; c*=.86+.22*azar(floor(g))+.08*ruido(vP.xz*11.);"
            + "  float junta=max(step(fract(g.x),.04),step(fract(g.y),.04)); c*=1.-.25*junta; n=relieve(n,-junta*.008*cerca);"
            + "  c*=1.-.25*uMojado; refl=uMojado*.18; }"
            + " else if(vMat==5){ c*=.7+.4*fbm(vP.xz*1.7)+.18*ruido(vP.xz*.13); n=relieve(n,fbm(vP.xz*6.)*.05*cerca); }"
            + " else if(vMat==6){ brillo=1.; borde=1.; }"
            + " else if(vMat==7){ brillo=1.5; borde=.6; }"
            + " else if(vMat==8){ emite=1.6; }"
            + " else if(vMat==9){ int g=int(vU.x+.5); int k=int(vU.y+.5); int f=g==0?uFase.x:uFase.y;"
            + "  if(f==k) emite=1.6; else c*=.14;}"
            + " else if(vMat==10){ vec2 f=fract(vU); vec3 toldo=vC; c=vec3(.56,.52,.47)*(.85+.25*fbm(vU*14.));"
            + "  float esc=caja(f,vec2(.1,0.),vec2(.9,.68)); c=mix(c,mix(vec3(.2,.14,.11),vec3(.95,.78,.48),f.y),esc);"
            + "  emite=esc*uTarde*.3*f.y;"
            + "  c=mix(c,vec3(.1,.11,.13),esc*step(abs(fract(f.x*3.)-.5),.04));"
            + "  float t=caja(f,vec2(.04,.66),vec2(.96,.86)); c=mix(c,toldo*(1.+.6*step(.5,fract(f.x*7.))),t); brillo=esc*.4;"
            + "  emite*=1.-t; ao=(.55+.45*smoothstep(0.,.25,vU.y))*(1.-.4*caja(f,vec2(0.,.56),vec2(1.,.66))); }"
            + " else if(vMat==11){ float h=fbm(vP.xz*3.+vP.y*2.); c*=.65+.7*h; n=relieve(n,h*.25*cerca); sss=1.; }"
            + " else if(vMat==12){ float t=uTiempo*.6;"
            + "  float ola=fbm(vP.xz*.5+vec2(t,t*.4))+fbm(vP.xz*1.3-vec2(t*.7,t));"
            + "  n=relieve(n,ola*.09*cerca);"
            + "  float ca=pow(1.-abs(sin(vP.x*1.7+ruido(vP.xz+t)*4.)*sin(vP.z*1.7+ruido(vP.zx-t)*4.)),8.);"
            + "  c+=vec3(.25,.4,.4)*ca*cerca; refl=.75; brillo=.8; }"
            // contacto: oscurece el suelo bajo el coche
            + " if(vP.y<uCoche.y+.4 && vP.y>uCoche.y-1.){ vec2 d=vP.xz-uCoche.xz; vec2 l=vec2(d.x*uDir.y-d.y*uDir.x, dot(d,uDir));"
            + "  float q=length(max(abs(l)-vec2(.55,1.7),0.)); ao*=1.-.62*(1.-smoothstep(0.,1.1,q)); }"
            + " float s=1.; if(uConSombra>.5){ vec3 q=vS.xyz/vS.w*.5+.5;"
            + "  if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){ s=0.; float t=1./2048.; float giro=azar(gl_FragCoord.xy)*6.28;"
            + "   for(int i=0;i<12;i++){ float a=giro+float(i)*2.4; float r=sqrt(float(i)+.5)*1.1;"
            + "    s+=texture(uSombra,vec3(q.xy+vec2(cos(a),sin(a))*r*t,q.z-.0015)); } s/=12.; }}"
            + " float dif=max(dot(n,uSol),0.)*s;"
            + " vec3 luz=mix(vec3(1.2,1.1,.95),vec3(1.45,.82,.5),uTarde);"
            // luz indirecta aproximada: cielo desde arriba y rebote cálido desde el suelo
            + " vec3 amb=mix(mix(vec3(.42,.36,.3),vec3(.3,.2,.2),uTarde),mix(vec3(.6,.7,.88),vec3(.46,.45,.66),uTarde),n.y*.5+.5);"
            + " vec3 col=c*(amb*.85*ao+luz*dif*mix(1.,ao,.6));"
            + " float fr=pow(1.-max(dot(n,v),0.),5.);"
            + " if(sss>0.) col+=c*luz*pow(max(dot(-v,uSol),0.),3.)*1.1*(.35+.65*s);"
            + " if(refl>0.){ vec3 r=reflect(-v,n); vec3 ref=cielo(r,1.);"
            + "  if(uHayRef>.5){ vec2 uv=gl_FragCoord.xy/uTam+n.xz*.06; ref=texture(uRef,uv).rgb*2.; }"
            + "  col=mix(col,ref,clamp(refl*(.16+.84*pow(1.-max(dot(n,v),0.),3.)),0.,.92)); }"
            + " if(brillo>0.){ vec3 r=reflect(-v,n);"
            + "  if(refl<=0.) col=mix(col,cielo(r,1.),clamp(brillo*(.08+fr*.7),0.,.75));"
            + "  col+=luz*pow(max(dot(r,uSol),0.),vMat==3?30.:90.)*brillo*s; }"
            + " if(borde>0.) col+=mix(vec3(.5,.65,.9),vec3(1.,.5,.35),uTarde)*pow(1.-max(dot(n,v),0.),3.)*.55*borde;"
            + " if(emite>0.) col=mix(col,c*(.7+emite*.8),min(emite*2.,1.));"
            // niebla con densidad por altura y halo hacia el sol
            + " float bajo=exp(-max(vP.y-uPlano,0.)*.07);"
            + " float niebla=1.-exp(-max(dist-18.,0.)*mix(.0022,.0042,uTarde)*(.4+.6*bajo));"
            + " vec3 cn=horizonte()+mix(vec3(.1),vec3(.45,.2,.05),uTarde)*pow(max(dot(-v,uSol),0.),6.);"
            + " col=mix(col,cn,clamp(max(niebla,smoothstep(380.,580.,dist)),0.,1.));"
            + " o=vec4(clamp(col*.5,0.,1.),1.); }";

    static final String VS_SOMBRA = "#version 300 es\nlayout(location=0) in vec3 aP; uniform mat4 uVP,uM;"
            + "void main(){gl_Position=uVP*uM*vec4(aP,1.);}";
    static final String FS_SOMBRA = "#version 300 es\nprecision mediump float; void main(){}";

    static final String VS_PANTALLA = "#version 300 es\nout vec2 vU; void main(){"
            + "vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vU=p; gl_Position=vec4(p*2.-1.,.999999,1.);}";

    static final String FS_CIELO = CAB + "in vec2 vU; out vec4 o; uniform mat4 uInv; uniform vec3 uOjo;\n"
            + RUIDO + CIELO
            + "void main(){ vec4 p=uInv*vec4(vU*2.-1.,1.,1.); vec3 r=normalize(p.xyz/p.w-uOjo);"
            + " o=vec4(clamp(cielo(r,1.)*.5,0.,1.),1.); }";

    /** Extrae lo brillante (paso 0) o desenfoca en la dirección uD. */
    static final String FS_BRILLO = CAB + "in vec2 vU; out vec4 o; uniform sampler2D uT; uniform vec2 uD; uniform float uExtraer;"
            + "void main(){ vec3 c; if(uExtraer>.5){ c=texture(uT,vU).rgb*2.; c*=smoothstep(.95,1.5,max(c.r,max(c.g,c.b))); c*=.5; }"
            + " else { c=texture(uT,vU).rgb*.227;"
            + "  c+=(texture(uT,vU+uD*1.385).rgb+texture(uT,vU-uD*1.385).rgb)*.316;"
            + "  c+=(texture(uT,vU+uD*3.231).rgb+texture(uT,vU-uD*3.231).rgb)*.070; }"
            + " o=vec4(c,1.); }";

    /** Antialias, resplandor, tono ACES y etalonaje. */
    static final String FS_FINAL = CAB + "in vec2 vU; out vec4 o; uniform sampler2D uT,uB; uniform vec2 uPx; uniform float uBloom,uTarde;"
            + "float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}"
            + "void main(){ vec3 m=texture(uT,vU).rgb;"
            + " vec3 a=texture(uT,vU+vec2(-uPx.x,-uPx.y)).rgb, b=texture(uT,vU+vec2(uPx.x,-uPx.y)).rgb;"
            + " vec3 c=texture(uT,vU+vec2(-uPx.x,uPx.y)).rgb, d=texture(uT,vU+uPx).rgb;"
            + " float lm=luma(m), mn=min(lm,min(min(luma(a),luma(b)),min(luma(c),luma(d)))), mx=max(lm,max(max(luma(a),luma(b)),max(luma(c),luma(d))));"
            + " if(mx-mn>.06) m=mix(m,(a+b+c+d)*.25,.55);"
            + " vec3 col=(m+texture(uB,vU).rgb*uBloom)*2.;"
            + " col*=.92; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);"
            + " float l=luma(col); col=mix(vec3(l),col,1.08);"
            + " col+=uTarde*(vec3(-.01,-.005,.025)*(1.-l)+vec3(.025,.005,-.02)*l);"
            + " vec2 q=vU-.5; col*=1.-dot(q,q)*.45;"
            + " o=vec4(clamp(col,0.,1.),1.); }";
}
