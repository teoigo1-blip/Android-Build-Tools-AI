"""Run both offline video checks; fail closed before publication."""
import argparse
import json
from validate_video import validate
from black_screen import reject_black


def quality_gate(path, vertical=False, ffprobe='ffprobe', ffmpeg='ffmpeg'):
    report = validate(path, vertical=vertical, ffprobe=ffprobe, ffmpeg=ffmpeg)
    reject_black(path, ffmpeg=ffmpeg)
    return {**report, 'black_intervals': [], 'passed': True}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('path')
    parser.add_argument('--vertical', action='store_true')
    args = parser.parse_args()
    print(json.dumps(quality_gate(args.path, args.vertical), indent=2))
