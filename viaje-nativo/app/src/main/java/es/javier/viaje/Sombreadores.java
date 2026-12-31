package es.javier.viaje;

/** Código GLSL ES 3.0. */
final class Sombreadores {
    private static final String CAB = "#version 300 es\nprecision highp float; precision highp sampler2DShadow;\n";

    private static final String RUIDO = "uniform sampler2D uRuido;\n"
            + "float azar(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n"
            + "float ruido(vec2 p){return textureLod(uRuido,p/32.,0.).r;}\n"
            // tres octavas; la textura ya está filtrada, así que cuesta tres lecturas
            + "float fbm(vec2 p){return textureLod(uRuido,p/32.,0.).r*.55+textureLod(uRuido,p*2.3/32.,0.).g*.3+textureLod(uRuido,p*5.1/32.,0.).r*.15;}\n";

    private static final String HORIZONTE = "vec3 horizonte(){return mix(mix(vec3(.74,.82,.92),vec3(.86,.56,.52),uTarde),vec3(.13,.1,.13),uNoche);}\n";

    /** Cielo procedural: degradado, sol, nubes y montañas lejanas. */
    private static final String CIELO = "uniform vec3 uSol; uniform float uTarde,uNoche; uniform vec2 uDesp;\n"
            + HORIZONTE
            + "vec3 cielo(vec3 r, float montes){ float h=max(r.y,0.);"
            + " vec3 c=mix(horizonte(),mix(vec3(.38,.6,.92),vec3(.40,.40,.66),uTarde),smoothstep(0.,.22,h));"
            + " c=mix(c,mix(vec3(.16,.34,.72),vec3(.13,.17,.38),uTarde),smoothstep(.18,.75,h));"
            + " float s=max(dot(r,uSol),0.);"
            + " c+=mix(vec3(1.,.95,.85)*pow(s,600.)*1.6,vec3(1.,.6,.3)*(pow(s,400.)*1.8+pow(s,12.)*.45),uTarde);"
            + " vec2 q=r.xz/(h+.12); float n=smoothstep(.55,.85,fbm(q*1.3+7.))*smoothstep(.03,.2,h);"
            + " c=mix(c,mix(vec3(1.),vec3(1.,.68,.6),uTarde),n*.6);"
            + " if(uNoche>.5){ c=mix(horizonte(),vec3(.028,.05,.125),smoothstep(0.,.2,h)); c=mix(c,vec3(.008,.014,.045),smoothstep(.2,.8,h));"
            // resplandor cálido de la ciudad sobre el horizonte
            + "  c+=vec3(.2,.1,.035)*exp(-h*13.)*(.75+.5*fbm(vec2(atan(r.x,r.z)*3.,1.)));"
            + "  vec2 e=vec2(atan(r.x,r.z)*140.,r.y*140.); c+=vec3(.35,.4,.55)*step(.9975,azar(floor(e)))*step(length(fract(e)-.5),.18)*step(.3,h);"
            + "  c+=vec3(.85,.9,1.)*(smoothstep(.9993,.9996,s)+pow(s,200.)*.12); }"
            // tres capas que se desplazan a distinta velocidad: sierra, colinas y ciudad lejana
            + " if(montes>.5){ float a=atan(r.x,r.z); vec2 lado=vec2(cos(a),-sin(a));"
            + "  float d=dot(uDesp,lado);"
            + "  float a1=a+d/5200., a2=a+d/2400., a3=a+d/1100.;"
            + "  float m1=.04+.2*(fbm(vec2(a1*4.,2.))-.4)+.06+.02*ruido(vec2(a1*40.,5.));"
            + "  float m2=.028+.11*(fbm(vec2(a2*7.+9.,4.))-.45)+.012;"
            + "  float torre=floor(a3*46.); float m3=.006+.05*pow(azar(vec2(torre,1.)),2.)*step(.35,azar(vec2(torre,9.)));"
            + "  if(r.y<m1){ float nieve=smoothstep(m1-.035,m1-.008,r.y+.03*(ruido(vec2(a1*70.,r.y*90.))-.5));"
            + "   vec3 roca=mix(vec3(.36,.45,.58),vec3(.34,.22,.34),uTarde)*(.9+.3*fbm(vec2(a1*30.,r.y*60.)));"
            + "   vec3 cum=mix(vec3(.88,.91,.96),vec3(1.,.62,.56),uTarde);"
            + "   c=mix(mix(roca,cum,nieve*step(.1,m1)),horizonte(),.55); }"
            + "  if(r.y<m2) c=mix(mix(vec3(.17,.3,.24),vec3(.17,.12,.22),uTarde)*(.8+.5*fbm(vec2(a2*60.,r.y*120.))),horizonte(),.34);"
            + "  if(r.y<m3 && r.y>-.02){ vec3 muro=mix(vec3(.2,.24,.31),vec3(.24,.16,.24),uTarde)*(.85+.3*azar(vec2(torre,4.)));"
            + "   float ven=step(.55,fract(a3*46.*5.))*step(.5,fract(r.y*190.))*step(.6,azar(floor(vec2(a3*230.,r.y*190.))));"
            + "   c=mix(mix(muro,horizonte(),.2),vec3(1.,.76,.45),ven*max(uNoche,uTarde*.7)); }"
            + "  if(uNoche>.5 && r.y<max(m1,m2)) c=mix(c,vec3(.02,.025,.045),.8);"
            + " } return c; }\n";

