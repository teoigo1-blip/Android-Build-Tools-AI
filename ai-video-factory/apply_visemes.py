"""Apply frame-indexed visemes to the existing modular Mouth object."""
SCALES = {
    "REST": (1, 1, .45), "CLOSED": (1.1, 1, .18),
    "FV": (1.05, 1, .65), "ROUND": (.55, 1, 1.8),
    "WIDE": (1.35, 1, .8), "OPEN": (.85, 1, 2.5),
    "MID": (1, 1, 1.25),
}

def apply(mouth, scene, frames):
    frames = list(frames)
    if not frames or any(type(f) is not int or f != i or p not in SCALES
                         for i, (f, p) in enumerate(frames, 1)):
        raise ValueError("Expected contiguous frames starting at 1 and known visemes")
    mouth.animation_data_clear()
    for frame, pose in frames:
        mouth.scale = SCALES[pose]
        if not mouth.keyframe_insert(data_path="scale", frame=frame):
            raise RuntimeError("Cannot insert mouth keyframe")
    scene.frame_start = 1
    scene.frame_end = len(frames)
    scene.frame_set(1)
    return len(frames)

def main():
    import argparse
    import json
    import sys
    from pathlib import Path
    import bpy
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from viseme_timeline import timeline
    parser = argparse.ArgumentParser()
    parser.add_argument("alignment")
    parser.add_argument("output")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    output = Path(args.output).resolve()
    if output.suffix.lower() != ".blend" or output.exists():
        raise ValueError("Expected new .blend output")
    data = json.loads(Path(args.alignment).read_text(encoding="utf-8"))
    scene = bpy.context.scene
    from fractions import Fraction
    fps = Fraction(scene.render.fps) / Fraction(str(scene.render.fps_base))
    frames = timeline(data["alignments"], data["sample_rate"], fps, data["audio_samples"])
    mouth = bpy.data.objects["Mouth"]
    apply(mouth, scene, frames)
    bpy.ops.wm.save_as_mainfile(filepath=str(output))

if __name__ == "__main__":
    main()
