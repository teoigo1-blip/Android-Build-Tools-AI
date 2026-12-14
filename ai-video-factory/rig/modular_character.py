"""Original modular toy rig specification; metres, Z up, front -Y."""
import unittest

# name, parent, joint position, part centre, dimensions
PARTS = (
    ('root', None, (0,0,0), (0,0,0), (0,0,0)),
    ('pelvis','root',(0,0,.65),(0,0,.70),(.46,.32,.20)),
    ('torso','pelvis',(0,0,.80),(0,0,1.04),(.58,.36,.48)),
    ('head','torso',(0,0,1.30),(0,0,1.65),(.76,.64,.70)),
    ('upper_arm.L','torso',(.36,0,1.23),(.36,0,1.06),(.19,.22,.30)),
    ('forearm.L','upper_arm.L',(.36,0,.89),(.36,0,.75),(.17,.20,.25)),
    ('hand.L','forearm.L',(.36,0,.61),(.36,0,.54),(.20,.22,.17)),
    ('thigh.L','pelvis',(.15,0,.65),(.15,0,.49),(.23,.27,.29)),
    ('shin.L','thigh.L',(.15,0,.33),(.15,0,.20),(.22,.25,.23)),
    ('foot.L','shin.L',(.15,0,.09),(.15,-.08,.07),(.25,.39,.14)),
)

def parts():
    result = list(PARTS)
    for name,parent,joint,centre,size in PARTS:
        if name.endswith('.L'):
            mirror = lambda p: (-p[0],p[1],p[2])
            result.append((name[:-2]+'.R',parent.replace('.L','.R'),mirror(joint),mirror(centre),size))
    return result

class Tests(unittest.TestCase):
    def test_hierarchy(self):
        seen = set()
        for name,parent,joint,centre,size in parts():
            self.assertNotIn(name,seen)
            self.assertTrue(parent is None or parent in seen)
            seen.add(name)
        self.assertEqual(len(seen),16)
    def test_symmetry(self):
        by_name = {p[0]:p for p in parts()}
        for name,parent,joint,centre,size in PARTS:
            if name.endswith('.L'):
                right = by_name[name[:-2]+'.R']
                self.assertEqual(right[2],(-joint[0],joint[1],joint[2]))
                self.assertEqual(right[4],size)
    def test_dimensions(self):
        for name,parent,joint,centre,size in parts():
            if parent is not None:
                self.assertTrue(all(v>0 for v in size))
                self.assertGreaterEqual(centre[2]-size[2]/2,-1e-9)

if __name__ == '__main__': unittest.main()
