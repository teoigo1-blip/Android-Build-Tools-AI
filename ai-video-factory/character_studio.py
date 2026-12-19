"""Standalone studio preview; Blender 4.x/5.x.
blender -b --python-exit-code 1 --python character_studio.py -- output.png --vertical
"""
import argparse
import sys
from pathlib import Path
import bpy
from mathutils import Vector

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--vertical", action="store_true")
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--animation", action="store_true", help="Render all frames to a new directory")
    parser.add_argument("--alignment", type=Path, help="Phoneme alignment JSON")
    args = parser.parse_args(sys.argv[sys.argv.index("--")+1:])
    if not args.animation and args.output.suffix.lower() != ".png":
        parser.error("output must be PNG")
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from character_rig import build
    build()
    scene = bpy.context.scene
    def aim(obj, target):
        obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,0))
    floor = bpy.context.object
    mat = bpy.data.materials.new("Studio floor")
    mat.diffuse_color = (.12,.19,.24,1)
    mat.use_nodes = True
    mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = mat.diffuse_color
    floor.data.materials.append(mat)
    bpy.ops.object.camera_add(location=(3,-9,3.2))
    camera = bpy.context.object
    aim(camera,(0,0,1.45))
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = 3.8 if args.vertical else 6.4
    scene.camera = camera
    for name, pos, energy, size in [
        ("Key",(-4,-5,6),900,5),
        ("Fill",(4,-3,4),500,4),
        ("Rim",(1,4,5),1100,3),
    ]:
        data = bpy.data.lights.new(name,"AREA")
        data.energy = energy
        data.size = size
        obj = bpy.data.objects.new(name,data)
        scene.collection.objects.link(obj)
        obj.location = pos
        aim(obj,(0,0,1.4))
    scene.world = bpy.data.worlds.new("Studio world")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (.18,.18,.18,1)
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 8 if args.preview else 32
    scene.render.resolution_x, scene.render.resolution_y = (1080,1920) if args.vertical else (1920,1080)
    scene.render.resolution_percentage = 25 if args.preview else 100
    scene.render.image_settings.file_format = "PNG"
    if args.alignment:
        import json
        from fractions import Fraction
        from viseme_timeline import timeline
        from apply_visemes import apply
        data = json.loads(args.alignment.read_text(encoding="utf-8"))
        fps = Fraction(scene.render.fps) / Fraction(str(scene.render.fps_base))
        frames = timeline(data["alignments"], data["sample_rate"], fps, data["audio_samples"])
        apply(bpy.data.objects["Mouth"], scene, frames)
    if args.animation:
        output = args.output.resolve()
        output.mkdir(parents=True, exist_ok=False)
        scene.render.filepath = str(output / "frame_####")
        scene.render.use_file_extension = True
        result = bpy.ops.render.render(animation=True)
        if "FINISHED" not in result:
            raise RuntimeError("Animation render failed")
        for frame in range(scene.frame_start, scene.frame_end + 1, scene.frame_step):
            image = Path(scene.render.frame_path(frame=frame))
            if not image.is_file() or image.stat().st_size == 0:
                raise RuntimeError(f"Missing frame: {image}")
        return
    scene.frame_set(min(12, scene.frame_end))
    output = args.output.resolve()
    output.parent.mkdir(parents=True,exist_ok=True)
    scene.render.filepath = str(output)
    bpy.ops.render.render(write_still=True)
    if not output.is_file() or output.stat().st_size == 0:
        raise RuntimeError("Render missing")
if __name__ == "__main__":
    main()
