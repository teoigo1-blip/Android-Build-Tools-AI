"""Offline capability check; never installs packages or starts CI."""
import json
import shutil
import subprocess
import sys

def probe(name, args):
    path = shutil.which(name)
    if not path:
        return {"available": False}
    try:
        p = subprocess.run([path, *args], capture_output=True, text=True, timeout=60)
        return {"available": p.returncode == 0, "output": (p.stdout + p.stderr)[-4000:]}
    except (OSError, subprocess.TimeoutExpired) as exc:
        return {"available": False, "error": str(exc)}

def main():
    report = {
        "ffmpeg": probe("ffmpeg", ["-version"]),
        "ffprobe": probe("ffprobe", ["-version"]),
        "speech": probe("espeak-ng", ["--voices"]),
        "blender": probe("blender", ["--version"]),
        "rigify": probe("blender", ["-b", "--factory-startup", "--python-expr",
            "import addon_utils; assert any(m.__name__.split('.')[-1]=='rigify' for m in addon_utils.modules()), 'Rigify missing'; print('RIGIFY_FOUND')"]),
    }
    report["rigify"]["available"] = report["rigify"]["available"] and "RIGIFY_FOUND" in report["rigify"].get("output", "")
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if all(v["available"] for v in report.values()) else 1

if __name__ == "__main__":
    sys.exit(main())
