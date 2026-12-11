"""Validate three local pilot exports without network or paid services."""
import argparse
import json
import subprocess
from pathlib import Path

def inspect(path, width, height, duration=None):
    if not Path(path).is_file():
        return {"file": str(path), "ok": False, "errors": ["missing file"]}
    p = subprocess.run(["ffprobe", "-v", "error", "-show_streams",
                        "-show_format", "-of", "json", str(path)],
                       capture_output=True, text=True, timeout=60)
    if p.returncode:
        return {"file": str(path), "ok": False, "errors": [p.stderr]}
    data = json.loads(p.stdout)
    streams = data.get("streams", [])
    video = next((s for s in streams if s["codec_type"] == "video"), {})
    audio = next((s for s in streams if s["codec_type"] == "audio"), {})
    seconds = float(data.get("format", {}).get("duration", 0))
    errors = []
    if (video.get("width"), video.get("height")) != (width, height):
        errors.append("incorrect resolution")
    if video.get("codec_name") != "h264":
        errors.append("expected H.264")
    if audio.get("codec_name") != "aac":
        errors.append("expected AAC audio")
    if seconds <= 0 or (duration is not None and abs(seconds-duration) > 1):
        errors.append("incorrect duration")
    if duration is None and seconds > 180:
        errors.append("vertical clip exceeds 180 seconds")
    if not errors:
        decode = subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i",
                                 str(path), "-map", "0:v:0", "-map", "0:a:0",
                                 "-f", "null", "-"], capture_output=True,
                                text=True, timeout=1800)
        if decode.returncode:
            errors.append("decode failure: " + decode.stderr[-1000:])
    return {"file": str(path), "ok": not errors, "seconds": seconds,
            "errors": errors}

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("master")
    parser.add_argument("vertical1")
    parser.add_argument("vertical2")
    args = parser.parse_args()
    reports = [inspect(args.master, 1920, 1080, 300),
               inspect(args.vertical1, 1080, 1920),
               inspect(args.vertical2, 1080, 1920)]
    print(json.dumps(reports, indent=2))
    return 0 if all(r["ok"] for r in reports) else 1

if __name__ == "__main__":
    raise SystemExit(main())