    static final String HOJA = "bool hueco(vec2 u){ vec2 f=vec2(fract(u.x*.5)*2.,u.y); float s=floor(u.x*.5);"
            + " float r=length(f-.5)*2.; vec2 g=f*6.+s*vec2(3.7,1.9); vec2 i=floor(g), d=fract(g)-.5;"
            + " float a=fract(sin(dot(i,vec2(12.9898,78.233)))*43758.5453); float b=fract(a*17.31);"
            + " d+=vec2(a-.5,b-.5)*.5; float t=a*6.28; d=mat2(cos(t),-sin(t),sin(t),cos(t))*d;"
            + " return r>1.||length(d*vec2(1.,1.9))>.66-r*r*.22; }\n";

    static final String VS = "#version 300 es\n"
            + "layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC;"
            + "layout(location=3) in vec2 aU; layout(location=4) in float aM;"
            + "uniform mat4 uVP,uM,uLuz; uniform float uEspejo,uPlano; out vec3 vP,vN,vC; out vec2 vU; out vec4 vS; flat out int vMat; flat out float vId;"
            + "void main(){vec4 w=uM*vec4(aP,1.); vP=w.xyz; vN=mat3(uM)*aN; vC=aC; vU=aU; vMat=int(aM+.5); vId=floor(fract(aM)*32.+.5);"
            + "vS=uLuz*vec4(w.xyz+vN*.12,1.); if(uEspejo>.5) w.y=2.*uPlano-w.y; gl_Position=uVP*w;}";

