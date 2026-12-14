"""Deterministic regression sweep for independent arm IK and attachment."""
import math
import unittest
from independent_grip import solve, attach

class GripSweep(unittest.TestCase):
    def test_workspace(self):
        for upper, lower in [(5,4),(4,5),(5,5)]:
            for bend in (-1,1):
                for x in range(-12,13):
                    for y in range(-12,13):
                        p=solve((0,0),(x,y),upper,lower,bend)
                        self.assertAlmostEqual(math.dist((0,0),p['elbow']),upper,places=6)
                        self.assertAlmostEqual(math.dist(p['elbow'],p['wrist']),lower,places=6)
                        if p['reachable']:
                            self.assertLess(math.dist(p['wrist'],(x,y)),1e-6)
    def test_attachment(self):
        for degrees in range(360):
            a=math.radians(degrees)
            x,y=attach((10,20),(3,7),a)
            self.assertAlmostEqual(x+3*math.cos(a)-7*math.sin(a),10)
            self.assertAlmostEqual(y+3*math.sin(a)+7*math.cos(a),20)
    def test_two_hand_cut(self):
        left=solve((0,0),(3,4),5,4)
        for frame in range(120):
            right=solve((12,0),(8,4+math.sin(frame*math.pi/15)),5,4,-1)
            self.assertTrue(right['reachable'])
            self.assertEqual(left,solve((0,0),(3,4),5,4))

if __name__=='__main__':
    unittest.main()
