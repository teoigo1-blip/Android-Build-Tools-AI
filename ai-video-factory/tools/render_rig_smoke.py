"""Run with blender -b --factory-startup -t 2 -P tools/render_rig_smoke.py -- /local/output
Requires Blender with Rigify already installed locally. No network or CI.
This is a skeleton diagnostic, not a finished skinned character.
"""
import bpy
import sys
import math
from pathlib import Path

def main():
    if "--" not in sys.argv:
        raise SystemExit("Specify output directory after --")
    out = Path(sys.argv[sys.argv.index("--")+1]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    try:
        bpy.ops.preferences.addon_enable(module="rigify")
    except Exception as exc:
        raise RuntimeError("Install a compatible local Rigify version first") from exc
    bpy.ops.object.armature_human_metarig_add()
    meta = bpy.context.object
    bpy.ops.pose.rigify_generate()
    rig = bpy.context.object
    if rig == meta or rig.type != "ARMATURE":
        raise RuntimeError("Rigify did not generate an armature")
    controls = ["hand_ik.L", "hand_ik.R", "foot_ik.L", "foot_ik.R"]
    missing = [n for n in controls if n not in rig.pose.bones]
    if missing:
        raise RuntimeError("Missing IK controls: " + str(missing))
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 48
    scene.render.fps = 24
    hand = rig.pose.bones["hand_ik.L"]
    for frame, offset in [(1,0),(12,.12),(24,0),(36,.12),(48,0)]:
        hand.location.z = offset
        hand.keyframe_insert(data_path="location", frame=frame)
    scene.frame_set(1)
    # Armatures are not renderable by default; attach visible diagnostic markers
    # to the generated deform bones to inspect actual evaluated motion.
    for bone in rig.data.bones:
        if not bone.use_deform:
            continue
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=4, radius=.025)
        obj = bpy.context.object
        obj.name = "marker_" + bone.name
        constraint = obj.constraints.new("COPY_LOCATION")
        constraint.target = rig
        constraint.subtarget = bone.name
    from mathutils import Vector
    bpy.ops.object.camera_add(location=(3,-6,2.5))
    camera = bpy.context.object
    camera.rotation_euler = (Vector((0,0,1))-camera.location).to_track_quat("-Z","Y").to_euler()
    scene.camera = camera
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.render.resolution_x = 640
    scene.render.resolution_y = 360
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = str(out / "frame_")
    bpy.ops.wm.save_as_mainfile(filepath=str(out / "rig_smoke.blend"))
    bpy.ops.render.render(animation=True)
    missing_frames = [i for i in range(1, 49) if not (out / f"frame_{i:04d}.png").is_file()]
    if missing_frames:
        raise RuntimeError(f"Missing rendered frames: {missing_frames}")
    print("RIGIFY_SMOKE_OK", len(rig.data.bones), "bones", controls)

if __name__ == "__main__":
    main()
