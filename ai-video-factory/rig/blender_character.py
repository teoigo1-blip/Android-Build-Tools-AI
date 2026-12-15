"""Build an original rigid modular toy in Blender, Z up, facing -Y.
Run: blender -b -t 2 -P blender_character.py -- output.blend
"""
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from modular_character import parts


def bone_end(joint, centre):
    delta = tuple(c-j for j,c in zip(joint, centre))
    return tuple(j+2*d for j,d in zip(joint, delta)) if any(delta) else (joint[0],joint[1],joint[2]+.2)


def build(intervals=None):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    bpy.context.scene.render.fps_base = 1.0
    arm = bpy.data.armatures.new('ToySkeleton')
    rig = bpy.data.objects.new('ToyRig', arm)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,parent,joint,centre,size in parts():
        b = arm.edit_bones.new(name)
        b.head, b.tail = joint, bone_end(joint,centre)
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    def plastic(name, rgb):
        m = bpy.data.materials.new(name)
        m.diffuse_color = (*rgb,1)
        m.use_nodes = True
        shader = m.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (*rgb,1)
        shader.inputs['Roughness'].default_value = .29
        return m
    skin = plastic('Warm vinyl', (.68,.35,.19))
    shirt = plastic('Teal plastic', (.035,.35,.32))
    dark = plastic('Charcoal plastic', (.035,.045,.06))
    def attach(obj, bone):
        # Evaluate recent object scale changes before preserving its world transform.
        bpy.context.view_layer.update()
        world = obj.matrix_world.copy()
        obj.parent = rig
        obj.parent_type = 'BONE'
        obj.parent_bone = bone
        obj.matrix_world = world
    for name,parent,joint,centre,size in parts():
        if parent is None:
            continue
        bpy.ops.mesh.primitive_cube_add(size=1, location=centre)
        obj = bpy.context.object
        obj.name = 'Part_'+name
        obj.dimensions = size
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bevel = obj.modifiers.new('Moulded edges','BEVEL')
        bevel.width = min(size)*(.35 if name=='head' else .18)
        bevel.segments = 5
        obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
        obj.data.materials.append(skin if name=='head' or name.startswith('hand') else dark if name.startswith(('foot','shin','thigh','pelvis')) else shirt)
        attach(obj,name)
    for x in (-.17,.17):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(x,-.315,1.72))
        eye = bpy.context.object
        eye.name = 'Eye'
        eye.scale = (.085,.035,.095)
        eye.data.materials.append(dark)
        attach(eye,'head')
    from mouth_geometry import attach_mouth
    from facial_keys import apply_blender
    mouth = attach_mouth(rig)
    if intervals is not None:
        apply_blender(mouth, intervals)
        bpy.context.scene.frame_set(1)
    return rig


if __name__ == '__main__':
    import bpy
    import json
    args = sys.argv[sys.argv.index('--')+1:]
    intervals = json.loads(Path(args[1]).read_text(encoding='utf-8')) if len(args) > 1 else None
    build(intervals)
    output = Path(sys.argv[sys.argv.index('--')+1]).resolve()
    bpy.ops.wm.save_as_mainfile(filepath=str(output))
