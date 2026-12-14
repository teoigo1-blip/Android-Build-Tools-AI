"""Reusable timed pose tracks; normalized coordinates, independent of artwork."""
import math
def sample(keys,t):
    if not keys: raise ValueError("empty track")
    if t<=keys[0][0]: return keys[0][1]
    for (a,x),(b,y) in zip(keys,keys[1:]):
        if b<=a: raise ValueError("unordered keys")
        if t<=b:
            u=(t-a)/(b-a)
            u=u*u*(3-2*u)
            return tuple(i+(j-i)*u for i,j in zip(x,y))
    return keys[-1][1]

def cut_track(x,y,stroke=.12):
    return [(0,(x,y-stroke)),(.42,(x,y)),(.65,(x,y)),(1,(x,y-stroke))]

def stir_track(x,y,r=.1):
    return [(i/16,(x+r*math.cos(i*math.tau/16),y+r*.6*math.sin(i*math.tau/16))) for i in range(17)]

def action_pose(action,phase):
    phase=phase%1
    if action=="cut":
        return {"left":(.42,.72),"right":sample(cut_track(.58,.72),phase)}
    if action=="stir":
        return {"left":(.40,.72),"right":sample(stir_track(.58,.66),phase)}
    raise KeyError(action)

if __name__=="__main__":
    assert action_pose("cut",0)==action_pose("cut",1)
    assert action_pose("cut",.5)["right"]==(.58,.72)
    assert action_pose("stir",0)==action_pose("stir",1)
    for action in ("cut","stir"):
        for i in range(120):
            p=action_pose(action,i/120)
            assert all(0<=v<=1 for xy in p.values() for v in xy)
    print("240 pose samples checked")
