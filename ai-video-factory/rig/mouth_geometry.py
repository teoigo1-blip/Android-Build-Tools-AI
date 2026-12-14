"""Procedural mouth aperture, facing -Y; independent of Blender."""
import math
import unittest
POSES = {'REST': (.095,.018), 'OPEN': (.095,.065), 'WIDE': (.135,.025), 'ROUND': (.055,.055), 'CLOSED': (.095,.004), 'TEETH': (.115,.019)}

def vertices(pose, segments=32):
    if segments < 8:
        raise ValueError('At least eight segments required')
    w,h = POSES[pose]
    return [(0.,-.324,1.53)] + [(w*math.cos(2*math.pi*i/segments), -.324, 1.53+h*math.sin(2*math.pi*i/segments)) for i in range(segments)]

def faces(segments=32):
    return [(0,i+1,(i+1)%segments+1) for i in range(segments)]

def attach_mouth(rig):
    import bpy
    from facial_keys import CHANNELS
    mesh = bpy.data.meshes.new('MouthMesh')
    mesh.from_pydata(vertices('REST'), [], faces())
    mesh.update()
    obj = bpy.data.objects.new('Mouth',mesh)
    bpy.context.collection.objects.link(obj)
    material = bpy.data.materials.new('Mouth interior')
    material.diffuse_color = (.025,.008,.012,1)
    mesh.materials.append(material)
    obj.shape_key_add(name='Basis')
    for pose in CHANNELS:
        key = obj.shape_key_add(name=pose)
        for point, co in zip(key.data,vertices(pose)):
            point.co = co
    world = obj.matrix_world.copy()
    obj.parent = rig
    obj.parent_type = 'BONE'
    obj.parent_bone = 'head'
    obj.matrix_world = world
    return obj

class Tests(unittest.TestCase):
    def test_topology(self):
        for pose in POSES:
            self.assertEqual(len(vertices(pose)),33)
            self.assertTrue(all(0 <= i < 33 for f in faces() for i in f))
    def test_dimensions(self):
        for pose,(w,h) in POSES.items():
            v=vertices(pose)
            self.assertAlmostEqual(max(p[0] for p in v),w)
            self.assertAlmostEqual(max(p[2] for p in v)-1.53,h)
    def test_channels(self):
        from facial_keys import CHANNELS
        self.assertEqual(set(POSES)-{'REST'},set(CHANNELS))

if __name__ == '__main__': unittest.main()
