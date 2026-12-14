"""Independent two-hand planar IK and grip attachment; no sprite dependencies."""
import math
import unittest

def solve(shoulder, target, upper, lower, bend=1):
    if min(upper, lower)<=0 or bend not in (-1,1):
        raise ValueError("invalid limb")
    dx,dy=target[0]-shoulder[0],target[1]-shoulder[1]
    raw=math.hypot(dx,dy)
    angle=math.atan2(dy,dx)
    d=max(abs(upper-lower)+1e-8,min(raw,upper+lower-1e-8))
    a=math.acos(max(-1,min(1,(upper*upper+d*d-lower*lower)/(2*upper*d))))
    elbow=(shoulder[0]+upper*math.cos(angle+bend*a),shoulder[1]+upper*math.sin(angle+bend*a))
    wrist=(shoulder[0]+d*math.cos(angle),shoulder[1]+d*math.sin(angle))
    return {"elbow":elbow,"wrist":wrist,"reachable":abs(d-raw)<1e-6}

def attach(wrist, grip, angle):
    """Return sprite origin so local grip coincides with wrist, angle in radians."""
    x,y=grip
    return (wrist[0]-x*math.cos(angle)+y*math.sin(angle),wrist[1]-x*math.sin(angle)-y*math.cos(angle))

class Tests(unittest.TestCase):
    def test_lengths(self):
        for bend in (-1,1):
            p=solve((0,0),(6,2),5,4,bend)
            self.assertAlmostEqual(math.dist((0,0),p["elbow"]),5)
            self.assertAlmostEqual(math.dist(p["elbow"],p["wrist"]),4)
            self.assertTrue(p["reachable"])
    def test_unreachable(self):
        self.assertFalse(solve((0,0),(100,0),5,4)["reachable"])
    def test_grip(self):
        self.assertAlmostEqual(attach((10,20),(2,0),math.pi/2)[1],18)
    def test_independent(self):
        left=solve((0,0),(3,2),5,4)
        solve((20,0),(18,3),5,4,-1)
        self.assertEqual(left,solve((0,0),(3,2),5,4))

if __name__=="__main__":
    unittest.main()
