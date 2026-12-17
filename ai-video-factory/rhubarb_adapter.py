"""Offline Rhubarb adapter; no network or Blender dependency."""
import json
import math
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory

SHAPES = frozenset("ABCDEFGHX")

def frame_cues(data, fps=24):
    if not isinstance(fps, int) or fps <= 0:
        raise ValueError("Invalid fps")
    duration = float(data["metadata"]["duration"])
    if not math.isfinite(duration) or duration < 0:
        raise ValueError("Invalid duration")
    cues = []
    previous = 0.0
    for cue in data["mouthCues"]:
        start, end = float(cue["start"]), float(cue["end"])
        shape = cue["value"]
        if not (math.isfinite(start) and math.isfinite(end)
                and previous <= start < end <= duration + 1e-6
                and shape in SHAPES):
            raise ValueError("Invalid mouth cue")
        cues.append((start, end, shape))
        previous = end
    index = 0
    result = []
    for frame in range(math.ceil(duration * fps)):
        t = frame / fps
        while index < len(cues) and cues[index][1] <= t:
            index += 1
        shape = cues[index][2] if index < len(cues) and cues[index][0] <= t else "X"
        if not result or result[-1][1] != shape:
            result.append((frame + 1, shape))
    result.append((math.ceil(duration * fps) + 1, "X"))
    return result

def analyze(wav, fps=24, executable="rhubarb", language="es", timeout=300):
    wav = Path(wav).resolve(strict=True)
    with TemporaryDirectory() as tmp:
        output = Path(tmp) / "mouth.json"
        recognizer = "pocketSphinx" if language.lower().split("-")[0] == "en" else "phonetic"
        subprocess.run([executable, "-r", recognizer, "-f", "json",
                        "-o", str(output), str(wav)], check=True, timeout=timeout)
        return frame_cues(json.loads(output.read_text(encoding="utf-8")), fps)
