"""Procedural 3D blockout; not final sculpt. Python: trimesh numpy vtk pillow."""
import math, json, pathlib
import numpy as np
import trimesh
import vtk
from vtk.util.numpy_support import vtk_to_numpy
from PIL import Image
ROOT=pathlib.Path(__file__).parent
parts={}; colors={}
SKIN=(241,167,101,255); HAIR=(40,29,25,255); WHITE=(242,239,235,255); BLACK=(28,26,28,255); RED=(184,15,22,255); EYE=(12,10,12,255)
def ell(c,s,rot=0):
 m=trimesh.creation.icosphere(subdivisions=3);m.apply_scale(s);m.apply_transform(trimesh.transformations.rotation_matrix(math.radians(rot),[0,1,0]));m.apply_translation(c);return m
def box(c,s):
 # Rounded box: convex hull of spheres at inset corners.
 r=min(s)*.19; offsets=np.array([[a,b,d] for a in [-1,1] for b in [-1,1] for d in [-1,1]])*(np.array(s)/2-r)
 v=trimesh.creation.icosphere(subdivisions=2,radius=r).vertices
 m=trimesh.convex.convex_hull(np.concatenate([v+o for o in offsets]));m.apply_translation(c);return m
def add(cat,n,m,c):
 k='PART__'+cat+'__'+n
 if not isinstance(m,list):m=[m]
 if k in parts:parts[k].extend(m)
 else:parts[k]=m;colors[k]=c
# Front is -Y, height Z. Separate mesh nodes match Claude kit naming.
add('head','head_base_bald',ell((0,0,3.8),(1.04,.79,.99)),SKIN)
for side,sgn in [('L',-1),('R',1)]:
 x=sgn
 add('head','ear_'+side,ell((x*.97,-.02,3.65),(.20,.17,.29)),SKIN)
 for i in range(6):
  z=4.26-i*.115; xx=x*(.88+.12*math.sin(i*math.pi/6));add('hair','hair_side_'+side,ell((xx,.04,z),(.23,.36,.25),x*(28+i*3)),HAIR)
 for i in range(5):
  xx=x*(.83-i*.115);z=3.45-i*.092;y=-.42-i*.065
  add('beard','beard_side_'+side,ell((xx,y,z),(.20,.20,.27),-x*24),HAIR)
 add('mustache','mustache_'+side,[ell((x*.19,-.78,3.60),(.28,.14,.12),x*15),ell((x*.40,-.74,3.48),(.115,.13,.20),-x*20)],HAIR)
 add('eyes','eye_open_'+side,ell((x*.43,-.67,3.96),(.265,.14,.30)),EYE)
 add('pupils','pupil_center_'+side,ell((x*.43-.065,-.800,4.07),(.082,.025,.085)),WHITE)
 add('eyebrows','eyebrow_neutral_'+side,ell((x*.43,-.66,4.32),(.31,.10,.10),-x*15),HAIR)
 add('arms','shoulder_'+side,ell((x*.67,0,2.60),(.30,.34,.31)),WHITE)
 add('arms','upper_arm_'+side,ell((x*.85,0,2.39),(.25,.28,.36),-x*22),WHITE)
 add('arms','forearm_'+side,ell((x*1.03,-.01,2.08),(.20,.22,.28),-x*13),SKIN)
 add('arms','wrist_'+side,ell((x*1.08,-.015,1.90),(.21,.23,.105)),BLACK)
 # Open C grip made of curved segments, not a solid ball.
 grips=[]
 for a in np.linspace(55,305,20):
  t=math.radians(a);grips.append(ell((x*1.10+x*.16*math.cos(t),-.04,1.69+.17*math.sin(t)),(.125,.17,.125)))
 add('hands','hand_relaxed_'+side,grips,SKIN)
 add('legs','thigh_'+side,box((x*.35,0,1.12),(.59,.62,.56)),BLACK)
 add('legs','lower_leg_'+side,box((x*.35,-.015,.68),(.57,.60,.48)),BLACK)
 add('feet','foot_'+side,box((x*.35,-.16,.33),(.67,.89,.34)),WHITE)
for i in range(13):
 t=math.pi*i/12;add('hair','hair_back',ell((.89*math.cos(t),.67*math.sin(t),3.83),(.25,.28,.38),20*math.cos(t)),HAIR)
