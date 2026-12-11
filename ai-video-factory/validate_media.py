"""Validate actual rendered files; no network or paid dependencies."""
import json
import pathlib
import subprocess
import sys

def validate(path, width, height, duration):
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
        check=True, capture_output=True, text=True)
    data = json.loads(result.stdout)
    streams = data["streams"]
    video = next(s for s in streams if s["codec_type"] == "video")
    audio = next(s for s in streams if s["codec_type"] == "audio")
    assert (video["width"], video["height"]) == (width, height), path
    assert video["codec_name"] == "h264", path
    assert video["pix_fmt"] == "yuv420p", path
    assert audio["codec_name"] == "aac", path
    assert abs(float(data["format"]["duration"]) - duration) < 1, path
    assert any(s["codec_type"] == "subtitle" for s in streams), path
    subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(path),
                    "-map", "0:v:0", "-map", "0:a:0", "-f", "null", "-"], check=True)
    print(f"PASS {path}: {width}x{height}, {duration}s, full decode")

if __name__ == "__main__":
    root = pathlib.Path(sys.argv[1])
    validate(root / "pilot.mp4", 1920, 1080, 300)
    for i in (1, 2):
        validate(root / f"vertical-{i}.mp4", 1080, 1920, 70)
