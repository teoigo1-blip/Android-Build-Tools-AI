import sys
J='viaje-nativo/app/src/main/java/es/javier/viaje/'
def rep(f,a,b):
    s=open(J+f).read(); assert a in s,(f,a); open(J+f,'w').write(s.replace(a,b))
v=sys.argv[1]
if v=='sinaniso': rep('Dibujo.java','GLES30.glTexParameterf(GLES30.GL_TEXTURE_2D, 0x84FE, 4f);',';')
if v=='sincubo':
    rep('Dibujo.java','        GLES30.glGenerateMipmap(GLES30.GL_TEXTURE_CUBE_MAP);\n','')
    rep('Dibujo.java','GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR_MIPMAP_LINEAR);','GLES30.glTexParameteri(GLES30.GL_TEXTURE_CUBE_MAP, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR);')
if v=='sinauto': rep('Sombreadores.java','RUIDO.replace("textureLod(uRuido,p/32.,0.)"','RUIDO.replace("NADA"'); rep('Sombreadores.java','.replace("textureLod(uRuido,p*2.3/32.,0.)", "texture(uRuido,p*2.3/32.)").replace("textureLod(uRuido,p*5.1/32.,0.)", "texture(uRuido,p*5.1/32.)")','')
if v=='sinopaco': rep('Dibujo.java','progOpaco = programa(Sombreadores.VS, Sombreadores.FS_OPACO);','progOpaco = progMundo;')