add('head','nose',ell((0,-.79,3.68),(.14,.12,.10)),SKIN)
add('beard','beard_center',[ell((x,-.68,3.18),(.21,.26,.38),-x*30) for x in [-.27,0,.27]],HAIR)
add('beard','beard_tip',ell((0,-.61,2.95),(.16,.18,.27)),HAIR)
add('mouths','mouth_smile_open',ell((0,-.84,3.44),(.29,.105,.15)),(65,13,16,255))
add('mouths','mouth_smile_tongue',ell((0,-.945,3.38),(.16,.026,.057)),(230,77,80,255))
add('mouths','mouth_smile_teeth',ell((0,-.945,3.51),(.19,.023,.042)),WHITE)
add('body','neck',ell((0,0,2.86),(.36,.34,.22)),SKIN)
add('body','torso',box((0,0,2.36),(1.36,.78,.96)),WHITE)
add('body','waist',box((0,0,1.86),(1.39,.81,.19)),BLACK)
add('body','hip',box((0,0,1.54),(1.28,.72,.57)),BLACK)
add('body','chest',ell((0,-.32,2.65),(.56,.13,.14)),RED)
add('body','scarf_knot',ell((0,-.48,2.60),(.14,.11,.14)),RED)
add('body','scarf_tails',[ell((-.12,-.49,2.44),(.11,.085,.20),-25),ell((.11,-.49,2.43),(.10,.08,.19),25)],RED)
add('body','jacket_buttons',[ell((x,-.405,z),(.047,.031,.047)) for x in [-.24,.24] for z in [2.28,2.10]],BLACK)
add('body','apron_front',box((0,-.39,1.52),(1.35,.13,.56)),BLACK)
add('body','towel',box((-.44,-.48,1.57),(.25,.07,.50)),WHITE)
add('body','towel_stripe',[box((-.44,-.525,z),(.25,.025,.038)) for z in [1.40,1.46]],RED)
add('body','flag_red',box((.36,-.415,2.42),(.23,.035,.15)),RED)
add('body','flag_yellow',box((.36,-.44,2.42),(.23,.02,.055)),(250,198,33,255))
# Export colored separated meshes as GLB; coordinates remain in common space.
scene=trimesh.Scene(); meshes={}
for name, ms in parts.items():
 m=trimesh.util.concatenate(ms);m.visual.vertex_colors=colors[name];meshes[name]=m;scene.add_geometry(m,node_name=name,geom_name=name)
scene.export(ROOT/'manolo_blockout.glb')
def render(names, angle, path, size=640):
 ren=vtk.vtkRenderer();win=vtk.vtkRenderWindow();win.SetOffScreenRendering(1);win.SetAlphaBitPlanes(1);win.SetSize(size,size);win.AddRenderer(ren);ren.SetBackground(0,0,0);ren.SetBackgroundAlpha(0)
 for name in names:
  m=meshes[name];pts=vtk.vtkPoints();pts.SetDataTypeToDouble()
  for p in m.vertices:pts.InsertNextPoint(*p)
  polys=vtk.vtkCellArray()
  for f in m.faces:
   polys.InsertNextCell(3)
   for idx in f:polys.InsertCellPoint(int(idx))
  poly=vtk.vtkPolyData();poly.SetPoints(pts);poly.SetPolys(polys);norm=vtk.vtkPolyDataNormals();norm.SetInputData(poly);norm.SplittingOff();norm.ComputePointNormalsOn();norm.Update();mapper=vtk.vtkPolyDataMapper();mapper.SetInputConnection(norm.GetOutputPort());actor=vtk.vtkActor();actor.SetMapper(mapper);p=actor.GetProperty();p.SetColor(*[v/255 for v in colors[name][:3]]);p.SetInterpolationToPhong();p.SetAmbient(.32);p.SetDiffuse(.75);p.SetSpecular(.43);p.SetSpecularPower(34);ren.AddActor(actor)
 a=math.radians(angle);cam=ren.GetActiveCamera();cam.SetPosition(10*math.sin(a),-10*math.cos(a),2.52);cam.SetFocalPoint(0,0,2.52);cam.SetViewUp(0,0,1);cam.ParallelProjectionOn();cam.SetParallelScale(2.65);ren.ResetCameraClippingRange();win.Render();w=vtk.vtkWindowToImageFilter();w.SetInput(win);w.SetInputBufferTypeToRGBA();w.ReadFrontBufferOff();w.Update();arr=vtk_to_numpy(w.GetOutput().GetPointData().GetScalars()).reshape(size,size,4)[::-1];Image.fromarray(arr.copy(),'RGBA').save(path);win.Finalize()
if __name__=='__main__':
 for angle in range(0,360,45):render(list(meshes),angle,ROOT/f'view_{angle:03d}.png')
 out=ROOT/'sprites_front';out.mkdir(exist_ok=True)
 for name in meshes:render([name],0,out/(name+'.png'),512)
 report={'status':'3D blockout, not artistic final','parts':len(meshes),'front_sprites':len(list(out.glob('*.png'))),'preview_views':8,'all_rgba':all(Image.open(p).mode=='RGBA' for p in out.glob('*.png')),'alpha_nonempty':sum(Image.open(p).getchannel('A').getbbox() is not None for p in out.glob('*.png'))}
 (ROOT/'validation.json').write_text(json.dumps(report,indent=2));print(report)
