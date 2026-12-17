"""Procedural mouth poses for the existing modular rig; offline."""

# Absolute dimensions relative to the original baked mouth mesh.
# A/X closed, B clenched, C open, D wide, E rounded, F puckered,
# G lip/teeth approximation, H raised-tongue approximation.
POSES = {
    "A": (0.95, 1.0, 0.32), "B": (1.15, 1.0, 0.85),
    "C": (1.05, 1.0, 2.2), "D": (1.15, 1.0, 3.3),
    "E": (0.72, 1.15, 2.0), "F": (0.42, 1.3, 1.4),
    "G": (0.95, 1.0, 0.65), "H": (0.9, 1.0, 2.65),
    "X": (1.0, 1.0, 0.45),
}

def pose_keys(cues):
    result = []
    previous = 0
    for frame, shape in cues:
        if type(frame) is not int or frame <= previous or shape not in POSES:
            raise ValueError("Invalid viseme sequence")
        result.append((frame, POSES[shape]))
        previous = frame
    if not result or cues[-1][1] != "X":
        raise ValueError("Sequence must end in rest")
    return result

def apply(mouth, cues):
    keys = pose_keys(list(cues))
    # Mouth is a dedicated mesh in character_rig; remove demo animation.
    mouth.animation_data_clear()
    for frame, scale in keys:
        mouth.scale = scale
        mouth.keyframe_insert(data_path="scale", frame=frame)
    return keys[-1][0]

def self_test():
    assert len(set(POSES.values())) == 9
    assert pose_keys([(1,"D"),(5,"X")]) == [(1,POSES["D"]),(5,POSES["X"])]
    for bad in ([], [(1,"D")], [(1,"Z"),(2,"X")], [(2,"A"),(2,"X")]):
        try:
            pose_keys(bad)
        except ValueError:
            pass
        else:
            raise AssertionError(bad)

if __name__ == "__main__":
    self_test()
