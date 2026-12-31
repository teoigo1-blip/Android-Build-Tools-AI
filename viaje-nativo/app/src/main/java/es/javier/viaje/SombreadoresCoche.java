package es.javier.viaje;

/** Materiales de los coches (GLSL ES 3.0): pintura con barniz, cristal, goma, llanta, ópticas y calcos del suelo. */
final class SombreadoresCoche {
    private static final String CAB = "#version 300 es\nprecision highp float; precision highp sampler2DShadow;\n";

    static final String VS = "#version 300 es\n"
            + "layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=4) in float aM;\n"
            + "uniform mat4 uVP,uM,uLuz; out vec3 vP,vN,vC,vL; out vec4 vS; flat out int vMat;\n"
            + "void main(){ vec4 w=uM*vec4(aP,1.); vP=w.xyz; vL=aP; vN=mat3(uM)*aN; vC=aC; vMat=int(aM+.5);"
            + " vS=uLuz*vec4(w.xyz+vN*.1,1.); gl_Position=uVP*w; }";

    static final String FS = CAB
            + "in vec3 vP,vN,vC,vL; in vec4 vS; flat in int vMat; out vec4 o;\n"
            + "uniform samplerCube uEnt; uniform sampler2DShadow uSombra; uniform vec3 uOjo,uSol; uniform float uTarde,uNoche,uConSombra,uFreno,uEnTunel;\n"
            + "uniform vec3 uFarol[4]; uniform int uNFarol;\n"
            // el entorno se guarda a media intensidad para que neones y farolas pasen de 1
            + "vec3 ent(vec3 r,float rug){ return textureLod(uEnt,r,rug*6.).rgb*2.; }\n"
            + "void main(){\n"
            + " vec3 n=normalize(vN); vec3 v=normalize(uOjo-vP); if(dot(n,v)<0.) n=-n;\n"
            + " vec3 r=reflect(-v,n); float nv=clamp(dot(n,v),0.,1.); float F=pow(1.-nv,5.);\n"
            + " vec3 q=vS.xyz/vS.w*.5+.5; float dentro=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.)*step(q.z,1.)*uConSombra;\n"
            + " float s=mix(1.,texture(uSombra,vec3(q.xy,q.z-.002)),dentro);\n"
            + " vec3 luz=mix(mix(vec3(1.2,1.1,.95),vec3(1.45,.82,.5),uTarde),vec3(.14,.18,.3),uNoche);\n"
            + " vec3 amb=mix(mix(vec3(.42,.36,.3),vec3(.3,.2,.2),uTarde),mix(vec3(.6,.7,.88),vec3(.46,.45,.66),uTarde),n.y*.5+.5);\n"
            + " amb=mix(amb,vec3(.11,.13,.22),uNoche);\n"
            + " float ndl=max(dot(n,uSol),0.)*s; float rdl=max(dot(r,uSol),0.)*s;\n"
            + " vec3 borde=mix(mix(vec3(.55,.68,.95),vec3(1.,.55,.35),uTarde),vec3(.35,.5,1.),uNoche);\n"
            // brillo de las farolas cercanas sobre barniz y cristal
            + " float farolas=0.; for(int i=0;i<uNFarol;i++){ vec3 d=uFarol[i]-vP; float d2=dot(d,d); farolas+=pow(max(dot(r,d*inversesqrt(d2)),0.),160.)*max(1.-d2/900.,0.); }\n"
            + " vec3 laca=vec3(1.,.8,.52)*farolas*3.*uNoche;\n"
            + " vec3 c=vC; vec3 col;\n"
            + " if(vMat==6||vMat==16){\n"
            // capa base metálica (reflejo teñido y ancho) y barniz encima (reflejo nítido sin teñir)
            + "  float metal=vMat==16?.8:.62;\n"
            + "  col=c*(amb*.8+luz*ndl*.9)*(1.-metal*.5);\n"
            + "  col+=c*ent(r,.45)*metal*(.75+.5*nv)+c*luz*pow(rdl,16.)*metal*.9;\n"
            + "  col+=ent(r,.05)*(.05+.95*F)+luz*pow(rdl,600.)*4.+laca;\n"
            + "  col+=borde*pow(1.-nv,3.)*.45;\n"
            + " } else if(vMat==18){ col=ent(r,.04)*(.3+c*1.1)+luz*pow(rdl,300.)*2.+laca;\n"
            + " } else if(vMat==17){ col=c*(amb*.9+luz*ndl)+ent(r,.8)*.05+borde*F*.15;\n"
            + " } else if(vMat==7){ col=c*amb*.08+ent(r,.02)*(.16+.84*F)+luz*pow(rdl,900.)*5.+laca*1.2;\n"
            + " } else if(vMat==26){ col=c*(amb*.75+luz*ndl*.55)+borde*F*.05;\n"
            + " } else if(vMat==27){ col=c*amb*.3+c*ent(r,.16)*1.25+luz*pow(rdl,60.)*c*1.5+laca*.6+borde*F*.2;\n"
            + " } else if(vMat==28){\n"
            // piloto: núcleo emisivo con bandas LED y, encima, la lente que refleja
            + "  float led=.72+.28*step(.35,fract(vL.y*36.)); float nucleo=.55+.45*nv*nv;\n"
            + "  float fuerza=uFreno>.5?2.7:mix(.55,.8,uNoche);\n"
            + "  col=vec3(1.,.035,.015)*fuerza*led*nucleo+(uFreno>.5?vec3(.0,.12,.06)*nucleo:vec3(0.))+ent(r,.04)*(.05+.6*F);\n"
            + " } else if(vMat==29){ col=vec3(1.,.95,.84)*mix(.85,2.4,max(uNoche,max(uEnTunel,uTarde*.6)))*(.65+.35*nv)+ent(r,.03)*(.1+.6*F);\n"
            + " } else if(vMat==8){ col=c*1.7;\n"
            + " } else { col=c*(amb*.85+luz*ndl)+ent(r,.55)*.05+borde*F*.08; }\n"
            + " if(uEnTunel>.5 && vMat<28) col=col*vec3(1.,.82,.58)*.9+c*.12;\n"
            + " vec3 cn=mix(mix(vec3(.74,.82,.92),vec3(.86,.56,.52),uTarde),vec3(.13,.1,.13),uNoche);\n"
            + " float niebla=1.-exp(-max(length(uOjo-vP)-18.,0.)*mix(mix(.0014,.0028,uTarde),.0034,uNoche)*.8); if(uEnTunel>.5) niebla*=.2;\n"
            + " o=vec4(clamp(mix(col,cn,niebla)*.5,0.,1.),1.); }";

