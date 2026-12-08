"""Generate the low-poly vehicle meshes with Blender.

Run at the project root: blender -b -t 2 --python tools/crear_vehiculos.py
The output format is little-endian. Every triangle stores its material RGB
and three Blender world-space vertices in x, y (forward), z (up) order.
"""
import math
import struct
from pathlib import Path

import bpy
from mathutils import Vector

ASSETS = Path(__file__).resolve().parents[1] / 'android/assets'
ASSETS.mkdir(parents=True, exist_ok=True)
METAL = 0x7d8b86
DARK = 0x222e30
RUBBER = 0x202426
GLASS = 0x557c7e
LAMP = 0xf6c783
REAR = 0xe3735b
HUB = 0x9a8f7c
PAINT = (0xcf974c, 0x50988d, 0xa2a34f, 0x698793, 0x77815a, 0xa67352)
materials = {}


def material(rgb):
    if rgb not in materials:
        mat = bpy.data.materials.new(f'{rgb:06x}')
        mat.diffuse_color = (((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, 1)
        materials[rgb] = mat
    return materials[rgb]


def attach(rgb):
    obj = bpy.context.object
    obj.data.materials.append(material(rgb))
    return obj


def box(at, half, rgb):
    bpy.ops.mesh.primitive_cube_add(size=2, location=at)
    obj = attach(rgb)
    obj.scale = half
    return obj


def tire(x, y, radius, width):
    for rad, thick, color in [(radius, width, RUBBER), (radius * .55, width + .018, HUB)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=rad, depth=thick,
                                           location=(x,y,radius), rotation=(0,math.pi/2,0))
        attach(color)


def tube(a, b, radius, rgb):
    a, b = Vector(a), Vector(b)
    axis = b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=6,radius=radius,depth=axis.length,location=(a+b)/2)
    obj = attach(rgb)
    obj.rotation_euler = axis.to_track_quat('Z','Y').to_euler()


def chassis(w, length, bottom, top, rgb):
    """Octagonal footprint and sloped armor shoulders."""
    v = [(-.72,-1),(.72,-1),(1,-.72),(1,.72),(.72,1),(-.72,1),(-1,.72),(-1,-.72)]
    verts=[(x*w*s,y*length*s,z) for z,s in [(bottom,1.),(top,.82)] for x,y in v]
    faces=[tuple(range(7,-1,-1)),tuple(range(8,16))]
    faces.extend((i,(i+1)%8,(i+1)%8+8,i+8) for i in range(8))
    mesh=bpy.data.meshes.new('Shell');mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new('Shell',mesh);bpy.context.collection.objects.link(obj)
    mesh.materials.append(material(rgb))


def cycle(tier):
    color = PAINT[tier]
    tire(0,.84,.30,.105)
    if tier == 0:
        tire(0,-.8,.30,.12)
    else:
        for x in (-.46,.46):
            tire(x,-.76,.31,.16)
        box((0,-.62,.52),(.47,.48,.12),color)
        for x in (-.45,.45):
            tube((x,-1.08,.60),(x,-.18,.60),.023,METAL)
    for a,b in [((0,-.8,.3),(0,-.25,.78)),((0,-.25,.78),(0,.57,.67)),
                ((0,-.8,.3),(0,.1,.33)),((0,.1,.33),(0,.57,.67)),
                ((0,.84,.30),(0,.55,.91)),((0,.55,.91),(0,.40,1.08)),
                ((-.24,.41,1.08),(.24,.41,1.08))]:
        tube(a,b,.037,color)
    box((0,-.26,.81),(.13,.21,.045),DARK)
    box((0,.66,.85),(.093,.08,.07),LAMP)
    box((0,-.97,.45),(.10,.038,.045),REAR)


def rover(tier):
    color=PAINT[tier]
    w=.68+(tier-2)*.14; length=1.30+(tier-2)*.17
    r=.33+(tier-2)*.034
    axles=(-.72,.69) if tier<4 else (-.94,-.35,.93)
    for side in (-1,1):
        for y in axles:
            tire(side*(w-.01),y,r,.235 if tier<4 else .28)
    chassis(w,length,r*.86,.81+(tier-2)*.09,color)
    for side in (-1,1):
        box((side*w*.67,-length*.88,.60),(.15,.052,.066),REAR)
        box((side*w*.67,length*.89,.64),(.17,.055,.07),LAMP)
        box((side*w*.89,-.14,.46),(.10,.82,.055),METAL)
    if tier==2:
        box((0,.23,1.02),(.48,.43,.28),color)
        box((0,.666,1.04),(.37,.015,.15),GLASS)
        box((0,-.62,.86),(.36,.34,.14),DARK)
        for x in (-.31,.31):
            tube((x,-.91,.78),(x,-.23,1.21),.045,METAL)
    elif tier==3:
        box((0,-.07,1.07),(.56,1.03,.44),color)
        box((0,.968,1.13),(.43,.025,.18),GLASS)
        box((-.49,-1.11,1.18),(.028,.03,.20),METAL)
        box((.49,-1.11,1.18),(.028,.03,.20),METAL)
        for x in (-.28,.28):
            box((x,-1.112,1.10),(.19,.012,.22),DARK)
    else:
        box((0,.04,1.15),(.64,.94,.35),color)
        box((0,.99,1.29),(.54,.022,.096),GLASS)
        box((0,-.02,1.54),(.29,.30,.13),METAL)
        tube((0,.05,1.57),(0,.79,1.6),.065,DARK)
        for side in (-1,1):
            box((side*(w-.07),.01,.57),(.14,1.19,.13),DARK)
            for tooth in (-.83,-.44,-.05,.34,.73):
                box((side*w*.97,tooth,.97),(.055,.105,.17),color)
        if tier==5:
            chassis(.72,.80,1.44,1.74,color)
            box((0,-.29,1.65),(.49,.42,.25),DARK)
            box((0,-.16,1.89),(.28,.28,.13),METAL)
            for x in (-.23,.23):
                tube((x,.03,1.96),(x,.91,1.99),.06,DARK)
            tube((-.58,-.40,1.55),(-.58,-.40,2.38),.018,METAL)
    box((0,-length*.91,.42),(w*.66,.14,.12),DARK)


def mesh_bytes():
    triangles=[]
    for obj in bpy.context.scene.objects:
        mesh=obj.data
        mesh.calc_loop_triangles()
        for tri in mesh.loop_triangles:
            rgb=int(mesh.materials[tri.material_index].name,16)
            coords=[c for i in tri.vertices for c in obj.matrix_world @ mesh.vertices[i].co]
            triangles.append(struct.pack('<I9f',rgb,*coords))
    return struct.pack('<I',len(triangles)) + b''.join(triangles)


blocks = []
for tier in range(6):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    (cycle if tier < 2 else rover)(tier)
    bpy.context.view_layer.update()
    blocks.append(mesh_bytes())
(ASSETS/'vehiculos.rdm').write_bytes(b'RC3D' + struct.pack('<I',len(blocks)) + b''.join(blocks))