    private static final String CUERPO_FS = ""
            + "in vec3 vP,vN,vC; in vec2 vU; in vec4 vS; flat in int vMat; flat in float vId; out vec4 o;\n"
            + "uniform sampler2DShadow uSombra; uniform samplerCube uCubo; uniform vec3 uOjo,uCoche; uniform vec2 uDir,uTam;"
            + "uniform float uTarde,uNoche,uConSombra,uFreno,uMojado,uPlano,uTiempo,uRecorta,uEnTunel; uniform vec3 uSol; uniform ivec2 uFase;\n"
            + "uniform vec4 uTun[16]; uniform vec3 uTunY[16]; uniform int uNTun; uniform vec3 uFarol[16]; uniform int uNFarol;\n"
            // nivel de mipmap según la distancia: explícito, sin depender de derivadas dentro de ramas
            + "float gLod=0.;\n" + RUIDO.replace(",0.)", ",gLod)")
            + HORIZONTE + HOJA
            + "vec3 cubo(vec3 r,float rug){ return textureLod(uCubo,r,rug*5.).rgb*2.; }\n"
            + "float ggx(vec3 n,vec3 v,vec3 l,float rug){ vec3 h=normalize(v+l); float nh=max(dot(n,h),0.), nl=max(dot(n,l),0.), nv=max(dot(n,v),.05);"
            + " float a=rug*rug, a2=a*a, d=nh*nh*(a2-1.)+1.; float D=a2/(3.14159*d*d); float k=a*.5;"
            + " float G=nl/(nl*(1.-k)+k)*nv/(nv*(1.-k)+k); float F=.04+.96*pow(1.-max(dot(h,v),0.),5.);"
            + " return D*G*F/(4.*nv+.0001); }\n"
            + "float caja(vec2 p,vec2 a,vec2 b){vec2 s=step(a,p)*step(p,b); return s.x*s.y;}\n"
            + "vec3 relieve(vec3 n,float altura){ vec3 dx=dFdx(vP),dy=dFdy(vP); float hx=dFdx(altura),hy=dFdy(altura);"
            + " vec3 r1=cross(dy,n),r2=cross(n,dx); float det=dot(dx,r1);"
            + " return normalize(abs(det)*n-sign(det)*(hx*r1+hy*r2)); }\n"
            + "void main(){ gLod=clamp(log2(max(length(uOjo-vP),1.)/14.),0.,4.);"
            // humo y chispas
            + "\n#ifdef RECORTE\n"
            + " if(vMat==20){ vec2 q=vU*2.-1.; float r=dot(q,q); if(r>1.) discard; float a=vN.x*(1.-r)*(.6+.4*ruido(vU*6.+vC.r*9.));"
            + "  o=vec4(vC*(uNoche>.5?.3:uTarde>.5?.6:.75)*.5,a); return; }"
            + " if(vMat==21){ vec2 q=vU*2.-1.; o=vec4(vC*.9,vN.x*max(1.-dot(q,q)*.8,0.)); return; }"
            + " if(vMat==19 && (hueco(vU) || length(uOjo-vP)<4.5)) discard;"
            // abre el terreno donde pasa un túnel
            + " if(uRecorta>.5 && vMat!=13 && vMat!=14 && vMat!=8) for(int i=0;i<uNTun;i++){ vec2 a=uTun[i].xy,d=uTun[i].zw-a;"
            + "  float k=dot(vP.xz-a,d)/dot(d,d); if(k<0.||k>1.) continue; float y=mix(uTunY[i].x,uTunY[i].y,k);"
            + "  if(length(vP.xz-a-d*k)<uTunY[i].z && vP.y>y-1.5 && vP.y<y+4.9) discard; }"
            + "\n#endif\n"
            + " vec3 n=normalize(vN); vec3 v=normalize(uOjo-vP); if(dot(n,v)<0.) n=-n;"
            + " vec3 c=vC; float brillo=0.; float emite=0.; float ao=1.; float refl=0.; float sss=0.; float borde=0.;"
            + " float dist=length(uOjo-vP); float cerca=1.-smoothstep(30.,90.,dist);"
            // kits de fachada: popular (1), histórico (22), ensanche (23), moderno (24) e industrial (25)
            + " bool fach=vMat==1||vMat>=22; float ka=fract(vId*.381+.13), kb=fract(vId*.617+.29);"
            + " if(fach){ vec2 f=fract(vU); vec2 id=floor(vU); float vidrio=0., marco=0., reja=0., alto=0.; vec3 luzV=vec3(1.,.72,.38);"
            + "  float encendida=step(.62+.22*kb-.25*uNoche,azar(id+vec2(vId*7.3,vId)));"
            + "  c*=.9+.16*fbm(vU*9.+vId);"
            + "  if(vMat==24){"
            + "   vidrio=ka<.5?step(.36,f.y)*step(f.y,.86):caja(f,vec2(.1,.16),vec2(.9,.86));"
            + "   marco=ka<.5?vidrio*step(abs(fract(f.x*2.)-.5),.03):vidrio*(step(abs(f.x-.5),.012)+step(abs(f.y-.34),.012));"
            + "   c*=1.-.14*(step(f.y,.02)+step(f.x,.01))*cerca;"
            + "   c=mix(c,mix(vec3(.08,.16,.24),vec3(.18,.34,.46),f.y+.2*kb),vidrio); c=mix(c,vec3(.55,.58,.62),marco);"
            + "   if(kb>.5) luzV=vec3(.82,.89,1.); }"
            + "  else if(vMat==25){"
            + "   c*=.84+.2*step(.5,fract(f.x*(7.+6.*ka)))*cerca+.1*(1.-cerca);"
            + "   vidrio=caja(f,vec2(.14,.62),vec2(.86,.82))*step(.45,azar(id+vec2(vId)))*step(.5,id.y+step(.55,azar(vec2(vId,id.x))));"
            + "   float porton=step(id.y,.5)*caja(f,vec2(.16,0.),vec2(.84,.74))*step(azar(vec2(id.x,vId+3.)),.45);"
            + "   c=mix(c,(kb<.5?vec3(.24,.34,.46):vec3(.42,.43,.45))*(.75+.3*step(.3,fract(f.y*11.))),porton);"
            + "   c=mix(c,vec3(.1,.15,.2),vidrio); encendida*=.6;"
            + "   c=mix(c,vec3(.36,.2,.1),.35*smoothstep(.62,.9,fbm(vec2(vU.x*4.,vU.y*.7)+vId))*cerca); }"
            + "  else {"
            + "   float mx=vMat==23?.26+.05*ka:.22+.08*ka; float ya=vMat==1?.18:.1; float yb=vMat==1?.8:.84;"
            + "   marco=caja(f,vec2(mx-.05,ya-.04),vec2(1.-mx+.05,yb+.05)); vidrio=caja(f,vec2(mx,ya),vec2(1.-mx,yb));"
            + "   vec3 piedra=vMat==22?vec3(.93,.88,.76):vec3(.93,.9,.83);"
            + "   c=mix(c,piedra,marco);"
            + "   if(vMat==22){ float dintel=caja(f,vec2(mx-.09,yb+.05),vec2(1.-mx+.09,yb+.1)); c=mix(c,piedra*.9,dintel); alto+=.06*dintel; }"
            + "   if(vMat==23&&kb<.4){ vec2 b=vU*vec2(7.,13.); b.x+=mod(floor(b.y),2.)*.5; float j=max(step(fract(b.y),.14),step(fract(b.x),.07));"
            + "    c=mix(c,mix(vec3(.55,.27,.18)*(.8+.35*azar(floor(b))),vec3(.7,.66,.6),j),(1.-marco)*cerca); }"
            + "   c=mix(c,vec3(.07,.1,.15),vidrio); c=mix(c,piedra,vidrio*step(abs(f.x-.5),.015));"
            + "   vec3 hoja=kb<.33?vec3(.23,.32,.25):kb<.66?vec3(.38,.24,.15):vec3(.2,.3,.42);"
            + "   float persiana=caja(f,vec2(mx-.12,ya),vec2(mx-.02,yb))+caja(f,vec2(1.-mx+.02,ya),vec2(1.-mx+.12,yb));"
            + "   c=mix(c,hoja*(.8+.4*step(.5,fract(f.y*14.))),persiana*step(vMat==23?.8:.35,azar(id*1.7+vec2(vId))));"
            // trim: banda de forjado entre plantas
            + "   float banda=step(f.y,.045); c=mix(c,piedra*.92,banda*step(1.5,float(vMat))); alto+=.05*banda;"
            + "   if(vMat==1){ float balcon=step(f.y,.42)*step(.1,f.x)*step(f.x,.9)*step(.55,azar(id+vec2(vId*2.1)));"
            + "    reja=max(step(.8,fract(f.x*16.)),step(.38,f.y))*balcon*step(.13,f.y); c=mix(c,vec3(.08),reja); } }"
            + "  if(uTarde+uNoche>.5 && encendida>.5){ emite=vidrio*(1.-marco*step(23.5,float(vMat)))*.55*(1.-reja); c=mix(c,luzV,vidrio*(1.-reja)*.9); }"
            + "  else brillo=vidrio*(vMat==24?1.3:.9);"
            + "  ao=1.-.3*marco*(1.-vidrio)*step(.81,f.y);"
            + "  n=relieve(n,(alto-.05*marco*step(float(vMat),23.5))*cerca);"
            // suciedad que escurre y humedad en la primera planta
            + "  c*=1.-.22*smoothstep(.55,.95,fbm(vec2(vU.x*5.+vId,vU.y*.6)))*(1.-vidrio)*cerca;"
            + "  if(id.y<.5) c*=mix(.84,1.,smoothstep(0.,.4,f.y+.12*fbm(vU*7.))); }"
            + " else if(vMat==2){ vec2 f=fract(vU); vec2 b=vU*vec2(5.,14.); b.x+=mod(floor(b.y),2.)*.5;"
            + "  c*=.86+.24*fbm(vU*vec2(14.,34.)); float junta=step(fract(b.y),.08)+step(fract(b.x),.04); c*=1.-.18*junta;"
            + "  float r=length((f-vec2(.5,.62))*vec2(1.,1.4));"
            + "  float arco=max(caja(f,vec2(.3,.12),vec2(.7,.62)),step(r,.2)*step(.62,f.y));"
            + "  float aro=max(caja(f,vec2(.24,.08),vec2(.76,.62)),step(r,.28)*step(.62,f.y));"
            + "  c=mix(c,c*1.18,aro); c=mix(c,vec3(.08,.1,.15),arco); brillo=arco*.6;"
            + "  ao=.6+.4*smoothstep(0.,.4,vU.y);"
            + "  n=relieve(n,(aro*.12-arco*.3-junta*.02+fbm(vU*vec2(30.,70.))*.04)*cerca); }"
            + " else if(vMat==3){ float g=fbm(vP.xz*9.); c=vec3(.15,.155,.17)*(.7+.6*g)+.05*ruido(vP.xz*.5);"
            + "  float arido=azar(floor(vP.xz*60.)); c+=(step(.92,arido)*.06-step(arido,.1)*.035)*(1.-smoothstep(10.,35.,dist));"
            + "  c*=.86+.28*smoothstep(.3,.7,fbm(vP.xz*.055+11.));"
            + "  float grieta=1.-smoothstep(0.,.025,abs(fbm(vP.xz*.45)-.5)); c*=1.-.35*grieta;"
            + "  float charco=smoothstep(.45,.68,fbm(vP.xz*.11+3.));"
            + "  n=relieve(n,(g*.012*(1.-charco*uMojado)-grieta*.006)*cerca);"
            + "  c*=1.-.45*uMojado*(.4+.6*charco); refl=uMojado*mix(.22,.92,charco); brillo=.1+uMojado*.5; }"
            + " else if(vMat==4){ vec2 g=vP.xz*1.6; c*=.86+.22*azar(floor(g))+.08*ruido(vP.xz*11.);"
            + "  float junta=max(step(fract(g.x),.04),step(fract(g.y),.04)); c*=1.-.25*junta; n=relieve(n,-junta*.008*cerca);"
            + "  c*=1.-.25*uMojado; refl=uMojado*.18; }"
            + " else if(vMat==5){ c*=.7+.4*fbm(vP.xz*1.7)+.18*ruido(vP.xz*.13); n=relieve(n,fbm(vP.xz*6.)*.05*cerca); }"
            + " else if(vMat==6){ brillo=.6; borde=.8; }"
            + " else if(vMat==7){ brillo=1.5; borde=.6; }"
            + " else if(vMat==16){ float fl=azar(gl_FragCoord.xy*.37); c*=.82+.3*fl*cerca+.18*max(dot(n,v),0.); brillo=1.8; borde=1.; }"
            + " else if(vMat==18){ brillo=.4; borde=.5; }"
            + " else if(vMat==8){ emite=1.6; if(c.r>.6 && c.g<.25){ float lente=.6+.4*step(.3,fract(vP.y*38.));"
            + "   c*=lente*(.75+.5*pow(max(dot(n,v),0.),3.)); emite=(length(vP.xz-uCoche.xz)<3.2 && uFreno>.5)?2.8:1.5; } }"
            + " else if(vMat==9){ int g=int(vU.x+.5); int k=int(vU.y+.5); int f=g==0?uFase.x:uFase.y;"
            + "  if(f==k) emite=1.6; else c*=.14;}"
            + " else if(vMat==10){ vec2 f=fract(vU); vec3 toldo=vC; c=vec3(.56,.52,.47)*(.85+.25*fbm(vU*14.));"
            + "  float esc=caja(f,vec2(.1,0.),vec2(.9,.68)); c=mix(c,mix(vec3(.2,.14,.11),vec3(.95,.78,.48),f.y),esc);"
            + "  emite=esc*max(uTarde*.3,uNoche*.7)*f.y*step(.2,fract(azar(floor(vU))+vId*.19));"
            + "  c=mix(c,vec3(.1,.11,.13),esc*step(abs(fract(f.x*3.)-.5),.04));"
            + "  float t=caja(f,vec2(.04,.66),vec2(.96,.86)); c=mix(c,toldo*(1.+.6*step(.5,fract(f.x*7.))),t); brillo=esc*.4;"
            + "  emite*=1.-t; ao=(.55+.45*smoothstep(0.,.25,vU.y))*(1.-.4*caja(f,vec2(0.,.56),vec2(1.,.66)));"
            + "  c*=1.-.35*(1.-smoothstep(0.,.22,vU.y))*fbm(vU*22.+vId); }"
            + " else if(vMat==19){ c*=.72+.55*fbm(vU*vec2(7.,9.)); sss=1.; }"
            + " else if(vMat==11){ float h=fbm(vP.xz*3.+vP.y*2.); c*=.65+.7*h; n=relieve(n,h*.25*cerca); sss=1.; }"
            + " else if(vMat==12){ float t=uTiempo*.6;"
            + "  float ola=fbm(vP.xz*.5+vec2(t,t*.4))+fbm(vP.xz*1.3-vec2(t*.7,t));"
            + "  n=relieve(n,ola*.09*cerca);"
            + "  float ca=pow(1.-abs(sin(vP.x*1.7+ruido(vP.xz+t)*4.)*sin(vP.z*1.7+ruido(vP.zx-t)*4.)),8.);"
            + "  c+=vec3(.25,.4,.4)*ca*cerca; refl=.75; brillo=.8; }"
            + " else if(vMat==13){ vec2 g=vec2(vU.x*1.5,vU.y*2.); c*=.85+.2*ruido(vU*7.);"
            + "  c*=1.-.2*max(step(fract(g.x),.04),step(fract(g.y),.05)); float banda=step(1.,vU.y)*step(vU.y,1.3);"
            + "  c=mix(c,vec3(.95,.55,.1),banda); }"
            + " else if(vMat==14){ c*=.75+.45*fbm(vP.xz*8.); }"
            + " else if(vMat==15){ vec2 g=vec2(vU.x*4.,vU.y*3.5); g.x+=mod(floor(g.y),2.)*.5;"
            + "  float t=sin(fract(g.x)*3.14159); c*=(.6+.45*t)*(.85+.25*azar(floor(g)))*(1.-.3*step(fract(g.y),.12));"
            + "  n=relieve(n,t*.05*cerca); }"
            + " float s=1.; if(uConSombra>.5){ vec3 q=vS.xyz/vS.w*.5+.5;"
            + "  if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.&&q.z<1.){ s=0.; float t=1./2048.; float giro=azar(gl_FragCoord.xy)*6.28;"
            + "   for(int i=0;i<12;i++){ float a=giro+float(i)*2.4; float r=sqrt(float(i)+.5)*1.1;"
            + "    s+=texture(uSombra,vec3(q.xy+vec2(cos(a),sin(a))*r*t,q.z-.0015)); } s/=12.; }}"
            + " float dif=max(dot(n,uSol),0.)*s;"
            + " vec3 luz=mix(mix(vec3(1.2,1.1,.95),vec3(1.45,.82,.5),uTarde),vec3(.12,.16,.28),uNoche);"
            // luz indirecta aproximada: cielo desde arriba y rebote cálido desde el suelo
            + " vec3 amb=mix(mix(vec3(.42,.36,.3),vec3(.3,.2,.2),uTarde),mix(vec3(.6,.7,.88),vec3(.46,.45,.66),uTarde),n.y*.5+.5);"
            + " amb=mix(amb,vec3(.1,.12,.2),uNoche);"
            + " vec3 col=c*(amb*.85*ao+luz*dif*mix(1.,ao,.6));"
            + " if(vMat==13||vMat==14||(uEnTunel>.5&&uRecorta<.5)){ float p=.5+.5*cos((vP.x+vP.z)*.55); col=c*vec3(1.,.82,.58)*(.55+.4*p)*(vMat==14?1.2:1.); }"
            // faros del coche
            + " if((uNoche>.5||uEnTunel>.5) && uRecorta>.5){ vec2 q=vP.xz-uCoche.xz; float al=dot(q,uDir), la=abs(q.x*uDir.y-q.y*uDir.x);"
            + "  float haz=smoothstep(1.5,5.,al)*(1.-smoothstep(12.,48.,al))*(1.-smoothstep(1.+al*.12,2.5+al*.32,la))*(1.-smoothstep(2.,7.,vP.y-uCoche.y));"
            + "  col+=c*vec3(1.,.93,.78)*haz*1.6*(.35+.65*max(dot(n,normalize(vec3(-uDir.x,.45,-uDir.y))),0.)); }"
            + " if(uNoche>.5) for(int i=0;i<uNFarol;i++){ vec3 d=uFarol[i]-vP; float q=dot(d,d); if(q>260.) continue;"
            + "  float a=(1.-q/260.); col+=c*vec3(1.,.74,.42)*a*a*1.5*(.3+.7*max(dot(n,d*inversesqrt(q)),0.)); }"
            + " float fr=pow(1.-max(dot(n,v),0.),5.);"
            + " if(sss>0.) col+=c*luz*pow(max(dot(-v,uSol),0.),3.)*1.1*(.35+.65*s);"
            + " if(refl>0.){ vec3 r=reflect(-v,n); vec3 ref=cubo(r,vMat==3?mix(.45,.03,refl):.15);"
            + "  col=mix(col,ref,clamp(refl*(.16+.84*pow(1.-max(dot(n,v),0.),3.)),0.,.92)); }"
            + " if(brillo>0.){ vec3 r=reflect(-v,n);"
            + "  if(refl<=0.) col=mix(col,cubo(r,.04),clamp(brillo*(.08+fr*.7),0.,.75));"
            + "  float rug=vMat==3?mix(.55,.22,uMojado):vMat==6?.16:vMat==7?.07:vMat==16?.24:fach?.1:.32;"
            + "  col+=luz*min(ggx(n,v,uSol,rug)*brillo*2.4,3.)*s; }"
            // los farolillos y faros también brillan en asfalto mojado y chapa
            + " if(uNoche>.5 && brillo>0.) for(int i=0;i<uNFarol;i++){ vec3 d=uFarol[i]-vP; float q=dot(d,d); if(q>700.) continue;"
            + "  col+=vec3(1.,.76,.45)*min(ggx(n,v,d*inversesqrt(q),.28)*brillo*1.6,1.2)*(1.-q/700.); }"
            + " if(vMat==18){ vec3 r=reflect(-v,n); col=mix(col,cubo(r,.2)*(.25+c*1.35),.85); }"
            + " if(vMat==16){ vec3 r=reflect(-v,n); col=mix(col,cubo(r,.06)*(.4+c),.3+.4*fr); }"
            // barniz sobre la pintura
            + " if(vMat==6||vMat==16){ vec3 r=reflect(-v,n); col=mix(col,cubo(r,.06),.07+.55*fr); col+=luz*pow(max(dot(r,uSol),0.),500.)*2.2*s; }"
            + " if(vMat==7){ vec3 r=reflect(-v,n); col=mix(col,cubo(r,.06),.28+.55*fr); }"
            + " if(vMat==18){ vec3 r=reflect(-v,n); col=mix(col,cubo(r,.06)*(.3+c*1.3),.6); }"
            + " if(borde>0.) col+=mix(vec3(.5,.65,.9),vec3(1.,.5,.35),uTarde)*pow(1.-max(dot(n,v),0.),3.)*.55*borde;"
            + " if(uNoche>.5 && emite>0.) emite*=1.25;"
            + " if(emite>0.) col=mix(col,c*(.7+emite*.8),min(emite*2.,1.));"
            // niebla con densidad por altura y halo hacia el sol
            + " float bajo=exp(-max(vP.y-uPlano,0.)*.07);"
            + " float niebla=1.-exp(-max(dist-18.,0.)*mix(mix(.0014,.0028,uTarde),.0034,uNoche)*(.4+.6*bajo));"
            + " vec3 cn=horizonte()+mix(vec3(.1),vec3(.45,.2,.05),uTarde)*(1.-uNoche)*pow(max(dot(-v,uSol),0.),6.);"
            + " if(uEnTunel>.5) niebla*=.2;"
            + " col=mix(col,cn,clamp(max(niebla,smoothstep(700.,1050.,dist)),0.,1.));"
            + " o=vec4(clamp(col*.5,0.,1.),1.); }";

