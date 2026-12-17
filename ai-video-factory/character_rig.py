"""Original modular toy character. Run inside Blender, not system Python.
blender -b --factory-startup --python-exit-code 1 --python character_rig.py -- output.blend
"""
import sys
from pathlib import Path
import bpy
from mathutils import Vector

def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    def material(name, color):
        m=bpy.data.materials.new(name)
        m.diffuse_color=(*color,1)
        m.use_nodes=True
        p=m.node_tree.nodes.get("Principled BSDF")
        p.inputs["Base Color"].default_value=(*color,1)
        p.inputs["Roughness"].default_value=.28
        return m
    skin=material("Peach plastic",(.82,.43,.25))
    blue=material("Teal plastic",(.025,.42,.45))
    dark=material("Graphite plastic",(.025,.035,.045))
    white=material("Ivory plastic",(.92,.9,.82))
    arm=bpy.data.armatures.new("ModularSkeleton")
    rig=bpy.data.objects.new("ToyRig",arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active=rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    specs=[("root",(0,0,0),(0,0,.7),None),
           ("torso",(0,0,.7),(0,0,1.7),"root"),
           ("head",(0,0,1.7),(0,0,2.7),"torso"),
           ("jaw",(0,-.45,1.98),(0,-.65,1.98),"head")]
    for side,x in [("L",1),("R",-1)]:
        specs.extend([(f"upper.{side}",(.55*x,0,1.55),(.8*x,0,1.12),"torso"),
                      (f"fore.{side}",(.8*x,0,1.12),(.85*x,0,.75),f"upper.{side}"),
                      (f"leg.{side}",(.24*x,0,.75),(.24*x,0,.35),"root"),
                      (f"shin.{side}",(.24*x,0,.35),(.24*x,0,.1),f"leg.{side}")])
    for name,h,t,parent in specs:
        b=arm.edit_bones.new(name); b.head=h; b.tail=t
        if parent: b.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    def part(name,loc,scale,mat,bone,ball=False):
        if ball: bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=16,location=loc)
        else: bpy.ops.mesh.primitive_cube_add(size=2,location=loc)
        o=bpy.context.object; o.name=name; o.scale=scale
        bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
        if not ball:
            bevel=o.modifiers.new("Rounded molded edges","BEVEL"); bevel.width=.065; bevel.segments=3
            o.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
        else:
            for p in o.data.polygons: p.use_smooth=True
        o.data.materials.append(mat)
        world=o.matrix_world.copy()
        o.parent=rig; o.parent_type="BONE"; o.parent_bone=bone
        o.matrix_world=world
        return o
    part("Jacket",(0,0,1.22),(.48,.28,.46),blue,"torso")
    part("Head",(0,0,2.25),(.78,.57,.65),skin,"head",True)
    for side,x in [("L",1),("R",-1)]:
        part("Eye."+side,(.28*x,-.49,2.4),(.16,.095,.2),white,"head",True)
        part("Pupil."+side,(.28*x,-.57,2.4),(.085,.04,.12),dark,"head",True)
        part("UpperArm."+side,(.67*x,0,1.35),(.16,.17,.24),blue,"upper."+side)
        part("Forearm."+side,(.83*x,0,.94),(.15,.16,.22),skin,"fore."+side)
        part("Thigh."+side,(.24*x,0,.57),(.2,.22,.21),blue,"leg."+side)
        part("Boot."+side,(.24*x,-.07,.2),(.21,.3,.19),dark,"shin."+side)
    mouth=part("Mouth",(0,-.53,2.04),(.22,.045,.045),dark,"jaw",True)
    for frame,angle in [(1,0),(12,.35),(24,0),(36,-.2),(48,0)]:
        b=rig.pose.bones["upper.L"]; b.rotation_mode="XYZ"; b.rotation_euler.z=angle
        b.keyframe_insert(data_path="rotation_euler",frame=frame)
    for frame,value in [(1,.5),(8,2),(16,.6),(24,2.5),(32,.5),(48,.5)]:
        mouth.scale.z=value; mouth.keyframe_insert(data_path="scale",frame=frame)
    scene=bpy.context.scene
    scene.frame_start=1; scene.frame_end=48; scene.render.fps=24
    scene.frame_set(1)
    assert len(arm.bones)==12
    assert all(o.parent==rig for o in scene.objects if o.type=="MESH")
    return rig

if __name__=="__main__":
    output=Path(sys.argv[sys.argv.index("--")+1]).resolve()
    if output.suffix.lower()!=".blend": raise ValueError("Expected .blend output")
    output.parent.mkdir(parents=True,exist_ok=True)
    build()
    bpy.ops.wm.save_as_mainfile(filepath=str(output))