    /** Cubemap propio de los coches: ciudad con ventanas, farolas y neones, distinto según la hora. */
    static final String FS_ENTORNO = CAB
            + "in vec2 vU; out vec4 o; uniform mat4 uInv; uniform float uTarde,uNoche;\n"
            + "float az(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}\n"
            + "void main(){ vec4 p=uInv*vec4(vU*2.-1.,1.,1.); vec3 r=normalize(p.xyz/p.w);\n"
            + " float a=atan(r.x,r.z)/6.28318+.5; float h=r.y;\n"
            + " vec3 bajo=mix(mix(vec3(.85,.9,1.),vec3(1.3,.62,.36),uTarde),vec3(.14,.13,.3),uNoche);\n"
            + " vec3 alto=mix(mix(vec3(.2,.4,.82),vec3(.14,.14,.4),uTarde),vec3(.012,.018,.05),uNoche);\n"
            + " vec3 c=mix(bajo,alto,smoothstep(0.,.55,h));\n"
            // franjas de luz en el cielo: dibujan líneas limpias en techo y capó
            + " c+=mix(vec3(.35),vec3(.16,.2,.34),uNoche)*(1.-smoothstep(.0,.035,abs(h-.62-.05*sin(a*12.56))));\n"
            + " float t=floor(a*28.); float tope=.08+.3*az(vec2(t,3.));\n"
            + " if(h<tope && h>-.03){ vec3 muro=mix(mix(vec3(.45,.43,.42),vec3(.2,.12,.16),uTarde),vec3(.025,.03,.055),uNoche)*(.7+.6*az(vec2(t,7.)));\n"
            + "  vec2 w=vec2(a*28.*5.,h*34.); float luzV=step(.3,fract(w.x))*step(.35,fract(w.y))*step(.62,az(floor(w)));\n"
            + "  vec3 tono=az(floor(w)+9.)<.7?vec3(1.3,.9,.45):vec3(.6,.85,1.4);\n"
            + "  c=mix(muro,mix(muro*.45,tono,max(uNoche,uTarde*.8)),luzV); }\n"
            // neones y escaparates a ras de calle
            + " float tramo=floor(a*16.); float neon=(1.-smoothstep(.006,.016,abs(h-.045-.05*az(vec2(tramo,1.)))))*step(.45,az(vec2(tramo,5.)))*step(.12,fract(a*16.))*step(fract(a*16.),.88);\n"
            + " vec3 cn=az(vec2(tramo,2.))<.34?vec3(2.,.25,1.2):az(vec2(tramo,2.))<.67?vec3(.2,1.6,2.):vec3(2.,1.1,.2);\n"
            + " c+=cn*neon*max(uNoche,uTarde*.55);\n"
            // farolas
            + " vec2 f=vec2((fract(a*9.)-.5)*.7,h-.36); float d=length(f*vec2(1.,1.6));\n"
            + " c+=vec3(1.6,1.15,.6)*(1.-smoothstep(.012,.03,d))*max(uNoche,uTarde*.5)+vec3(.5,.35,.18)*exp(-d*d*260.)*uNoche;\n"
            + " if(h<-.03){ vec3 suelo=mix(vec3(.14,.14,.15),vec3(.025,.027,.035),uNoche);\n"
            + "  suelo+=vec3(.25)*(1.-smoothstep(.0,.02,abs(fract(a*4.)-.5)))*(1.-uNoche*.7);\n"
            + "  c=mix(c,suelo,smoothstep(-.03,-.14,h)); }\n"
            + " o=vec4(clamp(c*.5,0.,1.),1.); }";