    static final String FS = CAB + "#define RECORTE\n" + CUERPO_FS;
    /** Sin descartes: la GPU puede saltarse lo que queda tapado. */
    static final String FS_OPACO = CAB + CUERPO_FS;

    static final String VS_SOMBRA = "#version 300 es\nlayout(location=0) in vec3 aP; layout(location=3) in vec2 aU; layout(location=4) in float aM; uniform mat4 uVP,uM; out vec2 vU; flat out int vMat;"
            + "void main(){vU=aU; vMat=int(aM+.5); gl_Position=uVP*uM*vec4(aP,1.);}";
    static final String FS_SOMBRA = "#version 300 es\nprecision highp float; in vec2 vU; flat in int vMat;\n"
            + HOJA + "void main(){ if(vMat==19&&hueco(vU)) discard; }";

    static final String VS_PANTALLA = "#version 300 es\nout vec2 vU; void main(){"
            + "vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vU=p; gl_Position=vec4(p*2.-1.,.999999,1.);}";

    static final String FS_CIELO = CAB + "in vec2 vU; out vec4 o; uniform mat4 uInv; uniform vec3 uOjo; uniform float uEntorno;\n"
            + RUIDO + CIELO
            + "float az2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n"
            // entorno para reflejos: horizonte brillante y siluetas de edificios
            + "vec3 entorno(vec3 r){ vec3 c=cielo(r,1.); float a=atan(r.x,r.z); float alto=.05+.2*az2(vec2(floor(a*9.),3.));"
            + " float casa=step(r.y,alto)*step(-.02,r.y); vec3 muro=mix(vec3(.16,.17,.2),vec3(.55,.5,.45),az2(vec2(floor(a*9.),8.)));"
            + " float ven=step(.6,fract(a*14.))*step(.5,fract(r.y*22.)); muro=mix(muro,uNoche>.5?vec3(1.,.75,.4)*1.4:muro*.45,ven);"
            + " c=mix(c,muro*(uNoche>.5?.35:1.),casa); c+=vec3(.6,.65,.7)*(1.-smoothstep(0.,.035,abs(r.y-.015)))*(uNoche>.5?.15:.55);"
            + " if(r.y<-.02) c=mix(c,vec3(.07,.07,.08),smoothstep(-.02,-.1,r.y)); return c; }\n"
            + "void main(){ vec4 p=uInv*vec4(vU*2.-1.,1.,1.); vec3 r=normalize(p.xyz/p.w-uOjo);"
            + " o=vec4(clamp((uEntorno>.5?entorno(r):cielo(r,1.))*.5,0.,1.),1.); }";

