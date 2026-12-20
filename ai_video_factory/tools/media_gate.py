"""Offline media acceptance gate; Python 3 standard library + ffprobe."""
import argparse
import json
import subprocess
from pathlib import Path

def validate(path, vertical):
    path = Path(path).resolve(strict=True)
    data = json.loads(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_streams", "-show_format",
         "-of", "json", str(path)], timeout=60))
    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"
                  and not s.get("disposition", {}).get("attached_pic")), {})
    audio = next((s for s in streams if s.get("codec_type") == "audio"), {})
    expected = (1080, 1920) if vertical else (1920, 1080)
    errors = []
    if (video.get("width"), video.get("height")) != expected:
        errors.append("Unexpected resolution")
    if video.get("codec_name") != "h264":
        errors.append("Expected H.264")
    if audio.get("codec_name") != "aac":
        errors.append("Expected AAC audio")
    if float(data.get("format", {}).get("duration", 0)) <= 0:
        errors.append("Invalid duration")
    return errors

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file")
    parser.add_argument("--vertical", action="store_true")
    args = parser.parse_args()
    try:
        errors = validate(args.file, args.vertical)
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        errors = [str(exc)]
    print(json.dumps({"ok": not errors, "errors": errors}))
    raise SystemExit(bool(errors))