    /** Cuadro sin atributos: tumbado sobre el asfalto o, para los destellos, mirando a la cámara. */
    static final String VS_CALCO = "#version 300 es\n"
            + "uniform mat4 uVP,uM; uniform vec3 uPos,uDer,uArr; uniform vec2 uTam; uniform highp int uTipo; out vec2 vQ;\n"
            + "void main(){ int i=gl_VertexID; vec2 q=vec2((i==1||i==2||i==4)?1.:-1.,(i==2||i==4||i==5)?1.:-1.); vQ=q;\n"
            + " vec4 w; if(uTipo==4){ w=uM*vec4(uPos,1.); w.xyz+=(uDer*q.x*uTam.x+uArr*q.y*uTam.y); }\n"
            + " else w=uM*vec4(uPos+vec3(q.x*uTam.x,0.,q.y*uTam.y),1.);\n"
            + " gl_Position=uVP*w; }";

    static final String FS_CALCO = "#version 300 es\nprecision highp float; in vec2 vQ; out vec4 o;\n"
            + "uniform highp int uTipo; uniform highp vec2 uTam; uniform vec2 uRuedas; uniform vec3 uColor;\n"
            + "void main(){ vec2 p=vQ*uTam; float borde=(1.-vQ.x*vQ.x)*(1.-vQ.y*vQ.y);\n"
            // 0: sombra de contacto bajo el chasis y las cuatro ruedas
            + " if(uTipo==0){ vec2 medio=uTam-vec2(.55,.6); float d=length(max(abs(p)-(medio-vec2(.3,.35)),0.)); float a=.62*(1.-smoothstep(0.,.62,d));\n"
            + "  vec2 rueda=abs(p)-uRuedas; float b=.75*(1.-smoothstep(.08,.52,length(rueda*vec2(1.5,1.))));\n"
            + "  o=vec4(0.,0.,0.,1.-(1.-a)*(1.-b)); return; }\n"
            + " float g;\n"
            // 1: neón difuminado, sin aristas
            + " if(uTipo==1){ float d=length(max(abs(p)-vec2(uTam.x*.3,uTam.y*.48),0.)); g=exp(-d*d*4.5)*smoothstep(0.,.35,borde); }\n"
            // 2: resplandor de freno detrás
            + " else if(uTipo==2){ float r=dot(vQ,vQ); g=max(1.-r,0.); g*=g; }\n"
            // 3: haz de los faros, que se abre al alejarse
            + " else if(uTipo==3){ float t=vQ.y*.5+.5; float ancho=mix(.34,1.,t); g=(1.-smoothstep(.35,1.,abs(vQ.x)/ancho))*smoothstep(0.,.14,t)*pow(1.-t,1.5); }\n"
            // 4: destello del faro
            + " else { float r=dot(vQ,vQ); g=exp(-r*11.)+exp(-abs(vQ.y)*22.)*max(1.-abs(vQ.x),0.)*.35; g*=max(1.-r*.6,0.); }\n"
            + " o=vec4(uColor*g*.5,1.); }";
}
