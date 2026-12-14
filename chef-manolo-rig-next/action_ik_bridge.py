"""Bridge normalized action tracks to independent arm IK. Coordinates in pixels."""
from action_tracks import action_pose
from independent_grip import solve, attach
import math

def frame(action, phase, width=1000, height=1000):
    targets=action_pose(action,phase)
    result={}
    for side,sx,bend in (("left",.40,1),("right",.60,-1)):
        shoulder=(sx*width,.48*height)
        target=tuple(v*s for v,s in zip(targets[side],(width,height)))
        upper,lower=.16*height,.16*height
        p=solve(shoulder,target,upper,lower,bend)
        e,w=p["elbow"],p["wrist"]
        angle=math.atan2(w[1]-e[1],w[0]-e[0])
        result[side]={**p,"shoulder":shoulder,"target":target,
                      "upper_angle":math.atan2(e[1]-shoulder[1],e[0]-shoulder[0]),
                      "lower_angle":angle,"tool_origin":attach(w,(12,0),angle)}
    return result

def validate():
    for action in ("cut","stir"):
        for i in range(120):
            for p in frame(action,i/120).values():
                assert p["reachable"], (action,i,p)
                assert math.isclose(math.dist(p["shoulder"],p["elbow"]),160)
                assert math.isclose(math.dist(p["elbow"],p["wrist"]),160)
                assert math.dist(p["target"],p["wrist"])<1e-5
    print("480 arm poses validated")

if __name__=="__main__":
    validate()