    /** Extrae lo brillante (paso 0) o desenfoca en la dirección uD. */
    static final String FS_BRILLO = CAB + "in vec2 vU; out vec4 o; uniform sampler2D uT; uniform vec2 uD; uniform float uExtraer;"
            + "void main(){ vec3 c; if(uExtraer>.5){ c=texture(uT,vU).rgb*2.; c*=smoothstep(.95,1.5,max(c.r,max(c.g,c.b))); c*=.5; }"
            + " else { c=texture(uT,vU).rgb*.227;"
            + "  c+=(texture(uT,vU+uD*1.385).rgb+texture(uT,vU-uD*1.385).rgb)*.316;"
            + "  c+=(texture(uT,vU+uD*3.231).rgb+texture(uT,vU-uD*3.231).rgb)*.070; }"
            + " o=vec4(c,1.); }";

    /** Antialias, resplandor, tono ACES y etalonaje. */
    static final String FS_FINAL = CAB + "in vec2 vU; out vec4 o; uniform sampler2D uT,uB; uniform vec2 uPx; uniform float uBloom,uTarde,uLluvia,uTiempo,uVel,uNitro,uGolpe;"
            + "float az(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}"
            + "float luma(vec3 c){return dot(c,vec3(.299,.587,.114));}"
            + "void main(){ vec3 m=texture(uT,vU).rgb;"
            + " vec3 a=texture(uT,vU+vec2(-uPx.x,-uPx.y)).rgb, b=texture(uT,vU+vec2(uPx.x,-uPx.y)).rgb;"
            + " vec3 c=texture(uT,vU+vec2(-uPx.x,uPx.y)).rgb, d=texture(uT,vU+uPx).rgb;"
            + " float lm=luma(m), mn=min(lm,min(min(luma(a),luma(b)),min(luma(c),luma(d)))), mx=max(lm,max(max(luma(a),luma(b)),max(luma(c),luma(d))));"
            + " if(mx-mn>.06) m=mix(m,(a+b+c+d)*.25,.55);"
            // desenfoque de velocidad en los bordes, el coche queda nítido
            + " vec2 haciaC=vU-vec2(.5,.52); float lejos=smoothstep(.2,.62,length(haciaC*vec2(1.25,1.)));"
            + " float fuerza=(uNitro*.04+uGolpe*.02+uVel*.014)*lejos;"
            + " if(fuerza>.002){ vec3 s=vec3(0.); float j=az(vU*91.+uTiempo); for(int i=0;i<4;i++) s+=texture(uT,vU-haciaC*fuerza*(float(i)+j)/4.).rgb; m=s/4.;"
            + "  if(uNitro>.01){ m.r=mix(m.r,texture(uT,vU-haciaC*fuerza*1.08).r,.4); m.b=mix(m.b,texture(uT,vU-haciaC*fuerza*.92).b,.4); } }"
            + " vec3 col=(m+texture(uB,vU).rgb*uBloom)*2.;"
            + " col*=.92; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);"
            + " float l=luma(col); col=mix(vec3(l),col,1.08);"
            + " col+=uTarde*(vec3(-.01,-.005,.025)*(1.-l)+vec3(.025,.005,-.02)*l);"
            + " col=mix(col,col*col*(3.-2.*col),.22);"
            // etalonaje de cine: sombras azul petróleo y luces cálidas
            + " float lu=luma(col); col*=mix(vec3(.9,1.02,1.1),vec3(1.07,1.0,.92),smoothstep(.1,.8,lu));"
            + " float ang=atan(haciaC.y,haciaC.x); float raya=step(.9,az(vec2(floor(ang*70.),floor(uTiempo*24.))));"
            + " col+=vec3(.75,.85,1.)*raya*smoothstep(.35,.68,length(haciaC))*(uVel*.1+uNitro*.2);"
            + " vec2 q=vU-.5; col*=1.-dot(q,q)*(.45+uNitro*.4);"
            + " if(uLluvia>.5) for(int i=0;i<2;i++){ float k=float(i); vec2 g=vec2((vU.x+vU.y*.08)*(90.+k*60.),vU.y*(9.+k*5.)+uTiempo*(17.+k*6.));"
            + "  vec2 id=floor(g), f=fract(g); float gota=step(.93,az(id+k*17.))*(1.-smoothstep(.04,.16,abs(f.x-.5)))*smoothstep(0.,.3,f.y)*(1.-smoothstep(.6,1.,f.y));"
            + "  col+=vec3(.55,.62,.72)*gota*.3; }"
            + " o=vec4(clamp(col,0.,1.),1.); }";
}
